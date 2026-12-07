/** Browser-side audio helpers: convert any recording/upload to 24 kHz mono 16-bit WAV (Gemini's recommended format). */

export type PreparedAudio = { blob: Blob; url: string; seconds: number; trimmed: boolean }

const TARGET_RATE = 24000

export async function toWav24k(input: Blob, maxSeconds?: number): Promise<PreparedAudio> {
  const ctx = new AudioContext()
  let decoded: AudioBuffer
  try {
    decoded = await ctx.decodeAudioData(await input.arrayBuffer())
  } catch {
    throw new Error("Couldn't read this audio file. Try WAV, MP3 or M4A.")
  } finally {
    ctx.close()
  }
  const fullSeconds = decoded.duration
  const seconds = maxSeconds ? Math.min(fullSeconds, maxSeconds) : fullSeconds
  const frames = Math.ceil(seconds * TARGET_RATE)

  // Resample + downmix to mono in one offline render.
  const offline = new OfflineAudioContext(1, frames, TARGET_RATE)
  const src = offline.createBufferSource()
  src.buffer = decoded
  src.connect(offline.destination)
  src.start(0)
  const rendered = await offline.startRendering()

  const samples = rendered.getChannelData(0)
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const str = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)))
  str(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE")
  str(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, TARGET_RATE, true); view.setUint32(28, TARGET_RATE * 2, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  str(36, "data"); view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  const blob = new Blob([view.buffer], { type: "audio/wav" })
  return { blob, url: URL.createObjectURL(blob), seconds, trimmed: fullSeconds > seconds + 0.05 }
}
