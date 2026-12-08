<?php

use App\Models\Activity;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/** A complete Assessment Form, as the screen sends it: Arabic and English need remedial. */
function assessmentPayload(array $overrides = []): array
{
    $language = fn (bool $needs) => [
        'needs_remedial' => $needs,
        'reading' => 'Reads single letters only',
        'copy_writing' => 'Copies slowly with mistakes',
        'writing' => 'Cannot write words',
        'current_status' => 'Beginner',
    ];

    return array_merge([
        'assessed_on' => now()->toDateString(),
        'student' => [
            'name' => 'Aysha Fida',
            'gender' => 'female',
            'age' => 9,
            'dob' => null,
            'education' => 'Class 4',
            'place' => 'Karanthur',
            'guardian_name' => 'Abdul Rahman',
            'informant_name' => 'Sainaba',
            'address' => "Karanthur\nKozhikode",
            'phone' => '9876543210',
            'whatsapp_no' => '9876543210',
            'email' => null,
        ],
        'developmental_history' => 'Walked at 14 months.',
        'impression' => 'Difficulty with Arabic and English reading.',
        'language_for_remedial' => 'Arabic first, then English.',
        'results' => [
            'arabic' => $language(true),
            'malayalam' => $language(false),
            'english' => $language(true),
            'arithmetic' => ['needs_remedial' => false, 'current_status' => 'Adds and subtracts.'],
        ],
        'consent' => true,
        'consent_name' => 'Abdul Rahman',
    ], $overrides);
}

/** A training record in progress for one teacher's student. */
function trainingFor(User $teacher, string $subject = 'arabic'): TrainingRecord
{
    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id]);
    $assessment = RemedialAssessment::factory()->needing($subject)->create(['student_id' => $student->id]);

    return TrainingRecord::factory()->create(['assessment_id' => $assessment->id, 'subject' => $subject]);
}

function pngSignature(): UploadedFile
{
    return UploadedFile::fake()->image('signature.png', 300, 100);
}

// --- Who can reach remedial ----------------------------------------------

it('asks guests to log in', function () {
    $this->getJson('/api/remedial/assessments')->assertUnauthorized();
    $this->postJson('/api/remedial/assessments', assessmentPayload())->assertUnauthorized();
    $this->getJson('/api/remedial/training')->assertUnauthorized();
    $this->getJson('/api/remedial/training/queue')->assertUnauthorized();
});

it('keeps psychologists out of remedial entirely', function () {
    $psychologist = User::factory()->psychologist()->create();
    $training = trainingFor(User::factory()->teacher()->create());

    $this->actingAs($psychologist)->getJson('/api/remedial/assessments')->assertForbidden();
    $this->actingAs($psychologist)->postJson('/api/remedial/assessments', assessmentPayload())->assertForbidden();
    $this->actingAs($psychologist)->getJson('/api/remedial/training')->assertForbidden();
    $this->actingAs($psychologist)->getJson('/api/remedial/training/queue')->assertForbidden();
    $this->actingAs($psychologist)->getJson("/api/remedial/training/{$training->id}")->assertNotFound();
    $this->actingAs($psychologist)->getJson("/api/remedial/assessments/{$training->assessment_id}")->assertNotFound();
});

it('answers 404 when a teacher opens another teacher\'s records', function () {
    $teacher = User::factory()->teacher()->create();
    $theirs = trainingFor(User::factory()->teacher()->create());

    $this->actingAs($teacher)->getJson("/api/remedial/training/{$theirs->id}")->assertNotFound();
    $this->actingAs($teacher)->putJson("/api/remedial/training/{$theirs->id}", ['started_on' => now()->toDateString()])->assertNotFound();
    $this->actingAs($teacher)->postJson("/api/remedial/training/{$theirs->id}/days", ['entry_date' => now()->toDateString(), 'note' => 'x'])->assertNotFound();
    $this->actingAs($teacher)->getJson("/api/remedial/assessments/{$theirs->assessment_id}")->assertNotFound();
    $this->actingAs($teacher)->getJson("/api/remedial/students/{$theirs->student_id}")->assertNotFound();
    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $theirs->assessment_id, 'subject' => 'arabic'])->assertNotFound();

    $this->actingAs($teacher)->getJson('/api/remedial/assessments')->assertOk()->assertJsonCount(0, 'data');
    $this->actingAs($teacher)->getJson('/api/remedial/training?status=all')->assertOk()->assertJsonCount(0, 'data');
});

// --- Recording an assessment ---------------------------------------------

it('lets a teacher record an assessment, always for themselves', function () {
    $teacher = User::factory()->teacher()->create(['name' => 'Ustad Anwar']);
    $other = User::factory()->teacher()->create();

    $response = $this->actingAs($teacher)
        ->postJson('/api/remedial/assessments', assessmentPayload(['teacher_id' => $other->id]))
        ->assertCreated()
        ->assertJsonPath('data.student.reg_no', 'RM-'.now()->year.'-0001')
        ->assertJsonPath('data.student.name', 'Aysha Fida')
        ->assertJsonPath('data.student.teacher.name', 'Ustad Anwar')
        ->assertJsonPath('data.results.arabic.needs_remedial', true)
        ->assertJsonPath('data.results.malayalam.needs_remedial', false)
        ->assertJsonPath('data.results.english.reading', 'Reads single letters only')
        ->assertJsonPath('data.results.arithmetic.current_status', 'Adds and subtracts.')
        ->assertJsonPath('data.results.arabic.training_id', null);

    $student = RemedialStudent::firstOrFail();
    expect($student->teacher_id)->toBe($teacher->id)
        ->and($student->consent_name)->toBe('Abdul Rahman')
        ->and($student->consent_at)->not->toBeNull()
        ->and($student->created_by)->toBe($teacher->id);

    $assessment = RemedialAssessment::findOrFail($response->json('data.id'));
    expect($assessment->assessed_by)->toBe($teacher->id)
        ->and($assessment->results)->toHaveCount(4);
});

it('makes the admin choose an active teacher', function () {
    $admin = User::factory()->admin()->create();
    $active = User::factory()->teacher()->create(['name' => 'Ustad Anwar']);
    $inactive = User::factory()->teacher()->inactive()->create();
    $psychologist = User::factory()->psychologist()->create();

    $this->actingAs($admin)->postJson('/api/remedial/assessments', assessmentPayload())
        ->assertJsonValidationErrors('teacher_id');
    $this->actingAs($admin)->postJson('/api/remedial/assessments', assessmentPayload(['teacher_id' => $inactive->id]))
        ->assertJsonValidationErrors('teacher_id');
    $this->actingAs($admin)->postJson('/api/remedial/assessments', assessmentPayload(['teacher_id' => $psychologist->id]))
        ->assertJsonValidationErrors('teacher_id');

    $this->actingAs($admin)->postJson('/api/remedial/assessments', assessmentPayload(['teacher_id' => $active->id]))
        ->assertCreated()
        ->assertJsonPath('data.student.teacher.id', $active->id);
});

it('numbers students one after another', function () {
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())
        ->assertJsonPath('data.student.reg_no', 'RM-'.now()->year.'-0001');
    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())
        ->assertJsonPath('data.student.reg_no', 'RM-'.now()->year.'-0002');
});

it('needs the parent or guardian\'s consent for a new student', function () {
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload(['consent' => false]))
        ->assertJsonValidationErrors('consent');
    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload(['consent_name' => '']))
        ->assertJsonValidationErrors('consent_name');
    expect(RemedialStudent::count())->toBe(0);
});

it('validates the assessment form', function (array $overrides, string $field) {
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload($overrides))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'no name' => [['student' => ['name' => '', 'gender' => 'male', 'age' => 9, 'guardian_name' => 'A', 'phone' => '9876543210']], 'student.name'],
    'phone is not 10 digits' => [['student' => ['name' => 'A', 'gender' => 'male', 'age' => 9, 'guardian_name' => 'A', 'phone' => '12345']], 'student.phone'],
    'no guardian' => [['student' => ['name' => 'A', 'gender' => 'male', 'age' => 9, 'guardian_name' => '', 'phone' => '9876543210']], 'student.guardian_name'],
    'interview date in the future' => [['assessed_on' => '2999-01-01'], 'assessed_on'],
    'a subject is missing' => [['results' => ['arabic' => ['needs_remedial' => true]]], 'results.malayalam'],
]);

it('stores the findings encrypted', function () {
    $teacher = User::factory()->teacher()->create();

    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->assertCreated();

    $history = DB::table('remedial_assessments')->value('developmental_history');
    $reading = DB::table('remedial_assessment_results')->where('subject', 'arabic')->value('reading');

    expect($history)->not->toContain('Walked at 14 months')
        ->and(Crypt::decryptString($history))->toBe('Walked at 14 months.')
        ->and($reading)->not->toContain('single letters')
        ->and(Crypt::decryptString($reading))->toBe('Reads single letters only');
});

it('assesses an existing student again without a new number or consent', function () {
    $teacher = User::factory()->teacher()->create();
    $first = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->assertCreated();
    $studentId = $first->json('data.student.id');

    $again = assessmentPayload(['student_id' => $studentId, 'consent' => false, 'consent_name' => '']);
    $again['student']['age'] = 10;

    $this->actingAs($teacher)->postJson('/api/remedial/assessments', $again)
        ->assertCreated()
        ->assertJsonPath('data.student.id', $studentId)
        ->assertJsonPath('data.student.age', 10)
        ->assertJsonPath('data.student.reg_no', 'RM-'.now()->year.'-0001');

    expect(RemedialStudent::count())->toBe(1)
        ->and(RemedialAssessment::count())->toBe(2);
});

it('does not let a teacher assess another teacher\'s student', function () {
    $teacher = User::factory()->teacher()->create();
    $theirs = RemedialStudent::factory()->create();

    $this->actingAs($teacher)
        ->postJson('/api/remedial/assessments', assessmentPayload(['student_id' => $theirs->id]))
        ->assertNotFound();
});

// --- Editing and listing assessments -------------------------------------

it('edits an assessment, its student and its findings', function () {
    $teacher = User::factory()->teacher()->create();
    $id = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->json('data.id');

    $edit = assessmentPayload(['impression' => 'Now also weak in Malayalam.']);
    $edit['student']['place'] = 'Kozhikode';
    $edit['results']['malayalam']['needs_remedial'] = true;

    $this->actingAs($teacher)->putJson("/api/remedial/assessments/{$id}", $edit)
        ->assertOk()
        ->assertJsonPath('data.impression', 'Now also weak in Malayalam.')
        ->assertJsonPath('data.student.place', 'Kozhikode')
        ->assertJsonPath('data.results.malayalam.needs_remedial', true);
});

it('keeps the mark on a subject whose training has started', function () {
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher, 'arabic');

    $payload = assessmentPayload();
    $payload['results']['arabic']['needs_remedial'] = false;

    $this->actingAs($teacher)->putJson("/api/remedial/assessments/{$training->assessment_id}", $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('results.arabic.needs_remedial');
});

it('lets the admin move a student to another teacher, and their training with them', function () {
    $admin = User::factory()->admin()->create();
    $new = User::factory()->teacher()->create(['name' => 'Ustad Rafi']);
    $training = trainingFor(User::factory()->teacher()->create());

    $this->actingAs($admin)
        ->putJson("/api/remedial/assessments/{$training->assessment_id}", assessmentPayload(['teacher_id' => $new->id]))
        ->assertOk()
        ->assertJsonPath('data.student.teacher.name', 'Ustad Rafi');

    expect($training->student->fresh()->teacher_id)->toBe($new->id)
        ->and($training->fresh()->teacher_id)->toBe($new->id);
});

it('lists the assessments a user may see, searchable, with the subjects that need remedial', function () {
    $teacher = User::factory()->teacher()->create();
    $mine = trainingFor($teacher, 'arabic');
    $mine->student->update(['name' => 'Zainab Noor']);
    RemedialAssessment::factory()->create(); // another teacher's

    $this->actingAs($teacher)->getJson('/api/remedial/assessments')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.student.name', 'Zainab Noor')
        ->assertJsonPath('data.0.remedial.0.subject', 'arabic')
        ->assertJsonPath('data.0.remedial.0.training_id', $mine->id);

    $this->actingAs($teacher)->getJson('/api/remedial/assessments?q=Zainab')->assertJsonCount(1, 'data');
    $this->actingAs($teacher)->getJson('/api/remedial/assessments?q=nobody')->assertJsonCount(0, 'data');

    $this->actingAs(User::factory()->admin()->create())->getJson('/api/remedial/assessments')->assertJsonCount(2, 'data');
});

// --- Training: the queue and starting ------------------------------------

it('queues the subjects marked "needs remedial" that have no training yet', function () {
    $teacher = User::factory()->teacher()->create();
    $student = RemedialStudent::factory()->create(['teacher_id' => $teacher->id, 'name' => 'Aysha Fida']);
    $assessment = RemedialAssessment::factory()->needing('arabic', 'arithmetic')->create(['student_id' => $student->id]);
    RemedialAssessment::factory()->needing('english')->create(); // another teacher's

    $queue = $this->actingAs($teacher)->getJson('/api/remedial/training/queue')->assertOk()->json('data');
    expect(collect($queue)->pluck('subject')->sort()->values()->all())->toBe(['arabic', 'arithmetic'])
        ->and($queue[0]['student']['name'])->toBe('Aysha Fida');

    // Starting Arabic takes it off the queue.
    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessment->id, 'subject' => 'arabic'])->assertCreated();

    $queue = $this->actingAs($teacher)->getJson('/api/remedial/training/queue')->json('data');
    expect(collect($queue)->pluck('subject')->all())->toBe(['arithmetic']);

    // The admin sees everyone's: this teacher's arithmetic and the other teacher's English.
    $this->actingAs(User::factory()->admin()->create())->getJson('/api/remedial/training/queue')->assertJsonCount(2, 'data');
});

it('starts training for a flagged subject, copying the assessment findings', function () {
    $teacher = User::factory()->teacher()->create(['name' => 'Ustad Anwar']);
    $assessmentId = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->json('data.id');

    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'arabic'])
        ->assertCreated()
        ->assertJsonPath('data.subject', 'arabic')
        ->assertJsonPath('data.status', 'in_progress')
        ->assertJsonPath('data.started_on', now()->toDateString())
        ->assertJsonPath('data.teacher.name', 'Ustad Anwar')
        ->assertJsonPath('data.student.reg_no', 'RM-'.now()->year.'-0001')
        ->assertJsonPath('data.baseline_reading', 'Reads single letters only')
        ->assertJsonPath('data.baseline_copying', 'Copies slowly with mistakes')
        ->assertJsonPath('data.baseline_writing', 'Cannot write words')
        ->assertJsonCount(0, 'data.days');
});

it('copies arithmetic\'s single box into the baseline notes', function () {
    $teacher = User::factory()->teacher()->create();
    $payload = assessmentPayload();
    $payload['results']['arithmetic'] = ['needs_remedial' => true, 'current_status' => 'Cannot add two digits.'];
    $assessmentId = $this->actingAs($teacher)->postJson('/api/remedial/assessments', $payload)->json('data.id');

    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'arithmetic'])
        ->assertCreated()
        ->assertJsonPath('data.baseline_notes', 'Cannot add two digits.')
        ->assertJsonPath('data.baseline_reading', null);
});

it('only starts training once for a subject, and only if it was flagged', function () {
    $teacher = User::factory()->teacher()->create();
    $assessmentId = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->json('data.id');

    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'malayalam'])
        ->assertUnprocessable()->assertJsonValidationErrors('subject');

    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'english'])->assertCreated();
    $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'english'])
        ->assertUnprocessable()->assertJsonValidationErrors('subject');

    expect(TrainingRecord::count())->toBe(1);
});

it('lists training records, in progress by default', function () {
    $teacher = User::factory()->teacher()->create();
    $active = trainingFor($teacher, 'arabic');
    $done = trainingFor($teacher, 'english');
    $done->forceFill(['status' => 'completed', 'completed_at' => now()])->save();
    TrainingDay::factory()->create(['training_record_id' => $active->id, 'day_no' => 1, 'entry_date' => '2026-12-01']);
    TrainingDay::factory()->create(['training_record_id' => $active->id, 'day_no' => 2, 'entry_date' => '2026-12-03']);

    $this->actingAs($teacher)->getJson('/api/remedial/training')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $active->id)
        ->assertJsonPath('data.0.days_count', 2)
        ->assertJsonPath('data.0.last_entry_on', '2026-12-03');

    $this->actingAs($teacher)->getJson('/api/remedial/training?status=completed')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $done->id);
    $this->actingAs($teacher)->getJson('/api/remedial/training?status=all')->assertJsonCount(2, 'data');
    $this->actingAs($teacher)->getJson('/api/remedial/training?subject=english&status=all')->assertJsonCount(1, 'data');
});

it('lets the admin filter training by teacher', function () {
    $admin = User::factory()->admin()->create();
    $teacher = User::factory()->teacher()->create();
    trainingFor($teacher);
    trainingFor(User::factory()->teacher()->create());

    $this->actingAs($admin)->getJson('/api/remedial/training')->assertJsonCount(2, 'data');
    $this->actingAs($admin)->getJson("/api/remedial/training?teacher_id={$teacher->id}")->assertJsonCount(1, 'data');
});

it('saves the registration, summary and reports, encrypted', function () {
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);

    $this->actingAs($teacher)->putJson("/api/remedial/training/{$training->id}", [
        'started_on' => now()->toDateString(),
        'diagnosis' => 'Dyslexia suspected',
        'complaints_at_registration' => 'Cannot read Arabic letters',
        'therapies_administered' => 'Phonics drills',
        'improvements' => 'Reads 10 letters',
        'final_reading' => 'Reads short words',
        'remarks' => 'Good progress',
        'parent_feedback' => 'Happy with the progress',
    ])
        ->assertOk()
        ->assertJsonPath('data.diagnosis', 'Dyslexia suspected')
        ->assertJsonPath('data.parent_feedback', 'Happy with the progress');

    $raw = DB::table('training_records')->value('diagnosis');
    expect($raw)->not->toContain('Dyslexia')->and(Crypt::decryptString($raw))->toBe('Dyslexia suspected');
});

// --- The diary ------------------------------------------------------------

it('adds diary days one after another, with a date the teacher chooses', function () {
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    $url = "/api/remedial/training/{$training->id}/days";

    $first = now()->subDays(6)->toDateString();
    $earlier = now()->subDays(17)->toDateString();

    $this->actingAs($teacher)->postJson($url, ['entry_date' => $first, 'note' => 'Letters alif to ta'])
        ->assertCreated()
        ->assertJsonCount(1, 'data.days')
        ->assertJsonPath('data.days.0.day_no', 1)
        ->assertJsonPath('data.days.0.entry_date', $first);

    // Dates are free: any day, in any order, as long as it is not in the future.
    $this->actingAs($teacher)->postJson($url, ['entry_date' => $earlier, 'note' => 'Revision'])
        ->assertCreated()
        ->assertJsonCount(2, 'data.days')
        ->assertJsonPath('data.days.1.day_no', 2)
        ->assertJsonPath('data.days.1.entry_date', $earlier);
});

it('needs a note and a date that is not in the future', function () {
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    $url = "/api/remedial/training/{$training->id}/days";

    $this->actingAs($teacher)->postJson($url, ['entry_date' => now()->toDateString(), 'note' => ''])->assertJsonValidationErrors('note');
    $this->actingAs($teacher)->postJson($url, ['entry_date' => now()->addDay()->toDateString(), 'note' => 'x'])->assertJsonValidationErrors('entry_date');
    expect(TrainingDay::count())->toBe(0);
});

it('edits a diary day', function () {
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    TrainingDay::factory()->create(['training_record_id' => $training->id, 'day_no' => 1]);

    $date = now()->subDays(5)->toDateString();

    $this->actingAs($teacher)->putJson("/api/remedial/training/{$training->id}/days/1", ['entry_date' => $date, 'note' => 'Corrected note'])
        ->assertOk()
        ->assertJsonPath('data.days.0.note', 'Corrected note')
        ->assertJsonPath('data.days.0.entry_date', $date);

    $this->actingAs($teacher)->putJson("/api/remedial/training/{$training->id}/days/9", ['entry_date' => $date, 'note' => 'x'])->assertNotFound();

    $raw = DB::table('training_days')->value('note');
    expect($raw)->not->toContain('Corrected')->and(Crypt::decryptString($raw))->toBe('Corrected note');
});

// --- Completing -----------------------------------------------------------

it('submits for review when teacher completes, and requires admin signature to finalize completion', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();
    $admin = User::factory()->admin()->create(['name' => 'Admin Chief']);
    $training = trainingFor($teacher);
    $complete = "/api/remedial/training/{$training->id}/complete";

    $this->actingAs($teacher)->postJson($complete)->assertUnprocessable()->assertJsonValidationErrors('status');

    TrainingDay::factory()->create(['training_record_id' => $training->id, 'day_no' => 1]);
    $this->actingAs($teacher)->postJson($complete)->assertUnprocessable()->assertJsonValidationErrors('status');

    $training->update(['final_writing' => 'Writes short words']);
    $this->actingAs($teacher)->postJson($complete)
        ->assertOk()
        ->assertJsonPath('data.status', 'review');

    expect($training->fresh()->completed_at)->toBeNull();

    // Admin cannot complete without a signature.
    $this->actingAs($admin)->postJson($complete)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('signature');

    // Admin accepts with signature -> completed.
    $this->actingAs($admin)->post($complete, [
        'signer_name' => 'Admin Chief',
        'signature' => pngSignature(),
    ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.status', 'completed')
        ->assertJsonPath('data.signatures.chief_remediator.signer_name', 'Admin Chief');

    expect($training->fresh()->completed_at)->not->toBeNull();
});

it('locks a training in review or completed until the admin reopens it', function () {
    $teacher = User::factory()->teacher()->create();
    $admin = User::factory()->admin()->create();
    $training = trainingFor($teacher);
    TrainingDay::factory()->create(['training_record_id' => $training->id, 'day_no' => 1]);
    $training->update(['final_reading' => 'Reads well']);

    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/complete")
        ->assertOk()
        ->assertJsonPath('data.status', 'review');

    $this->actingAs($teacher)->putJson("/api/remedial/training/{$training->id}", ['started_on' => now()->toDateString()])
        ->assertUnprocessable()->assertJsonValidationErrors('status');
    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/days", ['entry_date' => now()->toDateString(), 'note' => 'x'])
        ->assertUnprocessable()->assertJsonValidationErrors('status');
    $this->actingAs($teacher)->putJson("/api/remedial/training/{$training->id}/days/1", ['entry_date' => now()->toDateString(), 'note' => 'x'])
        ->assertUnprocessable();

    // Only the admin may reopen.
    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/reopen")->assertForbidden();
    $this->actingAs($admin)->postJson("/api/remedial/training/{$training->id}/reopen")
        ->assertOk()
        ->assertJsonPath('data.status', 'in_progress');

    $this->actingAs($teacher)->postJson("/api/remedial/training/{$training->id}/days", ['entry_date' => now()->toDateString(), 'note' => 'Back to work'])
        ->assertCreated();
});

// --- Signatures -----------------------------------------------------------

it('lets the teacher and the parent sign on the teacher\'s device', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create(['name' => 'Ustad Anwar']);
    $training = trainingFor($teacher);

    foreach (['remediator' => 'Ustad Anwar', 'parent' => 'Abdul Rahman'] as $slot => $name) {
        $response = $this->actingAs($teacher)
            ->post("/api/remedial/training/{$training->id}/signatures/{$slot}", ['signer_name' => $name, 'signature' => pngSignature()], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath("data.signatures.{$slot}.signer_name", $name)
            ->assertJsonPath("data.signatures.{$slot}.signed_by", 'Ustad Anwar');

        expect($response->json("data.signatures.{$slot}.image_url"))->toContain("/api/remedial/training/{$training->id}/signatures/{$slot}");
    }

    $this->actingAs($teacher)->getJson("/api/remedial/training/{$training->id}")
        ->assertJsonPath('data.signatures.chief_remediator', null);

    $this->actingAs($teacher)->get("/api/remedial/training/{$training->id}/signatures/parent")->assertOk();
});

it('leaves the supervising authorities\' signatures to the admin', function (string $slot) {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();
    $admin = User::factory()->admin()->create();
    $training = trainingFor($teacher);
    $url = "/api/remedial/training/{$training->id}/signatures/{$slot}";
    $data = ['signer_name' => 'Dr. Supervisor', 'signature' => pngSignature()];

    $this->actingAs($teacher)->post($url, $data, ['Accept' => 'application/json'])->assertForbidden();

    $this->actingAs($admin)->post($url, ['signer_name' => 'Dr. Supervisor', 'signature' => pngSignature()], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath("data.signatures.{$slot}.signer_name", 'Dr. Supervisor');
})->with(['chief_remediator', 'coordinator', 'head_of_department']);

it('replaces and removes a signature, deleting the old image', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    $url = "/api/remedial/training/{$training->id}/signatures/parent";

    $this->actingAs($teacher)->post($url, ['signer_name' => 'Abdul Rahman', 'signature' => pngSignature()], ['Accept' => 'application/json'])->assertOk();
    $first = $training->signatures()->firstOrFail()->image_path;
    Storage::assertExists($first);

    $this->actingAs($teacher)->post($url, ['signer_name' => 'Abdul Rahman', 'signature' => pngSignature()], ['Accept' => 'application/json'])->assertOk();
    $second = $training->signatures()->firstOrFail()->image_path;
    Storage::assertMissing($first);
    Storage::assertExists($second);
    expect($training->signatures()->count())->toBe(1);

    $this->actingAs($teacher)->deleteJson($url)->assertOk()->assertJsonPath('data.signatures.parent', null);
    Storage::assertMissing($second);
});

it('keeps signature images to the people who may see the record', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    $url = "/api/remedial/training/{$training->id}/signatures/remediator";

    $this->actingAs($teacher)->post($url, ['signer_name' => 'T', 'signature' => pngSignature()], ['Accept' => 'application/json'])->assertOk();

    $this->actingAs(User::factory()->admin()->create())->get($url)->assertOk();
    $this->actingAs(User::factory()->teacher()->create())->get($url)->assertNotFound();
    $this->actingAs(User::factory()->psychologist()->create())->get($url)->assertNotFound();
});

it('only takes a small PNG as a signature, and knows its slots', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();
    $training = trainingFor($teacher);
    $base = "/api/remedial/training/{$training->id}/signatures";

    $this->actingAs($teacher)
        ->post("$base/parent", ['signer_name' => 'A', 'signature' => UploadedFile::fake()->create('s.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('signature');
    $this->actingAs($teacher)
        ->post("$base/parent", ['signer_name' => '', 'signature' => pngSignature()], ['Accept' => 'application/json'])
        ->assertUnprocessable()->assertJsonValidationErrors('signer_name');
    $this->actingAs($teacher)
        ->post("$base/janitor", ['signer_name' => 'A', 'signature' => pngSignature()], ['Accept' => 'application/json'])
        ->assertNotFound();
});

// --- The activity log -------------------------------------------------------

it('logs remedial work without writing what was said about a child', function () {
    Storage::fake('local');
    $teacher = User::factory()->teacher()->create();

    $assessmentId = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->json('data.id');
    $trainingId = $this->actingAs($teacher)->postJson('/api/remedial/training', ['assessment_id' => $assessmentId, 'subject' => 'arabic'])->json('data.id');
    $this->actingAs($teacher)->postJson("/api/remedial/training/{$trainingId}/days", ['entry_date' => now()->toDateString(), 'note' => 'Secret diary note about the child'])->assertCreated();
    $this->actingAs($teacher)->post("/api/remedial/training/{$trainingId}/signatures/parent", ['signer_name' => 'Abdul Rahman', 'signature' => pngSignature()], ['Accept' => 'application/json'])->assertOk();

    $summaries = Activity::where('log_name', 'remedial')->get()->map(fn ($line) => $line->getProperty('summary'))->filter()->all();

    expect($summaries)->toContain('Registered student RM-'.now()->year.'-0001')
        ->toContain('Recorded an assessment for RM-'.now()->year.'-0001')
        ->toContain('Started Arabic training for RM-'.now()->year.'-0001')
        ->toContain('Added Day 1 to the Arabic training of RM-'.now()->year.'-0001')
        ->toContain('Signed as parent on the Arabic training of RM-'.now()->year.'-0001');

    $everything = Activity::where('log_name', 'remedial')->get()->toJson();
    expect($everything)->not->toContain('Secret diary note')
        ->not->toContain('Walked at 14 months')
        ->not->toContain('single letters');
});

it('logs a change to the findings alone', function () {
    $teacher = User::factory()->teacher()->create();
    $id = $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->json('data.id');

    $edit = assessmentPayload();
    $edit['results']['malayalam']['reading'] = 'Reads fluently';
    $this->actingAs($teacher)->putJson("/api/remedial/assessments/{$id}", $edit)->assertOk();

    $edited = Activity::where('log_name', 'remedial')->where('event', 'updated')->get();
    expect($edited)->toHaveCount(1)
        ->and($edited->first()->getProperty('summary'))->toStartWith('Edited the assessment of RM-');
});

it('offers the remedial filter on the activity page', function () {
    $teacher = User::factory()->teacher()->create();
    $this->actingAs($teacher)->postJson('/api/remedial/assessments', assessmentPayload())->assertCreated();

    $this->actingAs(User::factory()->admin()->create())->getJson('/api/activity?kind=remedial')
        ->assertOk()
        ->assertJsonPath('data.0.summary', fn ($summary) => str_contains($summary, 'RM-'))
        ->assertJsonPath('data.0.record', fn ($record) => in_array($record['type'] ?? null, ['assessment', 'training'], true) || $record === null);
});
