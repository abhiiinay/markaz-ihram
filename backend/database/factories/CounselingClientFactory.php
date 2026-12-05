<?php

namespace Database\Factories;

use App\Models\CounselingClient;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CounselingClient>
 */
class CounselingClientFactory extends Factory
{
    public function definition(): array
    {
        $enrolled = fake()->dateTimeBetween('-2 months', 'now');

        return [
            'psychologist_id' => User::factory()->psychologist(),
            'enrolled_on' => $enrolled,
            'name' => fake()->name(),
            'gender' => fake()->randomElement(['male', 'female']),
            'age' => fake()->numberBetween(18, 60),
            'phone' => fake()->numerify('9#########'),
            'client_report' => fake()->paragraph(),
            'consent_by' => 'self',
            'consent_name' => fake()->name(),
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (CounselingClient $client) {
            $client->file_no ??= 'CN-'.$client->enrolled_on->year.'-'.fake()->unique()->numerify('9###');
            $client->status ??= 'active';
            $client->last_activity_on ??= $client->enrolled_on;
            $client->consent_at ??= now();
            $client->created_by ??= $client->psychologist_id;
            $client->updated_by ??= $client->psychologist_id;
        });
    }

    public function closed(): static
    {
        return $this->afterMaking(fn (CounselingClient $client) => $client->status = 'closed');
    }
}
