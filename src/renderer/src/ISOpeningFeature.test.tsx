import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import ISOpeningFeature from './ISOpeningFeature'

vi.mock('./SquadShareButton', () => ({ default: () => null }))

function randomizeAllButton(ready: boolean): string {
  const html = renderToStaticMarkup(
    <ISOpeningFeature
      operators={[]}
      metadataRegion="cn"
      alterExclusivity={false}
      ready={ready}
      onMessage={() => {}}
      onError={() => {}}
    />,
  )
  return html.match(/<button\b[^>]*>Randomize All<\/button>/)![0]
}

describe('IS Opening Randomize All availability', () => {
  it('can choose an automatic voucher set from the initial empty manual-voucher state', () => {
    expect(randomizeAllButton(true)).not.toContain('disabled')
  })

  it('waits until operator data is ready', () => {
    expect(randomizeAllButton(false)).toContain('disabled')
  })
})
