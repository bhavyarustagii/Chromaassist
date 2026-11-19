
describe('adminRecordsToCsv', () => {
  it('puts the username first and keeps names that look like formulas as text', async () => {
    const { adminRecordsToCsv } = await import('./csv')
    const { savedRecord } = await import('../test/fakes')
    const csv = adminRecordsToCsv([
      { ...savedRecord('1'), username: '-1+1' },
      { ...savedRecord('2'), username: 'alice' },
    ])
    const lines = csv.trim().split('\n')
    expect(lines[0]).toBe('username,taken_at,status,type,severity,threshold_L,threshold_M,threshold_S,severity_L,severity_M,severity_S,trials,duration_s')
    expect(lines[1].startsWith('alice,')).toBe(true) // oldest first
    expect(lines[2].startsWith("'-1+1,")).toBe(true)
  })
})
