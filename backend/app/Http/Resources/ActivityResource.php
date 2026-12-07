<?php

namespace App\Http\Resources;

use App\Models\CounselingClient;
use App\Models\CounselingSession;
use App\Models\RemedialAssessment;
use App\Models\RemedialStudent;
use App\Models\TrainingDay;
use App\Models\TrainingRecord;
use App\Models\TrainingSignature;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One activity-log line as the admin reads it: who, what (as a sentence),
 * the details of a change, the record it is about, when, and from which IP.
 *
 * @mixin \App\Models\Activity
 */
class ActivityResource extends JsonResource
{
    private const LABELS = [
        'day_no' => 'Day', 'held_on' => 'Session date', 'notes' => 'Session notes',
        'next_followup_on' => 'Next follow-up', 'closes_case' => 'Closes the case',
        'name' => 'Name', 'email' => 'Email', 'phone' => 'Phone', 'gender' => 'Gender', 'role' => 'Role',
        'is_active' => 'Status', 'designation' => 'Designation', 'rci_crr_no' => 'RCI CRR No.',
        'qualifications' => 'Qualifications', 'work_history' => 'Work history', 'languages' => 'Languages',
        'photo_path' => 'Photo',
        'file_no' => 'Reg. No', 'psychologist_id' => 'Psychologist', 'status' => 'Case status',
        'enrolled_on' => 'Date', 'age' => 'Age', 'informant_name' => "Informant's name",
        'address' => 'Address', 'marital_status' => 'Marital status', 'religion' => 'Religion',
        'education' => 'Education', 'occupation' => 'Occupation', 'family_income' => 'Family income',
        'family_size' => 'Family size', 'adults' => 'Adults', 'children' => 'Children',
        'family_tree' => 'Family tree', 'family_mental_illness_history' => 'Family history of mental illness',
        'client_report' => "Client's report", 'past_illness' => 'Past illness',
        'substance_abuse_history' => 'History of substance abuse', 'premorbid_personality' => 'Premorbid personality',
        'mental_status_examination' => 'Mental status examination', 'insight' => 'Insight',
        'informant_report' => "Informant's report", 'diagnostic_formulation' => 'Diagnostic formulation',
        'therapeutic_plan' => 'Therapeutic plan', 'referred_to' => 'Referred to',
        'consent_by' => 'Consent given by', 'consent_name' => 'Consent name',
        'reg_no' => 'Reg. No', 'teacher_id' => 'Teacher', 'assessed_on' => 'Date of interview',
        'started_on' => 'Date of admission', 'subject' => 'Subject', 'day_no' => 'Day',
        'entry_date' => 'Date', 'slot' => 'Signature', 'signer_name' => 'Signed by',
    ];

    private const ROLES = ['admin' => 'Admin', 'psychologist' => 'Counseling psychologist', 'teacher' => 'Remedial teacher'];

    private const FAILED_REASONS = [
        'wrong_password' => 'wrong password',
        'deactivated' => 'the account is deactivated',
        'unknown_email' => 'no account has this email',
    ];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'at' => $this->created_at?->toIso8601String(),
            'log' => $this->log_name,
            'event' => $this->event,
            'who' => $this->causer instanceof User ? ['id' => $this->causer->id, 'name' => $this->causer->name] : null,
            'summary' => $this->summary(),
            'details' => $this->details(),
            'record' => $this->record(),
            'ip' => $this->getProperty('ip'),
        ];
    }

    private function summary(): string
    {
        $staff = $this->subject instanceof User ? $this->subject->name : 'a staff account';
        $file = $this->getProperty('file_no') ?? ($this->subject instanceof CounselingClient ? $this->subject->file_no : 'a client');
        $changed = $this->getProperty('changed', []);

        // Remedial, counseling and settings lines carry a ready-made sentence.
        if (in_array($this->log_name, ['remedial', 'counseling', 'settings'], true) && ($text = $this->getProperty('summary'))) {
            return $text;
        }

        return match ("{$this->log_name}.{$this->event}") {
            'auth.login' => 'Logged in',
            'auth.logout' => $this->getProperty('reason') === 'idle' ? 'Logged out automatically after being idle' : 'Logged out',
            'auth.login_failed' => 'Failed login as '.$this->getProperty('email').' ('.(self::FAILED_REASONS[$this->getProperty('reason')] ?? 'refused').')',
            'auth.password_changed' => $this->causer ? ($this->causer->is($this->subject) ? 'Changed their password' : "Changed {$staff}'s password")
                : "{$staff} set a new password with an email link",
            'auth.reset_link_sent' => $this->causer ? "Sent a password reset link to {$staff}" : "A password reset link was asked for {$staff}",
            'staff.created' => "Added the staff account {$staff}"
                .(($role = $this->changeValue('role')) ? ' ('.(self::ROLES[$role] ?? $role).')' : ''),
            'staff.updated' => $changed === ['is_active']
                ? ($this->changeValue('is_active') ? "Reactivated {$staff}" : "Deactivated {$staff}")
                : "Edited the staff account {$staff}",
            'staff.deleted' => "Deleted the staff account {$staff}",
            'counseling.created' => "Enrolled client {$file}".(($p = $this->getProperty('psychologist')) ? " with {$p}" : ''),
            'counseling.updated' => ($reassigned = $this->getProperty('reassigned'))
                ? "Reassigned client {$file} from {$reassigned['from']} to {$reassigned['to']}"
                : "Edited client {$file}",
            'counseling.viewed' => "Opened the file of client {$file}",
            'counseling.deleted' => "Deleted client {$file}",
            'counseling.restored' => "Restored client {$file}",
            default => ucfirst(str_replace('_', ' ', (string) $this->event)),
        };
    }

    /** @return list<string> */
    private function details(): array
    {
        if ($this->event !== 'updated') {
            return [];
        }

        $new = $this->attribute_changes?->get('attributes', []) ?? [];
        $old = $this->attribute_changes?->get('old', []) ?? [];
        $lines = [];
        $namesOnly = [];

        foreach ($this->getProperty('changed', []) as $field) {
            if (in_array($field, ['psychologist_id', 'teacher_id'], true)) {
                continue; // said in the summary, with names
            }
            if (array_key_exists($field, $new)) {
                $lines[] = $this->label($field).': '.$this->show($field, $old[$field] ?? null).' → '.$this->show($field, $new[$field]);
            } else {
                $namesOnly[] = $this->label($field);
            }
        }

        if ($namesOnly) {
            $lines[] = 'Changed: '.implode(', ', $namesOnly);
        }

        return $lines;
    }

    /** @return array{type: string, id: int, label: string}|null */
    private function record(): ?array
    {
        // "Logged in" or "changed their password" is about the person in the Who column already.
        if ($this->log_name === 'auth' && $this->causer && $this->causer->is($this->subject)) {
            return null;
        }

        return match (true) {
            $this->subject instanceof User => ['type' => 'staff', 'id' => $this->subject->id, 'label' => $this->subject->name],
            $this->subject instanceof CounselingClient => ['type' => 'counseling', 'id' => $this->subject->id, 'label' => $this->subject->file_no],
            $this->subject instanceof CounselingSession => ['type' => 'counseling', 'id' => $this->subject->client_id, 'label' => $this->getProperty('file_no', 'client')],
            $this->subject instanceof RemedialAssessment => ['type' => 'assessment', 'id' => $this->subject->id, 'label' => $this->getProperty('reg_no', 'assessment')],
            $this->subject instanceof TrainingRecord => ['type' => 'training', 'id' => $this->subject->id, 'label' => $this->getProperty('reg_no', 'training')],
            $this->subject instanceof TrainingDay, $this->subject instanceof TrainingSignature => ['type' => 'training', 'id' => $this->subject->training_record_id, 'label' => $this->getProperty('reg_no', 'training')],
            $this->subject instanceof RemedialStudent => null,
            default => null,
        };
    }

    private function changeValue(string $field): mixed
    {
        return $this->attribute_changes?->get('attributes', [])[$field] ?? null;
    }

    private function label(string $field): string
    {
        return self::LABELS[$field] ?? ucfirst(str_replace('_', ' ', $field));
    }

    private function show(string $field, mixed $value): string
    {
        return match (true) {
            $value === null || $value === '' => '—',
            $field === 'is_active' => $value ? 'Active' : 'Deactivated',
            $field === 'role' => self::ROLES[$value] ?? (string) $value,
            is_bool($value) => $value ? 'Yes' : 'No',
            is_scalar($value) => ucfirst((string) $value),
            default => json_encode($value),
        };
    }
}
