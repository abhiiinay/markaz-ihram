import { expect, test } from 'vitest'
import { bottomItems, isItemActive, navItems, sideItems } from './nav'

const labels = (items: { label: string }[]) => items.map((item) => item.label)
const find = (label: string) => navItems.find((item) => item.label === label)!
const findCompleted = (to: string) => navItems.find((item) => item.to === to)!

test('"Completed" sits right below "Counseling" for the psychologist', () => {
  expect(labels(sideItems('psychologist'))).toEqual(['Dashboard', 'Counseling', 'Completed'])
})

test('"Completed" sits right below "Training" for the remedial teacher', () => {
  expect(labels(sideItems('teacher'))).toEqual(['Dashboard', 'Assessments', 'Training', 'Completed'])
  expect(labels(bottomItems('teacher'))).toEqual(['Dashboard', 'Assessments', 'Training', 'Completed'])
  expect(findCompleted('/training/completed').to).toBe('/training/completed')
})

test('only one of Training and its Completed is highlighted at a time', () => {
  const training = find('Training')
  const completed = findCompleted('/training/completed')
  expect(isItemActive(training, true, '/training')).toBe(true)
  expect(isItemActive(training, true, '/training/12')).toBe(true)
  expect(isItemActive(training, true, '/training/completed')).toBe(false)
  expect(isItemActive(completed, true, '/training/completed')).toBe(true)
})

test('"Completed" sits right below "Counseling" for the admin too', () => {
  const side = labels(sideItems('admin'))
  expect(side[side.indexOf('Counseling') + 1]).toBe('Completed')
})

test('a remedial teacher has no counseling items', () => {
  expect(labels(sideItems('teacher'))).not.toContain('Counseling')
  expect(sideItems('teacher').map((item) => item.to)).not.toContain('/counseling/completed')
})

test('"Completed" opens the completed list', () => {
  expect(findCompleted('/counseling/completed').label).toBe('Completed')
})

test('the phone bar shows "Completed" to the psychologist, but keeps the admin\'s full bar as it was', () => {
  expect(labels(bottomItems('psychologist'))).toContain('Completed')
  expect(labels(bottomItems('admin'))).not.toContain('Completed')
  // Everything else the admin had is still there (both Completed items are computer-only).
  expect(labels(bottomItems('admin'))).toHaveLength(labels(sideItems('admin')).length - 2)
})

test('only one of Counseling and Completed is highlighted at a time', () => {
  const counseling = find('Counseling')
  const completed = findCompleted('/counseling/completed')

  // NavLink says "Counseling" matches every address under /counseling, completed list included.
  expect(isItemActive(counseling, true, '/counseling')).toBe(true)
  expect(isItemActive(counseling, true, '/counseling/new')).toBe(true)
  expect(isItemActive(counseling, true, '/counseling/6-cn-2026-0001')).toBe(true)
  expect(isItemActive(counseling, true, '/counseling/completed')).toBe(false)

  expect(isItemActive(completed, true, '/counseling/completed')).toBe(true)
  expect(isItemActive(completed, false, '/counseling')).toBe(false)
})

test('an item that does not match is never active', () => {
  expect(isItemActive(find('Staff'), false, '/counseling')).toBe(false)
})
