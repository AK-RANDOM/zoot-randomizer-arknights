import { DraftEmptySlotFrame } from './DraftSquadGrid'

export default function UnavailableOperatorCard({ slot }: { slot: number }): React.JSX.Element {
  return (
    <div
      className="disabled-slot disabled-slot--shared-frame"
      aria-label={`Squad slot ${slot} locked`}
    >
      <DraftEmptySlotFrame slotNumber={slot} variant="expandable" />
    </div>
  )
}
