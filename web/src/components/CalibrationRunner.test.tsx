import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { InMemoryProfileRepository } from '../profile/ProfileRepository'
import CalibrationRunner from './CalibrationRunner'

function setup(repo = new InMemoryProfileRepository()) {
  render(
    <MemoryRouter>
      <CalibrationRunner repository={repo} />
    </MemoryRouter>,
  )
  return repo
}

describe('CalibrationRunner', () => {
  it('shows instructions first, then four squares after Start', () => {
    setup()
    expect(screen.getByText(/full brightness/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    expect(screen.getAllByRole('button', { name: /^Square \d$/ })).toHaveLength(4)
  })

  it('advances on keys 1-4 and reaches a result screen with the notice', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByText('Your result')).toBeInTheDocument()
    expect(screen.getByText(/screening estimate, not a diagnosis/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retake' })).toBeInTheDocument()
  })

  it('saves the profile through the repository when the result is conclusive', async () => {
    const repo = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '2' })
    const save = screen.queryByRole('button', { name: 'Save profile' })
    if (save) {
      fireEvent.click(save)
      await waitFor(async () => expect(await repo.load()).not.toBeNull())
      expect((await repo.load())?.method).toBe('calibration')
    } else {
      expect(screen.getByText(/Inconclusive: check display/)).toBeInTheDocument()
    }
  })
})
