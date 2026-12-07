"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  CheckCircle2Icon,
  Loader2Icon,
  MicVocalIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
  Volume2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { AudioRecorder } from "@/components/audio-recorder"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PreparedAudio } from "@/lib/audio"
import { cn } from "@/lib/utils"
import type { CustomVoice } from "@/lib/voices"

const SAMPLE_SCRIPTS = {
  lo: "ສະບາຍດີ, ມື້ນີ້ຂ້ອຍກຳລັງບັນທຶກສຽງຂອງຂ້ອຍ ເພື່ອສ້າງສຽງ AI. ຂ້ອຍມັກອ່ານປຶ້ມ, ຟັງເພງ ແລະ ໄປທ່ຽວກັບໝູ່ເພື່ອນ. ອາກາດມື້ນີ້ດີຫຼາຍ, ທ້ອງຟ້າແຈ່ມໃສ ແລະ ລົມພັດເຢັນໆ. ຂອບໃຈທີ່ຟັງ ແລະ ຂໍໃຫ້ມີມື້ທີ່ດີ.",
  en: "Hello! Today I'm recording my voice to create an AI voice. I enjoy reading books, listening to music, and traveling with friends. The weather is lovely today, the sky is clear and there's a cool breeze. Thank you for listening, and have a wonderful day.",
}

/** Google's consent statements (Lao is not offered; Thai or English can be read instead). */
const CONSENT = [
  { value: "th-TH", label: "ไทย", text: "ฉันเป็นเจ้าของเสียงนี้ และฉันยินยอมให้ Google ใช้เสียงนี้เพื่อสร้างแบบจำลองเสียงสังเคราะห์" },
  { value: "en-US", label: "English", text: "I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model." },
  { value: "vi-VN", label: "Tiếng Việt", text: "Tôi là chủ sở hữu giọng nói này và tôi đồng ý cho Google sử dụng giọng nói này để tạo mô hình giọng nói tổng hợp." },
] as const

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
        done && "border-primary bg-primary text-primary-foreground")}>
        {done ? <CheckCircle2Icon className="size-4" /> : n}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pb-2">
        <h3 className="pt-0.5 font-medium">{title}</h3>
        {children}
      </div>
    </div>
  )
}

export function MyVoice() {
  const [name, setName] = useState("")
  const [script, setScript] = useState<keyof typeof SAMPLE_SCRIPTS>("lo")
  const [source, setSource] = useState<PreparedAudio | null>(null)
  const [consentLang, setConsentLang] = useState<(typeof CONSENT)[number]["value"]>("th-TH")
  const [consent, setConsent] = useState<PreparedAudio | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [creating, setCreating] = useState(false)

  const [voices, setVoices] = useState<CustomVoice[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/voices")
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`)
      setVoices(json.voices)
      setListError(null)
    } catch (e) {
      setVoices([])
      setListError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    refresh()
  }, [refresh])

  const sourceOk = !!source && source.seconds >= 10
  const consentOk = !!consent && consent.seconds >= 2
  const ready = name.trim() && sourceOk && consentOk && confirmed

  async function create() {
    if (!ready || !source || !consent) return
    setCreating(true)
    try {
      const form = new FormData()
      form.set("name", name.trim())
      form.set("confirm", "yes")
      form.set("source", new File([source.blob], "source.wav", { type: "audio/wav" }))
      form.set("consent", new File([consent.blob], "consent.wav", { type: "audio/wav" }))
      const res = await fetch("/api/voices", { method: "POST", body: form })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`)
      toast.success(`Voice "${json.voice.name}" created!`)
      setName("")
      setSource(null)
      setConsent(null)
      setConfirmed(false)
      refresh()
    } catch (e) {
      toast.error((e as Error).message, { duration: 10000 })
    } finally {
      setCreating(false)
    }
  }

  async function test(v: CustomVoice) {
    setTesting(v.id)
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3.8-flash-tts",
          mode: "single",
          voice: v.id,
          text: "ສະບາຍດີ, ນີ້ແມ່ນສຽງ AI ຂອງຂ້ອຍ. Hello, this is my AI voice.",
        }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`)
      const url = URL.createObjectURL(await res.blob())
      const a = new Audio(url)
      a.onended = () => URL.revokeObjectURL(url)
      await a.play()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setTesting(null)
    }
  }

  async function remove(v: CustomVoice) {
    setConfirmDelete(null)
    const res = await fetch(`/api/voices/${v.id}`, { method: "DELETE" })
    if (!res.ok) return toast.error((await res.json().catch(() => ({}))).error ?? "Delete failed")
    toast.success(`Deleted "${v.name}"`)
    refresh()
  }

  const consentText = CONSENT.find((c) => c.value === consentLang)!.text

  return (
    <main className="mx-auto grid max-w-6xl gap-6 p-4 py-6 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MicVocalIcon className="size-5" /> Create your voice</CardTitle>
          <CardDescription>
            Clone your own voice with Gemini Voice Replication, then use it in the studio like any other voice.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <b>Needs a paid Google project.</b> Voice cloning isn&apos;t available on the free tier — turn on billing for
              your project in AI Studio first. Only clone <b>your own</b> voice (adults only); Google checks the consent
              recording.
            </div>
          </div>

          <Step n={1} title="Name your voice" done={!!name.trim()}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. My voice" maxLength={80} />
          </Step>

          <Step n={2} title="Record a voice sample (10–30 seconds)" done={sourceOk}>
            <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Read this aloud, naturally, in a quiet room:</span>
                <Tabs value={script} onValueChange={(v) => setScript(v as keyof typeof SAMPLE_SCRIPTS)}>
                  <TabsList className="h-7">
                    <TabsTrigger value="lo" className="text-xs">ລາວ</TabsTrigger>
                    <TabsTrigger value="en" className="text-xs">English</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <p className="text-base leading-relaxed">{SAMPLE_SCRIPTS[script]}</p>
            </div>
            <AudioRecorder value={source} onChange={setSource} minSeconds={10} maxSeconds={30} />
          </Step>

          <Step n={3} title="Record the consent statement" done={consentOk}>
            <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Read this sentence clearly. Google doesn&apos;t offer Lao — Thai or English works.
                </span>
                <Tabs value={consentLang} onValueChange={(v) => setConsentLang(v)}>
                  <TabsList className="h-7">
                    {CONSENT.map((c) => (
                      <TabsTrigger key={c.value} value={c.value} className="text-xs">{c.label}</TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
              <p className="text-base leading-relaxed font-medium">“{consentText}”</p>
            </div>
            <AudioRecorder value={consent} onChange={setConsent} minSeconds={2} maxSeconds={30} />
          </Step>

          <Step n={4} title="Confirm and create" done={false}>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)} />
              <span>
                This is <b>my own voice</b>, I am an adult, and I agree to Google creating a synthetic voice model from
                these recordings.
              </span>
            </label>
            <Button size="lg" className="w-fit" disabled={!ready || creating} onClick={create}>
              {creating ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              {creating ? "Creating voice…" : "Create my voice"}
            </Button>
          </Step>
        </CardContent>
      </Card>

      <aside className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle>My voices</CardTitle>
            <CardDescription>Kept by Google for 1 year after last use.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {voices === null && <Loader2Icon className="size-4 animate-spin text-muted-foreground" />}
            {listError && (
              <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">Couldn&apos;t load voices: {listError}</p>
            )}
            {voices?.length === 0 && !listError && (
              <p className="text-sm text-muted-foreground">No voices yet. Create one on the left.</p>
            )}
            {voices?.map((v) => (
              <div key={v.id} className="flex flex-col gap-2 rounded-lg border bg-background p-3">
                <div className="flex items-center gap-2">
                  <span className="flex-1 truncate font-medium">{v.name}</span>
                  <Badge variant="secondary">Mine</Badge>
                </div>
                <code className="truncate text-xs text-muted-foreground">{v.id}</code>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={testing !== null} onClick={() => test(v)}>
                    {testing === v.id ? <Loader2Icon className="animate-spin" /> : <Volume2Icon />} Test
                  </Button>
                  <Button size="sm" nativeButton={false} render={<Link href={`/?voice=${encodeURIComponent(v.id)}`} />}>
                    Use in studio
                  </Button>
                  {confirmDelete === v.id ? (
                    <Button size="sm" variant="destructive" onClick={() => remove(v)}>Confirm delete</Button>
                  ) : (
                    <Button size="icon-sm" variant="ghost" aria-label="Delete voice" onClick={() => setConfirmDelete(v.id)}>
                      <Trash2Icon />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm"><ShieldCheckIcon className="size-4" /> Tips for a good clone</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              <li>Quiet room, no music or echo. Phone/laptop mic about 20 cm away.</li>
              <li>Speak naturally, the way you want the AI to sound.</li>
              <li>Use your real voice — recordings made by AI are rejected.</li>
              <li>Both recordings must be the same person.</li>
              <li>Your voice can speak Lao, Thai, English and 130+ languages.</li>
            </ul>
          </CardContent>
        </Card>
      </aside>
    </main>
  )
}
