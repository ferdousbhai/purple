import type { SourceRange } from '@purple/core/types'
import { useEffect, useState, type HTMLAttributes } from 'react'

/** Merge the engine's active ranges into ordered, non-overlapping spans. */
function mergeSourceRanges(
  ranges: readonly SourceRange[],
  length: number,
): SourceRange[] {
  const sorted = ranges
    .map(([from, to]): SourceRange => [Math.max(0, from), Math.min(length, to)])
    .filter(([from, to]) => to > from)
    .sort(([fromA], [fromB]) => fromA - fromB)
  const merged: SourceRange[] = []
  for (const [from, to] of sorted) {
    const last = merged.at(-1)
    if (last && from <= last[1]) merged[merged.length - 1] = [last[0], Math.max(last[1], to)]
    else merged.push([from, to])
  }
  return merged
}

/**
 * A pattern's code with the notes that are sounding lit up, as the studio
 * editor does. Renders only when the lit ranges change, not every frame.
 */
export function PlayingCode({
  code,
  getActiveSourceRanges,
  ...preProps
}: {
  code: string
  getActiveSourceRanges: () => readonly SourceRange[]
} & HTMLAttributes<HTMLPreElement>) {
  const [ranges, setRanges] = useState<SourceRange[]>([])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let shown = ''
    const tick = () => {
      const next = mergeSourceRanges(getActiveSourceRanges(), code.length)
      const key = next.join(';')
      if (key !== shown) {
        shown = key
        setRanges(next)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [code, getActiveSourceRanges])

  const parts: Array<string | { lit: string; from: number }> = []
  let cursor = 0
  for (const [from, to] of ranges) {
    if (from > cursor) parts.push(code.slice(cursor, from))
    parts.push({ lit: code.slice(from, to), from })
    cursor = to
  }
  parts.push(code.slice(cursor))

  return (
    <pre {...preProps}>
      {parts.map((part, index) =>
        part instanceof Object ? (
          <mark className="cm-playback-highlight" key={part.from}>{part.lit}</mark>
        ) : (
          // Plain runs between marks never reorder, so position identifies them.
          <span key={`plain-${index}`}>{part}</span>
        ),
      )}
    </pre>
  )
}
