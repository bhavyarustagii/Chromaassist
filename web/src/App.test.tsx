import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from './App'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('routes', () => {
  it('/ renders Home with CTAs, sections and the notice', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: /easier to tell apart/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Calibrate your profile' })).toHaveAttribute('href', '/calibrate')
    expect(screen.getByRole('link', { name: 'Open live view' })).toHaveAttribute('href', '/live')
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Honest limits' })).toBeInTheDocument()
    expect(screen.getByText(/not a medical device/i)).toBeInTheDocument()
    expect(screen.getAllByRole('img').length).toBe(2)
  })

  it('/calibrate renders the instructions', () => {
    renderAt('/calibrate')
    expect(screen.getByRole('heading', { level: 1, name: 'Calibrate' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start the test' })).toBeInTheDocument()
  })

  it('/live renders controls and status bar', () => {
    renderAt('/live')
    expect(screen.getByRole('heading', { level: 1, name: 'Live view' })).toBeInTheDocument()
    expect(screen.getByLabelText('Deficiency type')).toBeInTheDocument()
    expect(screen.getByText('Frame rate')).toBeInTheDocument()
    expect(screen.getByText('Profile')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Colour naming' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speak colour names' })).toBeInTheDocument()
  })

  it('marks the current nav link and offers a skip link', () => {
    renderAt('/live')
    expect(screen.getByRole('link', { name: 'Live view' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument()
  })
})
