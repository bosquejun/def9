/**
 * A write that a unique column or primary key refused, because another row
 * already has the value. Database adapters throw it, so services can answer
 * with their own error when two callers pass the same check at once.
 */
export class UniqueConflictError extends Error {
  constructor(
    /** The table the write was for. */
    readonly table: string,
    options?: ErrorOptions
  ) {
    super(`A row of ${table} with the same unique value exists`, options)
    this.name = "UniqueConflictError"
  }
}
