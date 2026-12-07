<?php

namespace App\Http\Controllers;

use App\Enums\CaseStatus;
use App\Enums\Role;
use App\Http\Requests\StoreCounselingClientRequest;
use App\Http\Requests\UpdateCounselingClientRequest;
use App\Http\Resources\CounselingClientListResource;
use App\Http\Resources\CounselingClientResource;
use App\Models\CounselingClient;
use App\Support\ActivityLog;
use App\Support\FamilyTree;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Counseling clients. Access is checked on each route with CounselingClientPolicy,
 * and every list is scoped to what the user may see.
 */
class CounselingClientController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'closed', 'all'])],
            'psychologist_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $clients = CounselingClient::query()
            ->forList($request->user(), $filters)
            ->paginate($request->integer('per_page', 20))
            ->withQueryString();

        return CounselingClientListResource::collection($clients);
    }

    public function store(StoreCounselingClientRequest $request)
    {
        $user = $request->user();
        $data = $request->validated();
        unset($data['consent']);
        $data['family_tree'] = FamilyTree::normalize($data['family_tree'] ?? null, $data['marital_status'] ?? null);

        // A psychologist always enrols clients for themselves; the admin chooses.
        $data['psychologist_id'] = $user->role === Role::Admin ? $data['psychologist_id'] : $user->id;

        // Up to 3 tries: two enrolments at the same moment may want the same file number.
        $client = DB::transaction(function () use ($data, $user) {
            $client = new CounselingClient($data);
            $client->forceFill([
                'file_no' => CounselingClient::nextFileNo(Carbon::parse($data['enrolled_on'])->year),
                'status' => CaseStatus::Active,
                'last_activity_on' => $data['enrolled_on'],
                'consent_at' => now(),
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ])->save();

            return $client;
        }, 3);

        return (new CounselingClientResource($client->load('psychologist:id,name')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, CounselingClient $client)
    {
        ActivityLog::viewed('counseling', $client, $request->user(), ['file_no' => $client->file_no]);

        return new CounselingClientResource($client->load('psychologist:id,name'));
    }

    public function update(UpdateCounselingClientRequest $request, CounselingClient $client)
    {
        // psychologist_id is only in the validated data for the admin (reassigning).
        $data = $request->validated();
        if (array_key_exists('family_tree', $data)) {
            $maritalStatus = array_key_exists('marital_status', $data) ? $data['marital_status'] : $client->marital_status?->value;
            $data['family_tree'] = FamilyTree::normalize($data['family_tree'], $maritalStatus);
        }
        $client->fill($data);

        // Before the first session, the latest activity is the enrolment date.
        if ($client->sessions_count === 0) {
            $client->last_activity_on = $client->enrolled_on;
        }

        $client->updated_by = $request->user()->id;
        $client->save();

        return new CounselingClientResource($client->load('psychologist:id,name'));
    }

    public function updateStatus(Request $request, CounselingClient $client)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in([CaseStatus::Active->value, CaseStatus::Closed->value])],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $nextStatus = CaseStatus::from($data['status']);
        $client->status = $nextStatus;
        if ($nextStatus === CaseStatus::Closed) {
            $client->next_followup_on = null;
        } else {
            $client->next_followup_on = $client->sessions()->orderByDesc('day_no')->value('next_followup_on');
        }
        $client->updated_by = $request->user()->id;
        $client->save();

        return new CounselingClientResource($client->load('psychologist:id,name'));
    }

    public function rescheduleFollowup(Request $request, CounselingClient $client)
    {
        if ($client->status !== CaseStatus::Active) {
            throw ValidationException::withMessages(['status' => 'Reopen the case first.']);
        }

        $data = $request->validate([
            'next_followup_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.today()->toDateString()],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $latest = $client->sessions()->orderByDesc('day_no')->first();
        if ($latest && $data['next_followup_on'] <= $latest->held_on->toDateString()) {
            throw ValidationException::withMessages([
                'next_followup_on' => 'The next follow-up must be after the latest session date ('.$latest->held_on->format('j M Y').').',
            ]);
        }

        $user = $request->user();
        $oldYmd = $client->next_followup_on?->toDateString();
        $oldLabel = $client->next_followup_on?->format('j M Y') ?? '—';
        $newLabel = Carbon::parse($data['next_followup_on'])->format('j M Y');
        $reason = filled($data['reason'] ?? null) ? trim((string) $data['reason']) : null;

        DB::transaction(function () use ($client, $latest, $data, $user, $oldYmd, $oldLabel, $newLabel, $reason) {
            $client->forceFill([
                'next_followup_on' => $data['next_followup_on'],
                'updated_by' => $user->id,
            ])->save();

            if ($latest) {
                DB::table('counseling_sessions')
                    ->where('id', $latest->id)
                    ->update(['next_followup_on' => $data['next_followup_on']]);
            }

            $summary = "Moved the next follow-up of client {$client->file_no} from {$oldLabel} to {$newLabel}";
            if ($reason) {
                $summary .= " ({$reason})";
            }

            ActivityLog::record('counseling', 'rescheduled', $client, $user, properties: [
                'file_no' => $client->file_no,
                'from' => $oldYmd,
                'to' => $data['next_followup_on'],
                'reason' => $reason,
                'summary' => $summary,
            ]);
        });

        return new CounselingClientResource($client->fresh()->load('psychologist:id,name'));
    }
}
