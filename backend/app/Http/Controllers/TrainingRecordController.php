<?php

namespace App\Http\Controllers;

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Http\Requests\StartTrainingRequest;
use App\Http\Requests\UpdateTrainingRequest;
use App\Http\Resources\TrainingListResource;
use App\Http\Resources\TrainingResource;
use App\Models\RemedialAssessment;
use App\Models\RemedialAssessmentResult;
use App\Models\TrainingRecord;
use App\Support\ActivityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Training records (the paper Training Record). Access is checked on each route
 * with TrainingRecordPolicy, and every list is scoped to what the user may see.
 */
class TrainingRecordController extends Controller
{
    /** Subjects an assessment marked "needs remedial" that have no training record yet. */
    public function queue(Request $request)
    {
        $items = RemedialAssessmentResult::query()
            ->where('needs_remedial', true)
            ->whereHas('assessment', fn ($q) => $q->visibleTo($request->user()))
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))
                ->from('training_records')
                ->whereColumn('training_records.assessment_id', 'remedial_assessment_results.assessment_id')
                ->whereColumn('training_records.subject', 'remedial_assessment_results.subject'))
            ->with('assessment.student.teacher:id,name')
            ->limit(300)
            ->get()
            ->sortByDesc(fn ($result) => $result->assessment->assessed_on->timestamp.sprintf('%010d', $result->assessment_id))
            ->values()
            ->map(fn ($result) => [
                'assessment_id' => $result->assessment_id,
                'assessed_on' => $result->assessment->assessed_on->toDateString(),
                'subject' => $result->subject,
                'student' => [
                    'id' => $result->assessment->student->id,
                    'reg_no' => $result->assessment->student->reg_no,
                    'name' => $result->assessment->student->name,
                    'gender' => $result->assessment->student->gender,
                    'age' => $result->assessment->student->age,
                ],
                'teacher' => $result->assessment->student->teacher
                    ? ['id' => $result->assessment->student->teacher->id, 'name' => $result->assessment->student->teacher->name]
                    : null,
            ]);

        return response()->json(['data' => $items]);
    }

    public function index(Request $request)
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['in_progress', 'completed', 'all'])],
            'subject' => ['nullable', Rule::enum(RemedialSubject::class)],
            'teacher_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $user = $request->user();
        $status = $request->input('status', TrainingStatus::InProgress->value);

        $records = TrainingRecord::query()
            ->visibleTo($user)
            ->with(['student:id,reg_no,name,gender,age', 'teacher:id,name'])
            ->withCount('days')
            ->withMax('days as last_entry_on', 'entry_date')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($request->filled('subject'), fn ($q) => $q->where('subject', $request->input('subject')))
            ->when($user->role === Role::Admin && $request->filled('teacher_id'),
                fn ($q) => $q->where('teacher_id', $request->integer('teacher_id')))
            ->when($request->filled('q'), function ($query) use ($request) {
                $term = '%'.addcslashes($request->input('q'), '%_\\').'%';
                $query->whereHas('student', fn ($s) => $s->where(fn ($q) => $q
                    ->where('name', 'like', $term)
                    ->orWhere('reg_no', 'like', $term)));
            })
            ->orderByDesc('started_on')
            ->orderByDesc('id')
            ->paginate($request->integer('per_page', 20))
            ->withQueryString();

        return TrainingListResource::collection($records);
    }

    /** Start training for a subject the assessment marked "needs remedial". */
    public function store(StartTrainingRequest $request)
    {
        $user = $request->user();
        $data = $request->validated();
        $subject = RemedialSubject::from($data['subject']);

        $assessment = RemedialAssessment::findOrFail($data['assessment_id']);
        Gate::authorize('view', $assessment); // another teacher's assessment answers 404

        $result = $assessment->results()->where('subject', $subject->value)->first();
        if (! $result?->needs_remedial) {
            throw ValidationException::withMessages(['subject' => "{$subject->label()} was not marked as needing remedial in this assessment."]);
        }

        $record = DB::transaction(function () use ($assessment, $subject, $result, $data, $user) {
            if ($assessment->trainingRecords()->where('subject', $subject->value)->lockForUpdate()->exists()) {
                throw ValidationException::withMessages(['subject' => "{$subject->label()} training has already been started for this assessment."]);
            }

            // The day-of-registration assessment starts as a copy of the assessment's findings.
            $baseline = $subject->isLanguage()
                ? ['baseline_reading' => $result->reading, 'baseline_copying' => $result->copy_writing, 'baseline_writing' => $result->writing]
                : ['baseline_notes' => $result->current_status];

            $record = new TrainingRecord([
                'started_on' => $data['started_on'] ?? now()->toDateString(),
                ...$baseline,
            ]);
            $record->forceFill([
                'student_id' => $assessment->student_id,
                'assessment_id' => $assessment->id,
                'subject' => $subject,
                'teacher_id' => $assessment->student->teacher_id,
                'status' => TrainingStatus::InProgress,
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ])->save();

            return $record;
        }, 3);

        return (new TrainingResource($this->loaded($record)))->response()->setStatusCode(201);
    }

    public function show(Request $request, TrainingRecord $training)
    {
        $this->loaded($training);
        ActivityLog::viewed('remedial', $training, $request->user(), [
            'reg_no' => $training->student->reg_no,
            'summary' => "Opened the {$training->subject->label()} training of {$training->student->reg_no}",
        ]);

        return new TrainingResource($training);
    }

    public function update(UpdateTrainingRequest $request, TrainingRecord $training)
    {
        $this->refuseWhenCompleted($training);

        $training->fill($request->validated());
        $training->updated_by = $request->user()->id;
        $training->save();

        return new TrainingResource($this->loaded($training));
    }

    public function complete(Request $request, TrainingRecord $training)
    {
        $this->refuseWhenCompleted($training);

        if (! $training->days()->exists()) {
            throw ValidationException::withMessages(['status' => 'Add at least one diary day before completing the training.']);
        }
        if (! $training->finalReportFilled()) {
            throw ValidationException::withMessages(['status' => 'Fill in the post-remedial report on the last day before completing the training.']);
        }

        $training->forceFill([
            'status' => TrainingStatus::Completed,
            'completed_at' => now(),
            'updated_by' => $request->user()->id,
        ])->save();

        return new TrainingResource($this->loaded($training));
    }

    public function reopen(Request $request, TrainingRecord $training)
    {
        if (! $training->isCompleted()) {
            throw ValidationException::withMessages(['status' => 'This training is already in progress.']);
        }

        $training->forceFill([
            'status' => TrainingStatus::InProgress,
            'completed_at' => null,
            'updated_by' => $request->user()->id,
        ])->save();

        return new TrainingResource($this->loaded($training));
    }

    private function refuseWhenCompleted(TrainingRecord $training): void
    {
        if ($training->isCompleted()) {
            throw ValidationException::withMessages(['status' => 'This training is completed. The admin can reopen it to make changes.']);
        }
    }

    private function loaded(TrainingRecord $training): TrainingRecord
    {
        return $training->load(['student.teacher:id,name', 'teacher:id,name', 'days', 'signatures.signer:id,name']);
    }
}
