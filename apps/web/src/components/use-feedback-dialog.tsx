import { lazy, Suspense, useState } from 'react'

const FeedbackDialog = lazy(async () => {
  const feedback = await import('./feedback-dialog')
  return { default: feedback.FeedbackDialog }
})

export function useFeedbackDialog(playbackError: string | null) {
  const [open, setOpen] = useState(false)
  const dialog = open ? (
    <Suspense fallback={null}>
      <FeedbackDialog
        onClose={() => setOpen(false)}
        playbackError={playbackError}
      />
    </Suspense>
  ) : null
  return { open: () => setOpen(true), dialog }
}
