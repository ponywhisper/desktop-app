import { Slider } from '@base-ui/react/slider'
import type { ReactElement } from 'react'

const MAX_CONTEXT_WORDS = 30
const ANCHOR = MAX_CONTEXT_WORDS
const MAX_SLIDER_VALUE = MAX_CONTEXT_WORDS * 2

/** One multi-thumb slider keeps the anchor fixed between both context windows. */
export function ContextWindowSlider({ before, after, onBeforeChange, onAfterChange, beforeLabel, anchorLabel, afterLabel, disabled = false }: { before: number; after: number; onBeforeChange: (value: number) => void; onAfterChange: (value: number) => void; beforeLabel: string; anchorLabel: string; afterLabel: string; disabled?: boolean }): ReactElement {
  const values = [ANCHOR - before, ANCHOR, ANCHOR + after]
  const updateContextWindow = (next: readonly number[]): void => {
    const nextBefore = Math.max(0, Math.min(MAX_CONTEXT_WORDS, ANCHOR - next[0]))
    const nextAfter = Math.max(0, Math.min(MAX_CONTEXT_WORDS, next[2] - ANCHOR))
    onBeforeChange(nextBefore)
    onAfterChange(nextAfter)
  }

  return <div className="mt-3 w-full max-w-[18rem]">
    <Slider.Root value={values} min={0} max={MAX_SLIDER_VALUE} step={1} thumbCollisionBehavior="none" onValueChange={updateContextWindow} disabled={disabled}>
      <Slider.Control className="relative flex h-5 w-full touch-none items-center">
        <Slider.Track className="h-1.5 w-full overflow-hidden rounded-full bg-ui-control"><Slider.Indicator className="h-full bg-ui-focus" /></Slider.Track>
        <ContextThumb index={0} ariaLabel={beforeLabel} />
        <ContextThumb index={1} ariaLabel={anchorLabel} disabled anchor />
        <ContextThumb index={2} ariaLabel={afterLabel} />
      </Slider.Control>
    </Slider.Root>
    <div className="mt-1.5 grid grid-cols-3 text-[11px] text-ui-text-muted"><span>{before} {beforeLabel}</span><span className="text-center">{anchorLabel}</span><span className="text-right">{after} {afterLabel}</span></div>
  </div>
}

function ContextThumb({ index, ariaLabel, disabled = false, anchor = false }: { index: number; ariaLabel: string; disabled?: boolean; anchor?: boolean }): ReactElement {
  return <Slider.Thumb index={index} disabled={disabled} aria-label={ariaLabel} className={`grid size-4 place-items-center rounded-full border shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ui-focus/40 disabled:pointer-events-none ${anchor ? 'border-ui-border-strong bg-ui-control-active' : 'border-ui-control-border bg-ui-surface-raised'}`}>{anchor ? <span aria-hidden="true" className="size-1 rounded-full bg-ui-text-muted" /> : null}</Slider.Thumb>
}
