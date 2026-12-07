"use client"

import { InfiniteCombobox } from "@/components/widgets/infinite-combobox"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { STYLE_ITEMS, STYLE_SOFT_LIMIT, styleCount, type StyleValue } from "@/lib/styles"

/**
 * Multi-select combobox of style presets, plus (unless compact) a free-text box for a custom style.
 * Everything selected is joined into one style string, e.g. "cheerful, speaking slowly".
 */
export function StylePicker({
  value,
  onChange,
  compact = false,
  className,
}: {
  value: StyleValue
  onChange: (v: StyleValue) => void
  compact?: boolean
  className?: string
}) {
  const tooMany = styleCount(value) > STYLE_SOFT_LIMIT

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <InfiniteCombobox
        multiple
        items={STYLE_ITEMS}
        valueKey="value"
        labelKey="label"
        groupKey="group"
        searchKeys={["group"]}
        values={value.presets}
        onValuesChange={(presets) => onChange({ ...value, presets })}
        placeholder={compact ? "Style" : "Choose one or more styles"}
        searchPlaceholder="Search styles..."
        aria-label="Styles"
      />
      {!compact && (
        <Input
          value={value.custom}
          onChange={(e) => onChange({ ...value, custom: e.target.value })}
          placeholder="Your own style, e.g. tired but happy"
        />
      )}
      {!compact && (
        <p className={cn("text-xs", tooMany ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
          {tooMany
            ? `${styleCount(value)} styles — more than ${STYLE_SOFT_LIMIT} can make the voice drift. Try fewer.`
            : "Pick presets and/or type your own (separate with commas). 1–3 works best."}
        </p>
      )}
    </div>
  )
}
