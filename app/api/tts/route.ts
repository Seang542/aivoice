import { synthesize, TtsError } from "@/lib/gemini-tts"
import type { TtsRequest } from "@/lib/voices"

export const runtime = "nodejs"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsRequest
    const wav = await synthesize(body)
    return new Response(wav as BodyInit, { headers: { "Content-Type": "audio/wav" } })
  } catch (e) {
    const status = e instanceof TtsError ? e.status : 500
    const message = e instanceof Error ? e.message : "Something went wrong."
    return Response.json({ error: message }, { status })
  }
}
