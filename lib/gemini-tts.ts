import "server-only"

import { isCustomVoice, MODELS, VOICES, type TtsRequest } from "@/lib/voices"

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
const MAX_CHARS = 5000
const voiceNames = new Set(VOICES.map((v) => v.value))

export class TtsError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

/** Prebuilt voices go by name; custom (replicated) voices by their voice_... id. */
const voiceConfig = (voice: string) =>
  isCustomVoice(voice) ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } }

function buildBody(req: TtsRequest) {
  if (req.mode === "multi") {
    if (req.speakers.length !== 2) throw new TtsError("Dialogue needs exactly 2 speakers.")
    const names = req.speakers.map((s) => s.name)
    const turns = req.turns.filter((t) => t.text.trim())
    if (!turns.length) throw new TtsError("Add at least one line.")
    if (turns.some((t) => !names.includes(t.speaker))) throw new TtsError("Unknown speaker in a line.")
    return {
      contents: [{
        role: "user",
        parts: turns.map((t) => ({
          text: t.text,
          speech_metadata: { speaker: t.speaker, ...(t.style ? { style: t.style } : {}) },
        })),
      }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: req.speakers.map((s) => ({
              speaker: s.name,
              voiceConfig: voiceConfig(s.voice),
            })),
          },
        },
      },
    }
  }
  if (!req.text?.trim()) throw new TtsError("Please enter some text.")
  return {
    contents: [{
      role: "user",
      parts: [{ text: req.text, ...(req.style ? { speech_metadata: { style: req.style } } : {}) }],
    }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: voiceConfig(req.voice) },
    },
  }
}

function validate(req: TtsRequest) {
  if (!MODELS.some((m) => m.value === req.model)) throw new TtsError("Unknown model.")
  const voices = req.mode === "multi" ? req.speakers.map((s) => s.voice) : [req.voice]
  if (voices.some((v) => !voiceNames.has(v) && !isCustomVoice(v))) throw new TtsError("Unknown voice.")
  // Gemini only accepts prebuilt voices in a 2-speaker request; the client sends custom-voice dialogue line by line.
  if (req.mode === "multi" && voices.some(isCustomVoice))
    throw new TtsError("Custom voices can't be used in a 2-speaker request. Send each line separately.")
  const chars = req.mode === "multi" ? req.turns.reduce((n, t) => n + t.text.length, 0) : req.text.length
  if (chars > MAX_CHARS) throw new TtsError(`Text is too long (max ${MAX_CHARS} characters).`)
}

/** Calls Gemini TTS and returns a WAV file. */
export async function synthesize(req: TtsRequest): Promise<Uint8Array> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new TtsError("GEMINI_API_KEY is not set. Add it to .env.local and restart.", 500)
  validate(req)

  const res = await fetch(`${API_BASE}/${req.model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(buildBody(req)),
  })
  const json = await res.json()
  if (!res.ok) throw new TtsError(json.error?.message ?? `Gemini API error ${res.status}`, res.status)

  const part = json.candidates?.[0]?.content?.parts?.find(
    (p: { inlineData?: { data: string } }) => p.inlineData
  )
  if (!part) throw new TtsError("No audio returned (the text may have been blocked).", 502)

  const audio = Buffer.from(part.inlineData.data, "base64")
  // 3.8 models return WAV; older models return raw 24 kHz PCM — wrap it if needed.
  return audio.subarray(0, 4).toString() === "RIFF" ? audio : pcmToWav(audio, 24000)
}

function pcmToWav(pcm: Buffer, sampleRate: number, channels = 1, bits = 16) {
  const h = Buffer.alloc(44)
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8)
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20)
  h.writeUInt16LE(channels, 22); h.writeUInt32LE(sampleRate, 24)
  h.writeUInt32LE((sampleRate * channels * bits) / 8, 28)
  h.writeUInt16LE((channels * bits) / 8, 32); h.writeUInt16LE(bits, 34)
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}
