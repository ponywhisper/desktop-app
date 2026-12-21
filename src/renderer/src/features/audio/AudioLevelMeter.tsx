import type { ReactElement } from 'react'

/** A segmented meter driven only by the measured RMS level; it has no decorative motion. */
export function AudioLevelMeter({ active, level, align = 'end' }: { active: boolean; level: number; align?: 'start' | 'end' }): ReactElement {
  const heights = [8, 13, 19, 12, 22, 16, 10, 18, 14, 8]
  const normalized = Math.min(1, level * 3)
  return <div className={`flex h-5 w-24 items-center gap-1 ${align === 'start' ? 'justify-start' : 'justify-end'}`} aria-hidden="true">
    {heights.map((height, index) => {
      const threshold = (index + 1) / heights.length
      const strength = active ? Math.max(0, Math.min(1, (normalized - threshold + 0.2) * 4)) : 0
      return <span key={index} className="w-1 rounded-full bg-ui-text-muted transition-[height,opacity] duration-75" style={{ height: `${2 + height * strength}px`, opacity: active ? 0.25 + strength * 0.75 : 0.35 }} />
    })}
  </div>
}
