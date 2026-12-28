- **Reseeding a used demo event works again.** It failed with
  `FOREIGN KEY constraint failed` once the event had a tagged pitch, and would
  have done the same for track hours, speaker codes, profile claims or
  notifications.
