import { useEffect, useState } from 'react'

export type ThemeMode = 'system' | 'dark' | 'light'

const storageKey = 'ponywhisper.theme'

function initialThemeMode(): ThemeMode {
  const value = localStorage.getItem(storageKey)
  return value === 'system' || value === 'dark' || value === 'light' ? value : 'system'
}

/** Applies the selected appearance immediately and keeps system mode in sync with the OS. */
export function useThemeMode(): { themeMode: ThemeMode; setThemeMode: (mode: ThemeMode) => void; isDark: boolean } {
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialThemeMode)
  const [isDark, setIsDark] = useState(true)

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const update = (): void => {
      const nextIsDark = themeMode === 'dark' || (themeMode === 'system' && (media?.matches ?? true))
      setIsDark(nextIsDark)
      document.documentElement.classList.toggle('dark', nextIsDark)
    }
    update()
    localStorage.setItem(storageKey, themeMode)
    if (themeMode !== 'system' || !media) return
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [themeMode])

  return { themeMode, setThemeMode, isDark }
}
