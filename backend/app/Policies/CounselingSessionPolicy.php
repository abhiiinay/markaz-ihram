<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\CounselingSession;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Changing a session that is already saved. Reading and adding sessions go
 * through the client (CounselingClientPolicy). The admin can change any
 * session; a psychologist only one they wrote, for 7 days.
 */
class CounselingSessionPolicy
{
    public function update(User $user, CounselingSession $session): Response
    {
        if ($user->role === Role::Admin) {
            return Response::allow();
        }

        // Outside the user's clients, the session does not exist for them.
        if ($user->role !== Role::Psychologist || $session->client?->psychologist_id !== $user->id) {
            return Response::denyAsNotFound();
        }

        if ($session->created_by !== $user->id) {
            return Response::deny('Only the psychologist who wrote this session can change it. Ask the admin if it needs changing.');
        }

        if ($session->created_at->lt(now()->subDays(CounselingSession::EDIT_DAYS))) {
            return Response::deny('A session can be changed for '.CounselingSession::EDIT_DAYS.' days after it is written. Ask the admin if it needs changing.');
        }

        return Response::allow();
    }
}
