"use client"

import { useEffect, useRef, useState } from "react"
import { PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"

const fmt = (s: number) =>
  Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00"

export function AudioPlayer({ src, autoPlay = false }: { src: string; autoPlay?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (autoPlay) ref.current?.play().catch(() => {})
  }, [autoPlay])

  const toggle = () => {
    const a = ref.current
    if (!a) return
    if (a.paused) {
      // Pause any other clip that is playing.
      document.querySelectorAll("audio").forEach((o) => o !== a && o.pause())
      a.play().catch(() => {})
    } else a.pause()
  }

  return (
    <div className="flex items-center gap-3">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
      />
      <Button size="icon" variant="secondary" className="shrink-0 rounded-full" onClick={toggle}
        aria-label={playing ? "Pause" : "Play"}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </Button>
      <Slider
        className="flex-1"
        value={time}
        max={duration || 1}
        step={0.01}
        aria-label="Seek"
        onValueChange={(v) => {
          if (ref.current) ref.current.currentTime = v as number
          setTime(v as number)
        }}
      />
      <span className="w-20 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums">
        {fmt(time)} / {fmt(duration)}
      </span>
    </div>
  )
}
