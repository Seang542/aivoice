/** Preset delivery styles. Gemini reads the combined string as a short direction ("style"). */
export const STYLE_GROUPS = [
  {
    label: "Emotion",
    items: ["cheerful", "warm and friendly", "excited", "calm and relaxed", "serious", "sad", "angry", "sarcastic"],
  },
  {
    label: "Pace",
    items: ["speaking slowly", "speaking quickly", "with dramatic pauses"],
  },
  {
    label: "Delivery",
    items: ["whispering", "soft and gentle", "loud and energetic", "confident"],
  },
  {
    label: "Character",
    items: [
      "like a news anchor",
      "like a storyteller",
      "like a radio DJ",
      "like a customer service agent",
      "like a teacher explaining",
    ],
  },
] as const

export const ALL_STYLES: string[] = STYLE_GROUPS.flatMap((g) => [...g.items])

/** Flat items for the combobox, grouped by `group`. */
export const STYLE_ITEMS = STYLE_GROUPS.flatMap((g) => g.items.map((s) => ({ value: s, label: s, group: g.label })))

/** More than this many styles tends to make the voice drift. */
export const STYLE_SOFT_LIMIT = 3

export type StyleValue = { presets: string[]; custom: string }

export const EMPTY_STYLE: StyleValue = { presets: [], custom: "" }

export function styleToString(s: StyleValue): string {
  return [...s.presets, s.custom.trim()].filter(Boolean).join(", ")
}

/** Inverse of styleToString: known presets go back to presets, the rest to custom. */
export function styleFromString(str = ""): StyleValue {
  const parts = str.split(",").map((p) => p.trim()).filter(Boolean)
  return {
    presets: parts.filter((p) => ALL_STYLES.includes(p)),
    custom: parts.filter((p) => !ALL_STYLES.includes(p)).join(", "),
  }
}

export function styleCount(s: StyleValue): number {
  return s.presets.length + s.custom.split(",").filter((p) => p.trim()).length
}

/** Point-in-time vocal events, inserted inline into the text. */
export const TAGS = [
  "<laugh>", "<chuckle>", "<giggle>",
  "<sigh>", "<gasp>", "<breath>",
  "<cough>", "<sniff>", "<yawn>", "<throat-clearing>",
  "<short pause>", "<long pause>",
]
