import { describe, expect, it } from 'vitest'
import { scheduleLayoutMeasurement } from './layoutMeasurements'

describe('card layout measurement batching', () => {
  it('reads the whole batch before writing and coalesces duplicate measurements', async () => {
    const calls: string[] = []
    const first = () => {
      calls.push('read A')
      return () => {
        calls.push('write A')
      }
    }
    scheduleLayoutMeasurement(first)
    scheduleLayoutMeasurement(first)
    scheduleLayoutMeasurement(() => {
      calls.push('read B')
      return () => {
        calls.push('write B')
      }
    })
    await Promise.resolve()
    expect(calls).toEqual(['read A', 'read B', 'write A', 'write B'])
  })

  it('does not measure a page after its effects disconnect', async () => {
    let measured = false
    const cancel = scheduleLayoutMeasurement(() => {
      measured = true
      return undefined
    })
    cancel()
    await Promise.resolve()
    expect(measured).toBe(false)
  })
})
