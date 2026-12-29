import { def9 } from "../def9.ts"
import changelog from "../modules/changelog/index.ts"

async function getEntries() {
  "use cache"
  return def9.api(changelog).asPublic().listEntries()
}

/** The same for everyone, so Next.js builds it ahead of time. */
export default async function Page() {
  const { data } = await getEntries()
  return (
    <ul>
      {data.map(({ id, title }) => (
        <li key={id}>{title}</li>
      ))}
    </ul>
  )
}
