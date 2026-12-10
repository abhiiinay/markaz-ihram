import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Settings } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDate, todayInIndia } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import ConfirmDialog from '@/components/ConfirmDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { createHoliday, deleteHoliday, getSettings, listHolidays, updateSettings, type Holiday, type PortalSettings } from './api'

export default function SettingsPage() {
  usePageTitle('Settings')
  const queryClient = useQueryClient()
  const today = todayInIndia()
  const currentYear = Number(today.slice(0, 4))

  const [year, setYear] = useState(currentYear)

  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [holidayNotice, setHolidayNotice] = useState<string | null>(null)
  const [holidayError, setHolidayError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Holiday | null>(null)

  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  const holidaysQuery = useQuery({ queryKey: ['holidays', year], queryFn: () => listHolidays(year) })

  const addHoliday = useMutation({
    mutationFn: () => createHoliday({ date: holidayDate, name: holidayName.trim() }),
    onSuccess: async (created) => {
      setHolidayDate('')
      setHolidayName('')
      setHolidayError(null)
      setHolidayNotice(`Added holiday ${formatDate(created.date) ?? created.date}, ${created.name}.`)
      await queryClient.invalidateQueries({ queryKey: ['holidays'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => {
      const fields = getFieldErrors(e)
      const first = fields ? Object.values(fields)[0]?.[0] : null
      setHolidayNotice(null)
      setHolidayError(first ?? getErrorMessage(e))
    },
  })

  const removeHoliday = useMutation({
    mutationFn: (id: number) => deleteHoliday(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['holidays'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setHolidayError(null)
      setHolidayNotice('Holiday removed.')
    },
    onError: (e) => setHolidayError(getErrorMessage(e)),
    onSettled: () => setRemoving(null),
  })

  const sortedHolidays = holidaysQuery.data
    ? [
        ...holidaysQuery.data.filter((h) => h.date >= today),
        ...holidaysQuery.data.filter((h) => h.date < today),
      ]
    : []

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
          <Settings className="size-[22px]" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">Portal defaults and clinic holidays.</p>
        </div>
      </div>

      {/* General settings */}
      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="text-lg font-semibold">General</h2>

        {settingsQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : settingsQuery.isError ? (
          <ErrorNotice>{getErrorMessage(settingsQuery.error)}</ErrorNotice>
        ) : (
          <GeneralSettingsForm saved={settingsQuery.data} />
        )}
      </section>

      {/* Holidays */}
      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Holidays</h2>
            <p className="text-xs text-muted-foreground">
              Holidays work like Sundays: they don’t count towards the diary gap, and no reminder emails go out. Add each year’s holidays in advance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setYear((y) => y - 1)}>
              {year - 1}
            </Button>
            <span className="min-w-12 text-center text-sm font-semibold">{year}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setYear((y) => y + 1)}>
              {year + 1}
            </Button>
          </div>
        </div>

        {holidayNotice && <SuccessNotice>{holidayNotice}</SuccessNotice>}
        {holidayError && <ErrorNotice>{holidayError}</ErrorNotice>}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (holidayDate && holidayName.trim()) addHoliday.mutate()
          }}
          className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]"
        >
          <Input
            type="date"
            aria-label="Holiday date"
            value={holidayDate}
            onChange={(e) => setHolidayDate(e.target.value)}
            required
          />
          <Input
            type="text"
            aria-label="Holiday name"
            placeholder="Holiday name (e.g. Christmas)"
            value={holidayName}
            onChange={(e) => setHolidayName(e.target.value)}
            maxLength={120}
            required
          />
          <Button type="submit" size="lg" disabled={addHoliday.isPending}>
            {addHoliday.isPending ? 'Adding…' : 'Add holiday'}
          </Button>
        </form>

        {holidaysQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : holidaysQuery.isError ? (
          <ErrorNotice>{getErrorMessage(holidaysQuery.error)}</ErrorNotice>
        ) : sortedHolidays.length === 0 ? (
          <p className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
            No holidays recorded for {year}.
          </p>
        ) : (
          <div className="divide-y rounded-lg border">
            {sortedHolidays.map((holiday) => {
              const isPast = holiday.date < today
              return (
                <div
                  key={holiday.id}
                  className={cn('flex flex-wrap items-center justify-between gap-3 px-4 py-3', isPast && 'text-muted-foreground opacity-65')}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{holiday.name}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(holiday.date) ?? holiday.date}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRemoving(holiday)}
                    className="min-h-11 sm:min-h-8"
                  >
                    Delete
                  </Button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={removing !== null}
        title="Remove holiday?"
        description={removing ? `${removing.name} (${formatDate(removing.date) ?? removing.date}) will be removed from the holiday list.` : ''}
        confirmLabel="Remove"
        destructive
        onConfirm={() => removing && removeHoliday.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  )
}

/** The General settings, filled from the saved values when the page opens. */
function GeneralSettingsForm({ saved }: { saved: PortalSettings }) {
  const queryClient = useQueryClient()
  const [timeoutMinutes, setTimeoutMinutes] = useState(String(saved.session_timeout_minutes))
  const [diaryGapDays, setDiaryGapDays] = useState(String(saved.diary_gap_days))
  const [skipSundays, setSkipSundays] = useState(saved.skip_sundays)
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)

  const saveSettings = useMutation({
    mutationFn: () =>
      updateSettings({
        session_timeout_minutes: Number(timeoutMinutes),
        diary_gap_days: Number(diaryGapDays),
        skip_sundays: skipSundays,
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['settings'], updated)
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setSettingsError(null)
      setSettingsNotice('Settings saved.')
    },
    onError: (e) => {
      const fields = getFieldErrors(e)
      const first = fields ? Object.values(fields)[0]?.[0] : null
      setSettingsNotice(null)
      setSettingsError(first ?? getErrorMessage(e))
    },
  })

  return (
    <>
      {settingsNotice && <SuccessNotice>{settingsNotice}</SuccessNotice>}
      {settingsError && <ErrorNotice>{settingsError}</ErrorNotice>}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          saveSettings.mutate()
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="session-timeout">Session timeout (minutes)</Label>
          <Input
            id="session-timeout"
            type="number"
            min={5}
            max={240}
            value={timeoutMinutes}
            onChange={(e) => setTimeoutMinutes(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Logs staff out automatically after this many minutes without activity (5–240).
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="diary-gap">Diary gap (working days)</Label>
          <Input
            id="diary-gap"
            type="number"
            min={1}
            max={14}
            value={diaryGapDays}
            onChange={(e) => setDiaryGapDays(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Flags an in-progress training as needing attention after this many working days without a diary entry (1–14).
          </p>
        </div>

        <div className="space-y-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={skipSundays}
              onChange={(e) => setSkipSundays(e.target.checked)}
              className="size-4 accent-foreground"
            />
            Skip Sundays
          </label>
          <p className="text-xs text-muted-foreground">
            Sundays are not working days: they don’t count towards the diary gap, and no reminder emails go out on Sundays.
          </p>
        </div>

        <Button type="submit" size="lg" disabled={saveSettings.isPending}>
          {saveSettings.isPending ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </>
  )
}
