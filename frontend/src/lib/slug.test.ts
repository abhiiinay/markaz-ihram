import { expect, test } from 'vitest'
import { parseId, slugify, withSlug } from './slug'

test('turns a name into a web-friendly slug', () => {
  expect(slugify('Fathima Rahman')).toBe('fathima-rahman')
  expect(slugify("  Dr. Salim  K.P. (Senior) ")).toBe('dr-salim-k-p-senior')
  expect(slugify('Aby   Thomas')).toBe('aby-thomas')
})

test('keeps names written in other scripts', () => {
  expect(slugify('ഫാത്തിമ റഹ്മാൻ')).toBe('ഫാത്തിമ-റഹ്മാൻ')
})

test('never makes an overlong address', () => {
  const slug = slugify('A'.repeat(200))
  expect(slug.length).toBeLessThanOrEqual(60)
})

test('puts the id first, so the name can repeat or change safely', () => {
  expect(withSlug(6, 'Fathima Rahman')).toBe('6-fathima-rahman')
  expect(withSlug(6, '')).toBe('6')
  expect(withSlug(6, null)).toBe('6')
  expect(withSlug(6, '???')).toBe('6')
})

test('reads the id from either kind of address', () => {
  expect(parseId('6')).toBe(6)
  expect(parseId('6-fathima-rahman')).toBe(6)
  expect(parseId('120-aby')).toBe(120)
  expect(parseId('fathima-6')).toBeNaN()
  expect(parseId('6abc')).toBeNaN()
  expect(parseId(undefined)).toBeNaN()
})

test('file and registration numbers make readable addresses', () => {
  expect(withSlug(12, 'CN-2026-0012')).toBe('12-cn-2026-0012')
  expect(withSlug(4, 'RM-2026-0005')).toBe('4-rm-2026-0005')
  expect(parseId('12-cn-2026-0012')).toBe(12)
})
