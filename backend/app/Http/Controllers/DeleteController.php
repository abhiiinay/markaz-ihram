<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\Activity;
use App\Models\CounselingClient;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Admin-only soft-delete and restore for counseling clients, remedial students
 * and training records. No record is ever permanently deleted.
 */
class DeleteController extends Controller
{
    public function destroyClient(Request $request, CounselingClient $client)
    {
        $this->requireAdmin($request);
        $request->validate(['reason' => ['required', 'string', 'max:500']]);

        $client->delete();

        return response()->noContent();
    }

    public function destroyStudent(Request $request, RemedialStudent $student)
    {
        $this->requireAdmin($request);
        $request->validate(['reason' => ['required', 'string', 'max:500']]);

        DB::transaction(function () use ($student) {
            $student->assessments()->delete();
            $student->trainingRecords()->delete();
            $student->delete();
        });

        return response()->noContent();
    }

    public function destroyTraining(Request $request, TrainingRecord $training)
    {
        $this->requireAdmin($request);
        $request->validate(['reason' => ['required', 'string', 'max:500']]);

        $training->delete();

        return response()->noContent();
    }

    public function index(Request $request)
    {
        $this->requireAdmin($request);

        $validated = $request->validate([
            'type' => ['nullable', Rule::in(['counseling-clients', 'remedial-students', 'training-records', 'staff-accounts'])],
        ]);
        $type = $validated['type'] ?? 'counseling-clients';

        $items = match ($type) {
            'counseling-clients' => $this->listDeletedClients(),
            'remedial-students' => $this->listDeletedStudents(),
            'training-records' => $this->listDeletedTraining(),
            'staff-accounts' => $this->listDeletedStaff(),
        };

        return response()->json(['data' => $items]);
    }

    public function restore(Request $request, string $type, int $id)
    {
        $this->requireAdmin($request);

        match ($type) {
            'counseling-clients' => CounselingClient::onlyTrashed()->findOrFail($id)->restore(),
            'remedial-students' => DB::transaction(function () use ($id) {
                $student = RemedialStudent::onlyTrashed()->findOrFail($id);
                $student->restore();
                RemedialAssessment::onlyTrashed()->where('student_id', $student->id)->restore();
                TrainingRecord::onlyTrashed()->where('student_id', $student->id)->restore();
            }),
            'training-records' => TrainingRecord::onlyTrashed()->findOrFail($id)->restore(),
            'staff-accounts' => User::onlyTrashed()->findOrFail($id)->restore(),
            default => abort(404),
        };

        return response()->json(['message' => 'Restored.']);
    }

    private function requireAdmin(Request $request): void
    {
        abort_unless($request->user()->role === Role::Admin, 403);
    }

    private function listDeletedClients(): array
    {
        $clients = CounselingClient::onlyTrashed()->orderByDesc('deleted_at')->get();
        $logs = $this->deleteLogsFor(CounselingClient::class, $clients->pluck('id')->all());

        return $clients->map(function (CounselingClient $c) use ($logs) {
            $log = $logs->get($c->id);

            return [
                'id' => $c->id,
                'type' => 'counseling-clients',
                'number' => $c->file_no,
                'name' => $c->name,
                'deleted_at' => $c->deleted_at?->toIso8601String(),
                'deleted_by' => $log?->causer?->name,
                'reason' => $log?->getProperty('reason'),
            ];
        })->values()->all();
    }

    private function listDeletedStudents(): array
    {
        $students = RemedialStudent::onlyTrashed()->orderByDesc('deleted_at')->get();
        $logs = $this->deleteLogsFor(RemedialStudent::class, $students->pluck('id')->all());

        return $students->map(function (RemedialStudent $s) use ($logs) {
            $log = $logs->get($s->id);

            return [
                'id' => $s->id,
                'type' => 'remedial-students',
                'number' => $s->reg_no,
                'name' => $s->name,
                'deleted_at' => $s->deleted_at?->toIso8601String(),
                'deleted_by' => $log?->causer?->name,
                'reason' => $log?->getProperty('reason'),
            ];
        })->values()->all();
    }

    private function listDeletedStaff(): array
    {
        $staff = User::onlyTrashed()->orderByDesc('deleted_at')->get();
        $logs = $this->deleteLogsFor(User::class, $staff->pluck('id')->all());

        return $staff->map(function (User $u) use ($logs) {
            $log = $logs->get($u->id);

            return [
                'id' => $u->id,
                'type' => 'staff-accounts',
                'number' => $u->email,
                'name' => $u->name,
                'deleted_at' => $u->deleted_at?->toIso8601String(),
                'deleted_by' => $log?->causer?->name,
                'reason' => $log?->getProperty('reason'),
            ];
        })->values()->all();
    }

    private function listDeletedTraining(): array
    {
        $records = TrainingRecord::onlyTrashed()
            ->with(['student' => fn ($q) => $q->withTrashed()])
            ->orderByDesc('deleted_at')
            ->get();
        $logs = $this->deleteLogsFor(TrainingRecord::class, $records->pluck('id')->all());

        return $records->map(function (TrainingRecord $r) use ($logs) {
            $log = $logs->get($r->id);

            return [
                'id' => $r->id,
                'type' => 'training-records',
                'number' => $r->student?->reg_no ?? '—',
                'name' => ($r->student?->name ?? 'Student').' · '.$r->subject->label(),
                'deleted_at' => $r->deleted_at?->toIso8601String(),
                'deleted_by' => $log?->causer?->name,
                'reason' => $log?->getProperty('reason'),
            ];
        })->values()->all();
    }

    private function deleteLogsFor(string $subjectType, array $ids)
    {
        if ($ids === []) {
            return collect();
        }

        return Activity::query()
            ->with('causer:id,name')
            ->where('subject_type', (new $subjectType)->getMorphClass())
            ->whereIn('subject_id', $ids)
            ->where('event', 'deleted')
            ->orderByDesc('id')
            ->get()
            ->unique('subject_id')
            ->keyBy('subject_id');
    }
}

