<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Counseling clients: the admin sees and edits all of them, a psychologist only
 * their own, a teacher none. A single record outside the user's scope answers 404.
 */
class CounselingClientPolicy
{
    public function viewAny(User $user): bool
    {
        return in_array($user->role, [Role::Admin, Role::Psychologist], true);
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    public function view(User $user, CounselingClient $client): Response
    {
        return $user->role === Role::Admin || $client->psychologist_id === $user->id
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    public function update(User $user, CounselingClient $client): Response
    {
        return $this->view($user, $client);
    }
}
