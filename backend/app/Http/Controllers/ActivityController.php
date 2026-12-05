<?php

namespace App\Http\Controllers;

use App\Http\Resources\ActivityResource;
use App\Models\Activity;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The activity log for the admin: newest first, 50 a page, with filters. */
class ActivityController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'kind' => ['nullable', Rule::in(Activity::KINDS)],
            'user' => ['nullable', 'integer'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        $activities = Activity::query()
            ->with(['causer', 'subject'])
            ->when($filters['kind'] ?? null, fn (Builder $q, string $kind) => $q->ofKind($kind))
            // Everything a person did, plus logins tried on their account.
            ->when($filters['user'] ?? null, fn (Builder $q, $id) => $q->where(fn (Builder $q) => $q
                ->where(fn (Builder $q) => $q->where('causer_type', (new User)->getMorphClass())->where('causer_id', $id))
                ->orWhere(fn (Builder $q) => $q->where('log_name', 'auth')
                    ->where('subject_type', (new User)->getMorphClass())->where('subject_id', $id))))
            ->when($filters['from'] ?? null, fn (Builder $q, string $from) => $q->where('created_at', '>=', $from.' 00:00:00'))
            ->when($filters['to'] ?? null, fn (Builder $q, string $to) => $q->where('created_at', '<=', $to.' 23:59:59'))
            ->orderByDesc('id')
            ->paginate(50)
            ->withQueryString();

        return ActivityResource::collection($activities)->additional([
            'people' => User::query()->orderBy('name')->get(['id', 'name'])->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name]),
        ]);
    }
}
