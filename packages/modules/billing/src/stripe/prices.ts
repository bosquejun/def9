import type { ProviderClient } from "../provider.ts"
import type { Connection } from "./connection.ts"
import { toPrice } from "./translate.ts"

/** Stripe looks up this many keys at a time. */
const keysPerRequest = 10

/** Whether a price in the config is an ID rather than a lookup key. */
const isPriceId = (reference: string) => reference.startsWith("price_")

export const priceCalls = ({
  call,
  find,
}: Connection): Pick<ProviderClient, "readPrices"> => ({
  async readPrices(references) {
    const keys = references.filter((reference) => !isPriceId(reference))
    const chunks = Array.from(
      { length: Math.ceil(keys.length / keysPerRequest) },
      (_, index) =>
        keys.slice(index * keysPerRequest, (index + 1) * keysPerRequest)
    )
    const [byKey, byId] = await Promise.all([
      Promise.all(
        chunks.map((lookup_keys) =>
          call((api) => api.prices.list({ lookup_keys, limit: 100 }))
        )
      ),
      Promise.all(
        references
          .filter(isPriceId)
          .map((id) => find((api) => api.prices.retrieve(id)))
      ),
    ])
    const found = [...byKey.flatMap(({ data }) => data), ...byId]
    return Object.fromEntries(
      references.map((reference) => {
        const price = found.find(
          (price) => price?.id === reference || price?.lookup_key === reference
        )
        return [reference, price ? toPrice(price) : null]
      })
    )
  },
})
