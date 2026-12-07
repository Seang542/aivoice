/**
 * Free-tier helpers. Google's free tier allows about 10 requests per day and 3 per minute for each TTS model,
 * resetting at midnight US Pacific time. Usage here is counted in this browser only, so it's an estimate.
 */
export const FREE_RPD = 10

const TZ = "America/Los_Angeles"
const EVENT = "aivoice-usage"

const quotaDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date())
const storageKey = () => `aivoice-usage-${quotaDay()}`

export type Usage = Record<string, number>

export function getUsage(): Usage {
  try {
    return JSON.parse(localStorage.getItem(storageKey()) ?? "{}")
  } catch {
    return {}
  }
}

function save(u: Usage) {
  localStorage.setItem(storageKey(), JSON.stringify(u))
  window.dispatchEvent(new Event(EVENT))
}

export function addUsage(model: string, n = 1) {
  const u = getUsage()
  u[model] = (u[model] ?? 0) + n
  save(u)
}

/** Google said the daily limit is reached: show it as used up. */
export function markExhausted(model: string) {
  const u = getUsage()
  u[model] = Math.max(u[model] ?? 0, FREE_RPD)
  save(u)
}

export function onUsageChange(fn: () => void) {
  window.addEventListener(EVENT, fn)
  window.addEventListener("storage", fn)
  return () => {
    window.removeEventListener(EVENT, fn)
    window.removeEventListener("storage", fn)
  }
}

/** When the daily limit resets, as a local time like "15:00". */
export function resetTimeLabel(): string {
  const now = new Date()
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(now).map((x) => [x.type, x.value])
  )
  const secsIntoDay = +p.hour * 3600 + +p.minute * 60 + +p.second
  const reset = new Date(now.getTime() + (86400 - secsIntoDay) * 1000)
  return reset.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

export type QuotaError = { kind: "daily" | "minute" | "other"; retryAfter?: number }

/** Classify an error from /api/tts (status + Google's message). */
export function classifyError(status: number, message: string): QuotaError {
  if (status !== 429 && !/quota|rate limit/i.test(message)) return { kind: "other" }
  if (/per.?day|PerDay|_day\b|daily/i.test(message)) return { kind: "daily" }
  const m = message.match(/retry in ([\d.]+)\s*s/i)
  return { kind: "minute", retryAfter: m ? Math.ceil(parseFloat(m[1])) + 1 : undefined }
}
