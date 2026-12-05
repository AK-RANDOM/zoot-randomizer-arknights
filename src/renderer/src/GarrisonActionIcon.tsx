export default function GarrisonActionIcon({
  action,
}: {
  action: 'new' | 'duplicate' | 'rename' | 'delete' | 'generate' | 'clear' | 'cancel' | 'confirm'
}): React.JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {action === 'new' && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M12 8v8M8 12h8" />
        </>
      )}
      {action === 'duplicate' && (
        <>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V4H4v12h4" />
        </>
      )}
      {action === 'rename' && (
        <>
          <path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z" />
        </>
      )}
      {action === 'delete' && (
        <>
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
        </>
      )}
      {action === 'generate' && (
        <>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
          <circle cx="16" cy="8" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="8" cy="16" r="1" fill="currentColor" stroke="none" />
          <circle cx="16" cy="16" r="1" fill="currentColor" stroke="none" />
        </>
      )}
      {action === 'clear' && (
        <>
          <path d="m16 3 5 5-11 13H5l-3-3L16 3Z" />
          <path d="m8 11 7 7M10 21h11" />
        </>
      )}
      {action === 'cancel' && <path d="m6 6 12 12M18 6 6 18" />}
      {action === 'confirm' && <path d="m5 12 4 4L19 6" />}
    </svg>
  )
}
