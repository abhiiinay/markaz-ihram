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

/**
 * Counseling clients. Access is checked on each route with CounselingClientPolicy,
 * and every list is scoped to what the user may see.
 */
class CounselingClientController extends Controller
{
    public function index(Request $request)
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'closed', 'all'])],
            'psychologist_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $user = $request->user();
        $status = $request->input('status', CaseStatus::Active->value);

        $clients = CounselingClient::query()
            ->visibleTo($user)
            ->with('psychologist:id,name')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            // Only the admin can look at another psychologist's clients.
            ->when($user->role === Role::Admin && $request->filled('psychologist_id'),
                fn ($q) => $q->where('psychologist_id', $request->integer('psychologist_id')))
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.addcslashes($request->input('q'), '%_\\').'%';
                $query->where(fn ($q) => $q
                    ->where('name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('file_no', 'like', $term));
            })
            ->orderByDesc('last_activity_on')
            ->orderByDesc('id')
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
}
