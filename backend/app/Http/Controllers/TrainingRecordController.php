<?php

namespace App\Http\Controllers;

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\SignatureSlot;
use App\Enums\TrainingStatus;
use App\Http\Requests\StartTrainingRequest;
use App\Http\Requests\UpdateTrainingRequest;
use App\Http\Resources\TrainingListResource;
use App\Http\Resources\TrainingResource;
use App\Models\RemedialAssessment;
use App\Models\RemedialAssessmentResult;
use App\Models\TrainingRecord;
use App\Models\TrainingSignature;
use App\Support\ActivityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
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
            ->awaitingTraining($request->user())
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
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['in_progress', 'completed', 'discontinued', 'all'])],
            'subject' => ['nullable', Rule::enum(RemedialSubject::class)],
            'teacher_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $records = TrainingRecord::query()
            ->forList($request->user(), $filters)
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
        if (in_array($training->status, [TrainingStatus::Completed, TrainingStatus::Discontinued], true)) {
            $this->refuseWhenCompleted($training);
        }

        if (! $training->days()->exists()) {
            throw ValidationException::withMessages(['status' => 'Add at least one diary day before completing the training.']);
        }
        if (! $training->finalReportFilled()) {
            throw ValidationException::withMessages(['status' => 'Fill in the post-remedial report on the last day before completing the training.']);
        }

        $user = $request->user();

        if ($user->role !== Role::Admin) {
            if ($training->status === TrainingStatus::Review) {
                throw ValidationException::withMessages(['status' => 'This training is already awaiting admin review.']);
            }

            $training->forceFill([
                'status' => TrainingStatus::Review,
                'updated_by' => $user->id,
            ])->save();

            return new TrainingResource($this->loaded($training));
        }

        $hasAdminSignature = $training->signatures()
            ->whereIn('slot', [
                SignatureSlot::ChiefRemediator->value,
                SignatureSlot::Coordinator->value,
                SignatureSlot::HeadOfDepartment->value,
            ])
            ->exists();

        if ($request->filled('signer_name') || $request->hasFile('signature')) {
            $data = $request->validate([
                'signer_name' => ['required', 'string', 'max:150'],
                'signature' => ['required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:1024'],
            ]);

            $signature = $training->signatures()->where('slot', SignatureSlot::ChiefRemediator->value)->first() ?? new TrainingSignature;
            $old = $signature->image_path;

            $signature->forceFill([
                'training_record_id' => $training->id,
                'slot' => SignatureSlot::ChiefRemediator,
                'signer_name' => trim($data['signer_name']),
                'image_path' => $request->file('signature')->store('training-signatures'),
                'signed_at' => now(),
                'signed_by' => $user->id,
            ])->save();

            if ($old) {
                Storage::delete($old);
            }
        } elseif (! $hasAdminSignature) {
            throw ValidationException::withMessages(['signature' => 'Add the admin signature before completing the training.']);
        }

        $training->forceFill([
            'status' => TrainingStatus::Completed,
            'completed_at' => now(),
            'updated_by' => $user->id,
        ])->save();

        return new TrainingResource($this->loaded($training));
    }

    public function reopen(Request $request, TrainingRecord $training)
    {
        if (! $training->isLocked()) {
            throw ValidationException::withMessages(['status' => 'This training is already in progress.']);
        }

        $training->forceFill([
            'status' => TrainingStatus::InProgress,
            'completed_at' => null,
            'discontinued_at' => null,
            'discontinued_reason' => null,
            'updated_by' => $request->user()->id,
        ])->save();

        return new TrainingResource($this->loaded($training));
    }

    public function updateStatus(Request $request, TrainingRecord $training)
    {
        $this->refuseWhenCompleted($training);

        $data = $request->validate([
            'status' => ['required', Rule::in([TrainingStatus::Discontinued->value])],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $training->forceFill([
            'status' => TrainingStatus::Discontinued,
            'discontinued_reason' => trim($data['reason']),
            'discontinued_at' => now(),
            'updated_by' => $request->user()->id,
        ])->save();

        return new TrainingResource($this->loaded($training));
    }

    private function refuseWhenCompleted(TrainingRecord $training): void
    {
        if ($training->isLocked()) {
            $message = $training->status === TrainingStatus::Discontinued
                ? 'This training is discontinued. The admin can reopen it to make changes.'
                : 'This training is completed. The admin can reopen it to make changes.';
            throw ValidationException::withMessages(['status' => $message]);
        }
    }

    private function loaded(TrainingRecord $training): TrainingRecord
    {
        return $training->load(['student.teacher:id,name', 'teacher:id,name', 'days', 'signatures.signer:id,name']);
    }
}
