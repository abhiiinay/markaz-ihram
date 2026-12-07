<?php

use App\Enums\CaseStatus;
use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Http\Controllers\ExportController;
use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use OpenSpout\Reader\XLSX\Reader;

uses(RefreshDatabase::class);

function readXlsxRows(\Illuminate\Testing\TestResponse $response): array
{
    ob_start();
    $response->sendContent();
    $content = ob_get_clean();

    $path = tempnam(sys_get_temp_dir(), 'read_').'.xlsx';
    file_put_contents($path, $content);

    $reader = new Reader;
    $reader->open($path);
    $rows = [];
    foreach ($reader->getSheetIterator() as $sheet) {
        foreach ($sheet->getRowIterator() as $row) {
            $rows[] = $row->toArray();
        }
        break;
    }
    $reader->close();
    @unlink($path);

    return $rows;
}

test('a guest cannot export', function () {
    $this->getJson('/api/exports/counseling-clients')->assertUnauthorized();
    $this->getJson('/api/exports/remedial-students')->assertUnauthorized();
    $this->getJson('/api/exports/training-records')->assertUnauthorized();
});

test('roles cannot export sections outside their access', function () {
    $psych = User::factory()->create(['role' => Role::Psychologist]);
    $teacher = User::factory()->create(['role' => Role::Teacher]);

    $this->actingAs($teacher)->getJson('/api/exports/counseling-clients')->assertForbidden();
    $this->actingAs($psych)->getJson('/api/exports/remedial-students')->assertForbidden();
    $this->actingAs($psych)->getJson('/api/exports/training-records')->assertForbidden();
});

test('counseling-clients export streams xlsx with exact headers, scoping, filters, activity log and no clinical text', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $psych1 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Amina']);
    $psych2 = User::factory()->create(['role' => Role::Psychologist, 'name' => 'Dr. Bilal']);

    $ownClient = CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'file_no' => 'CN-2026-0001',
        'name' => 'ആയിഷ',
        'status' => CaseStatus::Active,
        'diagnostic_formulation' => 'SECRET-NOTE diagnosis',
    ]);
    CounselingSession::factory()->create([
        'client_id' => $ownClient->id,
        'day_no' => 1,
        'notes' => 'SECRET-NOTE session',
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych1->id,
        'file_no' => 'CN-2026-0002',
        'name' => 'Closed Client',
        'status' => CaseStatus::Closed,
    ]);
    CounselingClient::factory()->create([
        'psychologist_id' => $psych2->id,
        'file_no' => 'CN-2026-0003',
        'name' => 'Other Psych Client',
        'status' => CaseStatus::Active,
    ]);

    $res = $this->actingAs($psych1)->get('/api/exports/counseling-clients?status=active');
    $res->assertOk();
    expect($res->headers->get('content-type'))->toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect($res->headers->get('content-disposition'))->toContain('attachment');
    expect($res->headers->get('content-disposition'))->toContain('markaz-counseling-clients-');
    expect($res->headers->get('cache-control'))->toContain('no-store');

    $rows = readXlsxRows($res);
    expect($rows)->toHaveCount(2);
    expect($rows[0])->toBe([
        'Reg. No', 'Name', 'Gender', 'Age', 'Phone', 'Date enrolled',
        'Psychologist', 'Status', 'Sessions', 'Last activity', 'Next follow-up',
        'Informant name', 'Address', 'Marital status', 'Religion', 'Education', 'Occupation',
        'Family income', 'Family size', 'Adults', 'Children', 'Referred to',
        'Consent by', 'Consent name', 'Consent date',
    ]);
    expect($rows[1][0])->toBe('CN-2026-0001');
    expect($rows[1][1])->toBe('ആയിഷ');
    expect(json_encode($rows))->not->toContain('SECRET-NOTE');

    // Search filter
    $filtered = $this->actingAs($admin)->get('/api/exports/counseling-clients?status=all&q=Closed');
    $filteredRows = readXlsxRows($filtered);
    expect($filteredRows)->toHaveCount(2);
    expect($filteredRows[1][0])->toBe('CN-2026-0002');

    $activity = $this->actingAs($admin)->getJson('/api/activity?kind=counseling')->assertOk()->json('data');
    $exported = collect($activity)->firstWhere('event', 'exported');
    expect($exported['summary'])->toBe('Exported 1 counseling clients to Excel');
});

test('remedial-students and training-records exports respect scoping, filters, headers and privacy', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    $teacher1 = User::factory()->create(['role' => Role::Teacher, 'name' => 'Salma']);
    $teacher2 = User::factory()->create(['role' => Role::Teacher, 'name' => 'Other Teacher']);

    $student1 = RemedialStudent::factory()->create([
        'teacher_id' => $teacher1->id,
        'reg_no' => 'RM-2026-0001',
        'name' => 'زيد',
    ]);
    $assessment1 = RemedialAssessment::factory()->create([
        'student_id' => $student1->id,
        'created_by' => $teacher1->id,
        'updated_by' => $teacher1->id,
        'impression' => 'SECRET-NOTE impression',
    ]);
    $assessment1->results()->where('subject', RemedialSubject::Arabic->value)->update(['needs_remedial' => true]);
    $training1 = TrainingRecord::factory()->create([
        'student_id' => $student1->id,
        'assessment_id' => $assessment1->id,
        'teacher_id' => $teacher1->id,
        'subject' => RemedialSubject::Arabic,
        'status' => TrainingStatus::InProgress,
        'diagnosis' => 'SECRET-NOTE diagnosis',
    ]);
    TrainingDay::factory()->create([
        'training_record_id' => $training1->id,
        'day_no' => 1,
        'entry_date' => '2026-12-05',
        'note' => 'SECRET-NOTE diary',
    ]);

    $student2 = RemedialStudent::factory()->create([
        'teacher_id' => $teacher2->id,
        'reg_no' => 'RM-2026-0002',
        'name' => 'Student Two',
    ]);
    $assessment2 = RemedialAssessment::factory()->create([
        'student_id' => $student2->id,
        'created_by' => $teacher2->id,
        'updated_by' => $teacher2->id,
    ]);
    TrainingRecord::factory()->create([
        'student_id' => $student2->id,
        'assessment_id' => $assessment2->id,
        'teacher_id' => $teacher2->id,
        'subject' => RemedialSubject::English,
        'status' => TrainingStatus::Completed,
    ]);

    // Remedial students as teacher1 (only student1)
    $studentsRes = $this->actingAs($teacher1)->get('/api/exports/remedial-students')->assertOk();
    $studentRows = readXlsxRows($studentsRes);
    expect($studentRows)->toHaveCount(2);
    expect($studentRows[0])->toBe([
        'Reg. No', 'Name', 'Gender', 'Age', 'Date of birth', 'Father/Guardian',
        'Phone', 'WhatsApp', 'Education', 'Place', 'Teacher',
        'Last assessed on', 'Subjects needing remedial', 'Training in progress', 'Training completed',
        'Informant name', 'Address', 'Email', 'Consent name', 'Consent date',
    ]);
    expect($studentRows[1][0])->toBe('RM-2026-0001');
    expect($studentRows[1][1])->toBe('زيد');
    expect($studentRows[1][12])->toBe('Arabic');
    expect($studentRows[1][13])->toBe('Arabic');
    expect(json_encode($studentRows))->not->toContain('SECRET-NOTE');

    // Training records as teacher1 (only training1)
    $trainingRes = $this->actingAs($teacher1)->get('/api/exports/training-records?status=in_progress')->assertOk();
    $trainingRows = readXlsxRows($trainingRes);
    expect($trainingRows)->toHaveCount(2);
    expect($trainingRows[0])->toBe([
        'Reg. No', 'Student', 'Subject', 'Teacher', 'Date of admission', 'Status', 'Diary days', 'Last diary entry', 'Completed on',
        'Gender', 'Age', 'Date of birth', 'Father/Guardian', 'Phone', 'WhatsApp', 'Email', 'Education', 'Place', 'Address',
    ]);
    expect($trainingRows[1][0])->toBe('RM-2026-0001');
    expect($trainingRows[1][2])->toBe('Arabic');
    expect($trainingRows[1][6])->toBe(1);
    expect(json_encode($trainingRows))->not->toContain('SECRET-NOTE');

    $activity = $this->actingAs($admin)->getJson('/api/activity?kind=remedial')->assertOk()->json('data');
    $exported = collect($activity)->where('event', 'exported')->values();
    expect($exported->pluck('summary')->all())->toContain('Exported 1 remedial students to Excel');
    expect($exported->pluck('summary')->all())->toContain('Exported 1 training records to Excel');
});

test('export returns 422 when rows exceed MAX_ROWS', function () {
    $admin = User::factory()->create(['role' => Role::Admin]);
    CounselingClient::factory()->count(3)->create(['status' => CaseStatus::Active]);

    ExportController::$maxRows = 2;
    try {
        $this->actingAs($admin)
            ->getJson('/api/exports/counseling-clients?status=active')
            ->assertStatus(422)
            ->assertJson(['message' => 'Too many rows (3). Narrow the filters and try again.']);
    } finally {
        ExportController::$maxRows = ExportController::MAX_ROWS;
    }
});
