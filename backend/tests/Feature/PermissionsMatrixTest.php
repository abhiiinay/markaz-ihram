<?php

/*
| Permissions matrix: every API route, tried by every kind of user.
|
| Roles and permissions in the spec: the admin sees and does everything; a
| psychologist only their own counseling clients; a teacher only their own
| remedial students. A record outside your scope answers 404, so record IDs
| cannot be probed. Each case below gets a fresh database with one record of
| each kind, owned by "psych" (counseling) or "teacher" (remedial).
|
|   ok      allowed: anything but 401, 403 or 404, and never a server error
|           (an empty form answers 422, which still means "allowed")
|   no      refused: 403 or 404
|   hidden  refused as if the record did not exist: 404
|   login   not logged in: 401
*/

use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\Holiday;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\TrainingSignature;
use App\Models\User;
use App\Support\Settings;
use App\Support\WorkingDays;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

const ACTORS = ['admin', 'psych', 'psych2', 'teacher', 'teacher2', 'guest'];

/** @return array<string, string> */
function everyone(): array
{
    return ['admin' => 'ok', 'psych' => 'ok', 'psych2' => 'ok', 'teacher' => 'ok', 'teacher2' => 'ok'];
}

/** @return array<string, string> */
function adminOnly(): array
{
    return ['admin' => 'ok', 'psych' => 'no', 'psych2' => 'no', 'teacher' => 'no', 'teacher2' => 'no'];
}

/** Admin-only, on a specific record: everyone else is answered as if it did not exist. */
function adminOnlyHidden(): array
{
    return ['admin' => 'ok', 'psych' => 'hidden', 'psych2' => 'hidden', 'teacher' => 'hidden', 'teacher2' => 'hidden'];
}

/** Lists and new records in counseling. */
function counselingStaff(): array
{
    return ['admin' => 'ok', 'psych' => 'ok', 'psych2' => 'ok', 'teacher' => 'no', 'teacher2' => 'no'];
}

/** Lists and new records in remedial. */
function remedialStaff(): array
{
    return ['admin' => 'ok', 'psych' => 'no', 'psych2' => 'no', 'teacher' => 'ok', 'teacher2' => 'ok'];
}

/** A counseling client and everything in its file: the admin and its own psychologist. */
function clientOwner(): array
{
    return ['admin' => 'ok', 'psych' => 'ok', 'psych2' => 'hidden', 'teacher' => 'hidden', 'teacher2' => 'hidden'];
}

/** A remedial student, assessment or training: the admin and the student's own teacher. */
function studentOwner(): array
{
    return ['admin' => 'ok', 'psych' => 'hidden', 'psych2' => 'hidden', 'teacher' => 'ok', 'teacher2' => 'hidden'];
}

/**
 * One record of each kind, owned by "psych" and "teacher".
 *
 * @return array{users: array<string, User>, ids: array<string, int|string>}
 */
function permissionWorld(): array
{
    Storage::fake('local');
    Notification::fake();
    Settings::clearCache();
    WorkingDays::clearCache();

    $users = [
        'admin' => User::factory()->create(['role' => Role::Admin]),
        'psych' => User::factory()->create(['role' => Role::Psychologist]),
        'psych2' => User::factory()->create(['role' => Role::Psychologist]),
        'teacher' => User::factory()->create(['role' => Role::Teacher]),
        'teacher2' => User::factory()->create(['role' => Role::Teacher]),
    ];

    Storage::put('staff-photos/teacher.png', 'photo');
    $users['teacher']->forceFill(['photo_path' => 'staff-photos/teacher.png'])->save();

    $client = CounselingClient::factory()->create(['psychologist_id' => $users['psych']->id]);
    $session = CounselingSession::factory()->create([
        'client_id' => $client->id,
        'held_on' => today()->toDateString(),
        'created_by' => $users['psych']->id,
        'updated_by' => $users['psych']->id,
    ]);

    $student = RemedialStudent::factory()->create(['teacher_id' => $users['teacher']->id]);
    $assessment = RemedialAssessment::factory()->needing('arabic')->create(['student_id' => $student->id]);
    $training = TrainingRecord::factory()->create(['assessment_id' => $assessment->id]);
    $day = TrainingDay::factory()->create(['training_record_id' => $training->id, 'day_no' => 1, 'entry_date' => today()->toDateString()]);

    Storage::put('training-signatures/parent.png', 'signature');
    TrainingSignature::query()->forceCreate([
        'training_record_id' => $training->id,
        'slot' => 'parent',
        'signer_name' => 'Parent',
        'image_path' => 'training-signatures/parent.png',
        'signed_at' => now(),
        'signed_by' => $users['teacher']->id,
    ]);

    $deletedClient = CounselingClient::factory()->create(['psychologist_id' => $users['psych']->id]);
    $deletedClient->delete();

    $holiday = Holiday::query()->create(['date' => today()->addMonth()->toDateString(), 'name' => 'Test holiday']);

    return ['users' => $users, 'ids' => [
        'staff' => $users['teacher']->id,
        'client' => $client->id,
        'session' => $session->id,
        'student' => $student->id,
        'assessment' => $assessment->id,
        'training' => $training->id,
        'day' => $day->id,
        'deletedClient' => $deletedClient->id,
        'holiday' => $holiday->id,
    ]];
}

/** @return array<string, array{0: string, 1: string, 2: array<string, string>}> */
function permissionRoutes(): array
{
    return [
    // Signed in, any role
    'dashboard' => ['GET', '/api/dashboard', everyone()],
    'notifications' => ['GET', '/api/notifications', everyone()],
    'search' => ['GET', '/api/search?q=ab', everyone()],
    'me' => ['GET', '/api/me', everyone()],
    'me: session length' => ['GET', '/api/me/session', everyone()],
    'me: change password' => ['PUT', '/api/me/password', everyone()],
    'log out' => ['POST', '/api/logout', everyone()],

    // Admin only
    'activity log' => ['GET', '/api/activity', adminOnly()],
    'deleted records' => ['GET', '/api/deleted', adminOnly()],
    'restore a deleted record' => ['POST', '/api/deleted/counseling-clients/{deletedClient}/restore', adminOnly()],
    'settings: view' => ['GET', '/api/settings', adminOnly()],
    'settings: change' => ['PUT', '/api/settings', adminOnly()],
    'holidays: list' => ['GET', '/api/holidays', adminOnly()],
    'holidays: add' => ['POST', '/api/holidays', adminOnly()],
    'holidays: remove' => ['DELETE', '/api/holidays/{holiday}', adminOnly()],

    // Staff accounts (admin only; another user's account is hidden)
    'staff: list' => ['GET', '/api/users', adminOnly()],
    'staff: counts' => ['GET', '/api/users/counts', adminOnly()],
    'staff: create' => ['POST', '/api/users', adminOnly()],
    'staff: view' => ['GET', '/api/users/{staff}', adminOnlyHidden()],
    'staff: edit (PUT)' => ['PUT', '/api/users/{staff}', adminOnlyHidden()],
    'staff: edit (PATCH)' => ['PATCH', '/api/users/{staff}', adminOnlyHidden()],
    'staff: activate or deactivate' => ['PATCH', '/api/users/{staff}/status', adminOnlyHidden()],
    'staff: delete' => ['DELETE', '/api/users/{staff}', adminOnlyHidden()],
    'staff: send password email' => ['POST', '/api/users/{staff}/password-reset', adminOnlyHidden()],
    'staff: upload photo' => ['POST', '/api/users/{staff}/photo', adminOnlyHidden()],
    'staff: remove photo' => ['DELETE', '/api/users/{staff}/photo', adminOnlyHidden()],
    // The photo is the teacher's own: they can see it, nobody else but the admin.
    'staff: view photo' => ['GET', '/api/users/{staff}/photo', [...adminOnlyHidden(), 'teacher' => 'ok']],

    // Counseling
    'clients: list' => ['GET', '/api/counseling/clients', counselingStaff()],
    'clients: enrol' => ['POST', '/api/counseling/clients', counselingStaff()],
    'follow-ups: upcoming' => ['GET', '/api/counseling/followups/upcoming', counselingStaff()],
    'export: counseling clients' => ['GET', '/api/exports/counseling-clients', counselingStaff()],
    'client: view' => ['GET', '/api/counseling/clients/{client}', clientOwner()],
    'client: edit' => ['PUT', '/api/counseling/clients/{client}', clientOwner()],
    'client: close or reopen' => ['PATCH', '/api/counseling/clients/{client}/status', clientOwner()],
    'client: reschedule follow-up' => ['PATCH', '/api/counseling/clients/{client}/followup', clientOwner()],
    'client: log a print' => ['POST', '/api/counseling/clients/{client}/printed', clientOwner()],
    'client: list sessions' => ['GET', '/api/counseling/clients/{client}/sessions', clientOwner()],
    'client: add a session' => ['POST', '/api/counseling/clients/{client}/sessions', clientOwner()],
    'session: edit (author, within 7 days)' => ['PUT', '/api/counseling/sessions/{session}', clientOwner()],
    'client: delete' => ['DELETE', '/api/counseling/clients/{client}', adminOnly()],

    // Remedial
    'assessments: list' => ['GET', '/api/remedial/assessments', remedialStaff()],
    'assessments: create' => ['POST', '/api/remedial/assessments', remedialStaff()],
    'training: list' => ['GET', '/api/remedial/training', remedialStaff()],
    'training: waiting to start' => ['GET', '/api/remedial/training/queue', remedialStaff()],
    'training: start' => ['POST', '/api/remedial/training', remedialStaff()],
    'export: remedial students' => ['GET', '/api/exports/remedial-students', remedialStaff()],
    'export: training records' => ['GET', '/api/exports/training-records', remedialStaff()],
    'student: view' => ['GET', '/api/remedial/students/{student}', studentOwner()],
    'assessment: view' => ['GET', '/api/remedial/assessments/{assessment}', studentOwner()],
    'assessment: edit' => ['PUT', '/api/remedial/assessments/{assessment}', studentOwner()],
    'training: view' => ['GET', '/api/remedial/training/{training}', studentOwner()],
    'training: edit' => ['PUT', '/api/remedial/training/{training}', studentOwner()],
    'training: log a print' => ['POST', '/api/remedial/training/{training}/printed', studentOwner()],
    'training: complete' => ['POST', '/api/remedial/training/{training}/complete', studentOwner()],
    'training: discontinue' => ['PATCH', '/api/remedial/training/{training}/status', studentOwner()],
    'diary: add a day' => ['POST', '/api/remedial/training/{training}/days', studentOwner()],
    'diary: edit a day' => ['PUT', '/api/remedial/training/{training}/days/{day}', studentOwner()],
    'signature: view' => ['GET', '/api/remedial/training/{training}/signatures/parent', studentOwner()],
    'signature: sign' => ['POST', '/api/remedial/training/{training}/signatures/parent', studentOwner()],
    'signature: remove' => ['DELETE', '/api/remedial/training/{training}/signatures/parent', studentOwner()],
    // Admin-only actions on the teacher's own records: the teacher is refused,
    // everyone else is answered as if the record did not exist.
    'training: reopen after completion' => ['POST', '/api/remedial/training/{training}/reopen', [...studentOwner(), 'teacher' => 'no']],
    'student: reassign to another teacher' => ['PATCH', '/api/remedial/students/{student}/assign', adminOnly()],
    'student: delete' => ['DELETE', '/api/remedial/students/{student}', adminOnly()],
    'training: delete' => ['DELETE', '/api/remedial/training/{training}', adminOnly()],
    ];
}

dataset('routes', permissionRoutes());

test('permissions', function (string $method, string $uri, array $expected, string $actor) {
    $world = permissionWorld();
    $path = preg_replace_callback('/\{(\w+)\}/', fn (array $m) => (string) $world['ids'][$m[1]], $uri);

    if ($actor !== 'guest') {
        $this->actingAs($world['users'][$actor]);
    }

    // The SPA calls the API from its own origin, so Sanctum gives each request a session.
    $status = $this->withHeader('Origin', 'http://localhost:5173')->json($method, $path)->baseResponse->getStatusCode();
    $want = $actor === 'guest' ? 'login' : $expected[$actor];

    $message = "{$method} {$uri} as {$actor}: expected {$want}, got {$status}";
    match ($want) {
        'ok' => expect($status)->not->toBeIn([401, 403, 404], $message)->toBeLessThan(500, $message),
        'no' => expect($status)->toBeIn([403, 404], $message),
        'hidden' => expect($status)->toBe(404, $message),
        'login' => expect($status)->toBe(401, $message),
    };
})->with('routes')->with(ACTORS);

test('every API route is in the permissions matrix', function () {
    $normalise = fn (string $method, string $uri) => $method.' '.preg_replace(
        ['/\?.*$/', '/\{\w+\??\}/', '/\/(counseling-clients|remedial-students|training-records|parent)(\/|$)/'],
        ['', '{}', '/{}$2'],
        $uri,
    );

    $tested = collect(permissionRoutes())->map(fn (array $row) => $normalise($row[0], $row[1]))->unique();

    $public = ['POST /api/login', 'POST /api/forgot-password', 'POST /api/reset-password'];

    $missing = collect(app('router')->getRoutes()->getRoutes())
        ->filter(fn ($route) => str_starts_with($route->uri(), 'api/'))
        ->flatMap(fn ($route) => collect($route->methods())
            ->reject(fn (string $m) => $m === 'HEAD')
            ->map(fn (string $m) => $normalise($m, '/'.$route->uri())))
        ->unique()
        ->reject(fn (string $r) => in_array($r, $public, true) || $tested->contains($r))
        ->values();

    expect($missing->all())->toBe([], 'Add these routes to the permissions matrix: '.$missing->implode(', '));
});
