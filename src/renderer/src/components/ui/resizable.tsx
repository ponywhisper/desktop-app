import type { ComponentProps, ReactElement } from 'react'
import { GripHorizontal, GripVertical } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'

const join = (...values: Array<string | undefined>): string => values.filter(Boolean).join(' ')
export function ResizablePanelGroup({ className, ...props }: ComponentProps<typeof Group>): ReactElement { return <Group className={join('min-h-0', className)} {...props} /> }
export function ResizablePanel(props: ComponentProps<typeof Panel>): ReactElement { return <Panel {...props} /> }
export function ResizableHandle({ className, orientation = 'vertical', ...props }: ComponentProps<typeof Separator> & { orientation?: 'horizontal' | 'vertical' }): ReactElement {
  const horizontal = orientation === 'horizontal'
  return <Separator className={join(`group relative z-20 flex shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${horizontal ? 'h-full w-4 cursor-col-resize' : 'h-4 cursor-row-resize'}`, className)} {...props}>
    <span className={`${horizontal ? 'h-full w-px' : 'h-px w-full'} bg-ui-border transition-colors group-hover:bg-ui-border-strong`} />
    <span className="absolute grid size-5 place-items-center rounded-full border border-ui-border bg-ui-surface-raised text-ui-text-secondary opacity-0 shadow-sm backdrop-blur-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{horizontal ? <GripVertical className="size-3" aria-hidden="true" /> : <GripHorizontal className="size-3" aria-hidden="true" />}</span>
  </Separator>
}
