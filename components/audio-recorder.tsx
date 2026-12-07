"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2Icon, MicIcon, RotateCcwIcon, SquareIcon, UploadIcon } from "lucide-react"
import { toast } from "sonner"

import { AudioPlayer } from "@/components/audio-player"
import { Button } from "@/components/ui/button"
import { toWav24k, type PreparedAudio } from "@/lib/audio"
import { cn } from "@/lib/utils"

/** Record from the mic or upload a file; the result is converted to 24 kHz mono WAV. */
export function AudioRecorder({
  value,
  onChange,
  minSeconds = 0,
  maxSeconds,
}: {
  value: PreparedAudio | null
  onChange: (a: PreparedAudio | null) => void
  minSeconds?: number
  maxSeconds?: number
}) {
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const recRef = useRef<MediaRecorder | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!recording) return
    const t0 = Date.now()
    const id = setInterval(() => {
      const s = (Date.now() - t0) / 1000
      setElapsed(s)
      if (maxSeconds && s >= maxSeconds) recRef.current?.stop()
    }, 100)
    return () => clearInterval(id)
  }, [recording, maxSeconds])

  // Stop the mic if the component goes away mid-recording.
  useEffect(() => () => recRef.current?.stream.getTracks().forEach((t) => t.stop()), [])

  async function prepare(blob: Blob) {
    setBusy(true)
    try {
      const a = await toWav24k(blob, maxSeconds)
      if (a.trimmed) toast.info(`Trimmed to the first ${maxSeconds} seconds.`)
      if (value) URL.revokeObjectURL(value.url)
      onChange(a)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function start() {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      })
    } catch {
      toast.error("Microphone not available. Allow mic access in the browser, or upload a file instead.")
      return
    }
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      setRecording(false)
      recRef.current = null
      prepare(new Blob(chunks, { type: rec.mimeType }))
    }
    recRef.current = rec
    setElapsed(0)
    rec.start()
    setRecording(true)
  }

  const tooShort = value && value.seconds < minSeconds

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <Button variant="destructive" onClick={() => recRef.current?.stop()}>
            <SquareIcon /> Stop
          </Button>
        ) : (
          <Button variant={value ? "outline" : "default"} onClick={start} disabled={busy}>
            {value ? <RotateCcwIcon /> : <MicIcon />} {value ? "Record again" : "Record"}
          </Button>
        )}
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={recording || busy}>
          <UploadIcon /> Upload file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) prepare(f)
            e.target.value = ""
          }}
        />
        {recording && (
          <span className="flex items-center gap-2 font-mono text-sm tabular-nums">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" />
            {elapsed.toFixed(1)}s{maxSeconds ? ` / ${maxSeconds}s` : ""}
            {minSeconds > 0 && elapsed < minSeconds && (
              <span className="font-sans text-xs text-muted-foreground">(keep going, at least {minSeconds}s)</span>
            )}
          </span>
        )}
        {busy && <Loader2Icon className="size-4 animate-spin text-muted-foreground" />}
      </div>
      {value && !recording && (
        <div className="flex flex-col gap-1 rounded-lg border bg-background p-3">
          <AudioPlayer src={value.url} />
          <p className={cn("text-xs", tooShort ? "text-destructive" : "text-muted-foreground")}>
            {value.seconds.toFixed(1)} seconds
            {tooShort ? ` — too short, needs at least ${minSeconds} seconds.` : " ✓"}
          </p>
        </div>
      )}
    </div>
  )
}
