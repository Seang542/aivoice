"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AudioLinesIcon,
  DownloadIcon,
  Loader2Icon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  Trash2Icon,
  Volume2Icon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { AudioPlayer } from "@/components/audio-player"
import { StylePicker } from "@/components/style-picker"
import { InfiniteCombobox } from "@/components/widgets/infinite-combobox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { CHUNK_CHARS, MAX_TOTAL_CHARS, splitRequest, splitText, splitTurns } from "@/lib/chunking"
import { clearClips, deleteClip, loadClips, saveClip, type StoredClip } from "@/lib/clip-store"
import { EMPTY_STYLE, styleFromString, styleToString, TAGS, type StyleValue } from "@/lib/styles"
import { cn } from "@/lib/utils"
import { concatWavs } from "@/lib/wav"
import { MY_VOICE_ENABLED } from "@/lib/features"
import {
  addUsage, classifyError, FREE_RPD, getUsage, markExhausted, onUsageChange, resetTimeLabel, type Usage,
} from "@/lib/quota"
import { isCustomVoice, VOICES, type CustomVoice, type ModelId, type TtsRequest } from "@/lib/voices"

const MAX_CHARS = MAX_TOTAL_CHARS
const SPEAKER_COLORS = ["bg-sky-500", "bg-amber-500"] as const

const MODEL_CARDS: { value: ModelId; title: string; desc: string }[] = [
  { value: "gemini-3.8-flash-tts", title: "Flash", desc: "Best quality, most expressive" },
  { value: "gemini-3.8-flash-lite-tts", title: "Flash-Lite", desc: "Cheaper and faster" },
]

type Clip = StoredClip & { url: string }
type Line = { id: string; speaker: 0 | 1; text: string; style: StyleValue }

const uid = () => crypto.randomUUID()

const voiceItem = (item: Record<string, unknown>) => (
  <span className="flex min-w-0 items-baseline gap-2">
    <span className="truncate font-medium">{String(item.name)}</span>
    <span className="truncate text-xs text-muted-foreground">{String(item.tone)}</span>
  </span>
)

const PREBUILT_ITEMS = VOICES.map((v) => ({ ...v, name: v.value, group: "Gemini voices" }))

function VoiceSelect({ value, onChange, custom, className }: {
  value: string
  onChange: (v: string) => void
  custom: CustomVoice[]
  className?: string
}) {
  const items = [
    ...custom.map((c) => ({ value: c.id, name: c.name, tone: "My voice", label: `${c.name} — My voice`, group: "My voices" })),
    ...PREBUILT_ITEMS,
  ]
  return (
    <InfiniteCombobox
      items={items}
      valueKey="value"
      labelKey="label"
      groupKey={custom.length ? "group" : undefined}
      value={value}
      onChange={(v) => v && onChange(v)}
      renderItem={voiceItem}
      renderSelected={voiceItem}
      searchPlaceholder="Search voice or tone..."
      initialSelectedLabel={isCustomVoice(value) ? "My voice" : undefined}
      className={className}
      aria-label="Voice"
    />
  )
}

export function VoiceStudio() {
  const [mode, setMode] = useState<"single" | "multi">("single")
  const [model, setModel] = useState<ModelId>("gemini-3.8-flash-tts")

  const [text, setText] = useState("ສະບາຍດີ! ຍິນດີຕ້ອນຮັບສູ່ການສ້າງສຽງດ້ວຍ AI.")
  const [voice, setVoice] = useState("Kore")
  const [style, setStyle] = useState<StyleValue>(EMPTY_STYLE)

  const [names, setNames] = useState<[string, string]>(["Noy", "Ken"])
  const [voices, setVoices] = useState<[string, string]>(["Leda", "Puck"])
  const [lines, setLines] = useState<Line[]>(() => [
    { id: uid(), speaker: 0, text: "ສະບາຍດີ Ken, ມື້ນີ້ເປັນແນວໃດແດ່?", style: { presets: ["cheerful"], custom: "" } },
    { id: uid(), speaker: 1, text: "ສະບາຍດີ Noy! ກໍດີຢູ່ <laugh> ເຈົ້າເດ?", style: EMPTY_STYLE },
  ])

  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; note?: string } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [clips, setClips] = useState<Clip[]>([])
  const [customVoices, setCustomVoices] = useState<CustomVoice[]>([])

  // Load cloned voices (fails quietly on free-tier projects) and honour /?voice=voice_... from My Voice.
  useEffect(() => {
    if (MY_VOICE_ENABLED)
      fetch("/api/voices")
        .then((r) => (r.ok ? r.json() : { voices: [] }))
        .then((j) => setCustomVoices(j.voices ?? []))
        .catch(() => {})
    const v = new URLSearchParams(window.location.search).get("voice")
    if (v && isCustomVoice(v)) {
      setVoice(v)
      setMode("single")
    }
  }, [])
  const [newestId, setNewestId] = useState<string | null>(null)

  // Free-tier requests used today (counted in this browser).
  const [usage, setUsage] = useState<Usage>({})
  useEffect(() => {
    const sync = () => setUsage(getUsage())
    sync()
    return onUsageChange(sync)
  }, [])
  const remaining = (m: ModelId) => Math.max(0, FREE_RPD - (usage[m] ?? 0))

  // The text field that last had focus ("single" or a line id), so tag buttons know where to insert.
  const lastField = useRef<string | null>(null)
  const onEditorFocus = (e: React.FocusEvent) => {
    const id = (e.target as HTMLElement).dataset.field
    if (id) lastField.current = id
  }

  // Load saved clips once.
  useEffect(() => {
    let urls: string[] = []
    loadClips()
      .then((stored) => {
        const withUrls = stored.map((c) => ({ ...c, url: URL.createObjectURL(c.blob) }))
        urls = withUrls.map((c) => c.url)
        setClips(withUrls)
      })
      .catch(() => {})
    return () => urls.forEach(URL.revokeObjectURL)
  }, [])

  const totalChars = mode === "single" ? text.length : lines.reduce((n, l) => n + l.text.length, 0)
  const partCount =
    totalChars <= CHUNK_CHARS
      ? 1
      : mode === "single"
        ? splitText(text).length
        : splitTurns(lines.filter((l) => l.text.trim()).map((l) => ({ speaker: String(l.speaker), text: l.text }))).length
  const speakerName = (i: 0 | 1) => names[i].trim() || (i ? "B" : "A")
  const updateLine = (id: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)))

  function insertTag(tag: string) {
    const id = lastField.current
    const el = id ? document.querySelector<HTMLTextAreaElement>(`[data-field="${id}"]`) : null
    if (!el) {
      if (mode !== "single") return toast.info("Click into a line first, then add the tag.")
      setText((t) => `${t} ${tag}`)
      return
    }
    const set = (v: string) => (id === "single" ? setText(v) : updateLine(id!, { text: v }))
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? start
    const before = el.value.slice(0, start)
    const ins = (before && !before.endsWith(" ") ? " " : "") + tag + " "
    set(before + ins + el.value.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + ins.length, start + ins.length)
    })
  }

  function buildRequest(): TtsRequest {
    if (totalChars > MAX_CHARS) throw new Error(`Text is too long (max ${MAX_CHARS} characters).`)
    if (mode === "single") {
      if (!text.trim()) throw new Error("Please enter some text.")
      return { model, mode, text: text.trim(), voice, style: styleToString(style) }
    }
    const n = [speakerName(0), speakerName(1)]
    if (n[0] === n[1]) throw new Error("Speaker names must be different.")
    const turns = lines
      .filter((l) => l.text.trim())
      .map((l) => ({ speaker: n[l.speaker], text: l.text.trim(), style: styleToString(l.style) }))
    if (!turns.length) throw new Error("Add at least one line.")
    return { model, mode, turns, speakers: n.map((name, i) => ({ name, voice: voices[i] })) }
  }

  async function callTts(req: TtsRequest, signal?: AbortSignal): Promise<Blob> {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    })
    if (!res.ok) {
      const message = (await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`
      const q = classifyError(res.status, message)
      if (q.kind === "daily") {
        markExhausted(req.model)
        const other = MODEL_CARDS.find((m) => m.value !== req.model)!
        const err = new Error(
          `Free daily limit reached for ${MODEL_CARDS.find((m) => m.value === req.model)!.title} ` +
            `(${FREE_RPD} requests/day). Switch to ${other.title} or try again after ${resetTimeLabel()}.`
        ) as Error & { quota?: string }
        err.quota = "daily"
        throw err
      }
      const err = new Error(message) as Error & { status?: number; retryAfter?: number }
      err.status = res.status
      err.retryAfter = q.retryAfter
      throw err
    }
    addUsage(req.model)
    return res.blob()
  }

  /** Retries rate limits (429) and server errors; other errors fail at once. */
  async function callWithRetry(req: TtsRequest, signal: AbortSignal, onWait: (s: number) => void): Promise<Blob> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await callTts(req, signal)
      } catch (e) {
        const { status = 0, retryAfter, quota } = e as { status?: number; retryAfter?: number; quota?: string }
        // Daily quota: waiting won't help. Per-minute limit (free tier: 3/min): wait as Google asks.
        const retryable = !quota && (status === 429 || status >= 500 || status === 0)
        if (signal.aborted || !retryable || attempt >= (status === 429 ? 6 : 4)) throw e
        const wait = status === 429 ? (retryAfter ?? 21) : 3 * attempt
        onWait(wait)
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, wait * 1000)
          signal.addEventListener("abort", () => (clearTimeout(t), reject(e)), { once: true })
        })
      }
    }
  }

  const generate = useCallback(async () => {
    let req: TtsRequest
    try {
      req = buildRequest()
    } catch (e) {
      toast.error((e as Error).message)
      return
    }
    setLoading(true)
    const t0 = performance.now()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const parts = splitRequest(req)
      const left = remaining(req.model)
      if (parts.length > left)
        throw new Error(
          left === 0
            ? `No free requests left today for this model. Switch model or try again after ${resetTimeLabel()}.`
            : `This script needs ${parts.length} requests but only about ${left} free requests are left today for this model. Shorten it or switch model.`
        )
      const blobs: Blob[] = []
      for (const [i, part] of parts.entries()) {
        setProgress({ done: i, total: parts.length })
        blobs.push(
          await callWithRetry(part, ctrl.signal, (s) =>
            setProgress({ done: i, total: parts.length, note: `Free limit is ${3} requests per minute — waiting ${s}s, then continuing…` })
          )
        )
      }
      setProgress({ done: parts.length, total: parts.length, note: "Joining parts…" })
      const blob = await concatWavs(blobs)
      const label =
        req.mode === "single" ? req.text : req.turns.map((t) => `${t.speaker}: ${t.text}`).join("  ·  ")
      const clip: StoredClip = { id: uid(), createdAt: Date.now(), label, request: req, blob, parts: parts.length }
      saveClip(clip).catch(() => toast.warning("Couldn't save this clip in the browser."))
      setClips((c) => [{ ...clip, url: URL.createObjectURL(blob) }, ...c])
      setNewestId(clip.id)
      toast.success(`Done in ${((performance.now() - t0) / 1000).toFixed(1)}s`)
    } catch (e) {
      if (ctrl.signal.aborted) toast.info("Generation cancelled.")
      else toast.error((e as Error).message)
    } finally {
      setLoading(false)
      setProgress(null)
      abortRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, model, text, voice, style, names, voices, lines, totalChars])

  async function previewVoice(v: string) {
    setPreviewing(v)
    try {
      // Previews are cached in the browser so each voice costs one free request, once.
      const cache = await caches.open("aivoice-previews")
      const key = `/preview/${v}`
      let blob = await (await cache.match(key))?.blob()
      if (!blob) {
        const sample = `ສະບາຍດີ, ນີ້ແມ່ນສຽງ ${v}. Hello, this is ${v}.`
        blob = await callTts({ model: "gemini-3.8-flash-lite-tts", mode: "single", text: sample, voice: v })
        await cache.put(key, new Response(blob, { headers: { "Content-Type": "audio/wav" } }))
      }
      const url = URL.createObjectURL(blob)
      const a = new Audio(url)
      a.onended = () => URL.revokeObjectURL(url)
      await a.play()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setPreviewing(null)
    }
  }

  function reuse(c: Clip) {
    const r = c.request
    setModel(r.model)
    setMode(r.mode)
    if (r.mode === "single") {
      setText(r.text)
      setVoice(r.voice)
      setStyle(styleFromString(r.style))
    } else {
      setNames([r.speakers[0].name, r.speakers[1].name])
      setVoices([r.speakers[0].voice, r.speakers[1].voice])
      setLines(
        r.turns.map((t) => ({
          id: uid(),
          speaker: t.speaker === r.speakers[0].name ? 0 : 1,
          text: t.text,
          style: styleFromString(t.style),
        }))
      )
    }
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function remove(c: Clip) {
    URL.revokeObjectURL(c.url)
    setClips((cs) => cs.filter((x) => x.id !== c.id))
    deleteClip(c.id).catch(() => {})
  }

  function removeAll() {
    clips.forEach((c) => URL.revokeObjectURL(c.url))
    setClips([])
    clearClips().catch(() => {})
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !loading) {
      e.preventDefault()
      generate()
    }
  }

  const voiceRow = (value: string, onChange: (v: string) => void) => (
    <div className="flex gap-2">
      <VoiceSelect value={value} onChange={onChange} custom={customVoices} className="min-w-0 flex-1" />
      <Button variant="outline" size="icon" aria-label={`Preview ${value}`} title="Preview this voice"
        disabled={previewing !== null} onClick={() => previewVoice(value)}>
        {previewing === value ? <Loader2Icon className="animate-spin" /> : <Volume2Icon />}
      </Button>
    </div>
  )

  return (
    <div onKeyDown={onKeyDown}>
      <main className="mx-auto grid max-w-6xl gap-6 p-4 py-6 lg:grid-cols-[1fr_340px]">
        {/* ---------- Editor ---------- */}
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <Tabs value={mode} onValueChange={(v) => setMode(v as "single" | "multi")}>
                <TabsList>
                  <TabsTrigger value="single">Single speaker</TabsTrigger>
                  <TabsTrigger value="multi">Dialogue · 2 speakers</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent className="flex flex-col gap-4" onFocus={onEditorFocus}>
              {mode === "single" ? (
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  data-field="single"
                  placeholder="Type or paste the text you want spoken…"
                  className="min-h-56 resize-y text-base leading-relaxed"
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {lines.map((l) => (
                    <div key={l.id} className="flex gap-3 rounded-lg border bg-background p-3">
                      <div className={cn("mt-1 size-2.5 shrink-0 rounded-full", SPEAKER_COLORS[l.speaker])} />
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <InfiniteCombobox
                            className="w-32"
                            items={[0, 1].map((i) => ({ value: String(i), label: speakerName(i as 0 | 1) }))}
                            valueKey="value"
                            labelKey="label"
                            value={String(l.speaker)}
                            onChange={(v) => v && updateLine(l.id, { speaker: Number(v) as 0 | 1 })}
                            aria-label="Speaker"
                          />
                          <StylePicker compact className="w-56" value={l.style}
                            onChange={(s) => updateLine(l.id, { style: s })} />
                          <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Remove line"
                            onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}>
                            <XIcon />
                          </Button>
                        </div>
                        <Textarea
                          rows={1}
                          value={l.text}
                          placeholder="What they say…"
                          className="min-h-10 text-base"
                          onChange={(e) => updateLine(l.id, { text: e.target.value })}
                          data-field={l.id}
                        />
                      </div>
                    </div>
                  ))}
                  <Button variant="outline" className="w-fit"
                    onClick={() => setLines((ls) => [...ls, {
                      id: uid(),
                      speaker: ls.length ? ((1 - ls[ls.length - 1].speaker) as 0 | 1) : 0,
                      text: "",
                      style: EMPTY_STYLE,
                    }])}>
                    <PlusIcon /> Add line
                  </Button>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <span className="text-xs text-muted-foreground">
                  Insert a sound at the cursor (keep tags in English, even in Lao text):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TAGS.map((t) => (
                    <Button key={t} variant="secondary" size="xs" className="font-mono"
                      onMouseDown={(e) => e.preventDefault()} onClick={() => insertTag(t)}>
                      {t}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={generate} disabled={loading}>
                  {loading ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                  {loading
                    ? progress && progress.total > 1
                      ? `Part ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
                      : "Generating…"
                    : "Generate voice"}
                </Button>
                {loading && (
                  <Button variant="outline" size="lg" onClick={() => abortRef.current?.abort()}>
                    <XIcon /> Cancel
                  </Button>
                )}
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  or press <kbd className="rounded border bg-muted px-1 font-mono">Ctrl</kbd> +{" "}
                  <kbd className="rounded border bg-muted px-1 font-mono">Enter</kbd>
                </span>
                <span className={cn("ml-auto font-mono text-xs tabular-nums",
                  totalChars > MAX_CHARS ? "text-destructive" : "text-muted-foreground")}>
                  {partCount > 1 && <span className="mr-2 font-sans">{partCount} parts ·</span>}
                  {totalChars.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                </span>
              </div>
              {progress && progress.total > 1 && (
                <div className="flex flex-col gap-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-all"
                      style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {progress.note ?? `${progress.done} of ${progress.total} parts done`}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ---------- History ---------- */}
          <Card>
            <CardHeader>
              <CardTitle>Generated audio</CardTitle>
              <CardDescription>Saved in this browser.</CardDescription>
              {clips.length > 0 && (
                <CardAction>
                  <Button variant="ghost" size="sm" onClick={removeAll}><Trash2Icon /> Clear all</Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {clips.length === 0 && (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center">
                  <AudioLinesIcon className="size-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Your generated clips will appear here.</p>
                </div>
              )}
              {clips.map((c) => (
                <div key={c.id} className="flex flex-col gap-2 rounded-lg border bg-background p-3">
                  <div className="flex items-start gap-2">
                    <p className="line-clamp-2 flex-1 text-sm" title={c.label}>{c.label}</p>
                    <Button variant="ghost" size="icon-sm" title="Load these settings again" aria-label="Reuse"
                      onClick={() => reuse(c)}><RotateCcwIcon /></Button>
                    <Button variant="ghost" size="icon-sm" title="Download" aria-label="Download"
                      nativeButton={false}
                      render={<a href={c.url} download={`voice-${new Date(c.createdAt).toISOString().replace(/[:.]/g, "-")}.wav`} />}>
                      <DownloadIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title="Delete" aria-label="Delete"
                      onClick={() => remove(c)}><Trash2Icon /></Button>
                  </div>
                  <AudioPlayer src={c.url} autoPlay={c.id === newestId} />
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{c.request.model.includes("lite") ? "Flash-Lite" : "Flash"}</Badge>
                    {(c.parts ?? 1) > 1 && <Badge variant="secondary">{c.parts} parts</Badge>}
                    {c.request.mode === "single" ? (
                      <Badge variant="outline">{c.request.voice}</Badge>
                    ) : (
                      c.request.speakers.map((s) => <Badge key={s.name} variant="outline">{s.name} · {s.voice}</Badge>)
                    )}
                    {c.request.mode === "single" && c.request.style && (
                      <Badge variant="outline">{c.request.style}</Badge>
                    )}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* ---------- Settings ---------- */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Label>Model</Label>
                <p className="-mt-1 text-xs text-muted-foreground">
                  Free tier: {FREE_RPD} requests/day per model, 3/minute. Resets at {resetTimeLabel()}.
                </p>
                <RadioGroup value={model} onValueChange={(v) => setModel(v as ModelId)} className="gap-2">
                  {MODEL_CARDS.map((m) => (
                    <label key={m.value}
                      className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50",
                        model === m.value && "border-primary bg-muted/50")}>
                      <RadioGroupItem value={m.value} className="mt-0.5" />
                      <div className="flex-1">
                        <div className="text-sm font-medium">{m.title}</div>
                        <div className="text-xs text-muted-foreground">{m.desc}</div>
                      </div>
                      <Badge variant={remaining(m.value) === 0 ? "destructive" : "outline"} className="tabular-nums"
                        title="Free requests left today (counted in this browser)">
                        {remaining(m.value)}/{FREE_RPD} left
                      </Badge>
                    </label>
                  ))}
                </RadioGroup>
              </div>

              <Separator />

              {mode === "single" ? (
                <>
                  <div className="flex flex-col gap-2">
                    <Label>Voice</Label>
                    {voiceRow(voice, setVoice)}
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>Style</Label>
                    <StylePicker value={style} onChange={setStyle} />
                  </div>
                </>
              ) : (
                ([0, 1] as const).map((i) => (
                  <div key={i} className="flex flex-col gap-2">
                    <Label className="flex items-center gap-2">
                      <span className={cn("size-2.5 rounded-full", SPEAKER_COLORS[i])} /> Speaker {i ? "B" : "A"}
                    </Label>
                    <Input value={names[i]} placeholder="Name"
                      onChange={(e) => setNames((n) => (i ? [n[0], e.target.value] : [e.target.value, n[1]]))} />
                    {voiceRow(voices[i], (v) => setVoices((vs) => (i ? [vs[0], v] : [v, vs[1]])))}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm">Tips</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                <li>Write <b>CAPITALS</b> to stress a word.</li>
                <li>Use punctuation and “…” for natural pauses.</li>
                <li>Combine 1–3 styles, e.g. “calm, speaking slowly”.</li>
                <li>Click 🔊 next to a voice to hear a short sample.</li>
              </ul>
            </CardContent>
          </Card>
        </aside>
      </main>
    </div>
  )
}
