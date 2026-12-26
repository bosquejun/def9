/** Where reports go. */
export type Destination = {
  /** Def9's own address, which can move to another service without a release. */
  url: string
  /** The PostHog project's public key, which can only add events. */
  key: string
}

/** Def9 sends nothing while the key is empty. */
export const destination: Destination = {
  url: "https://telemetry.def9.dev/batch/",
  key: "",
}
