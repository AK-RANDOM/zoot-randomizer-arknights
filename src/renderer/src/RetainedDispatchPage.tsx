import { Activity, memo, useState, type ReactNode } from 'react'

// Ignore parent updates while inactive; apply the latest props when the page returns.
const PageContents = memo(
  ({ children }: { active: boolean; children: ReactNode }) => <>{children}</>,
  (previous, next) => !previous.active && !next.active,
)

/** Mount on first visit, then retain the working session during navigation. */
export default function RetainedDispatchPage({
  active,
  children,
  suspendEffects = true,
}: {
  active: boolean
  children: ReactNode
  suspendEffects?: boolean
}): React.JSX.Element | null {
  const [visited, setVisited] = useState(active)
  if (active && !visited) setVisited(true)
  if (!active && !visited) return null
  const content = <PageContents active={active}>{children}</PageContents>
  // Garrison owns a separate UI boundary so its window-close service remains available.
  return suspendEffects ? (
    <Activity mode={active ? 'visible' : 'hidden'}>{content}</Activity>
  ) : (
    <div hidden={!active}>{content}</div>
  )
}
