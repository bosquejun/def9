/** Shared by the text fields and select trigger, including composite form fields. */
export const fieldSurface =
  "min-w-0 rounded-sm border border-border bg-card px-2.5 text-sm caret-blueprint transition-colors duration-100 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error aria-invalid:focus-visible:ring-error dark:bg-input/30 pointer-coarse:text-base"

/** A 1px edge at rest, with space between the checked fill and keyboard focus. */
export const choiceSurface =
  "peer relative shrink-0 border border-border transition-colors duration-100 outline-none after:absolute after:-inset-x-space-medium after:-inset-y-space-small focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-disabled:cursor-not-allowed data-disabled:opacity-50 data-checked:border-blueprint-solid data-checked:bg-blueprint-solid data-checked:text-blueprint-foreground aria-invalid:border-error aria-invalid:focus-visible:ring-error"
