<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\CounselingClient;
use App\Models\RemedialAssessment;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Global top-bar search, scoped strictly by the user's role.
 * Searches only non-clinical fields (names, numbers, phone, email, subject).
 */
class SearchController extends Controller
{
    public function index(Request $request)
    {
        $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $q = trim((string) $request->input('q', ''));

        if (mb_strlen($q) < 2) {
            return response()->json(['data' => []]);
        }

        $user = $request->user();
        $term = '%'.addcslashes($q, '%_\\').'%';
        $results = [];

        if ($user->role === Role::Admin) {
            $staff = User::query()
                ->where(fn ($query) => $query
                    ->where('name', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('phone', 'like', $term))
                ->orderBy('name')
                ->limit(5)
                ->get(['id', 'name', 'email', 'role']);

            foreach ($staff as $person) {
                $results[] = [
                    'type' => 'staff',
                    'id' => $person->id,
                    'title' => $person->name,
                    'subtitle' => $person->email,
                    'to' => "/staff/{$person->id}",
                ];
            }
        }

        if (in_array($user->role, [Role::Admin, Role::Psychologist], true)) {
            $clients = CounselingClient::query()
                ->visibleTo($user)
                ->where(fn ($query) => $query
                    ->where('name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('file_no', 'like', $term))
                ->orderByDesc('last_activity_on')
                ->limit(5)
                ->get(['id', 'file_no', 'name', 'phone']);

            foreach ($clients as $client) {
                $results[] = [
                    'type' => 'counseling',
                    'id' => $client->id,
                    'title' => $client->name,
                    'subtitle' => "{$client->file_no} · {$client->phone}",
                    'to' => "/counseling/{$client->id}",
                ];
            }
        }

        if (in_array($user->role, [Role::Admin, Role::Teacher], true)) {
            $assessments = RemedialAssessment::query()
                ->visibleTo($user)
                ->with('student:id,reg_no,name,phone')
                ->whereHas('student', fn ($s) => $s->where(fn ($query) => $query
                    ->where('name', 'like', $term)
                    ->orWhere('phone', 'like', $term)
                    ->orWhere('reg_no', 'like', $term)))
                ->orderByDesc('assessed_on')
                ->limit(5)
                ->get(['id', 'student_id', 'assessed_on']);

            foreach ($assessments as $assessment) {
                $results[] = [
                    'type' => 'assessment',
                    'id' => $assessment->id,
                    'title' => $assessment->student->name,
                    'subtitle' => "{$assessment->student->reg_no} · Assessment",
                    'to' => "/assessments/{$assessment->id}",
                ];
            }

            $records = TrainingRecord::query()
                ->visibleTo($user)
                ->with('student:id,reg_no,name')
                ->where(fn ($query) => $query
                    ->where('subject', 'like', $term)
                    ->orWhereHas('student', fn ($s) => $s->where(fn ($sq) => $sq
                        ->where('name', 'like', $term)
                        ->orWhere('reg_no', 'like', $term))))
                ->orderByDesc('started_on')
                ->limit(5)
                ->get(['id', 'student_id', 'subject', 'status']);

            foreach ($records as $record) {
                $results[] = [
                    'type' => 'training',
                    'id' => $record->id,
                    'title' => "{$record->student->name} · {$record->subject->label()}",
                    'subtitle' => "{$record->student->reg_no} · Training",
                    'to' => "/training/{$record->id}",
                ];
            }
        }

        return response()->json(['data' => $results]);
    }
}

