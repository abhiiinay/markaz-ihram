<?php

namespace App\Http\Controllers;

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Http\Resources\ActivityResource;
use App\Http\Resources\DashboardTrainingItemResource;
use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\Holiday;
use App\Models\RemedialAssessment;
use App\Models\RemedialAssessmentResult;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Role-based dashboard summaries. Returns only counts, dates, file numbers,
 * subjects and names — never clinical or narrative text.
 */
class DashboardController extends Controller
{
    public function show(Request $request)
    {
        $user = $request->user();

        $payload = match ($user->role) {
            Role::Admin => $this->adminDashboard($user),
            Role::Psychologist => $this->psychologistDashboard($user),
            Role::Teacher => $this->teacherDashboard($user),
        };

        return response()->json(['data' => $payload]);
    }

    private function adminDashboard(User $user): array
    {
        $today = today();
        $todayDate = $today->toDateString();
        $weekEnd = $today->copy()->addDays(7)->toDateString();
        $lostCutoff = $today->copy()->subDays(14)->toDateString();

        $counselingCounts = CounselingClient::query()
            ->selectRaw('
                COUNT(CASE WHEN status = ? THEN 1 END) as active_count,
                COUNT(CASE WHEN status = ? THEN 1 END) as closed_count,
                COUNT(CASE WHEN status = ? AND sessions_count = 0 THEN 1 END) as no_day_1_count
            ', [CaseStatus::Active->value, CaseStatus::Closed->value, CaseStatus::Active->value])
            ->first();

        $trainingCounts = TrainingRecord::query()
            ->selectRaw('
                COUNT(CASE WHEN status = ? THEN 1 END) as in_progress_count,
                COUNT(CASE WHEN status = ? THEN 1 END) as completed_count
            ', [TrainingStatus::InProgress->value, TrainingStatus::Completed->value])
            ->first();

        $staffCounts = User::query()
            ->selectRaw('
                COUNT(CASE WHEN is_active = 1 THEN 1 END) as active_count,
                COUNT(CASE WHEN is_active = 0 THEN 1 END) as inactive_count,
                COUNT(CASE WHEN role = ? THEN 1 END) as psychologists_count,
                COUNT(CASE WHEN role = ? THEN 1 END) as teachers_count
            ', [Role::Psychologist->value, Role::Teacher->value])
            ->first();

        // Keep 14+ days overdue clients in lost_to_followup, not in normal followups.
        $followupCounts = CounselingClient::query()
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '>', $lostCutoff)
            ->whereDate('next_followup_on', '<=', $weekEnd)
            ->selectRaw('
                COUNT(CASE WHEN next_followup_on < ? THEN 1 END) as overdue_count,
                COUNT(CASE WHEN next_followup_on = ? THEN 1 END) as today_count,
                COUNT(CASE WHEN next_followup_on > ? THEN 1 END) as week_count
            ', [$todayDate, $todayDate, $todayDate])
            ->first();

        $followupItems = CounselingClient::query()
            ->with('psychologist:id,name')
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '>', $lostCutoff)
            ->whereDate('next_followup_on', '<=', $weekEnd)
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn (CounselingClient $client) => $this->mapFollowup($client, includePsychologist: true))
            ->values();

        $lostQuery = CounselingClient::query()
            ->with('psychologist:id,name')
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', $lostCutoff);

        $lostCount = (clone $lostQuery)->count();
        $lostItems = $lostQuery
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn (CounselingClient $client) => [
                'client_id' => $client->id,
                'file_no' => $client->file_no,
                'name' => $client->name,
                'next_followup_on' => $client->next_followup_on->toDateString(),
                'days_overdue' => (int) $client->next_followup_on->diffInDays($today),
                'psychologist' => [
                    'id' => $client->psychologist->id,
                    'name' => $client->psychologist->name,
                ],
            ])
            ->values();

        $trainingRecords = TrainingRecord::query()
            ->with(['student:id,reg_no,name', 'teacher:id,name'])
            ->withCount('days')
            ->withMax('days as last_entry_on', 'entry_date')
            ->where('status', TrainingStatus::InProgress)
            ->get();

        $gapDays = (int) Settings::get('diary_gap_days');

        $sortedTraining = $trainingRecords
            ->sortByDesc(function (TrainingRecord $record) use ($today, $gapDays) {
                $gap = $this->daysSinceEntry($record, $today);
                $needsAttention = $gap >= $gapDays ? 1 : 0;

                return ($needsAttention * 1_000_000) + $gap;
            })
            ->values();

        $needsAttentionCount = $sortedTraining->filter(fn (TrainingRecord $r) => $this->daysSinceEntry($r, $today) >= $gapDays)->count();

        // On a working day, count training with no diary entry dated today.
        $isWorkingDay = WorkingDays::isWorkingDay($today);
        $notWrittenTodayCount = $isWorkingDay
            ? $trainingRecords->filter(fn (TrainingRecord $r) => $r->started_on->lte($today)
                && (! $r->last_entry_on || Carbon::parse($r->last_entry_on)->toDateString() !== $todayDate))->count()
            : 0;

        $waitingRows = RemedialAssessmentResult::query()
            ->awaitingTraining($user)
            ->with(['assessment.student.teacher:id,name'])
            ->get()
            ->sortBy(fn (RemedialAssessmentResult $r) => $r->assessment->assessed_on->timestamp.sprintf('%010d', $r->assessment_id))
            ->values();

        $recentActivity = Activity::query()
            ->with(['causer', 'subject'])
            ->orderByDesc('id')
            ->limit(10)
            ->get();

        return [
            'role' => Role::Admin->value,
            'counts' => [
                'counseling' => [
                    'active' => (int) ($counselingCounts->active_count ?? 0),
                    'closed' => (int) ($counselingCounts->closed_count ?? 0),
                    'no_day_1' => (int) ($counselingCounts->no_day_1_count ?? 0),
                ],
                'remedial' => [
                    'students' => RemedialStudent::query()->count(),
                    'waiting_for_training' => $waitingRows->count(),
                    'training_in_progress' => (int) ($trainingCounts->in_progress_count ?? 0),
                    'training_completed' => (int) ($trainingCounts->completed_count ?? 0),
                ],
                'staff' => [
                    'active' => (int) ($staffCounts->active_count ?? 0),
                    'inactive' => (int) ($staffCounts->inactive_count ?? 0),
                    'psychologists' => (int) ($staffCounts->psychologists_count ?? 0),
                    'teachers' => (int) ($staffCounts->teachers_count ?? 0),
                ],
            ],
            'followups' => [
                'overdue_count' => (int) ($followupCounts->overdue_count ?? 0),
                'today_count' => (int) ($followupCounts->today_count ?? 0),
                'week_count' => (int) ($followupCounts->week_count ?? 0),
                'items' => $followupItems,
            ],
            'lost_to_followup' => [
                'count' => $lostCount,
                'items' => $lostItems,
            ],
            'training' => [
                'in_progress_count' => $sortedTraining->count(),
                'needs_attention_count' => $needsAttentionCount,
                'not_written_today_count' => $notWrittenTodayCount,
                'is_working_day' => $isWorkingDay,
                'items' => DashboardTrainingItemResource::collection($sortedTraining->take(10))->resolve(),
            ],
            'waiting_for_training' => $waitingRows->take(10)->map(fn (RemedialAssessmentResult $r) => [
                'assessment_id' => $r->assessment_id,
                'assessed_on' => $r->assessment->assessed_on->toDateString(),
                'days_waiting' => (int) $r->assessment->assessed_on->diffInDays($today),
                'subject' => $r->subject,
                'student' => [
                    'id' => $r->assessment->student->id,
                    'reg_no' => $r->assessment->student->reg_no,
                    'name' => $r->assessment->student->name,
                ],
                'teacher' => $r->assessment->student->teacher
                    ? ['id' => $r->assessment->student->teacher->id, 'name' => $r->assessment->student->teacher->name]
                    : null,
            ])->values(),
            'staff_workload' => $this->staffWorkload($today, $trainingRecords, $gapDays),
            'month_comparison' => $this->monthComparison($today),
            'trend_6_months' => $this->trend6Months($today),
            'system' => $this->systemHealth($today),
            'recent_activity' => ActivityResource::collection($recentActivity)->resolve(),
        ];
    }

    private function staffWorkload(Carbon $today, $inProgressTraining, int $gapDays): array
    {
        $todayDate = $today->toDateString();
        $monthStart = $today->copy()->startOfMonth()->toDateString();
        $monthEnd = $today->copy()->endOfMonth()->toDateString();
        $monthStartDt = $today->copy()->startOfMonth()->startOfDay();
        $monthEndDt = $today->copy()->endOfMonth()->endOfDay();

        $psychologists = User::query()
            ->where('role', Role::Psychologist)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'last_login_at']);

        $clientStats = CounselingClient::query()
            ->where('status', CaseStatus::Active)
            ->selectRaw('
                psychologist_id,
                COUNT(*) as active_clients,
                COUNT(CASE WHEN next_followup_on IS NOT NULL AND next_followup_on < ? THEN 1 END) as overdue_followups
            ', [$todayDate])
            ->groupBy('psychologist_id')
            ->get()
            ->keyBy('psychologist_id');

        $sessionStats = CounselingSession::query()
            ->join('counseling_clients', 'counseling_clients.id', '=', 'counseling_sessions.client_id')
            ->whereNull('counseling_clients.deleted_at')
            ->whereDate('counseling_sessions.held_on', '>=', $monthStart)
            ->whereDate('counseling_sessions.held_on', '<=', $monthEnd)
            ->selectRaw('counseling_clients.psychologist_id as psychologist_id, COUNT(*) as sessions_count')
            ->groupBy('counseling_clients.psychologist_id')
            ->pluck('sessions_count', 'psychologist_id');

        $psychRows = $psychologists->map(function (User $u) use ($clientStats, $sessionStats) {
            $stats = $clientStats->get($u->id);

            return [
                'id' => $u->id,
                'name' => $u->name,
                'active_clients' => (int) ($stats->active_clients ?? 0),
                'overdue_followups' => (int) ($stats->overdue_followups ?? 0),
                'sessions_this_month' => (int) ($sessionStats->get($u->id) ?? 0),
                'last_login_at' => $u->last_login_at?->toIso8601String(),
            ];
        })->values();

        $teachers = User::query()
            ->where('role', Role::Teacher)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        $completedStats = TrainingRecord::query()
            ->where('status', TrainingStatus::Completed)
            ->whereBetween('completed_at', [$monthStartDt, $monthEndDt])
            ->selectRaw('teacher_id, COUNT(*) as completed_count')
            ->groupBy('teacher_id')
            ->pluck('completed_count', 'teacher_id');

        $lastDiaryByTeacher = TrainingDay::query()
            ->join('training_records', 'training_records.id', '=', 'training_days.training_record_id')
            ->whereNull('training_records.deleted_at')
            ->selectRaw('training_records.teacher_id as teacher_id, MAX(training_days.entry_date) as last_entry_on')
            ->groupBy('training_records.teacher_id')
            ->pluck('last_entry_on', 'teacher_id');

        $byTeacher = $inProgressTraining->groupBy('teacher_id');

        $teacherRows = $teachers->map(function (User $u) use ($byTeacher, $completedStats, $lastDiaryByTeacher, $today, $gapDays) {
            $records = $byTeacher->get($u->id, collect());
            $needsAttention = $records->filter(fn (TrainingRecord $r) => $this->daysSinceEntry($r, $today) >= $gapDays)->count();
            $lastEntry = $lastDiaryByTeacher->get($u->id);

            return [
                'id' => $u->id,
                'name' => $u->name,
                'in_progress' => $records->count(),
                'needs_attention' => $needsAttention,
                'completed_this_month' => (int) ($completedStats->get($u->id) ?? 0),
                'last_diary_entry_on' => $lastEntry ? Carbon::parse($lastEntry)->toDateString() : null,
            ];
        })->values();

        return [
            'psychologists' => $psychRows,
            'teachers' => $teacherRows,
        ];
    }

    private function monthComparison(Carbon $today): array
    {
        $thisStart = $today->copy()->startOfMonth();
        $thisEnd = $today->copy()->endOfMonth();
        $lastStart = $today->copy()->subMonthNoOverflow()->startOfMonth();
        $lastEnd = $today->copy()->subMonthNoOverflow()->endOfMonth();

        $pair = fn (int $current, int $previous) => [
            'this_month' => $current,
            'last_month' => $previous,
            'diff' => $current - $previous,
        ];

        return [
            'new_clients' => $pair(
                CounselingClient::query()->whereBetween('enrolled_on', [$thisStart->toDateString(), $thisEnd->toDateString()])->count(),
                CounselingClient::query()->whereBetween('enrolled_on', [$lastStart->toDateString(), $lastEnd->toDateString()])->count(),
            ),
            'sessions_held' => $pair(
                CounselingSession::query()->whereBetween('held_on', [$thisStart->toDateString(), $thisEnd->toDateString()])->count(),
                CounselingSession::query()->whereBetween('held_on', [$lastStart->toDateString(), $lastEnd->toDateString()])->count(),
            ),
            'new_students_assessed' => $pair(
                RemedialAssessment::query()->whereBetween('assessed_on', [$thisStart->toDateString(), $thisEnd->toDateString()])->distinct('student_id')->count('student_id'),
                RemedialAssessment::query()->whereBetween('assessed_on', [$lastStart->toDateString(), $lastEnd->toDateString()])->distinct('student_id')->count('student_id'),
            ),
            'training_completed' => $pair(
                TrainingRecord::query()->where('status', TrainingStatus::Completed)->whereBetween('completed_at', [$thisStart->copy()->startOfDay(), $thisEnd->copy()->endOfDay()])->count(),
                TrainingRecord::query()->where('status', TrainingStatus::Completed)->whereBetween('completed_at', [$lastStart->copy()->startOfDay(), $lastEnd->copy()->endOfDay()])->count(),
            ),
            'cases_closed' => $pair(
                CounselingClient::query()->where('status', CaseStatus::Closed)->whereBetween('updated_at', [$thisStart->copy()->startOfDay(), $thisEnd->copy()->endOfDay()])->count(),
                CounselingClient::query()->where('status', CaseStatus::Closed)->whereBetween('updated_at', [$lastStart->copy()->startOfDay(), $lastEnd->copy()->endOfDay()])->count(),
            ),
        ];
    }

    private function trend6Months(Carbon $today): array
    {
        $start = $today->copy()->startOfMonth()->subMonths(5);
        $end = $today->copy()->endOfMonth();

        // Grouped in PHP rather than with DATE_FORMAT, so it also runs on SQLite.
        $clientsByMonth = CounselingClient::query()
            ->whereBetween('enrolled_on', [$start->toDateString(), $end->toDateString()])
            ->pluck('enrolled_on')
            ->countBy(fn ($date) => Carbon::parse($date)->format('Y-m'));

        $studentsByMonth = RemedialStudent::query()
            ->whereBetween('created_at', [$start->copy()->startOfDay(), $end->copy()->endOfDay()])
            ->pluck('created_at')
            ->countBy(fn ($date) => Carbon::parse($date)->format('Y-m'));

        $trend = [];
        for ($i = 0; $i < 6; $i++) {
            $ym = $start->copy()->addMonths($i)->format('Y-m');
            $trend[] = [
                'month' => $ym,
                'new_clients' => (int) ($clientsByMonth->get($ym) ?? 0),
                'new_students' => (int) ($studentsByMonth->get($ym) ?? 0),
            ];
        }

        return $trend;
    }

    private function systemHealth(Carbon $today): array
    {
        $nextHoliday = Holiday::query()
            ->whereDate('date', '>=', $today->toDateString())
            ->orderBy('date')
            ->first();

        return [
            'failed_logins_24h' => Activity::query()
                ->where('log_name', 'auth')
                ->where('event', 'login_failed')
                ->where('created_at', '>=', now()->subHours(24))
                ->count(),
            'staff_not_logged_in_14_days' => User::query()
                ->where('is_active', true)
                ->where(fn ($q) => $q
                    ->whereNull('last_login_at')
                    ->orWhere('last_login_at', '<', now()->subDays(14)))
                ->count(),
            'deleted_records' => CounselingClient::onlyTrashed()->count()
                + RemedialStudent::onlyTrashed()->count()
                + TrainingRecord::onlyTrashed()->count()
                + User::onlyTrashed()->count(),
            'next_holiday' => $nextHoliday ? [
                'date' => $nextHoliday->date->toDateString(),
                'name' => $nextHoliday->name,
            ] : null,
        ];
    }

    private function psychologistDashboard(User $user): array
    {
        $today = today();
        $todayDate = $today->toDateString();
        $weekEnd = $today->copy()->addDays(7)->toDateString();
        $monday = $today->copy()->startOfWeek();
        $sunday = $today->copy()->endOfWeek();
        $staleCutoff = $today->copy()->subDays(30)->toDateString();

        $clientCounts = CounselingClient::query()
            ->visibleTo($user)
            ->selectRaw('
                COUNT(CASE WHEN status = ? THEN 1 END) as active_count,
                COUNT(CASE WHEN status = ? AND sessions_count = 0 THEN 1 END) as no_day_1_count
            ', [CaseStatus::Active->value, CaseStatus::Active->value])
            ->first();

        $sessionsThisWeek = CounselingSession::query()
            ->whereHas('client', fn ($q) => $q->visibleTo($user))
            ->whereDate('held_on', '>=', $monday->toDateString())
            ->whereDate('held_on', '<=', $todayDate)
            ->count();

        $baseFollowups = fn () => CounselingClient::query()
            ->visibleTo($user)
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(20);

        $overdue = $baseFollowups()->whereDate('next_followup_on', '<', $todayDate)->get()
            ->map(fn (CounselingClient $c) => $this->mapFollowup($c, includePsychologist: false))->values();

        $dueToday = $baseFollowups()->whereDate('next_followup_on', '=', $todayDate)->get()
            ->map(fn (CounselingClient $c) => $this->mapFollowup($c, includePsychologist: false))->values();

        $next7Days = $baseFollowups()
            ->whereDate('next_followup_on', '>', $todayDate)
            ->whereDate('next_followup_on', '<=', $weekEnd)
            ->get()
            ->map(fn (CounselingClient $c) => $this->mapFollowup($c, includePsychologist: false))->values();

        $noDay1 = CounselingClient::query()
            ->visibleTo($user)
            ->where('status', CaseStatus::Active)
            ->where('sessions_count', 0)
            ->orderByDesc('enrolled_on')
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(fn (CounselingClient $c) => [
                'client_id' => $c->id,
                'file_no' => $c->file_no,
                'name' => $c->name,
                'enrolled_on' => $c->enrolled_on->toDateString(),
            ])
            ->values();

        $weekCounts = CounselingClient::query()
            ->visibleTo($user)
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '>=', $monday->toDateString())
            ->whereDate('next_followup_on', '<=', $sunday->toDateString())
            ->selectRaw('DATE(next_followup_on) as d, COUNT(*) as total')
            ->groupBy('d')
            ->pluck('total', 'd');

        $week = [];
        for ($i = 0; $i < 7; $i++) {
            $d = $monday->copy()->addDays($i)->toDateString();
            $week[] = [
                'date' => $d,
                'followups_count' => (int) ($weekCounts->get($d) ?? 0),
            ];
        }

        $notSeen30Days = CounselingClient::query()
            ->visibleTo($user)
            ->where('status', CaseStatus::Active)
            ->whereDate('last_activity_on', '<=', $staleCutoff)
            ->orderBy('last_activity_on')
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn (CounselingClient $c) => [
                'client_id' => $c->id,
                'file_no' => $c->file_no,
                'name' => $c->name,
                'last_activity_on' => $c->last_activity_on->toDateString(),
            ])
            ->values();

        return [
            'role' => Role::Psychologist->value,
            'counts' => [
                'active_clients' => (int) ($clientCounts->active_count ?? 0),
                'sessions_this_week' => $sessionsThisWeek,
                'no_day_1' => (int) ($clientCounts->no_day_1_count ?? 0),
            ],
            'followups' => [
                'overdue' => $overdue,
                'today' => $dueToday,
                'next_7_days' => $next7Days,
            ],
            'week' => $week,
            'not_seen_30_days' => $notSeen30Days,
            'no_day_1' => $noDay1,
        ];
    }

    private function teacherDashboard(User $user): array
    {
        $today = today();
        $todayDate = $today->toDateString();
        $monthStart = $today->copy()->startOfMonth()->startOfDay();
        $monthEnd = $today->copy()->endOfMonth()->endOfDay();

        $inProgressRecords = TrainingRecord::query()
            ->visibleTo($user)
            ->with('student:id,reg_no,name')
            ->withCount('days')
            ->withMax('days as last_entry_on', 'entry_date')
            ->where('status', TrainingStatus::InProgress)
            ->get();

        $gapDays = (int) Settings::get('diary_gap_days');

        [$needsAttention, $rest] = $inProgressRecords->partition(
            fn (TrainingRecord $r) => $this->daysSinceEntry($r, $today) >= $gapDays
        );

        $needsAttentionSorted = $needsAttention
            ->sortByDesc(fn (TrainingRecord $r) => $this->daysSinceEntry($r, $today))
            ->values();

        // Records without today's diary entry first, then by latest entry.
        $inProgressSorted = $rest
            ->sortBy(function (TrainingRecord $r) use ($todayDate) {
                $writtenToday = $r->last_entry_on && Carbon::parse($r->last_entry_on)->toDateString() === $todayDate ? 1 : 0;

                return $writtenToday.'-'.($r->last_entry_on ?? '0000-00-00');
            })
            ->values();

        $writtenTodayCount = $inProgressRecords->filter(
            fn (TrainingRecord $r) => $r->last_entry_on && Carbon::parse($r->last_entry_on)->toDateString() === $todayDate
        )->count();

        $completedQuery = TrainingRecord::query()
            ->visibleTo($user)
            ->with('student:id,reg_no,name')
            ->where('status', TrainingStatus::Completed)
            ->whereBetween('completed_at', [$monthStart, $monthEnd])
            ->orderByDesc('completed_at')
            ->orderByDesc('id');

        $completedThisMonthCount = (clone $completedQuery)->count();
        $completedThisMonthList = $completedQuery->limit(20)->get()->map(fn (TrainingRecord $r) => [
            'id' => $r->id,
            'subject' => $r->subject,
            'completed_at' => $r->completed_at?->toDateString(),
            'student' => [
                'id' => $r->student->id,
                'reg_no' => $r->student->reg_no,
                'name' => $r->student->name,
            ],
        ])->values();

        $awaitingRows = RemedialAssessmentResult::query()
            ->awaitingTraining($user)
            ->with('assessment.student:id,reg_no,name')
            ->get()
            ->sortBy(fn (RemedialAssessmentResult $r) => $r->assessment->assessed_on->timestamp.sprintf('%010d', $r->assessment_id))
            ->values();

        return [
            'role' => Role::Teacher->value,
            'counts' => [
                'students' => RemedialStudent::query()->visibleTo($user)->count(),
                'training_in_progress' => $inProgressRecords->count(),
                'needs_attention' => $needsAttentionSorted->count(),
                'completed_this_month' => $completedThisMonthCount,
                'waiting_for_training' => $awaitingRows->count(),
            ],
            'today_checklist' => [
                'written' => $writtenTodayCount,
                'total' => $inProgressRecords->count(),
                'is_working_day' => WorkingDays::isWorkingDay($today),
            ],
            'needs_attention' => DashboardTrainingItemResource::collection($needsAttentionSorted->take(20))->resolve(),
            'in_progress' => DashboardTrainingItemResource::collection($inProgressSorted->take(20))->resolve(),
            'completed_this_month' => $completedThisMonthList,
            'waiting_for_training' => $awaitingRows->take(20)->map(fn (RemedialAssessmentResult $r) => [
                'assessment_id' => $r->assessment_id,
                'assessed_on' => $r->assessment->assessed_on->toDateString(),
                'days_waiting' => (int) $r->assessment->assessed_on->diffInDays($today),
                'subject' => $r->subject,
                'student' => [
                    'id' => $r->assessment->student->id,
                    'reg_no' => $r->assessment->student->reg_no,
                    'name' => $r->assessment->student->name,
                ],
            ])->values(),
        ];
    }

    private function daysSinceEntry(TrainingRecord $record, Carbon $today): int
    {
        $reference = $record->last_entry_on
            ? Carbon::parse($record->last_entry_on)
            : $record->started_on->copy()->startOfDay();

        return WorkingDays::between($reference, $today);
    }

    private function mapFollowup(CounselingClient $client, bool $includePsychologist): array
    {
        $item = [
            'client_id' => $client->id,
            'file_no' => $client->file_no,
            'name' => $client->name,
            'next_followup_on' => $client->next_followup_on->toDateString(),
            'sessions_count' => (int) $client->sessions_count,
        ];

        if ($includePsychologist) {
            $item['psychologist'] = [
                'id' => $client->psychologist->id,
                'name' => $client->psychologist->name,
            ];
        }

        return $item;
    }
}
