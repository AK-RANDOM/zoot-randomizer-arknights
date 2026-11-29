type Measurement = () => (() => void) | undefined

const pending = new Set<Measurement>()
let scheduled = false

/** Read all card layouts before applying any animation/style changes. */
export function scheduleLayoutMeasurement(read: Measurement): () => void {
  pending.add(read)
  if (!scheduled) {
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      const batch = [...pending]
      pending.clear()
      const writes = batch.map((measure) => measure())
      for (const write of writes) write?.()
    })
  }
  return () => pending.delete(read)
}
