<?php

namespace Database\Factories;

use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TrainingDay>
 */
class TrainingDayFactory extends Factory
{
    public function definition(): array
    {
        return [
            'training_record_id' => TrainingRecord::factory(),
            'day_no' => 1,
            'entry_date' => now()->subDay(),
            'note' => fake()->sentence(),
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (TrainingDay $day) {
            $day->created_by ??= $day->trainingRecord->teacher_id;
            $day->updated_by ??= $day->trainingRecord->teacher_id;
        });
    }
}
