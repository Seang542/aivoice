import { createVoice, listVoices, VoiceApiError } from "@/lib/gemini-voices"

export const runtime = "nodejs"

const MAX_BYTES = 10 * 1024 * 1024
const AUDIO_TYPES = ["audio/wav", "audio/x-wav", "audio/wave", "audio/mpeg"]

function fail(e: unknown) {
  const status = e instanceof VoiceApiError ? e.status : 500
  return Response.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status })
}

export async function GET() {
  try {
    return Response.json({ voices: await listVoices() })
  } catch (e) {
    return fail(e)
  }
}

async function toInline(file: FormDataEntryValue | null, what: string) {
  if (!(file instanceof File) || file.size === 0) throw new VoiceApiError(`Missing ${what} recording.`)
  if (file.size > MAX_BYTES) throw new VoiceApiError(`The ${what} recording is too large (max 10 MB).`)
  const mimeType = file.type === "audio/x-wav" || file.type === "audio/wave" ? "audio/wav" : file.type
  if (!AUDIO_TYPES.includes(file.type)) throw new VoiceApiError(`The ${what} recording must be WAV or MP3.`)
  return { mimeType, data: Buffer.from(await file.arrayBuffer()).toString("base64") }
}

export async function POST(request: Request) {
  try {
    const form = await request.formData()
    const name = String(form.get("name") ?? "").trim()
    if (!name) throw new VoiceApiError("Give your voice a name.")
    if (form.get("confirm") !== "yes") throw new VoiceApiError("Please confirm this is your own voice.")
    const voice = await createVoice({
      name: name.slice(0, 80),
      source: await toInline(form.get("source"), "voice sample"),
      consent: await toInline(form.get("consent"), "consent"),
    })
    return Response.json({ voice })
  } catch (e) {
    return fail(e)
  }
}
