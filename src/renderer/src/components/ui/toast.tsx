import { Toast } from '@base-ui/react/toast'
import { CheckCircle2, CircleAlert, X } from 'lucide-react'
import type { ReactElement } from 'react'

const toastManager = Toast.createToastManager()

/** Global, shadcn-style toast API backed by the project's Base UI primitive. */
export const toast = {
  success: (title: string): string => toastManager.add({ title, type: 'success' }),
  error: (title: string): string => toastManager.add({ title, type: 'error' })
}

export function Toaster(): ReactElement {
  return <Toast.Provider toastManager={toastManager} timeout={4_000} limit={3}><Toast.Portal><Toast.Viewport className="fixed right-5 bottom-5 z-100 w-[min(22rem,calc(100vw-2.5rem))]" aria-label="Notifications"><ToastList /></Toast.Viewport></Toast.Portal></Toast.Provider>
}

function ToastList(): ReactElement {
  const { toasts } = Toast.useToastManager()
  return <>{toasts.map((item) => <Toast.Root key={item.id} toast={item} className="absolute right-0 bottom-0 w-full origin-bottom rounded-lg border border-ui-border bg-ui-surface-raised shadow-lg shadow-ui-scrim/30 transition-[transform,opacity,height] duration-200 data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0"><Toast.Content className="flex items-center gap-3 p-3"><ToastIcon type={item.type} /><div className="min-w-0 flex-1"><Toast.Title className="text-xs font-medium text-ui-text" /><Toast.Description className="mt-0.5 text-xs text-ui-text-muted" /></div><Toast.Close aria-label="Dismiss notification" className="grid size-6 shrink-0 place-items-center rounded-md text-ui-text-muted transition hover:bg-ui-control-hover hover:text-ui-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"><X className="size-3.5" aria-hidden="true" /></Toast.Close></Toast.Content></Toast.Root>)}</>
}

function ToastIcon({ type }: { type?: string }): ReactElement {
  return type === 'error'
    ? <CircleAlert className="size-4 shrink-0 text-ui-danger" aria-hidden="true" />
    : <CheckCircle2 className="size-4 shrink-0 text-ui-success" aria-hidden="true" />
}
