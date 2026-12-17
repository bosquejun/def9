/**
 * A write that a unique column or primary key refused, because another row
 * already has the value. Database adapters throw it, so services can answer
 * with their own error when two callers pass the same check at once.
 */
export class UniqueConflictError extends Error {
  /** The columns that are unique together, when the database names them. */
  readonly columns: readonly string[]

  constructor(
    /** The table the write was for. */
    readonly table: string,
    {
      columns = [],
      ...options
    }: ErrorOptions & {
      columns?: readonly string[]
    } = {}
  ) {
    super(`A row of ${table} with the same unique value exists`, options)
    this.name = "UniqueConflictError"
    this.columns = columns
  }
}

/**
 * A write that a foreign key refused: it names a row that doesn't exist, or it
 * removes a row that others still refer to. Database adapters throw it.
 */
export class ForeignKeyConflictError extends Error {
  constructor(
    /** The table the write was for. */
    readonly table: string,
    options?: ErrorOptions
  ) {
    super(
      `A write to ${table} names a missing row, or removes one still in use`,
      options
    )
    this.name = "ForeignKeyConflictError"
  }
}
