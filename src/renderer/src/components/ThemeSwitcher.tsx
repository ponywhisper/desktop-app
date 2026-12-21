import { Moon, Sun } from 'lucide-react'
import { type ReactElement } from 'react'
import type { ThemeMode } from '../lib/theme'

export function ThemeSwitcher({ lightLabel, darkLabel, isDark, onThemeModeChange }: { lightLabel: string; darkLabel: string; isDark: boolean; onThemeModeChange: (mode: ThemeMode) => void }): ReactElement {
  const label = isDark ? lightLabel : darkLabel
  return <button type="button" aria-pressed={!isDark} aria-label={label} title={label} onClick={() => onThemeModeChange(isDark ? 'light' : 'dark')} className="flat-button grid size-8 place-items-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus">
    {isDark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
  </button>
}
