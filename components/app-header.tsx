"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AudioLinesIcon } from "lucide-react"

import { ThemeToggle } from "@/components/theme-toggle"
import { MY_VOICE_ENABLED } from "@/lib/features"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/", label: "Studio" },
  ...(MY_VOICE_ENABLED ? [{ href: "/my-voice", label: "My Voice" }] : []),
]

export function AppHeader() {
  const path = usePathname()
  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <AudioLinesIcon className="size-4" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-sm leading-none font-semibold">AI Voice</h1>
            <p className="text-xs text-muted-foreground">Gemini 3.8 TTS · ລາວ, English, ไทย + 130 languages</p>
          </div>
        </Link>
        <nav className="ml-4 flex flex-1 gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                path === n.href && "bg-muted font-medium text-foreground"
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  )
}
