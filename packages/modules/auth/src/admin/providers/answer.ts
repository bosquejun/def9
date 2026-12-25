type Problem = { title: string; text: string }

/** What a provider added to the address of the page people come back to. */
export type ProviderAnswer =
  { state: string; code: string; problem?: undefined } | { problem: Problem }

/** Reads it from the address. Anyone can write one, so it shows no text from it. */
export function readAnswer(search: string): ProviderAnswer {
  const answer = new URLSearchParams(search)
  const error = answer.get("error")
  if (error === "access_denied") {
    return {
      problem: {
        title: "You canceled",
        text: "Nothing has changed. Go back to try again.",
      },
    }
  }
  if (error !== null) {
    const reason = /^[a-z_]{1,50}$/.test(error) ? ` (${error})` : ""
    return {
      problem: failed(
        `The other service refused it${reason}. Go back to try again.`
      ),
    }
  }
  const state = answer.get("state")
  const code = answer.get("code")
  if (state && code) return { state, code }
  return {
    problem: {
      title: "There’s nothing to finish",
      text: "People come to this page from another service, such as Google. Go back to start there.",
    },
  }
}

export const failed = (text: string): Problem => ({
  title: "That didn’t work",
  text,
})
