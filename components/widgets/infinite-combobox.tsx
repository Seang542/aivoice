"use client"

// Ported from stmtl-web/src/components/widgets/infinite-combobox.tsx (Radix) to Base UI:
// - PopoverTrigger uses `render` instead of `asChild`; popup width uses --anchor-width
// - English defaults instead of next-intl
// - optional `groupKey` renders grouped lists with headings

import * as React from "react"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { ChevronDown, Loader2, Plus, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn, normalizeSearch } from "@/lib/utils"

type Item = Record<string, unknown>

interface InfiniteComboboxProps {
  value?: string
  onChange?: (value: string) => void
  /** Multi-select mode: picks toggle in `values` and the list stays open */
  multiple?: boolean
  values?: string[]
  onValuesChange?: (values: string[]) => void
  items: Item[]
  loading?: boolean
  hasMore?: boolean
  onLoadMore?: () => void
  onSearch?: (search: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  labelKey?: string
  valueKey?: string
  /** Group items under headings by this key (items should already be in group order). */
  groupKey?: string
  /** Extra text matched by the local search, e.g. a description. */
  searchKeys?: string[]
  disabled?: boolean
  searchValue?: string
  renderItem?: (item: Item) => React.ReactNode
  renderSelected?: (item: Item) => React.ReactNode
  showAllOption?: boolean
  allOptionLabel?: string
  onAddNew?: () => void
  addNewLabel?: string
  className?: string
  listClassName?: string
  /** Label shown for `value` before its item has been loaded (e.g. edit forms). */
  initialSelectedLabel?: string
  id?: string
  "aria-invalid"?: boolean
  "aria-label"?: string
  "aria-labelledby"?: string
}

export function InfiniteCombobox({
  value = "",
  onChange,
  multiple = false,
  values = [],
  onValuesChange,
  items,
  loading = false,
  hasMore = false,
  onLoadMore,
  onSearch,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyMessage = "No results found",
  labelKey = "name",
  valueKey = "id",
  groupKey,
  searchKeys = [],
  disabled = false,
  searchValue = "",
  renderItem,
  renderSelected,
  showAllOption = false,
  allOptionLabel = "All",
  onAddNew,
  addNewLabel = "Add new",
  className,
  listClassName,
  initialSelectedLabel,
  id,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: InfiniteComboboxProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  // Without onSearch the caller does no searching, so filter the given items locally
  const [localSearch, setLocalSearch] = useState("")
  const isLocalSearch = !onSearch
  const search = isLocalSearch ? localSearch : searchValue
  const handleSearch = (v: string) => (isLocalSearch ? setLocalSearch(v) : onSearch(normalizeSearch(v)))
  const triggerRef = useRef<HTMLDivElement>(null)
  // Shrink the list to fit the space below so it always opens downward (flip only if there is really no room)
  const [listMaxHeight, setListMaxHeight] = useState(288)
  const handleOpenChange = (next: boolean) => {
    if (disabled) return
    if (next && triggerRef.current) {
      const below = window.innerHeight - triggerRef.current.getBoundingClientRect().bottom - 60
      setListMaxHeight(below >= 160 ? Math.min(288, below) : 288)
    }
    if (!next) setLocalSearch("")
    setOpen(next)
  }
  const listRef = useRef<HTMLDivElement>(null)

  const handleScroll = useCallback(() => {
    if (!listRef.current || loading || !hasMore || !onLoadMore) return
    const { scrollTop, scrollHeight, clientHeight } = listRef.current
    if (scrollTop + clientHeight >= scrollHeight - 50) onLoadMore()
  }, [loading, hasMore, onLoadMore])

  // Auto-load more if the content is shorter than the container
  useEffect(() => {
    if (open && listRef.current && hasMore && !loading && onLoadMore) {
      const { scrollHeight, clientHeight } = listRef.current
      if (scrollHeight <= clientHeight && items.length > 0) onLoadMore()
    }
  }, [open, items.length, hasMore, loading, onLoadMore])

  const uniqueItems = useMemo(() => {
    const seen = new Set<string>()
    return items.filter((item) => {
      const k = String(item[valueKey])
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [items, valueKey])
  const term = isLocalSearch ? normalizeSearch(localSearch).toLowerCase() : ""
  const visibleItems = term
    ? uniqueItems.filter((item) =>
        [labelKey, ...searchKeys].some((k) => String(item[k] ?? "").toLowerCase().includes(term))
      )
    : uniqueItems

  const foundItem = uniqueItems.find((item) => String(item[valueKey]) === String(value))
  // Remember the selected item in case the current page/search no longer contains it
  const [cachedItem, setCachedItem] = useState<Item | null>(null)
  if (foundItem && String(cachedItem?.[valueKey]) !== String(foundItem[valueKey])) setCachedItem(foundItem)
  const selectedItem =
    foundItem ?? (cachedItem && String(cachedItem[valueKey]) === String(value) ? cachedItem : undefined)
  // Pin the selected item to the top (only when not searching, and not in grouped lists)
  const pinnedItem: Item | null =
    !value || search || groupKey || multiple
      ? null
      : selectedItem ?? (initialSelectedLabel ? { [valueKey]: value, [labelKey]: initialSelectedLabel } : null)
  const listItems = pinnedItem
    ? visibleItems.filter((item) => String(item[valueKey]) !== String(value))
    : visibleItems

  // Multi mode: keep picked items so their chips still render after a new search
  const [picked, setPicked] = useState<Record<string, Item>>({})
  if (multiple) {
    const missing = uniqueItems.filter((item) => {
      const k = String(item[valueKey])
      return values.includes(k) && !(k in picked)
    })
    if (missing.length) setPicked((p) => ({ ...p, ...Object.fromEntries(missing.map((i) => [String(i[valueKey]), i])) }))
  }
  const pickedLabel = (k: string) => {
    const item = picked[k]
    return item ? (renderSelected ? renderSelected(item) : String(item[labelKey])) : k
  }
  const toggle = (k: string) =>
    onValuesChange?.(values.includes(k) ? values.filter((v) => v !== k) : [...values, k])
  const isEmpty = multiple ? values.length === 0 : !selectedItem && !(value && initialSelectedLabel)

  const renderRow = (item: Item) => {
    const k = String(item[valueKey])
    return (
      <CommandItem
        key={k}
        value={k}
        data-checked={multiple ? values.includes(k) : String(value) === k}
        onSelect={() => {
          if (multiple) return toggle(k)
          onChange?.(k)
          setOpen(false)
        }}
      >
        {renderItem ? renderItem(item) : String(item[labelKey])}
      </CommandItem>
    )
  }

  const groups = groupKey
    ? listItems.reduce<{ heading: string; items: Item[] }[]>((acc, item) => {
        const heading = String(item[groupKey] ?? "")
        const last = acc[acc.length - 1]
        if (last && last.heading === heading) last.items.push(item)
        else acc.push({ heading, items: [item] })
        return acc
      }, [])
    : null

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        nativeButton={false}
        disabled={disabled}
        render={
          <div
            ref={triggerRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-disabled={disabled}
            aria-invalid={ariaInvalid}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            data-disabled={disabled || undefined}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm whitespace-nowrap transition-colors outline-none select-none dark:bg-input/30",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
              ariaInvalid && "border-destructive",
              multiple ? "min-h-8" : "h-8",
              isEmpty && "text-muted-foreground",
              className
            )}
          />
        }
      >
        {multiple ? (
          <span className="flex min-w-0 flex-wrap items-center gap-1 py-0.5">
            {values.length === 0
              ? placeholder
              : values.map((k) => (
                  <span
                    key={k}
                    className="inline-flex h-5 items-center gap-0.5 rounded-sm bg-muted-foreground/10 pr-0.5 pl-1.5 text-xs font-medium text-foreground"
                  >
                    {pickedLabel(k)}
                    <button
                      type="button"
                      aria-label={`Remove ${k}`}
                      className="rounded-sm p-0.5 opacity-50 hover:opacity-100"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggle(k)
                      }}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
          </span>
        ) : (
          <span className="truncate">
            {selectedItem
              ? renderSelected
                ? renderSelected(selectedItem)
                : String(selectedItem[labelKey])
              : value && initialSelectedLabel
                ? initialSelectedLabel
                : placeholder}
          </span>
        )}
        <ChevronDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-(--anchor-width) min-w-56 gap-0 p-0" align="start" side="bottom" sideOffset={4}>
        {/* defaultValue highlights the selected item on open, like a Select */}
        <Command
          shouldFilter={false}
          defaultValue={multiple ? undefined : value ? String(value) : showAllOption ? "__all__" : undefined}
        >
          <div className="relative">
            <CommandInput autoFocus placeholder={searchPlaceholder} value={search} onValueChange={handleSearch} />
            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5">
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 hover:bg-transparent"
                  aria-label="Clear search"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleSearch("")
                  }}
                >
                  <X className="size-3.5 text-muted-foreground" />
                </Button>
              )}
              {onAddNew && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 hover:bg-transparent"
                  title={addNewLabel}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onAddNew()
                    setOpen(false)
                  }}
                >
                  <Plus className="size-3.5 text-primary" />
                </Button>
              )}
            </div>
          </div>
          <CommandList
            ref={listRef}
            id={listId}
            className={listClassName}
            onScroll={handleScroll}
            style={{ maxHeight: listMaxHeight }}
          >
            <CommandEmpty>{loading && visibleItems.length === 0 ? "Loading..." : emptyMessage}</CommandEmpty>
            {groups ? (
              groups.map((g) => (
                <CommandGroup key={g.heading} heading={g.heading}>
                  {g.items.map(renderRow)}
                </CommandGroup>
              ))
            ) : (
              <CommandGroup>
                {showAllOption && !multiple && (
                  <CommandItem
                    value="__all__"
                    data-checked={value === ""}
                    onSelect={() => {
                      onChange?.("")
                      setOpen(false)
                    }}
                  >
                    {allOptionLabel}
                  </CommandItem>
                )}
                {pinnedItem && (
                  <CommandItem value={String(value)} data-checked onSelect={() => setOpen(false)}>
                    {renderItem && pinnedItem === selectedItem ? renderItem(pinnedItem) : String(pinnedItem[labelKey])}
                  </CommandItem>
                )}
                {listItems.map(renderRow)}
              </CommandGroup>
            )}
            {hasMore && (
              <div className="flex justify-center p-2">
                {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
