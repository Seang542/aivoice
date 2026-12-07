"use client"

import { useState } from "react"
import { DownloadIcon, Loader2Icon, PlusIcon, Volume2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { MODELS, VOICES, type ModelId, type TtsRequest } from "@/lib/voices"

type Clip = { id: string; url: string; label: string; name: string }
type Line = { id: string; speaker: 0 | 1; text: string; style: string }

let nextId = 0
const uid = () => String(++nextId)

function Picker({
  value, onChange, items, className,
}: {
  value: string
  onChange: (v: string) => void
  items: readonly { value: string; label: string }[]
  className?: string
}) {
  return (
    <Select items={items} value={value} onValueChange={(v) => v && onChange(v as string)}>
      <SelectTrigger className={className ?? "w-full"}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function VoiceStudio() {
  const [mode, setMode] = useState<"single" | "multi">("single")
  const [model, setModel] = useState<ModelId>("gemini-3.8-flash-tts")

  const [text, setText] = useState("ສະບາຍດີ! ຍິນດີຕ້ອນຮັບສູ່ການສ້າງສຽງດ້ວຍ AI.")
  const [voice, setVoice] = useState("Kore")
  const [style, setStyle] = useState("")

  const [names, setNames] = useState<[string, string]>(["Noy", "Ken"])
  const [voices, setVoices] = useState<[string, string]>(["Leda", "Puck"])
  const [lines, setLines] = useState<Line[]>([
    { id: uid(), speaker: 0, text: "ສະບາຍດີ Ken, ມື້ນີ້ເປັນແນວໃດແດ່?", style: "cheerful" },
    { id: uid(), speaker: 1, text: "ສະບາຍດີ Noy! ກໍດີຢູ່ <laugh> ເຈົ້າເດ?", style: "" },
  ])

  const [loading, setLoading] = useState(false)
  const [clips, setClips] = useState<Clip[]>([])

  const speakerItems = names.map((n, i) => ({ value: String(i), label: n || (i ? "B" : "A") }))
  const updateLine = (id: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)))

  function buildRequest(): TtsRequest {
    if (mode === "single") {
      if (!text.trim()) throw new Error("Please enter some text.")
      return { model, mode, text: text.trim(), voice, style: style.trim() }
    }
    const n = names.map((x, i) => x.trim() || (i ? "B" : "A"))
    if (n[0] === n[1]) throw new Error("Speaker names must be different.")
    const turns = lines
      .filter((l) => l.text.trim())
      .map((l) => ({ speaker: n[l.speaker], text: l.text.trim(), style: l.style.trim() }))
    if (!turns.length) throw new Error("Add at least one line.")
    return { model, mode, turns, speakers: n.map((name, i) => ({ name, voice: voices[i] })) }
  }

  async function generate() {
    let req: TtsRequest
    try {
      req = buildRequest()
    } catch (e) {
      toast.error((e as Error).message)
      return
    }
    setLoading(true)
    const t0 = performance.now()
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`)
      const url = URL.createObjectURL(await res.blob())
      const label = req.mode === "single" ? `${req.voice}: ${req.text}` : req.turns.map((t) => t.text).join(" / ")
      const name = `voice-${new Date().toISOString().replace(/[:.]/g, "-")}.wav`
      setClips((c) => [{ id: uid(), url, label, name }, ...c])
      new Audio(url).play().catch(() => {})
      toast.success(`Done in ${((performance.now() - t0) / 1000).toFixed(1)}s`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI Voice</h1>
        <p className="text-sm text-muted-foreground">
          Text-to-speech with Gemini 3.8 Flash TTS. Lao (ລາວ), English, Thai and 130+ languages.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label>Model</Label>
            <Picker value={model} onChange={(v) => setModel(v as ModelId)} items={MODELS} />
          </div>

          <Tabs value={mode} onValueChange={(v) => setMode(v as "single" | "multi")}>
            <TabsList>
              <TabsTrigger value="single">Single speaker</TabsTrigger>
              <TabsTrigger value="multi">Dialogue (2 speakers)</TabsTrigger>
            </TabsList>

            <TabsContent value="single" className="flex flex-col gap-4 pt-3">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label>Voice</Label>
                  <Picker value={voice} onChange={setVoice} items={VOICES} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="style">Style (optional)</Label>
                  <Input id="style" value={style} onChange={(e) => setStyle(e.target.value)}
                    placeholder="e.g. warm and friendly, speaking slowly" />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="text">Text</Label>
                <Textarea id="text" value={text} onChange={(e) => setText(e.target.value)}
                  className="min-h-36 text-base leading-relaxed" />
                <p className="text-xs text-muted-foreground">
                  Tips: inline tags like &lt;laugh&gt;, &lt;sigh&gt;, &lt;short pause&gt;, &lt;long pause&gt; (keep
                  tags in English). CAPITALIZE words for emphasis.
                </p>
              </div>
            </TabsContent>

            <TabsContent value="multi" className="flex flex-col gap-4 pt-3">
              <div className="grid gap-4 sm:grid-cols-2">
                {([0, 1] as const).map((i) => (
                  <div key={i} className="flex flex-col gap-2">
                    <Label>Speaker {i ? "B" : "A"}</Label>
                    <div className="flex gap-2">
                      <Input className="w-28" value={names[i]}
                        onChange={(e) => setNames((n) => (i ? [n[0], e.target.value] : [e.target.value, n[1]]))} />
                      <Picker value={voices[i]} items={VOICES} className="min-w-0 flex-1"
                        onChange={(v) => setVoices((vs) => (i ? [vs[0], v] : [v, vs[1]]))} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <Label>Lines</Label>
                {lines.map((l) => (
                  <div key={l.id} className="grid grid-cols-[7rem_1fr_9rem_2rem] gap-2">
                    <Picker value={String(l.speaker)} items={speakerItems}
                      onChange={(v) => updateLine(l.id, { speaker: Number(v) as 0 | 1 })} />
                    <Input value={l.text} placeholder="What they say"
                      onChange={(e) => updateLine(l.id, { text: e.target.value })} />
                    <Input value={l.style} placeholder="Style (optional)"
                      onChange={(e) => updateLine(l.id, { style: e.target.value })} />
                    <Button variant="ghost" size="icon" aria-label="Remove line"
                      onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}>
                      <XIcon />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="w-fit"
                  onClick={() => setLines((ls) => [...ls, { id: uid(), speaker: (ls.length % 2) as 0 | 1, text: "", style: "" }])}>
                  <PlusIcon /> Add line
                </Button>
              </div>
            </TabsContent>
          </Tabs>

          <Button size="lg" className="w-fit" onClick={generate} disabled={loading}>
            {loading ? <Loader2Icon className="animate-spin" /> : <Volume2Icon />}
            {loading ? "Generating…" : "Generate voice"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Generated audio</CardTitle>
          <CardDescription>Clips stay until you reload the page.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {clips.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet.</p>}
          {clips.map((c) => (
            <div key={c.id} className="flex flex-col gap-1.5 rounded-lg border p-3">
              <p className="truncate text-sm text-muted-foreground" title={c.label}>{c.label}</p>
              <div className="flex items-center gap-2">
                <audio controls src={c.url} className="h-9 flex-1" />
                <Button variant="outline" size="sm" nativeButton={false}
                  render={<a href={c.url} download={c.name} />}>
                  <DownloadIcon /> Download
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
