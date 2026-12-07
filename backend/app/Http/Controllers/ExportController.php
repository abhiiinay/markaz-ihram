<?php

namespace App\Http\Controllers;

use App\Enums\RemedialSubject;
use App\Enums\Role;
use App\Enums\TrainingStatus;
use App\Models\CounselingClient;
use App\Models\RemedialAssessment;
use App\Models\TrainingRecord;
use App\Models\User;
use App\Support\ActivityLog;
use DateTimeImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Writer;

/**
 * Streams Excel (.xlsx) exports for counseling clients, remedial students and
 * training records. Never exports clinical or narrative text.
 */
class ExportController extends Controller
{
    public const MAX_ROWS = 5000;

    /** Overridable in tests to exercise the row-limit check without seeding 5,000 rows. */
    public static int $maxRows = self::MAX_ROWS;

    public function show(Request $request, string $type)
    {
        $user = $request->user();
        $this->authorizeType($user, $type);

        [$filters, $headers, $widths, $rows, $logName, $summary] = match ($type) {
            'counseling-clients' => $this->counselingClients($request, $user),
            'remedial-students' => $this->remedialStudents($request, $user),
            'training-records' => $this->trainingRecords($request, $user),
        };

        $count = count($rows);
        if ($count > static::$maxRows) {
            return response()->json([
                'message' => 'Too many rows ('.number_format($count).'). Narrow the filters and try again.',
            ], 422);
        }

        ActivityLog::record(
            $logName,
            'exported',
            causer: $user,
            properties: [
                'type' => $type,
                'filters' => $filters,
                'count' => $count,
                'summary' => $summary,
            ],
        );

        $fileName = sprintf('markaz-%s-%s.xlsx', $type, today()->toDateString());
        $path = $this->writeXlsx($headers, $widths, $rows);

        return response()->download($path, $fileName, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'no-store',
        ])->deleteFileAfterSend(true);
    }

    private function authorizeType(User $user, string $type): void
    {
        $allowed = match ($type) {
            'counseling-clients' => in_array($user->role, [Role::Admin, Role::Psychologist], true),
            'remedial-students', 'training-records' => in_array($user->role, [Role::Admin, Role::Teacher], true),
            default => false,
        };

        abort_unless($allowed, 403);
    }

    private function counselingClients(Request $request, User $user): array
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'closed', 'all'])],
            'psychologist_id' => ['nullable', 'integer'],
        ]);

        $query = CounselingClient::query()->forList($user, $filters);
        $count = $query->count();
        if ($count > static::$maxRows) {
            return [$filters, [], [], array_fill(0, $count, []), 'counseling', ''];
        }

        $clients = $query->get();
        $dateStyle = new Style(format: 'dd-mm-yyyy');

        $rows = $clients->map(fn (CounselingClient $c) => [
            $c->file_no,
            $c->name,
            ucfirst($c->gender->value),
            $c->age,
            $c->phone,
            $this->dateCell($c->enrolled_on, $dateStyle),
            $c->psychologist?->name ?? '',
            ucfirst($c->status->value),
            $c->sessions_count,
            $this->dateCell($c->last_activity_on, $dateStyle),
            $this->dateCell($c->next_followup_on, $dateStyle),
            $c->informant_name ?? '',
            $c->address ?? '',
            $c->marital_status ? ucfirst($c->marital_status->value) : '',
            $c->religion ?? '',
            $c->education ?? '',
            $c->occupation ?? '',
            $c->family_income ?? '',
            $c->family_size ?? '',
            $c->adults ?? '',
            $c->children ?? '',
            $c->referred_to ?? '',
            $c->consent_by ? ucfirst($c->consent_by->value) : '',
            $c->consent_name ?? '',
            $this->dateCell($c->consent_at, $dateStyle),
        ])->all();

        return [
            $filters,
            [
                'Reg. No', 'Name', 'Gender', 'Age', 'Phone', 'Date enrolled', 'Psychologist', 'Status',
                'Sessions', 'Last activity', 'Next follow-up',
                'Informant name', 'Address', 'Marital status', 'Religion', 'Education', 'Occupation',
                'Family income', 'Family size', 'Adults', 'Children', 'Referred to',
                'Consent by', 'Consent name', 'Consent date',
            ],
            [16, 24, 10, 8, 15, 15, 22, 10, 10, 15, 15, 20, 32, 14, 14, 16, 16, 14, 12, 10, 10, 22, 12, 20, 15],
            $rows,
            'counseling',
            "Exported {$count} counseling clients to Excel",
        ];
    }

    private function remedialStudents(Request $request, User $user): array
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'teacher_id' => ['nullable', 'integer'],
        ]);

        $query = RemedialAssessment::query()->forList($user, $filters);
        $count = $query->count();
        if ($count > static::$maxRows) {
            return [$filters, [], [], array_fill(0, $count, []), 'remedial', ''];
        }

        $assessments = $query->get();
        $dateStyle = new Style(format: 'dd-mm-yyyy');

        $rows = $assessments->map(function (RemedialAssessment $a) use ($dateStyle) {
            $s = $a->student;
            $needing = $a->results->where('needs_remedial', true)->map(fn ($r) => $r->subject->label())->implode(', ');
            $inProgress = $a->trainingRecords->where('status', TrainingStatus::InProgress)->map(fn ($t) => $t->subject->label())->implode(', ');
            $completed = $a->trainingRecords->where('status', TrainingStatus::Completed)->map(fn ($t) => $t->subject->label())->implode(', ');

            return [
                $s->reg_no,
                $s->name,
                ucfirst($s->gender->value),
                $s->age,
                $this->dateCell($s->dob, $dateStyle),
                $s->guardian_name,
                $s->phone,
                $s->whatsapp_no ?? '',
                $s->education ?? '',
                $s->place ?? '',
                $s->teacher?->name ?? '',
                $this->dateCell($a->assessed_on, $dateStyle),
                $needing,
                $inProgress,
                $completed,
                $s->informant_name ?? '',
                $s->address ?? '',
                $s->email ?? '',
                $s->consent_name ?? '',
                $this->dateCell($s->consent_at, $dateStyle),
            ];
        })->all();

        return [
            $filters,
            [
                'Reg. No', 'Name', 'Gender', 'Age', 'Date of birth', 'Father/Guardian',
                'Phone', 'WhatsApp', 'Education', 'Place', 'Teacher',
                'Last assessed on', 'Subjects needing remedial', 'Training in progress', 'Training completed',
                'Informant name', 'Address', 'Email', 'Consent name', 'Consent date',
            ],
            [16, 24, 10, 8, 15, 22, 15, 15, 16, 16, 22, 16, 26, 26, 26, 20, 32, 24, 20, 15],
            $rows,
            'remedial',
            "Exported {$count} remedial students to Excel",
        ];
    }

    private function trainingRecords(Request $request, User $user): array
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['in_progress', 'completed', 'all'])],
            'subject' => ['nullable', Rule::enum(RemedialSubject::class)],
            'teacher_id' => ['nullable', 'integer'],
        ]);

        $query = TrainingRecord::query()->forList($user, $filters);
        $count = $query->count();
        if ($count > static::$maxRows) {
            return [$filters, [], [], array_fill(0, $count, []), 'remedial', ''];
        }

        $records = $query->with('student')->get();
        $dateStyle = new Style(format: 'dd-mm-yyyy');

        $rows = $records->map(fn (TrainingRecord $r) => [
            $r->student->reg_no,
            $r->student->name,
            $r->subject->label(),
            $r->teacher?->name ?? '',
            $this->dateCell($r->started_on, $dateStyle),
            $r->status === TrainingStatus::Completed ? 'Completed' : 'In progress',
            (int) ($r->days_count ?? 0),
            $this->dateCell($r->last_entry_on ? Carbon::parse($r->last_entry_on) : null, $dateStyle),
            $this->dateCell($r->completed_at, $dateStyle),
            ucfirst($r->student->gender->value),
            $r->student->age,
            $this->dateCell($r->student->dob, $dateStyle),
            $r->student->guardian_name,
            $r->student->phone,
            $r->student->whatsapp_no ?? '',
            $r->student->email ?? '',
            $r->student->education ?? '',
            $r->student->place ?? '',
            $r->student->address ?? '',
        ])->all();

        return [
            $filters,
            [
                'Reg. No', 'Student', 'Subject', 'Teacher', 'Date of admission', 'Status',
                'Diary days', 'Last diary entry', 'Completed on',
                'Gender', 'Age', 'Date of birth', 'Father/Guardian', 'Phone', 'WhatsApp', 'Email', 'Education', 'Place', 'Address',
            ],
            [16, 24, 14, 22, 18, 14, 12, 18, 16, 10, 8, 15, 22, 15, 15, 24, 16, 16, 32],
            $rows,
            'remedial',
            "Exported {$count} training records to Excel",
        ];
    }

    private function dateCell(mixed $value, Style $dateStyle): Cell|string
    {
        if (! $value) {
            return '';
        }

        $date = $value instanceof Carbon ? $value->toDateString() : Carbon::parse($value)->toDateString();

        return Cell::fromValue(new DateTimeImmutable($date), $dateStyle);
    }

    private function writeXlsx(array $headers, array $widths, array $rows): string
    {
        $path = tempnam(sys_get_temp_dir(), 'export_').'.xlsx';
        $writer = new Writer;
        $writer->openToFile($path);

        $sheet = $writer->getCurrentSheet();
        $sheet->setSheetView(new SheetView(freezeRow: 2));
        foreach ($widths as $index => $width) {
            $sheet->setColumnWidth($width, $index + 1);
        }

        $headerStyle = new Style(fontBold: true);
        $writer->addRow(new Row(array_map(fn ($h) => Cell::fromValue($h, $headerStyle), $headers)));

        foreach ($rows as $rowValues) {
            $cells = array_map(
                fn ($v) => $v instanceof Cell ? $v : Cell::fromValue($v),
                $rowValues,
            );
            $writer->addRow(new Row($cells));
        }

        $writer->close();

        return $path;
    }
}

