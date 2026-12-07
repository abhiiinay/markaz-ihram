<?php

namespace App\Http\Controllers;

use App\Enums\CaseStatus;
use App\Http\Requests\StoreCounselingSessionRequest;
use App\Http\Requests\UpdateCounselingSessionRequest;
use App\Http\Resources\CounselingClientListResource;
use App\Http\Resources\CounselingSessionResource;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Counseling sessions: Day 1 right after enrolment, then one for each
 * follow-up. Who may do what is checked on each route.
 */
class CounselingSessionController extends Controller
{
    /** Every session of a client, newest first. */
    public function index(CounselingClient $client)
    {
        $sessions = $client->sessions()->with('author:id,name')->orderByDesc('day_no')->get();
        $sessions->each->setRelation('client', $client);

        return CounselingSessionResource::collection($sessions);
    }

    /** The next day: Day 1 for a new client, then Day 2, Day 3 ... */
    public function store(StoreCounselingSessionRequest $request, CounselingClient $client)
    {
        $user = $request->user();
        $data = $request->sessionData();

        // Up to 3 tries: two saves at the same moment may want the same day number.
        $session = DB::transaction(function () use ($client, $data, $user) {
            $last = CounselingSession::where('client_id', $client->id)->lockForUpdate()->max('day_no');

            $session = new CounselingSession($data);
            $session->forceFill([
                'client_id' => $client->id,
                'day_no' => ((int) $last) + 1,
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ])->save();

            $client->syncFromSessions();

            return $session;
        }, 3);

        $session->setRelation('client', $client)->load('author:id,name');

        return (new CounselingSessionResource($session))->response()->setStatusCode(201);
    }

    public function update(UpdateCounselingSessionRequest $request, CounselingSession $session)
    {
        DB::transaction(function () use ($request, $session) {
            $session->fill($request->sessionData());
            $session->updated_by = $request->user()->id;
            $session->save();

            $session->client->syncFromSessions();
        });

        return new CounselingSessionResource($session->load('author:id,name'));
    }

    /** Active clients whose next follow-up is overdue or within the next 7 days, soonest first. */
    public function upcoming(Request $request)
    {
        $clients = CounselingClient::query()
            ->visibleTo($request->user())
            ->with('psychologist:id,name')
            ->where('status', CaseStatus::Active)
            ->whereNotNull('next_followup_on')
            ->whereDate('next_followup_on', '<=', today()->addDays(7))
            ->orderBy('next_followup_on')
            ->orderBy('id')
            ->limit(100)
            ->get();

        return CounselingClientListResource::collection($clients);
    }
}
