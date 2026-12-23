import type { SearchActionContext } from "@def9/admin-kit"

export default async function signOut({ api, signedOut }: SearchActionContext) {
  await api.signOut({})
  await signedOut()
}
