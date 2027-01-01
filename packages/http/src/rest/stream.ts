export class PayloadTooLarge extends Error {}

/** Pull only when the authorized handler reads. Never enqueue the offending chunk. */
function boundedBody(source: ReadableStream<Uint8Array>, maxBytes: number) {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let size = 0
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        reader ??= source.getReader()
        const chunk = await reader.read()
        if (chunk.done) return controller.close()
        size += chunk.value.byteLength
        if (size > maxBytes) {
          controller.error(new PayloadTooLarge())
          void reader.cancel().catch(() => {})
          return
        }
        controller.enqueue(chunk.value)
      },
      cancel(reason) {
        return reader ? reader.cancel(reason) : source.cancel(reason)
      },
    },
    { highWaterMark: 0 }
  )
}

export function transferRequest(
  url: URL,
  method: string,
  { headers, signal, body }: Pick<Request, "headers" | "signal" | "body">,
  transfer: number | "download"
) {
  const init: RequestInit & { duplex?: "half" } = { method, headers, signal }
  if (typeof transfer === "number") {
    if (Number(headers.get("content-length")) > transfer)
      throw new PayloadTooLarge()
    if (body) {
      init.body = boundedBody(body, transfer)
      init.duplex = "half"
    }
  }
  return new Request(url, init)
}
