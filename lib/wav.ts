/** Minimal WAV helpers for joining the PCM parts returned by Gemini TTS (16-bit mono, 24 kHz). */

type Pcm = { data: Uint8Array; sampleRate: number; channels: number; bits: number }

function readWav(buf: ArrayBuffer): Pcm {
  const v = new DataView(buf)
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a WAV file")
  let sampleRate = 24000
  let channels = 1
  let bits = 16
  let o = 12
  while (o + 8 <= v.byteLength) {
    const id = tag(o)
    const size = v.getUint32(o + 4, true)
    if (id === "fmt ") {
      channels = v.getUint16(o + 10, true)
      sampleRate = v.getUint32(o + 12, true)
      bits = v.getUint16(o + 22, true)
    } else if (id === "data") {
      // Some streams write 0 or 0xFFFFFFFF as the data size; fall back to "rest of file".
      const end = size && o + 8 + size <= v.byteLength ? o + 8 + size : v.byteLength
      return { data: new Uint8Array(buf, o + 8, end - o - 8), sampleRate, channels, bits }
    }
    o += 8 + size + (size % 2)
  }
  throw new Error("WAV has no data chunk")
}

function writeWav(chunks: Uint8Array[], sampleRate: number, channels: number, bits: number): Blob {
  const dataLen = chunks.reduce((n, c) => n + c.length, 0)
  const h = new DataView(new ArrayBuffer(44))
  const str = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)))
  str(0, "RIFF"); h.setUint32(4, 36 + dataLen, true); str(8, "WAVE")
  str(12, "fmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true)
  h.setUint16(22, channels, true); h.setUint32(24, sampleRate, true)
  h.setUint32(28, (sampleRate * channels * bits) / 8, true)
  h.setUint16(32, (channels * bits) / 8, true); h.setUint16(34, bits, true)
  str(36, "data"); h.setUint32(40, dataLen, true)
  return new Blob([h.buffer, ...chunks.map((c) => c.slice().buffer)], { type: "audio/wav" })
}

/** Join WAV blobs into one WAV, with `gapMs` of silence between parts. */
export async function concatWavs(parts: Blob[], gapMs = 300): Promise<Blob> {
  if (parts.length === 1) return parts[0]
  const pcms = await Promise.all(parts.map(async (p) => readWav(await p.arrayBuffer())))
  const { sampleRate, channels, bits } = pcms[0]
  if (pcms.some((p) => p.sampleRate !== sampleRate || p.channels !== channels || p.bits !== bits)) {
    throw new Error("Audio parts have different formats")
  }
  const frame = (channels * bits) / 8
  const gap = new Uint8Array(Math.round((sampleRate * gapMs) / 1000) * frame)
  const chunks = pcms.flatMap((p, i) => (i ? [gap, p.data] : [p.data]))
  return writeWav(chunks, sampleRate, channels, bits)
}
