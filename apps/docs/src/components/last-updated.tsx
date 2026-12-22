const format = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
})

/** When the page last changed, below its content. */
export function LastUpdated({ date }: { date: string }) {
  return (
    <p className="mt-space-large text-xs text-muted-foreground">
      Last updated <time dateTime={date}>{format.format(new Date(date))}</time>
    </p>
  )
}
