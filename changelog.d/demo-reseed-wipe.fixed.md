- **Rebuilding a demo event works once people have used it.** Reseeding failed
  with `FOREIGN KEY constraint failed` as soon as the event held a tagged
  pitch, a profile claim or a notification. Nothing was lost, but the demo
  could not be refreshed.
