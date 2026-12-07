export { cn } from "cn"

export function normalizeSearch(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}
