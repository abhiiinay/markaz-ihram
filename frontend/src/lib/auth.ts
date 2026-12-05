import { useQuery } from '@tanstack/react-query'
import { fetchMe, type Role, type StaffGender } from './api'

/** All roles land on /dashboard after login. */
export const homeFor: Record<Role, string> = {
  admin: '/dashboard',
  psychologist: '/dashboard',
  teacher: '/dashboard',
}

export const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  psychologist: 'Counseling psychologist',
  teacher: 'Remedial teacher',
}

export const staffGenderLabels: Record<StaffGender, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
}

/** The logged-in user. Fails (401) when nobody is logged in. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}
