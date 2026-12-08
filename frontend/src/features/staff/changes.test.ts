import { expect, test } from 'vitest'
import { buildChanges, describeChanges } from './changes'
import type { StaffFormValues } from './schema'

const saved: StaffFormValues = {
  name: 'Aby',
  email: 'aby@markaz.test',
  phone: '9876543210',
  address: '',
  gender: 'male',
  dob: '',
  role: 'teacher',
  designation: 'Remedial Teacher',
  rci_crr_no: '',
  qualifications: [{ degree: 'B.Ed', institution: 'Calicut University', year: '2015' }],
  work_history: [{ organisation: 'Care Clinic', role: 'Teacher', from_year: '2017', to_year: '' }],
  languages: ['Malayalam'],
}

test('reports no changes for an untouched form', () => {
  expect(buildChanges(structuredClone(saved), saved)).toEqual({})
})

test('reports only the field that changed', () => {
  expect(buildChanges({ ...saved, phone: '9123456780' }, saved)).toEqual({ phone: '9123456780' })
})

test('sends a changed gender', () => {
  expect(buildChanges({ ...saved, gender: 'female' }, saved)).toEqual({ gender: 'female' })
})

test('sends a cleared phone as null', () => {
  expect(buildChanges({ ...saved, phone: '' }, saved)).toEqual({ phone: null })
})

test('sends a whole list when something inside it changed, with years as numbers', () => {
  const edited = { ...saved, qualifications: [{ ...saved.qualifications[0], year: '2016' }] }
  expect(buildChanges(edited, saved)).toEqual({
    qualifications: [{ degree: 'B.Ed', institution: 'Calicut University', year: 2016 }],
  })
})

test('notices an added language and a removed job', () => {
  const edited = { ...saved, languages: ['Malayalam', 'English'], work_history: [] }
  expect(buildChanges(edited, saved)).toEqual({ languages: ['Malayalam', 'English'], work_history: [] })
})

test('describes the changes in words', () => {
  expect(describeChanges({ phone: '1' }, false)).toBe('phone')
  expect(describeChanges({ phone: '1', designation: 'x' }, false)).toBe('phone and designation')
  expect(describeChanges({ phone: '1', designation: 'x' }, true)).toBe('phone, designation and photo')
  expect(describeChanges({}, true)).toBe('photo')
})
