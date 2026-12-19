// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Toaster, toast } from '../../../src/renderer/src/components/ui/toast'

describe('Toaster', () => {
  afterEach(cleanup)

  it('renders success and error notifications from the global toast API', () => {
    render(<Toaster />)

    act(() => { toast.success('Настройки сохранены.') })
    expect(screen.getByText('Настройки сохранены.')).toBeTruthy()

    act(() => { toast.error('Не удалось сохранить настройки.') })
    expect(screen.getByText('Не удалось сохранить настройки.')).toBeTruthy()
  })
})
