<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreSignatureRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'signer_name' => ['required', 'string', 'max:150'],
            // The drawn signature, sent as a small PNG
            'signature' => ['required', 'file', 'mimes:png', 'max:300'], // kilobytes
        ];
    }
}
