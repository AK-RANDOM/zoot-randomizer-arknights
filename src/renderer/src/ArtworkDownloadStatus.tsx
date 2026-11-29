import { useAppDialogs } from './AppDialogs'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArtworkStorageInfo, PortraitSyncProgress } from '../../shared/desktop'

export default function ArtworkDownloadStatus(): React.JSX.Element {
  const { confirmAction } = useAppDialogs()
  const [progress, setProgress] = useState<PortraitSyncProgress | null>(null)
  const [storage, setStorage] = useState<ArtworkStorageInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const storageRequest = useRef<Promise<void> | null>(null)
  const refreshAfterRequest = useRef(false)
  const mounted = useRef(false)
  const refreshStorage = useCallback(function refreshStorage(invalidate = false): void {
    if (storageRequest.current) {
      // A terminal download/clear may change files after the current scan began.
      if (invalidate) refreshAfterRequest.current = true
      return
    }
    refreshAfterRequest.current = false
    const request = window.desktop
      .getArtworkStorageInfo()
      .then((next) => {
        if (mounted.current) setStorage(next)
      })
      .catch((e: unknown) => {
        if (mounted.current) setError(String(e))
      })
      .finally(() => {
        if (storageRequest.current === request) {
          storageRequest.current = null
          if (refreshAfterRequest.current && mounted.current) refreshStorage()
        }
      })
    storageRequest.current = request
  }, [])
  const run = (task: () => Promise<unknown>, refresh = false): void => {
    setError(null)
    void task()
      .then(() => {
        if (refresh) refreshStorage(true)
      })
      .catch((e: unknown) => setError(String(e)))
  }

  useEffect(() => {
    let active = true
    mounted.current = true
    refreshStorage()
    void window.desktop.getPortraitSyncProgress().then((next) => {
      if (active) {
        setProgress(next)
      }
    })
    const unsubscribe = window.desktop.onPortraitSyncProgress((next) => {
      if (active) {
        setProgress(next)
        if (next.status !== 'downloading') refreshStorage(true)
      }
    })
    return () => {
      active = false
      mounted.current = false
      unsubscribe()
    }
  }, [refreshStorage])

  if (!progress) {
    return <div className="artwork-download-status">Checking artwork cache…</div>
  }

  const downloading = progress.status === 'downloading'
  const canRetry =
    progress.status === 'cancelled' || progress.status === 'failed' || (progress.failed ?? 0) > 0
  const percent = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0

  return (
    <div className="artwork-download-status" aria-live="polite">
      <div className="artwork-download-status__heading">
        <strong>Data &amp; Storage</strong>
        <small>
          {storage
            ? `${storage.totalFiles.toLocaleString()} cached images · ${(storage.totalBytes / 1024 ** 3).toFixed(2)} GiB`
            : 'Checking cache…'}
        </small>
      </div>
      <div className="bulk-appearance-control">
        <button
          type="button"
          className="secondary-button"
          disabled={downloading}
          onClick={() => run(() => window.desktop.startCompleteArtworkDownload())}
        >
          Download All / Resume
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => run(() => window.desktop.openArtworkStorageFolder())}
        >
          Open Folder
        </button>
        <button
          type="button"
          className="secondary-button"
          disabled={downloading}
          onClick={async () => {
            if (
              await confirmAction({
                title: 'Delete downloaded artwork?',
                message: 'Bundled assets and personal data will be preserved.',
              })
            )
              run(() => window.desktop.clearDownloadedArtwork(), true)
          }}
        >
          Clear Cache
        </button>
      </div>
      <details>
        <summary>Storage details</summary>
        <small>Location: {storage?.path ?? 'Loading…'}</small>
        {storage?.categories.map((category) => (
          <div key={category.name}>
            <small>
              {{
                images: 'Operator avatars',
                portraits: 'Promotion portraits',
                'appearance-avatars': 'Appearance avatars',
                'skin-portraits': 'Outfit portraits',
                'skin-avatars': 'Outfit avatars',
                'shared-artwork': 'Shared artwork',
              }[category.name] ?? 'Artwork'}
              : {category.files.toLocaleString()} files · {(category.bytes / 1024 ** 2).toFixed(1)}{' '}
              MiB
            </small>
          </div>
        ))}
      </details>
      {storage?.warning && <p role="alert">{storage.warning}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="artwork-download-status__heading">
        <div>
          <strong>Offline artwork cache</strong>
          <p>{progress.message}</p>
          {progress.cached !== undefined && (
            <small>
              {progress.cached} reused · {progress.downloaded ?? 0} downloaded ·{' '}
              {progress.unavailable ?? 0} unavailable · {progress.failed ?? 0} failed
            </small>
          )}
        </div>
        {downloading && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => void window.desktop.cancelPortraitSync().then(setProgress)}
          >
            Cancel
          </button>
        )}
        {canRetry && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => run(() => window.desktop.startCompleteArtworkDownload())}
          >
            Retry
          </button>
        )}
      </div>
      {downloading && (
        <>
          <progress value={progress.completed} max={Math.max(progress.total, 1)} />
          <small>
            {progress.completed} / {progress.total} assets · {percent}%
          </small>
        </>
      )}
    </div>
  )
}
