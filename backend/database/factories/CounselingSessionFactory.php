<?php

namespace Database\Factories;

use App\Models\CounselingClient;
use App\Models\CounselingSession;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<CounselingSession> */
class CounselingSessionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'client_id' => CounselingClient::factory(),
            'day_no' => 1,
            'held_on' => now()->subDays(2)->toDateString(),
            'notes' => fake()->paragraph(),
            'next_followup_on' => now()->addDays(5)->toDateString(),
            'closes_case' => false,
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (CounselingSession $session) {
            $session->created_by ??= $session->client->psychologist_id;
            $session->updated_by ??= $session->created_by;
        });
    }
}
