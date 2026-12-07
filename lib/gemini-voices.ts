import "server-only"

import type { CustomVoice } from "@/lib/voices"

/** Gemini Voice Replication (/v1beta/voices). Needs a paid-tier project; free tier is refused by Google. */

const API = "https://generativelanguage.googleapis.com/v1beta/voices"
const CREATE_MODEL = "gemini-3.8-flash-tts"

export class VoiceApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

function apiKey() {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new VoiceApiError("GEMINI_API_KEY is not set. Add it to .env and restart.", 500)
  return key
}

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey(), ...init.headers },
  })
  const json = res.status === 204 ? {} : await res.json().catch(() => ({}))
  if (!res.ok) throw new VoiceApiError(json.error?.message ?? `Gemini API error ${res.status}`, res.status)
  return json
}

type ApiVoice = { id?: string; name?: string; display_name?: string; displayName?: string; model?: string }

const toCustomVoice = (v: ApiVoice): CustomVoice | null => {
  const id = v.id ?? v.name?.replace(/^voices\//, "")
  if (!id) return null
  return { id, name: v.display_name ?? v.displayName ?? id, model: v.model }
}

export async function listVoices(): Promise<CustomVoice[]> {
  const out: CustomVoice[] = []
  let token = ""
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ type: "replicated", page_size: "200" })
    if (token) q.set("page_token", token)
    const json = await call(`?${q}`)
    for (const v of (json.voices ?? []) as ApiVoice[]) {
      const cv = toCustomVoice(v)
      if (cv) out.push(cv)
    }
    token = json.next_page_token ?? json.nextPageToken ?? ""
    if (!token) break
  }
  return out
}

export async function createVoice(input: {
  name: string
  source: { mimeType: string; data: string }
  consent: { mimeType: string; data: string }
}): Promise<CustomVoice> {
  const json = await call("", {
    method: "POST",
    body: JSON.stringify({
      store: true,
      voice: {
        model: CREATE_MODEL,
        type: "replicated",
        display_name: input.name,
        replicated: {
          source_audio: { mime_type: input.source.mimeType, data: input.source.data },
          consent_audio: { mime_type: input.consent.mimeType, data: input.consent.data },
        },
      },
    }),
  })
  // The docs don't pin down whether the Voice is returned bare or wrapped in { voice }.
  const voice = toCustomVoice((json.voice ?? json) as ApiVoice)
  if (!voice) throw new VoiceApiError("Google did not return a voice id.", 502)
  return voice
}

export async function deleteVoice(id: string) {
  if (!/^voice_[A-Za-z0-9_-]+$/.test(id)) throw new VoiceApiError("Invalid voice id.")
  await call(`/${id}`, { method: "DELETE" })
}
