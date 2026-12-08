import { renderHook } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { usePageTitle } from './pageTitle'

beforeEach(() => {
  document.title = 'Markaz IHRAM'
})

test('puts the name in the tab', () => {
  renderHook(() => usePageTitle('Aby Thomas'))
  expect(document.title).toBe('Aby Thomas | Markaz IHRAM')
})

test('keeps the plain name while the title is still loading, then switches', () => {
  const { rerender } = renderHook(({ title }: { title?: string }) => usePageTitle(title), {
    initialProps: { title: undefined as string | undefined },
  })
  expect(document.title).toBe('Markaz IHRAM')

  rerender({ title: 'Aby Thomas' })
  expect(document.title).toBe('Aby Thomas | Markaz IHRAM')
})

test('goes back to the plain name when the page is left', () => {
  const { unmount } = renderHook(() => usePageTitle('Aby Thomas'))
  unmount()
  expect(document.title).toBe('Markaz IHRAM')
})
