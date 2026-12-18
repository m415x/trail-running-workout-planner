export const GPX_MAX_BYTES = 10 * 1024 * 1024
export const GPX_METADATA_MAX_BYTES = 64 * 1024

export function isSameOriginGpxRequest(request: Request): boolean {
  return request.headers.get('origin') === new URL(request.url).origin
}

export async function readBoundedGpxBody(request: Request, maxBytes = GPX_MAX_BYTES): Promise<string> {
  const length = request.headers.get('content-length')
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw new Error('limit_exceeded')
  if (!request.body) throw new Error('invalid_gpx')
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  let bytes = 0
  const chunks: string[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) throw new Error('limit_exceeded')
      chunks.push(decoder.decode(value, { stream: true }))
    }
    chunks.push(decoder.decode())
    return chunks.join('')
  } catch (error) {
    await reader.cancel().catch(() => {})
    throw error
  } finally { reader.releaseLock() }
}
