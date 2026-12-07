<?php

namespace Database\Factories;

use App\Models\RemedialStudent;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RemedialStudent>
 */
class RemedialStudentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'teacher_id' => User::factory()->teacher(),
            'name' => fake()->name(),
            'gender' => fake()->randomElement(['male', 'female']),
            'age' => fake()->numberBetween(5, 16),
            'guardian_name' => fake()->name('male'),
            'phone' => fake()->numerify('9#########'),
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (RemedialStudent $student) {
            $student->reg_no ??= 'RM-'.now()->year.'-'.fake()->unique()->numerify('9###');
            $student->consent_name ??= $student->guardian_name;
            $student->consent_at ??= now();
            $student->created_by ??= $student->teacher_id;
            $student->updated_by ??= $student->teacher_id;
        });
    }
}
