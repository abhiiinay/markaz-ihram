<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Http\Requests\StaffStatusRequest;
use App\Http\Requests\StoreStaffRequest;
use App\Http\Requests\UpdateStaffRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Staff accounts, admin only. Access is checked on each route with UserPolicy.
 */
class StaffController extends Controller
{
    private const SORTS = ['name', '-name', 'last_login_at', '-last_login_at', 'created_at', '-created_at'];

    public function index(Request $request)
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'role' => ['nullable', Rule::enum(Role::class)],
            'sort' => ['nullable', Rule::in(self::SORTS)],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $sort = $request->input('sort', 'name');

        $staff = User::query()
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.addcslashes($request->input('q'), '%_\\').'%';
                $query->where(fn ($q) => $q
                    ->where('name', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('phone', 'like', $term));
            })
            ->when($request->input('status') === 'active', fn ($q) => $q->where('is_active', true))
            ->when($request->input('status') === 'inactive', fn ($q) => $q->where('is_active', false))
            ->when($request->filled('role'), fn ($q) => $q->where('role', $request->input('role')))
            ->orderBy(ltrim($sort, '-'), str_starts_with($sort, '-') ? 'desc' : 'asc')
            ->orderBy('id')
            ->paginate($request->integer('per_page', 20))
            ->withQueryString();

        return UserResource::collection($staff);
    }

    /** Headcounts for the pills above the staff list; they ignore the list's filters. */
    public function counts()
    {
        $byRole = User::query()->selectRaw('role, count(*) as total')->groupBy('role')->pluck('total', 'role');

        return response()->json(['data' => [
            'total' => User::count(),
            'active' => User::where('is_active', true)->count(),
            'inactive' => User::where('is_active', false)->count(),
            'roles' => collect(Role::cases())
                ->mapWithKeys(fn (Role $role) => [$role->value => (int) ($byRole[$role->value] ?? 0)])
                ->all(),
        ]]);
    }

    public function store(StoreStaffRequest $request)
    {
        // The admin never sets a password. The account gets a random one,
        // and the staff member chooses their own through the emailed link.
        $staff = User::create([
            ...$request->validated(),
            'password' => Str::password(32),
            'is_active' => true,
        ]);

        Password::sendResetLink(['email' => $staff->email]);

        return (new UserResource($staff))->response()->setStatusCode(201);
    }

    public function show(User $user)
    {
        return new UserResource($user);
    }

    public function update(UpdateStaffRequest $request, User $user)
    {
        // Only what the admin changed is saved.
        $user->update($request->changes());

        return new UserResource($user);
    }

    public function updateStatus(StaffStatusRequest $request, User $user)
    {
        $user->forceFill(['is_active' => $request->boolean('is_active')]);

        if (! $user->is_active) {
            // Log them out everywhere: sessions are stored in the database.
            $user->setRememberToken(Str::random(60));
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }

        $user->save();

        return new UserResource($user);
    }

    public function destroy(User $user)
    {
        $user->forceFill(['is_active' => false])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        $user->delete();

        return response()->json(['message' => 'Staff account deleted.']);
    }

    public function sendPasswordReset(User $user)
    {
        $status = Password::sendResetLink(['email' => $user->email]);

        if ($status === Password::RESET_THROTTLED) {
            return response()->json(['message' => __($status)], 429);
        }

        return response()->json(['message' => __($status)]);
    }

    /** Streams the photo from the private disk; only the admin and the owner get here. */
    public function photo(User $user)
    {
        abort_unless($user->photo_path && Storage::exists($user->photo_path), 404);

        return Storage::response($user->photo_path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    public function storePhoto(Request $request, User $user)
    {
        $request->validate([
            'photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'], // 2 MB
        ]);

        $old = $user->photo_path;
        $user->forceFill(['photo_path' => $request->file('photo')->store('staff-photos')])->save();

        if ($old) {
            Storage::delete($old);
        }

        return new UserResource($user);
    }

    public function destroyPhoto(User $user)
    {
        if ($user->photo_path) {
            Storage::delete($user->photo_path);
            $user->forceFill(['photo_path' => null])->save();
        }

        return new UserResource($user);
    }
}
