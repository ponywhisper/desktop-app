import type { LucideIcon } from 'lucide-react'

export type SettingsSectionId = 'general' | 'context' | 'answers' | 'models' | 'keys' | 'history' | 'updates'

export type SettingsSection = { id: SettingsSectionId; label: string; description: string; Icon: LucideIcon; hasNotification?: boolean }
