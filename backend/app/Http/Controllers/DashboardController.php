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
use App\Models\RemedialAssessmentResult;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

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
        $weekEnd = $today->copy()->addDays(7)->toDateString();
        $todayDate = $today->toDateString();

        $counselingCounts = CounselingClient::query()
            ->selectRaw("
                COUNT(CASE WHEN status = ? THEN 1 END) as active_count,
                COUNT(CASE WHEN status = ? THEN 1 END) as closed_count,
                COUNT(CASE WHEN status = ? AND sessions_count = 0 THEN 1 END) as no_day_1_count
            ", [CaseStatus::Active->value, CaseStatus::Closed->value, CaseStatus::Active->value])
            ->first();

        $trainingCounts = TrainingRecord::query()
            ->selectRaw("
                COUNT(CASE WHEN status = ? THEN 1 END) as in_progress_count,
                COUNT(CASE WHEN status = ? THEN 1 END) as completed_count
            ", [TrainingStatus::InProgress->value, TrainingStatus::Completed->value])
            ->first();

        $staffCounts = User::query()
            ->selectRaw("
                COUNT(CASE WHEN is_active = 1 THEN 1 END) as active_count,
                COUNT(CASE WHEN is_active = 0 THEN 1 END) as inactive_count,
                COUNT(CASE WHEN role = ? THEN 1 END) as psychologists_count,
                COUNT(CASE WHEN role = ? THEN 1 END) as teachers_count
            ", [Role::Psychologist->value, Role::Teacher->value])
            ->first();

        $followupCounts = CounselingClient::query()
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', $weekEnd)
            ->selectRaw("
                COUNT(CASE WHEN next_followup_on < ? THEN 1 END) as overdue_count,
                COUNT(CASE WHEN next_followup_on = ? THEN 1 END) as today_count,
                COUNT(CASE WHEN next_followup_on > ? THEN 1 END) as week_count
            ", [$todayDate, $todayDate, $todayDate])
            ->first();

        $followupItems = CounselingClient::query()
            ->with('psychologist:id,name')
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', $weekEnd)
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn (CounselingClient $client) => $this->mapFollowup($client, includePsychologist: true))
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
                    'waiting_for_training' => RemedialAssessmentResult::query()->awaitingTraining($user)->count(),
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
            'training' => [
                'in_progress_count' => $sortedTraining->count(),
                'needs_attention_count' => $needsAttentionCount,
                'items' => DashboardTrainingItemResource::collection($sortedTraining->take(10))->resolve(),
            ],
            'recent_activity' => ActivityResource::collection($recentActivity)->resolve(),
        ];
    }

    private function psychologistDashboard(User $user): array
    {
        $today = today();
        $todayDate = $today->toDateString();
        $weekEnd = $today->copy()->addDays(7)->toDateString();
        $monday = $today->copy()->startOfWeek()->toDateString();

        $clientCounts = CounselingClient::query()
            ->visibleTo($user)
            ->selectRaw("
                COUNT(CASE WHEN status = ? THEN 1 END) as active_count,
                COUNT(CASE WHEN status = ? AND sessions_count = 0 THEN 1 END) as no_day_1_count
            ", [CaseStatus::Active->value, CaseStatus::Active->value])
            ->first();

        $sessionsThisWeek = CounselingSession::query()
            ->whereHas('client', fn ($q) => $q->visibleTo($user))
            ->whereDate('held_on', '>=', $monday)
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
            'no_day_1' => $noDay1,
        ];
    }

    private function teacherDashboard(User $user): array
    {
        $today = today();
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

        $inProgressSorted = $rest
            ->sortByDesc(fn (TrainingRecord $r) => $r->last_entry_on ?? $r->started_on->toDateString())
            ->values();

        $completedThisMonth = TrainingRecord::query()
            ->visibleTo($user)
            ->where('status', TrainingStatus::Completed)
            ->whereBetween('completed_at', [$monthStart, $monthEnd])
            ->count();

        $awaitingRows = RemedialAssessmentResult::query()
            ->awaitingTraining($user)
            ->with('assessment.student:id,reg_no,name')
            ->get()
            ->sortByDesc(fn (RemedialAssessmentResult $r) => $r->assessment->assessed_on->timestamp.sprintf('%010d', $r->assessment_id))
            ->values();

        return [
            'role' => Role::Teacher->value,
            'counts' => [
                'students' => RemedialStudent::query()->visibleTo($user)->count(),
                'training_in_progress' => $inProgressRecords->count(),
                'needs_attention' => $needsAttentionSorted->count(),
                'completed_this_month' => $completedThisMonth,
                'waiting_for_training' => $awaitingRows->count(),
            ],
            'needs_attention' => DashboardTrainingItemResource::collection($needsAttentionSorted->take(20))->resolve(),
            'in_progress' => DashboardTrainingItemResource::collection($inProgressSorted->take(20))->resolve(),
            'waiting_for_training' => $awaitingRows->take(20)->map(fn (RemedialAssessmentResult $r) => [
                'assessment_id' => $r->assessment_id,
                'assessed_on' => $r->assessment->assessed_on->toDateString(),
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
