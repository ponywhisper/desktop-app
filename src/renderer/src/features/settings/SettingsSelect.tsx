import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { useDialogPopupContainer } from '../../components/ui/dialog'

export type SettingsSelectOption = { value: string; label: string }
export type SettingsLayer = 'base' | 'nested'
const EMPTY_VALUE = '__settings_empty__'

/** Shared Base UI select with a safe portal for controls inside dialogs. */
export function SettingsSelect({ value, onChange, ariaLabel, options, compact = false, wide = false, full = false, disabled = false }: { value: string; onChange: (value: string) => void; ariaLabel: string; options: SettingsSelectOption[]; compact?: boolean; wide?: boolean; full?: boolean; disabled?: boolean; layer?: SettingsLayer }): ReactElement {
  const dialogPopupContainer = useDialogPopupContainer()
  const labels = Object.fromEntries(options.map((option) => [option.value || EMPTY_VALUE, option.label]))
  const width = compact ? 'w-16' : full ? 'w-full' : wide ? 'w-64' : 'w-44'
  const popupWidth = compact ? 'min-w-16' : full ? 'min-w-[var(--anchor-width)]' : wide ? 'min-w-64' : 'min-w-44'

  return <Select.Root modal={false} value={value || EMPTY_VALUE} onValueChange={(next) => onChange(next === EMPTY_VALUE ? '' : String(next ?? ''))} disabled={disabled}>
    <Select.Trigger aria-label={ariaLabel} className={`ui-field mt-2 inline-flex h-8 ${width} items-center justify-between gap-2 rounded-md px-2.5 text-xs outline-none transition disabled:cursor-not-allowed`}>
      <Select.Value className="min-w-0 flex-1 truncate text-left">{(selected) => labels[String(selected ?? EMPTY_VALUE)] ?? ''}</Select.Value>
      <Select.Icon><ChevronDown className="size-3.5 shrink-0 text-ui-text-muted" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal container={dialogPopupContainer}>
      <Select.Positioner positionMethod="fixed" sideOffset={4} alignItemWithTrigger={false} collisionBoundary={dialogPopupContainer ?? undefined} collisionPadding={8} className="isolate z-[90]">
        <Select.Popup className={`${popupWidth} relative flex max-h-[min(var(--available-height),24rem)] flex-col overflow-hidden rounded-md border border-ui-border bg-ui-surface-raised p-1 text-xs text-ui-text shadow-lg shadow-ui-scrim/30 outline-none`}>
          <SettingsSelectList>{options.map((option) => <Select.Item key={option.value || EMPTY_VALUE} value={option.value || EMPTY_VALUE} className="relative flex cursor-pointer items-center gap-3 rounded-sm py-1.5 pr-7 pl-2 outline-none data-highlighted:bg-ui-control-hover data-selected:font-medium">
            <Select.ItemText className="min-w-0 flex-1 text-left">{option.label}</Select.ItemText>
            <Select.ItemIndicator className="absolute right-2"><Check className="size-3.5" aria-hidden="true" /></Select.ItemIndicator>
          </Select.Item>)}</SettingsSelectList>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  </Select.Root>
}

/** Position the selected option before the first paint, before Base UI moves focus. */
function SettingsSelectList({ children }: { children: ReactNode }): ReactElement {
  const listRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const list = listRef.current
    const selected = list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')
    if (!list || !selected) return
    const top = selected.offsetTop
    const bottom = top + selected.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [])

  return <Select.List ref={listRef} className="settings-scrollbar min-h-0 min-w-0 overflow-x-hidden overflow-y-auto">{children}</Select.List>
}
