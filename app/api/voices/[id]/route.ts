import { deleteVoice, VoiceApiError } from "@/lib/gemini-voices"

export const runtime = "nodejs"

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await deleteVoice((await params).id)
    return Response.json({ ok: true })
  } catch (e) {
    const status = e instanceof VoiceApiError ? e.status : 500
    return Response.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status })
  }
}
