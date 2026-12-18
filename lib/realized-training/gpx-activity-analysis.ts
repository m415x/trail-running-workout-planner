import { isValidPerformedAt } from './capture-contract'

const GPX = 'http://www.topografix.com/GPX/1/1'
const HR = 'http://www.garmin.com/xmlschemas/TrackPointExtension/v1'
const MAX_BYTES = 10 * 1024 * 1024
const MAX_POINTS = 100_000
export const GPX_ALGORITHM_VERSION = 'gpx_activity_v1'

type Sample = number | 'missing' | 'invalid'
type Candidate = { state: 'available'; value: number; coverage: 'complete' | 'partial' } | { state: 'missing' | 'invalid' | 'insufficient' }
type Point = { lat: Sample; lon: Sample; ele: Sample; time: Sample; hr: Sample }
type Element = { name: string; uri: string; local: string; attrs: Map<string, string>; ns: Map<string, string>; text: string; children: Element[] }
type MetricName = 'distanceKm' | 'elevationGainM' | 'durationMin' | 'avgHrBpm' | 'peakHrBpm'
export type GpxAnalysis = { ok: false; reason: 'invalid_gpx' | 'limit_exceeded' } | { ok: true; algorithmVersion: typeof GPX_ALGORITHM_VERSION; metrics: Record<MetricName, Candidate> }

function decode(value: string): string {
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/.test(value)) throw new Error('entity')
  return value.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (_, entity: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
    if (entity in named) return named[entity]
    const n = entity.startsWith('#x') ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    if (!(n === 9 || n === 10 || n === 13 || (n >= 32 && n <= 0xd7ff) || (n >= 0xe000 && n <= 0xfffd) || (n >= 0x10000 && n <= 0x10ffff))) throw new Error('character')
    return String.fromCodePoint(n)
  })
}

// Bounded GPX XML subset; never resolves external resources or expands custom entities.
// Reject unsupported markup rather than attempting HTML-style error recovery.
function parseXml(xml: string): Element {
  const stack: Element[] = []
  let root: Element | undefined
  let pos = 0
  let points = 0
  let elements = 0
  const namePattern = /^[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/
  while (pos < xml.length) {
    if (xml[pos] !== '<') {
      const end = xml.indexOf('<', pos)
      const raw = xml.slice(pos, end === -1 ? xml.length : end)
      if (raw.includes(']]>')) throw new Error('text')
      const value = decode(raw)
      if (stack.length) stack[stack.length - 1].text += value
      else if (value.trim()) throw new Error('outside root')
      pos += raw.length
      continue
    }
    if (xml.startsWith('<!--', pos)) {
      const end = xml.indexOf('-->', pos + 4)
      if (end < 0 || xml.slice(pos + 4, end).includes('--')) throw new Error('comment')
      pos = end + 3
      continue
    }
    if (xml.startsWith('<![CDATA[', pos)) {
      const end = xml.indexOf(']]>', pos + 9)
      if (end < 0 || !stack.length) throw new Error('cdata')
      stack[stack.length - 1].text += xml.slice(pos + 9, end)
      pos = end + 3
      continue
    }
    if (xml.startsWith('<?', pos)) {
      const end = xml.indexOf('?>', pos + 2)
      if (end < 0 || pos !== 0 || !/^<\?xml\s/.test(xml.slice(pos, end))) throw new Error('processing instruction')
      pos = end + 2
      continue
    }
    if (xml.startsWith('<!', pos)) throw new Error('declaration')
    if (xml.startsWith('</', pos)) {
      const end = xml.indexOf('>', pos + 2)
      if (end < 0 || !stack.length || xml.slice(pos + 2, end).trimEnd() !== stack.pop()!.name) throw new Error('closing tag')
      pos = end + 1
      continue
    }
    pos++
    const name = namePattern.exec(xml.slice(pos))?.[0]
    if (!name) throw new Error('name')
    pos += name.length
    const attrs = new Map<string, string>()
    let empty = false
    while (true) {
      const whitespace = /^[\t\r\n ]*/.exec(xml.slice(pos))![0]
      pos += whitespace.length
      if (xml.startsWith('/>', pos)) { empty = true; pos += 2; break }
      if (xml[pos] === '>') { pos++; break }
      if (!whitespace.length) throw new Error('attribute spacing')
      const attr = namePattern.exec(xml.slice(pos))?.[0]
      if (!attr || attrs.has(attr)) throw new Error('attribute')
      pos += attr.length
      const equals = /^[\t\r\n ]*=[\t\r\n ]*/.exec(xml.slice(pos))?.[0]
      if (!equals) throw new Error('equals')
      pos += equals.length
      const quote = xml[pos++]
      if (quote !== '"' && quote !== "'") throw new Error('quote')
      const end = xml.indexOf(quote, pos)
      if (end < 0 || xml.slice(pos, end).includes('<')) throw new Error('attribute value')
      attrs.set(attr, decode(xml.slice(pos, end)))
      pos = end + 1
    }
    const ns = new Map(stack[stack.length - 1]?.ns ?? [['xml', 'http://www.w3.org/XML/1998/namespace']])
    for (const [key, value] of attrs) {
      if (key === 'xmlns') ns.set('', value)
      else if (key.startsWith('xmlns:')) ns.set(key.slice(6), value)
    }
    const split = name.split(':')
    const local = split.at(-1)!
    const uri = ns.get(split.length === 2 ? split[0] : '') ?? ''
    if (split.length === 2 && !uri) throw new Error('namespace')
    for (const key of attrs.keys()) {
      if (key.includes(':') && !ns.has(key.split(':')[0]) && !key.startsWith('xmlns:')) throw new Error('attribute namespace')
    }
    if (++elements > 1_000_000 || stack.length >= 64 || (uri === GPX && local === 'trkpt' && ++points > MAX_POINTS)) throw new RangeError('limit')
    const node: Element = { name, uri, local, attrs, ns, text: '', children: [] }
    if (stack.length) stack[stack.length - 1].children.push(node)
    else { if (root) throw new Error('multiple roots'); root = node }
    if (!empty) stack.push(node)
  }
  if (!root || stack.length) throw new Error('unclosed root')
  return root
}

const children = (node: Element, local: string, uri = GPX) => node.children.filter(child => child.local === local && child.uri === uri)
function numeric(raw: string | undefined, valid: (n: number) => boolean = () => true): Sample {
  if (raw === undefined) return 'missing'
  const text = raw.trim()
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return 'invalid'
  const n = Number(text)
  return Number.isFinite(n) && valid(n) ? n : 'invalid'
}
function field(nodes: Element[], parse: (text: string) => Sample): Sample {
  if (!nodes.length) return 'missing'
  if (nodes.length !== 1 || nodes[0].children.length) return 'invalid'
  return parse(nodes[0].text.trim())
}
function point(node: Element): Point {
  const extensions = children(node, 'extensions').flatMap(ext => children(ext, 'TrackPointExtension', HR))
  return {
    lat: numeric(node.attrs.get('lat'), n => Math.abs(n) <= 90),
    lon: numeric(node.attrs.get('lon'), n => Math.abs(n) <= 180),
    ele: field(children(node, 'ele'), text => numeric(text)),
    time: field(children(node, 'time'), text => isValidPerformedAt(text) ? Date.parse(text) : 'invalid'),
    hr: field(extensions.flatMap(ext => children(ext, 'hr', HR)), text => numeric(text, n => Number.isInteger(n) && n >= 1 && n <= 250)),
  }
}
function equal(a: Point, b: Point) {
  return a.lat === b.lat && a.lon === b.lon && a.ele === b.ele && a.time === b.time && a.hr === b.hr
}
function quality(values: Sample[]): Candidate['state'] {
  if (values.includes('invalid')) return 'invalid'
  if (!values.length || values.every(v => v === 'missing')) return 'missing'
  if (values.includes('missing')) return 'insufficient'
  return 'available'
}
function available(value: number, coverage: 'complete' | 'partial' = 'complete'): Candidate {
  return Number.isFinite(value) ? { state: 'available', value, coverage } : { state: 'invalid' }
}
function haversine(a: Point, b: Point) {
  const rad = Math.PI / 180
  const x = Math.sin(((b.lat as number) - (a.lat as number)) * rad / 2) ** 2 +
    Math.cos((a.lat as number) * rad) * Math.cos((b.lat as number) * rad) *
    Math.sin(((b.lon as number) - (a.lon as number)) * rad / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, x))))
}

export function analyzeRealizedGpx(xml: string): GpxAnalysis {
  if (Buffer.byteLength(xml, 'utf8') > MAX_BYTES) return { ok: false, reason: 'limit_exceeded' }
  try {
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(xml)) throw new Error('character')
    const root = parseXml(xml.replace(/^\uFEFF/, ''))
    if (root.uri !== GPX || root.local !== 'gpx' || root.attrs.get('version') !== '1.1') throw new Error('format')
    const tracks = children(root, 'trk')
    if (tracks.length !== 1) throw new Error('track count')
    const segments = children(tracks[0], 'trkseg').map(seg => children(seg, 'trkpt').map(point).filter((p, i, list) => i === 0 || !equal(p, list[i - 1])))
    if (!segments.length || segments.some(seg => !seg.length)) throw new Error('segment')
    const points = segments.flat()
    const edges = segments.flatMap(seg => seg.slice(1).map((b, i) => [seg[i], b] as const))
    const coords = quality(points.flatMap(p => [p.lat, p.lon]))
    const elevation = quality(points.map(p => p.ele))
    let time = quality(points.map(p => p.time))
    const heart = quality(points.map(p => p.hr))
    if (time === 'available') {
      if (edges.some(([a,b]) => (b.time as number) <= (a.time as number)) ||
        segments.slice(1).some((seg, i) => (seg[0].time as number) < (segments[i].at(-1)!.time as number))) time = 'invalid'
    }
    const seconds = time === 'available' ? edges.reduce((n,[a,b]) => n + ((b.time as number) - (a.time as number)) / 1000, 0) : 0
    const distanceKm: Candidate = coords !== 'available' ? { state: coords } : !edges.length ? { state: 'insufficient' } : available(edges.reduce((n,[a,b]) => n + haversine(a,b), 0))
    const elevationGainM: Candidate = elevation !== 'available' ? { state: elevation } : !edges.length ? { state: 'insufficient' } : available(Math.round(edges.reduce((n,[a,b]) => n + Math.max(0, (b.ele as number) - (a.ele as number)), 0)))
    const durationMin: Candidate = time !== 'available' ? { state: time } : !edges.length ? { state: 'insufficient' } : available(seconds / 60)
    const validHr = points.map(p => p.hr).filter((v): v is number => typeof v === 'number')
    const peakHrBpm: Candidate = heart === 'invalid' || !validHr.length ? { state: heart === 'invalid' ? 'invalid' : 'missing' } : available(validHr.reduce((a,b) => Math.max(a,b)), heart === 'available' ? 'complete' : 'partial')
    let avgHrBpm: Candidate
    if (heart === 'invalid' || time === 'invalid') avgHrBpm = { state: 'invalid' }
    else if (heart === 'missing') avgHrBpm = { state: 'missing' }
    else if (heart !== 'available' || time !== 'available' || seconds <= 0) avgHrBpm = { state: 'insufficient' }
    else avgHrBpm = available(Math.round(edges.reduce((n,[a,b]) => n + ((a.hr as number) + (b.hr as number)) / 2 * ((b.time as number) - (a.time as number)) / 1000, 0) / seconds))
    return { ok: true, algorithmVersion: GPX_ALGORITHM_VERSION, metrics: { distanceKm, elevationGainM, durationMin, avgHrBpm, peakHrBpm } }
  } catch (error) {
    return { ok: false, reason: error instanceof RangeError ? 'limit_exceeded' : 'invalid_gpx' }
  }
}
