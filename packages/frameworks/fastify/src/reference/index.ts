import { faviconSrc } from "./favicon.ts"
import { fontFaces } from "./fonts.ts"
import { referenceStyles } from "./styles.ts"

/** How the Scalar reference looks and what it offers, apart from the document. */
export async function referenceAppearance() {
  return {
    theme: "none" as const,
    customCss: `${await fontFaces()}\n${referenceStyles}`,
    favicon: faviconSrc,
    withDefaultFonts: false,
    // Dark until someone chooses otherwise.
    darkMode: true,
    defaultHttpClient: {
      targetKey: "js" as const,
      clientKey: "fetch" as const,
    },
    // These lead to Scalar's own hosting, AI service and apps, or report to it.
    showDeveloperTools: "never" as const,
    agent: { disabled: true },
    hideClientButton: true,
    telemetry: false,
  }
}
