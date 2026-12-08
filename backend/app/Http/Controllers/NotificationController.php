<?php

namespace App\Http\Controllers;

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Http\Resources\ActivityResource;
use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class NotificationController extends Controller
{
    public function index(Request $request): array
    {
        /** @var User $user */
        $user = $request->user();

        return match ($user->role) {
            Role::Admin => ['items' => $this->forAdmin()],
            Role::Psychologist => ['items' => $this->forPsychologist($user)],
            Role::Teacher => ['items' => $this->forTeacher($user)],
        };
    }

    /**
     * Admin: new student registered, new client registered, training begun/completed,
     * and counseling session/case closed/reopened events.
     *
     * @return list<array<string, mixed>>
     */
    private function forAdmin(): array
    {
        $activities = Activity::query()
            ->with(['causer', 'subject'])
            ->where(function ($q) {
                $q->where(function ($sub) {
                    $sub->where('subject_type', RemedialStudent::class)->where('event', 'created');
                })->orWhere(function ($sub) {
                    $sub->where('subject_type', CounselingClient::class)->where('event', 'created');
                })->orWhere(function ($sub) {
                    $sub->where('subject_type', TrainingRecord::class)->whereIn('event', ['created', 'updated']);
                })->orWhere(function ($sub) {
                    $sub->where('subject_type', CounselingSession::class)->where('event', 'created');
                })->orWhere(function ($sub) {
                    $sub->where('subject_type', CounselingClient::class)->where('event', 'updated');
                });
            })
            ->orderByDesc('id')
            ->limit(40)
            ->get();

        $items = [];
        foreach ($activities as $activity) {
            $data = ActivityResource::make($activity)->resolve();
            $summary = (string) ($data['summary'] ?? '');

            // Filter updates to only training status changes (completed/reopened/discontinued)
            // and counseling case close/reopen events.
            if ($activity->event === 'updated') {
                $isTrainingStatus = $activity->subject_type === TrainingRecord::class
                    && (str_starts_with($summary, 'Submitted ') || str_starts_with($summary, 'Completed ') || str_starts_with($summary, 'Reopened ') || str_starts_with($summary, 'Discontinued '));
                $isCaseStatus = $activity->subject_type === CounselingClient::class
                    && (str_starts_with($summary, 'Closed case ') || str_starts_with($summary, 'Reopened case '));

                if (! $isTrainingStatus && ! $isCaseStatus) {
                    continue;
                }
            }

            $record = $data['record'] ?? null;
            $to = match ($record['type'] ?? null) {
                'counseling' => "/counseling/{$record['id']}",
                'training' => "/training/{$record['id']}",
                'assessment' => "/assessments/{$record['id']}",
                'staff' => "/staff/{$record['id']}",
                default => $activity->subject_type === RemedialStudent::class ? '/assessments' : '/activity',
            };

            $tone = match (true) {
                str_starts_with($summary, 'Completed '), str_starts_with($summary, 'Closed case ') => 'success',
                default => 'default',
            };

            $items[] = [
                'id' => "activity-{$data['id']}",
                'title' => $summary,
                'subtitle' => $data['who']['name'] ?? 'System',
                'to' => $to,
                'at' => $data['at'],
                'tone' => $tone,
            ];

            if (count($items) >= 15) {
                break;
            }
        }

        return $items;
    }

    /**
     * Counseling psychologist: follow-ups overdue, due today, and due in the next 7 days.
     *
     * @return list<array<string, mixed>>
     */
    private function forPsychologist(User $user): array
    {
        $today = Carbon::today('Asia/Kolkata');
        $todayStr = $today->toDateString();
        $weekEndStr = $today->copy()->addDays(7)->toDateString();

        $clients = CounselingClient::query()
            ->visibleTo($user)
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', $weekEndStr)
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(15)
            ->get();

        return $clients->map(function (CounselingClient $client) use ($todayStr): array {
            $dueStr = $client->next_followup_on->toDateString();
            $formatted = $client->next_followup_on->format('j M Y');

            if ($dueStr < $todayStr) {
                $title = "Overdue follow-up: {$client->name}";
                $subtitle = "{$client->file_no} · Was due {$formatted}";
                $tone = 'danger';
            } elseif ($dueStr === $todayStr) {
                $title = "Follow-up due today: {$client->name}";
                $subtitle = "{$client->file_no} · Scheduled today";
                $tone = 'warning';
            } else {
                $title = "Upcoming follow-up: {$client->name}";
                $subtitle = "{$client->file_no} · Due {$formatted}";
                $tone = 'default';
            }

            return [
                'id' => "followup-{$client->id}-{$dueStr}",
                'title' => $title,
                'subtitle' => $subtitle,
                'to' => "/counseling/{$client->id}",
                'at' => $dueStr,
                'tone' => $tone,
            ];
        })->values()->all();
    }

    /**
     * Remedial teacher: diary reminders for in-progress trainings (overdue working days or missing today).
     *
     * @return list<array<string, mixed>>
     */
    private function forTeacher(User $user): array
    {
        $today = Carbon::today('Asia/Kolkata');
        $todayStr = $today->toDateString();
        $gapDays = Settings::get('diary_gap_days');

        $records = TrainingRecord::query()
            ->visibleTo($user)
            ->where('status', TrainingStatus::InProgress)
            ->with(['student', 'days'])
            ->orderBy('id')
            ->get();

        $overdue = [];
        $todayReminders = [];

        foreach ($records as $record) {
            $lastEntry = $record->days->max('entry_date');
            $hasToday = $lastEntry?->toDateString() === $todayStr;
            $workingDays = WorkingDays::between($lastEntry ?? $record->started_on, $today);

            if ($workingDays >= $gapDays) {
                $overdue[] = [
                    'id' => "diary-gap-{$record->id}-{$todayStr}",
                    'title' => "Diary overdue: {$record->student->name}",
                    'subtitle' => "{$record->subject->label()} · No entry for {$workingDays} working days",
                    'to' => "/training/{$record->id}",
                    'at' => $todayStr,
                    'tone' => 'danger',
                ];
            } elseif (! $hasToday) {
                $todayReminders[] = [
                    'id' => "diary-today-{$record->id}-{$todayStr}",
                    'title' => "Diary reminder: {$record->student->name}",
                    'subtitle' => "{$record->subject->label()} · Today's diary not written yet",
                    'to' => "/training/{$record->id}",
                    'at' => $todayStr,
                    'tone' => 'warning',
                ];
            }
        }

        return array_slice([...$overdue, ...$todayReminders], 0, 15);
    }
}

