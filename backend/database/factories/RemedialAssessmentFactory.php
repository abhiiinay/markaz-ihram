<?php

namespace Database\Factories;

use App\Enums\RemedialSubject;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * An assessment with a result row for every subject. None needs remedial unless asked:
 * ->needing('arabic', 'arithmetic').
 *
 * @extends Factory<RemedialAssessment>
 */
class RemedialAssessmentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'student_id' => RemedialStudent::factory(),
            'assessed_on' => now()->subDays(fake()->numberBetween(0, 20)),
            'developmental_history' => fake()->sentence(),
            'impression' => fake()->sentence(),
        ];
    }

    /** Mark these subjects (by value, e.g. 'arabic') as needing remedial. */
    public function needing(string ...$subjects): static
    {
        return $this->afterCreating(function (RemedialAssessment $assessment) use ($subjects) {
            $assessment->results()->whereIn('subject', $subjects)->update(['needs_remedial' => true]);
        });
    }

    public function configure(): static
    {
        return $this
            ->afterMaking(function (RemedialAssessment $assessment) {
                // The student exists by now (a factory student is created first), so its id and teacher can be read.
                $assessment->assessed_by ??= $assessment->student->teacher_id;
                $assessment->created_by ??= $assessment->assessed_by;
                $assessment->updated_by ??= $assessment->assessed_by;
            })
            ->afterCreating(function (RemedialAssessment $assessment) {
                foreach (RemedialSubject::cases() as $subject) {
                    $assessment->results()->create([
                        'subject' => $subject,
                        'needs_remedial' => false,
                        'reading' => $subject->isLanguage() ? "Reads {$subject->value} slowly" : null,
                        'copy_writing' => $subject->isLanguage() ? 'Copies with mistakes' : null,
                        'writing' => $subject->isLanguage() ? 'Cannot write words' : null,
                        'current_status' => "{$subject->label()} status",
                    ]);
                }
            });
    }
}
