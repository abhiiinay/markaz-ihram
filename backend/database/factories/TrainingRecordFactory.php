<?php

namespace Database\Factories;

use App\Models\RemedialAssessment;
use App\Models\TrainingRecord;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TrainingRecord>
 */
class TrainingRecordFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assessment_id' => RemedialAssessment::factory()->needing('arabic'),
            'subject' => 'arabic',
            'started_on' => now()->subDays(3),
            'status' => 'in_progress',
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (TrainingRecord $record) {
            $record->student_id ??= $record->assessment->student_id;
            $record->teacher_id ??= $record->assessment->student->teacher_id;
            $record->created_by ??= $record->teacher_id;
            $record->updated_by ??= $record->teacher_id;
        });
    }
}
