import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactElement, ReactNode } from 'react'

/** Small, accessible tooltip primitive for brief contextual UI hints. */
export function Tooltip({ content, children }: { content: string; children: ReactNode }): ReactElement {
  return <BaseTooltip.Root><BaseTooltip.Trigger render={<span />} className="flex size-8 cursor-default items-center justify-center">{children}</BaseTooltip.Trigger><BaseTooltip.Portal><BaseTooltip.Positioner side="top" sideOffset={6} className="z-70"><BaseTooltip.Popup className="max-w-52 rounded-md border border-ui-border bg-ui-surface-raised px-2.5 py-1.5 text-xs text-ui-text-secondary shadow-lg shadow-ui-scrim/30 outline-none transition-[scale,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">{content}</BaseTooltip.Popup></BaseTooltip.Positioner></BaseTooltip.Portal></BaseTooltip.Root>
}
