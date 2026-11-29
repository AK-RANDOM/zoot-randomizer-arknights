import {
  setCardActionSettings,
  setMiniCardTouchTargets,
  useCardActionSettings,
} from './miniCardTouchTargets'
import './CardActionSettings.css'

export default function CardActionSettings(): React.JSX.Element {
  const settings = useCardActionSettings()
  const height = settings.cardActionButtonHeight
  const gap = settings.cardActionButtonGap
  const preset =
    gap === 8 && height === 35
      ? 'default'
      : gap === 4 && height === 24
        ? 'minimum'
        : gap === 4 && height === 44
          ? 'enhanced'
          : 'custom'
  return (
    <div className="card-action-settings">
      <label>
        Button preset
        <select
          value={preset}
          onChange={(event) =>
            setMiniCardTouchTargets(
              event.target.value === 'minimum'
                ? 'minimum'
                : event.target.value === 'enhanced'
                  ? 'enhanced'
                  : 'default',
            )
          }
        >
          <option value="default">Default (35px, 8px gap)</option>
          <option value="minimum">Minimum (24px)</option>
          <option value="enhanced">Enhanced (44px)</option>
          <option value="custom" disabled>
            Custom
          </option>
        </select>
      </label>
      <label>
        Button height: {height}px
        <input
          type="range"
          min={24}
          max={64}
          step={1}
          value={height}
          onChange={(event) =>
            setCardActionSettings({ cardActionButtonHeight: Number(event.target.value) })
          }
          aria-valuetext={`${height} pixels`}
        />
      </label>
      <label>
        Button gap: {gap}px
        <input
          type="range"
          min={0}
          max={16}
          step={1}
          value={gap}
          onChange={(event) =>
            setCardActionSettings({ cardActionButtonGap: Number(event.target.value) })
          }
          aria-valuetext={`${gap} pixels`}
        />
      </label>
      <label className="card-action-settings__checkbox">
        <input
          type="checkbox"
          checked={settings.cardActionApplyToFullSize}
          onChange={(event) =>
            setCardActionSettings({ cardActionApplyToFullSize: event.target.checked })
          }
        />
        Apply to full-size cards
      </label>
    </div>
  )
}
