import { useState } from 'react'
import { Link } from 'react-router'
import { MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'
import { todayInIndia } from '@/lib/dates'
import { buttonVariants } from '@/components/ui/button-variants'
import type { FollowupItem, PsychologistDashboardData } from './api'
import { andMore, followupStatus, formatDayMonth, plural, rowClass, smallLabel, utcDate } from './helpers'
import { ActionTile, Card, CardTitle, Chip, DateTile, NeedsActionCard, PanelHeader, PanelStat, PanelStats, SeeAll } from './ui'

const weekdayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' })
const longDayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const smallButton = 'min-h-11 rounded-lg sm:min-h-9'

function FollowupRow({ item, today }: { item: FollowupItem; today: string }) {
  const status = followupStatus(item.next_followup_on, today)
  return (
    <li className={rowClass}>
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-3.5">
        <DateTile date={item.next_followup_on} state={status.state} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link to={`/counseling/${item.client_id}`} className="font-semibold hover:underline">
              {item.name}
            </Link>
            <Chip tone={status.tone}>{status.text}</Chip>
          </div>
          <p className="truncate text-[13px] text-muted-foreground">
            {item.file_no} · {item.sessions_count} {plural(item.sessions_count, 'session')} so far
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {status.state === 'overdue' && (
          <Link
            to={`/counseling/${item.client_id}?reschedule=1`}
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), smallButton)}
          >
            Reschedule
          </Link>
        )}
        <Link to={`/counseling/${item.client_id}/sessions/new`} className={cn(buttonVariants({ size: 'sm' }), smallButton)}>
          Add Day {item.sessions_count + 1}
        </Link>
      </div>
    </li>
  )
}

function FollowupGroup({ title, items, today, titleClass }: { title: string; items: FollowupItem[]; today: string; titleClass?: string }) {
  if (items.length === 0) return null
  return (
    <>
      <h3 className={cn(smallLabel, 'px-5 pt-4 pb-1', titleClass)}>
        {title} · {items.length}
      </h3>
      <ul>
        {items.map((item) => (
          <FollowupRow key={item.client_id} item={item} today={today} />
        ))}
      </ul>
    </>
  )
}

function WeekStrip({
  week,
  today,
  selected,
  onSelect,
}: {
  week: PsychologistDashboardData['week']
  today: string
  selected: string | null
  onSelect: (date: string | null) => void
}) {
  return (
    <div className="px-5 pt-4">
      <h3 className={cn(smallLabel, 'pb-2')}>This week</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {week.map((day) => {
          const isToday = day.date === today
          const isSelected = selected === day.date
          const isPast = day.date < today
          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={isSelected}
              title={`${day.followups_count} ${plural(day.followups_count, 'follow-up')} on ${longDayFormat.format(utcDate(day.date))}`}
              onClick={() => onSelect(isSelected ? null : day.date)}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                isToday ? 'border-primary bg-accent' : 'hover:bg-muted/60',
                isSelected && 'ring-2 ring-primary',
                isPast && !isToday && 'text-muted-foreground',
              )}
            >
              <span className="text-[11px] font-medium">{weekdayFormat.format(utcDate(day.date))}</span>
              <span className="text-base leading-none font-bold tabular-nums">{utcDate(day.date).getUTCDate()}</span>
              <span
                className={cn(
                  'mt-0.5 min-w-5 rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
                  day.followups_count > 0 ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {day.followups_count}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function FollowupsPanel({ data, today }: { data: PsychologistDashboardData; today: string }) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const { overdue, today: dueToday, next_7_days: next } = data.followups
  const filteredToday = selectedDay ? dueToday.filter((f) => f.next_followup_on === selectedDay) : dueToday
  const filteredNext = selectedDay ? next.filter((f) => f.next_followup_on === selectedDay) : next
  const nothingDue = overdue.length === 0 && dueToday.length === 0 && next.length === 0
  const nothingOnDay = selectedDay !== null && filteredToday.length === 0 && filteredNext.length === 0

  return (
    <section aria-labelledby="dash-followups" className="overflow-hidden rounded-2xl border bg-card pb-3">
      <PanelHeader
        id="dash-followups"
        title="My follow-ups"
        icon={MessageSquare}
        iconClass="bg-accent text-primary"
        link={<SeeAll to="/counseling">All clients</SeeAll>}
      />
      <PanelStats>
        <PanelStat value={data.counts.active_clients} label="Active clients" to="/counseling" />
        <PanelStat value={data.counts.sessions_this_week} label="Sessions this week" to="/counseling" />
        <PanelStat
          value={data.counts.no_day_1}
          label="Day 1 not written"
          to="/counseling"
          valueClass={data.counts.no_day_1 > 0 ? 'text-amber-700' : undefined}
        />
      </PanelStats>

      <WeekStrip week={data.week} today={today} selected={selectedDay} onSelect={setSelectedDay} />

      {selectedDay && (
        <p className="flex flex-wrap items-center gap-x-2 px-5 pt-3 text-sm text-muted-foreground">
          Showing follow-ups on <span className="font-semibold text-foreground">{longDayFormat.format(utcDate(selectedDay))}</span>
          <button
            type="button"
            onClick={() => setSelectedDay(null)}
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline sm:min-h-8"
          >
            Show all
          </button>
        </p>
      )}

      {nothingDue ? (
        <p className="px-5 pt-4 pb-2 text-sm text-muted-foreground">Nothing due today. Next follow-ups will appear here.</p>
      ) : nothingOnDay ? (
        <p className="px-5 pt-4 pb-2 text-sm text-muted-foreground">No follow-ups on this day.</p>
      ) : (
        <>
          {!selectedDay && <FollowupGroup title="Overdue" items={overdue} today={today} titleClass="text-red-700" />}
          <FollowupGroup title="Today" items={filteredToday} today={today} titleClass="text-amber-800" />
          <FollowupGroup title="Next 7 days" items={filteredNext} today={today} />
        </>
      )}
    </section>
  )
}

function Day1Card({ items }: { items: PsychologistDashboardData['no_day_1'] }) {
  return (
    <Card aria-labelledby="dash-day1" className="p-5">
      <CardTitle id="dash-day1">Day 1 not written yet</CardTitle>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Every client has a Day 1 session.</p>
      ) : (
        <ul className="-mx-5">
          {items.map((client) => (
            <li key={client.client_id} className={cn(rowClass, 'border-t first:border-t-0')}>
              <div className="min-w-0 flex-1 basis-40">
                <Link to={`/counseling/${client.client_id}`} className="font-semibold hover:underline">
                  {client.name}
                </Link>
                <p className="truncate text-[13px] text-muted-foreground">
                  {client.file_no} · enrolled {formatDayMonth(client.enrolled_on)}
                </p>
              </div>
              <Link to={`/counseling/${client.client_id}/sessions/new`} className={cn(buttonVariants({ size: 'sm' }), smallButton)}>
                Write Day 1
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function NotSeenCard({ items }: { items: PsychologistDashboardData['not_seen_30_days'] }) {
  return (
    <Card aria-labelledby="dash-not-seen" className="p-5">
      <CardTitle id="dash-not-seen">Not seen in 30+ days</CardTitle>
      <ul className="-mx-5">
        {items.map((c) => (
          <li key={c.client_id} className={cn(rowClass, 'border-t first:border-t-0')}>
            <div className="min-w-0 flex-1 basis-40">
              <Link to={`/counseling/${c.client_id}`} className="font-semibold hover:underline">
                {c.name}
              </Link>
              <p className="truncate text-[13px] text-muted-foreground">{c.file_no}</p>
            </div>
            <Chip tone="neutral">Last seen {formatDayMonth(c.last_activity_on)}</Chip>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function PsychologistDashboard({ data }: { data: PsychologistDashboardData }) {
  const today = todayInIndia()
  const { overdue, today: dueToday, next_7_days: next } = data.followups
  const firstNoDay1 = data.no_day_1[0]
  const firstNotSeen = data.not_seen_30_days[0]

  return (
    <div className="space-y-6">
      <NeedsActionCard>
        <ActionTile
          count={overdue.length}
          label={overdue.length === 1 ? 'Follow-up overdue' : 'Follow-ups overdue'}
          line={
            overdue[0]
              ? `${overdue[0].name} · since ${formatDayMonth(overdue[0].next_followup_on)}${andMore(overdue.length - 1)}`
              : 'None overdue'
          }
          to="/counseling"
          tone="red"
        />
        <ActionTile
          count={dueToday.length}
          label="Follow-ups due today"
          line={
            dueToday[0]
              ? `${dueToday[0].name}${andMore(dueToday.length - 1)}`
              : next[0]
                ? `Next: ${next[0].name}, ${formatDayMonth(next[0].next_followup_on)}`
                : 'Nothing else this week'
          }
          to="/counseling"
          tone="amber"
        />
        <ActionTile
          count={data.counts.no_day_1}
          label="Day 1 not written"
          line={firstNoDay1 ? `${firstNoDay1.name} · enrolled ${formatDayMonth(firstNoDay1.enrolled_on)}${andMore(data.counts.no_day_1 - 1)}` : 'All written'}
          to="/counseling"
          tone="amber"
        />
        <ActionTile
          count={data.not_seen_30_days.length}
          label="Not seen in 30+ days"
          line={firstNotSeen ? `${firstNotSeen.name}${andMore(data.not_seen_30_days.length - 1)}` : 'Everyone seen recently'}
          to="/counseling"
          tone="blue"
        />
      </NeedsActionCard>

      <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <FollowupsPanel data={data} today={today} />
        <div className="space-y-6">
          <Day1Card items={data.no_day_1} />
          {data.not_seen_30_days.length > 0 && <NotSeenCard items={data.not_seen_30_days} />}
        </div>
      </div>
    </div>
  )
}
