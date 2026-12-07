export const MODELS = [
  { value: "gemini-3.8-flash-tts", label: "Gemini 3.8 Flash TTS — best quality" },
  { value: "gemini-3.8-flash-lite-tts", label: "Gemini 3.8 Flash-Lite TTS — cheaper, faster" },
] as const

export type ModelId = (typeof MODELS)[number]["value"]

export const VOICES = [
  ["Zephyr", "Bright"], ["Puck", "Upbeat"], ["Charon", "Informative"], ["Kore", "Firm"],
  ["Fenrir", "Excitable"], ["Leda", "Youthful"], ["Orus", "Firm"], ["Aoede", "Breezy"],
  ["Callirrhoe", "Easy-going"], ["Autonoe", "Bright"], ["Enceladus", "Breathy"], ["Iapetus", "Clear"],
  ["Umbriel", "Easy-going"], ["Algieba", "Smooth"], ["Despina", "Smooth"], ["Erinome", "Clear"],
  ["Algenib", "Gravelly"], ["Rasalgethi", "Informative"], ["Laomedeia", "Upbeat"], ["Achernar", "Soft"],
  ["Alnilam", "Firm"], ["Schedar", "Even"], ["Gacrux", "Mature"], ["Pulcherrima", "Forward"],
  ["Achird", "Friendly"], ["Zubenelgenubi", "Casual"], ["Vindemiatrix", "Gentle"], ["Sadachbia", "Lively"],
  ["Sadaltager", "Knowledgeable"], ["Sulafat", "Warm"],
].map(([value, tone]) => ({ value, tone, label: `${value} — ${tone}` }))

/** Custom (replicated) voices have ids like "voice_abc123". */
export const isCustomVoice = (v: string) => /^voice_[A-Za-z0-9_-]+$/.test(v)

/** A voice cloned with Gemini Voice Replication, as returned by /api/voices. */
export type CustomVoice = { id: string; name: string; model?: string }

export type Turn = { speaker: string; text: string; style?: string }
export type Speaker = { name: string; voice: string }

export type TtsRequest =
  | { model: ModelId; mode: "single"; text: string; voice: string; style?: string }
  | { model: ModelId; mode: "multi"; speakers: Speaker[]; turns: Turn[] }
