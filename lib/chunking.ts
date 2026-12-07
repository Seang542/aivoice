import { isCustomVoice, type TtsRequest, type Turn } from "@/lib/voices"

/**
 * Long scripts are generated in parts: shorter requests keep the voice consistent, stay far
 * below the model's ~10-minute output cap, and a failed part can be retried on its own.
 */
// Bigger parts = fewer requests (free tier: ~10/day); still far under the ~10-minute output cap.
export const CHUNK_CHARS = 2000
export const CHUNK_LINES = 20
/** Total script limit across all parts. */
export const MAX_TOTAL_CHARS = 50000

/** Split text into pieces of at most `max` chars, preferring paragraph, then sentence, then word breaks. */
export function splitText(text: string, max = CHUNK_CHARS): string[] {
  const pieces: string[] = []
  for (const para of text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    if (para.length <= max) {
      pieces.push(para)
      continue
    }
    // Sentence ends: . ! ? … and line breaks (Lao often has no full stop, so a space is the last resort).
    for (const sentence of para.split(/(?<=[.!?…។。！？\n])\s+/)) {
      if (sentence.length <= max) pieces.push(sentence)
      else pieces.push(...splitByWords(sentence, max))
    }
  }
  return pack(pieces, max, (a, b) => `${a} ${b}`)
}

function splitByWords(s: string, max: number): string[] {
  const out: string[] = []
  let cur = ""
  for (const w of s.split(/\s+/)) {
    if (w.length > max) {
      if (cur) out.push(cur)
      for (let i = 0; i < w.length; i += max) out.push(w.slice(i, i + max))
      cur = ""
    } else if (cur && cur.length + 1 + w.length > max) {
      out.push(cur)
      cur = w
    } else cur = cur ? `${cur} ${w}` : w
  }
  if (cur) out.push(cur)
  return out
}

/** Greedily join consecutive pieces while they fit. */
function pack(pieces: string[], max: number, join: (a: string, b: string) => string): string[] {
  const out: string[] = []
  for (const p of pieces) {
    const last = out[out.length - 1]
    if (last !== undefined && last.length + 1 + p.length <= max) out[out.length - 1] = join(last, p)
    else out.push(p)
  }
  return out
}

/** Split dialogue turns into groups of at most CHUNK_LINES lines / CHUNK_CHARS chars. Long lines are split too. */
export function splitTurns(turns: Turn[], maxChars = CHUNK_CHARS, maxLines = CHUNK_LINES): Turn[][] {
  const lines = turns.flatMap((t) => splitText(t.text, maxChars).map((text) => ({ ...t, text })))
  const groups: Turn[][] = []
  let cur: Turn[] = []
  let chars = 0
  for (const l of lines) {
    if (cur.length && (cur.length >= maxLines || chars + l.text.length > maxChars)) {
      groups.push(cur)
      cur = []
      chars = 0
    }
    cur.push(l)
    chars += l.text.length
  }
  if (cur.length) groups.push(cur)
  return groups
}

/** Turn one (possibly long) request into the list of requests to send. */
export function splitRequest(req: TtsRequest): TtsRequest[] {
  if (req.mode === "single") return splitText(req.text).map((text) => ({ ...req, text }))
  // Gemini can't mix custom voices into one 2-speaker request, so each line becomes its own request.
  if (req.speakers.some((s) => isCustomVoice(s.voice))) {
    const voiceOf = Object.fromEntries(req.speakers.map((s) => [s.name, s.voice]))
    return req.turns.flatMap((t) =>
      splitText(t.text).map((text): TtsRequest => ({
        model: req.model, mode: "single", text, voice: voiceOf[t.speaker], style: t.style,
      }))
    )
  }
  return splitTurns(req.turns).map((turns) => ({ ...req, turns }))
}
