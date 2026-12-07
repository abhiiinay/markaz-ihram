<?php

namespace App\Http\Controllers;

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Http\Requests\StoreAssessmentRequest;
use App\Http\Requests\UpdateAssessmentRequest;
use App\Http\Resources\AssessmentListResource;
use App\Http\Resources\AssessmentResource;
use App\Http\Resources\RemedialStudentResource;
use App\Models\RemedialAssessment;
use App\Models\RemedialAssessmentResult;
use App\Models\RemedialStudent;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\ActivityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Remedial assessments (the paper Assessment Form). Access is checked on each route
 * with RemedialAssessmentPolicy, and every list is scoped to what the user may see.
 */
class RemedialAssessmentController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'teacher_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $assessments = RemedialAssessment::query()
            ->forList($request->user(), $filters)
            ->paginate($request->integer('per_page', 20))
            ->withQueryString();

        return AssessmentListResource::collection($assessments);
    }

    /** A student's details, to fill the form when they are assessed again. */
    public function student(RemedialStudent $student)
    {
        return new RemedialStudentResource($student->load('teacher:id,name'));
    }

    /** Reassign a student and their in-progress training records to another active teacher (admin only). */
    public function assign(Request $request, RemedialStudent $student)
    {
        $data = $request->validate([
            'teacher_id' => [
                'required',
                'integer',
                Rule::notIn([$student->teacher_id]),
                Rule::exists('users', 'id')->where(fn ($q) => $q->where('role', Role::Teacher->value)->where('is_active', true)),
            ],
        ]);

        $teacherId = (int) $data['teacher_id'];
        $userId = $request->user()->id;

        DB::transaction(function () use ($student, $teacherId, $userId) {
            $student->forceFill([
                'teacher_id' => $teacherId,
                'updated_by' => $userId,
            ])->save();

            TrainingRecord::query()
                ->where('student_id', $student->id)
                ->where('status', TrainingStatus::InProgress)
                ->update([
                    'teacher_id' => $teacherId,
                    'updated_by' => $userId,
                ]);
        });

        return new RemedialStudentResource($student->fresh()->load('teacher:id,name'));
    }

    public function store(StoreAssessmentRequest $request)
    {
        $user = $request->user();
        $data = $request->validated();

        $assessment = DB::transaction(function () use ($data, $user) {
            if (! empty($data['student_id'])) {
                $student = RemedialStudent::findOrFail($data['student_id']);
                Gate::authorize('view', $student); // a teacher cannot reach another teacher's student (404)
            } else {
                $student = new RemedialStudent;
            }

            $teacherId = $user->role === Role::Admin
                ? $data['teacher_id']
                : ($student->exists ? $student->teacher_id : $user->id);

            $this->saveStudent($student, $data['student'], $teacherId, $user, $data['consent_name'] ?? null, $data['assessed_on']);

            $assessment = new RemedialAssessment(Arr::only($data, ['assessed_on', 'developmental_history', 'impression', 'language_for_remedial']));
            $assessment->forceFill([
                'student_id' => $student->id,
                'assessed_by' => $student->teacher_id,
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ])->save();

            foreach (RemedialSubject::cases() as $subject) {
                $assessment->results()->create($this->resultData($subject, $data['results'][$subject->value]));
            }

            return $assessment;
        }, 3);

        return (new AssessmentResource($this->loaded($assessment)))->response()->setStatusCode(201);
    }

    public function show(Request $request, RemedialAssessment $assessment)
    {
        $this->loaded($assessment);
        ActivityLog::viewed('remedial', $assessment, $request->user(), [
            'reg_no' => $assessment->student->reg_no,
            'summary' => "Opened the assessment of {$assessment->student->reg_no}",
        ]);

        return new AssessmentResource($assessment);
    }

    public function update(UpdateAssessmentRequest $request, RemedialAssessment $assessment)
    {
        $user = $request->user();
        $data = $request->validated();
        $assessment->load(['student', 'results', 'trainingRecords']);

        // Training that has started cannot lose the mark that allowed it.
        foreach (RemedialSubject::cases() as $subject) {
            $started = $assessment->trainingRecords->contains('subject', $subject);
            if ($started && ! $data['results'][$subject->value]['needs_remedial']) {
                throw ValidationException::withMessages([
                    "results.{$subject->value}.needs_remedial" => "{$subject->label()} training has already started, so it must stay marked as needing remedial.",
                ]);
            }
        }

        DB::transaction(function () use ($assessment, $data, $user) {
            $student = $assessment->student;
            $teacherId = $user->role === Role::Admin ? $data['teacher_id'] : $student->teacher_id;
            $this->saveStudent($student, $data['student'], $teacherId, $user);

            $assessment->fill(Arr::only($data, ['assessed_on', 'developmental_history', 'impression', 'language_for_remedial']));
            $assessment->forceFill(['assessed_by' => $student->teacher_id, 'updated_by' => $user->id])->save();
            // Did the assessment's own fields change (the observer logs those)?
            $ownFieldsChanged = array_diff(array_keys($assessment->getChanges()), ['updated_at', 'updated_by', 'assessed_by']) !== [];

            $resultsChanged = false;
            foreach (RemedialSubject::cases() as $subject) {
                $result = $assessment->results->firstWhere('subject', $subject) ?? new RemedialAssessmentResult(['subject' => $subject]);
                $result->assessment_id = $assessment->id;
                $result->fill($this->resultData($subject, $data['results'][$subject->value]))->save();
                $resultsChanged = $resultsChanged || $result->wasChanged() || $result->wasRecentlyCreated;
            }

            // The findings are saved in their own rows, so the assessment itself needs a line for them.
            if ($resultsChanged && ! $ownFieldsChanged) {
                ActivityLog::record('remedial', 'updated', $assessment, $user, properties: [
                    'reg_no' => $student->reg_no,
                    'summary' => "Edited the assessment of {$student->reg_no}",
                    'changed' => ['results'],
                ]);
            }
        }, 3);

        return new AssessmentResource($this->loaded($assessment->refresh()));
    }

    /** The student row behind an assessment: new (with number and consent) or updated. */
    private function saveStudent(RemedialStudent $student, array $fields, int $teacherId, User $user, ?string $consentName = null, ?string $assessedOn = null): void
    {
        $student->fill($fields);
        $previousTeacher = $student->teacher_id;

        if (! $student->exists) {
            $student->forceFill([
                'reg_no' => RemedialStudent::nextRegNo(Carbon::parse($assessedOn)->year),
                'consent_name' => $consentName,
                'consent_at' => now(),
                'created_by' => $user->id,
            ]);
        }

        $student->forceFill(['teacher_id' => $teacherId, 'updated_by' => $user->id])->save();

        // The training records still in progress follow the student to the new teacher.
        if ($previousTeacher !== null && $previousTeacher !== $teacherId) {
            $student->trainingRecords()->where('status', 'in_progress')->get()
                ->each(fn ($record) => $record->forceFill(['teacher_id' => $teacherId, 'updated_by' => $user->id])->save());
        }
    }

    /** @return array<string, mixed> */
    private function resultData(RemedialSubject $subject, array $result): array
    {
        $keys = $subject->isLanguage()
            ? ['needs_remedial', 'reading', 'copy_writing', 'writing', 'current_status']
            : ['needs_remedial', 'current_status'];

        return ['subject' => $subject, ...Arr::only($result, $keys)];
    }

    private function loaded(RemedialAssessment $assessment): RemedialAssessment
    {
        return $assessment->load(['student.teacher:id,name', 'results', 'trainingRecords:id,assessment_id,subject,status']);
    }
}
