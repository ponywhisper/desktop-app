import type { ReactElement } from 'react'
import type { Copy } from '../../lib/i18n'
import type { SettingsSection, SettingsSectionId } from './settings-types'

export function SettingsSidebar({ copy, section, sections, onSectionChange }: { copy: Copy; section: SettingsSectionId; sections: SettingsSection[]; onSectionChange: (section: SettingsSectionId) => void }): ReactElement {
  return <aside className="dialog-chrome-surface flex w-48 shrink-0 flex-col border-r border-ui-border p-2"><p className="px-2.5 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ui-text-muted">{copy.settings}</p><nav className="mt-2 space-y-1" aria-label={copy.settings}>{sections.map(({ id, label, Icon, hasNotification }) => <button key={id} type="button" onClick={() => onSectionChange(id)} aria-current={section === id ? 'page' : undefined} className="ui-nav-item flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ui-focus"><Icon className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 truncate">{label}</span>{hasNotification ? <span aria-hidden="true" className="ml-auto size-1.5 shrink-0 rounded-full bg-ui-notification" /> : null}</button>)}</nav></aside>
}
