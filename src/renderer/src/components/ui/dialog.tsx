import { createContext, type ComponentProps, type ReactElement, type ReactNode, useCallback, useContext, useState } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { X } from 'lucide-react'

export const Dialog = DialogPrimitive.Root
export type DialogLayer = 'base' | 'nested'
const DialogPopupContext = createContext<HTMLElement | null>(null)

/** Provides a safe portal target for interactive popups nested in a modal dialog. */
export function useDialogPopupContainer(): HTMLElement | null {
  return useContext(DialogPopupContext)
}

export function DialogContent({ closeLabel, closeClassName, hideClose = false, layer = 'base', children, className, ...props }: ComponentProps<typeof DialogPrimitive.Popup> & { closeLabel: string; closeClassName?: string; hideClose?: boolean; layer?: DialogLayer }): ReactElement {
  const resolvedLayer = hideClose && layer === 'base' ? 'nested' : layer
  const zIndex = resolvedLayer === 'nested' ? 'z-[80]' : 'z-[50]'
  const [popupContainer, setPopupContainer] = useState<HTMLElement | null>(null)
  const popupRef = useCallback((node: HTMLElement | null) => setPopupContainer(node), [])
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Backdrop className={`fixed inset-0 ${zIndex} bg-ui-scrim/70 backdrop-blur-md`} />
    <DialogPrimitive.Viewport className={`fixed inset-0 ${zIndex} grid place-items-center p-5`}>
      <DialogPrimitive.Popup ref={popupRef} className={`relative w-full max-w-md rounded-xl border border-ui-border bg-ui-surface-raised p-5 text-ui-text shadow-2xl shadow-ui-scrim/30 outline-none ${className ?? ''}`} {...props}>
        <DialogPopupContext.Provider value={popupContainer}>
          {children}
          {!hideClose && <DialogPrimitive.Close aria-label={closeLabel} title={closeLabel} className={`flat-button absolute top-4 right-4 grid size-8 place-items-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus ${closeClassName ?? ''}`}><X className="size-4" aria-hidden="true" /></DialogPrimitive.Close>}
        </DialogPopupContext.Provider>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Viewport>
  </DialogPrimitive.Portal>
}
export function DialogHeader({ children }: { children: ReactNode }): ReactElement { return <div className="space-y-1.5 pr-10">{children}</div> }
export function DialogTitle(props: ComponentProps<typeof DialogPrimitive.Title>): ReactElement { return <DialogPrimitive.Title className="text-lg font-semibold" {...props} /> }
export function DialogDescription(props: ComponentProps<typeof DialogPrimitive.Description>): ReactElement { return <DialogPrimitive.Description className="text-sm leading-6 text-ui-text-secondary" {...props} /> }
