<?php

namespace App\Console\Commands;

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\User;
use App\Notifications\FollowUpReminder;
use App\Support\WorkingDays;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('reminders:psychologists')]
#[Description('Email each psychologist their follow-ups due today and any that are overdue')]
class RemindPsychologists extends Command
{
    public function handle(): int
    {
        $today = today();

        if (! WorkingDays::isWorkingDay($today)) {
            $this->info('Not a working day. No reminders sent.');

            return self::SUCCESS;
        }

        // Open cases whose next follow-up is today or already past. Closed and
        // deleted clients never have one due.
        $due = CounselingClient::query()
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', $today)
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->get(['id', 'psychologist_id', 'file_no', 'next_followup_on'])
            ->groupBy('psychologist_id');

        $psychologists = User::query()
            ->where('role', Role::Psychologist)
            ->where('is_active', true)
            ->whereIn('id', $due->keys())
            ->get();

        foreach ($psychologists as $psychologist) {
            [$dueToday, $overdue] = $due[$psychologist->id]
                ->partition(fn (CounselingClient $client) => $client->next_followup_on->isSameDay($today));

            $psychologist->notify(new FollowUpReminder($dueToday->values(), $overdue->values()));
        }

        $count = $psychologists->count();
        $this->info("Reminded {$count} ".($count === 1 ? 'psychologist' : 'psychologists').'.');

        return self::SUCCESS;
    }
}
