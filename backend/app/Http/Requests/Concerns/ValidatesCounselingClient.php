<?php

namespace App\Http\Requests\Concerns;

use App\Enums\Gender;
use App\Enums\MaritalStatus;
use App\Enums\Role;
use App\Models\CounselingClient;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Rules for the counseling case-history form, shared by enrolment and editing.
 * Fields follow the paper form's order.
 */
trait ValidatesCounselingClient
{
    protected function clientRules(): array
    {
        $isAdmin = $this->user()->role === Role::Admin;
        $longText = ['nullable', 'string', 'max:20000'];

        return [
            // The admin chooses an active psychologist; a psychologist's own id is used instead.
            'psychologist_id' => $isAdmin
                ? ['required', 'integer', Rule::exists('users', 'id')->where('role', Role::Psychologist->value)->where('is_active', true)]
                : ['exclude'],

            // Page 1
            'enrolled_on' => ['required', 'date', 'before_or_equal:today'],
            'name' => ['required', 'string', 'max:150'],
            'gender' => ['required', Rule::enum(Gender::class)],
            'age' => ['required', 'integer', 'between:1,120'],
            'informant_name' => ['nullable', 'string', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone' => ['required', 'digits:10'],
            'marital_status' => ['nullable', Rule::enum(MaritalStatus::class)],
            'religion' => ['nullable', 'string', 'max:50'],
            'education' => ['nullable', 'string', 'max:150'],
            'occupation' => ['nullable', 'string', 'max:150'],
            'family_income' => ['nullable', 'integer', 'min:0', 'max:99999999'],
            'family_size' => ['nullable', 'integer', 'min:1', 'max:99'],
            'adults' => ['nullable', 'integer', 'min:0', 'max:99'],
            'children' => ['nullable', 'integer', 'min:0', 'max:99'],

            // Page 2: the family tree (see App\Support\FamilyTree)
            'family_tree' => ['nullable', 'array:father,mother,children,spouse,own_children,notes'],
            ...$this->personRules('family_tree.father', withGender: false),
            ...$this->personRules('family_tree.mother', withGender: false),
            'family_tree.children' => ['nullable', 'array', 'max:15'],
            'family_tree.children.*' => ['array:name,age,gender,deceased,is_client'],
            ...$this->personRules('family_tree.children.*', withGender: true, box: false),
            'family_tree.children.*.is_client' => ['required', 'boolean'],
            ...$this->personRules('family_tree.spouse', withGender: true),
            'family_tree.own_children' => ['nullable', 'array', 'max:15'],
            'family_tree.own_children.*' => ['array:name,age,gender,deceased'],
            ...$this->personRules('family_tree.own_children.*', withGender: true, box: false),
            'family_tree.notes' => ['nullable', 'string', 'max:5000'],

            // Pages 2 to 4 (the client's own report is the one required answer)
            ...array_fill_keys(CounselingClient::NARRATIVE_FIELDS, $longText),
            'client_report' => ['required', 'string', 'max:20000'],
            'referred_to' => ['nullable', 'string', 'max:255'],
        ];
    }

    /** Rules for one person in the family tree. */
    private function personRules(string $path, bool $withGender, bool $box = true): array
    {
        $keys = $withGender ? 'name,age,gender,deceased' : 'name,age,deceased';

        return [
            ...($box ? [$path => ['nullable', "array:$keys"]] : []),
            "$path.name" => ['nullable', 'string', 'max:150'],
            "$path.age" => ['nullable', 'integer', 'between:0,120'],
            ...($withGender ? ["$path.gender" => ['nullable', Rule::in(['male', 'female'])]] : []),
            "$path.deceased" => ['nullable', 'boolean'],
        ];
    }

    /** The children in the family tree include the client exactly once. */
    protected function checkFamilyTree(Validator $validator): void
    {
        $children = $this->input('family_tree.children');

        if (is_array($children) && count($children) > 0) {
            $clients = count(array_filter($children, fn ($child) => filter_var($child['is_client'] ?? false, FILTER_VALIDATE_BOOLEAN)));
            if ($clients !== 1) {
                $validator->errors()->add('family_tree.children', 'The family tree must show the client once among the children.');
            }
        }
    }

    /** When all three are given, family size must be adults plus children. */
    protected function checkFamilySize(Validator $validator): void
    {
        $size = $this->input('family_size');
        $adults = $this->input('adults');
        $children = $this->input('children');

        if (is_numeric($size) && is_numeric($adults) && is_numeric($children)
            && (int) $size !== (int) $adults + (int) $children) {
            $validator->errors()->add('family_size', 'Family size should be the number of adults plus children.');
        }
    }
}
