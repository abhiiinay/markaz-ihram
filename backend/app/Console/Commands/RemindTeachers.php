<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Notifications\DiaryReminder;
use App\Support\WorkingDays;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('reminders:teachers')]
#[Description('Email each remedial teacher the diaries they have not written yet today')]
class RemindTeachers extends Command
{
    public function handle(): int
    {
        $today = today();

        if (! WorkingDays::isWorkingDay($today)) {
            $this->info('Not a working day. No reminders sent.');

            return self::SUCCESS;
        }

        $unwritten = TrainingRecord::query()
            ->with('student:id,name,reg_no')
            ->where('status', TrainingStatus::InProgress)
            ->whereDate('started_on', '<=', $today)
            ->whereDoesntHave('days', fn ($days) => $days->whereDate('entry_date', $today))
            ->orderBy('id')
            ->get()
            ->groupBy('teacher_id');

        $teachers = User::query()
            ->where('role', Role::Teacher)
            ->where('is_active', true)
            ->whereIn('id', $unwritten->keys())
            ->get();

        foreach ($teachers as $teacher) {
            $teacher->notify(new DiaryReminder($unwritten[$teacher->id]->values()));
        }

        $this->info("Reminded {$teachers->count()} ".($teachers->count() === 1 ? 'teacher' : 'teachers').'.');

        return self::SUCCESS;
    }
}
