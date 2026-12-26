/** Where reports go. */
export type Destination = {
  /** Def9's own address, which can move to another service without a release. */
  url: string
  /** The PostHog project's public key, which can only add events. */
  key: string
}

/** Where every release reports to. It would send nothing with an empty key. */
export const destination: Destination = {
  url: "https://telemetry.def9.dev/batch/",
  key: "phc_tUpjCrAyTEeHgtJpUwKjZxiMRPjoZGoxfVjiuEnNGRDR",
}
