<?php

namespace App\Http\Controllers;

use App\Enums\SignatureSlot;
use App\Http\Requests\StoreSignatureRequest;
use App\Http\Resources\TrainingResource;
use App\Models\TrainingRecord;
use App\Models\TrainingSignature;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Drawn signatures on a training record. The teacher and the parent sign on the
 * teacher's device; the three supervising authorities sign through the admin.
 * Images stay on the private disk and are served only to people who may see the record.
 */
class TrainingSignatureController extends Controller
{
    public function show(TrainingRecord $training, SignatureSlot $slot)
    {
        $signature = $training->signatures()->where('slot', $slot->value)->firstOrFail();
        abort_unless(Storage::exists($signature->image_path), 404);

        return Storage::response($signature->image_path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    public function store(StoreSignatureRequest $request, TrainingRecord $training, SignatureSlot $slot)
    {
        $this->authorizeSlot($request, $slot);

        $signature = $training->signatures()->where('slot', $slot->value)->first() ?? new TrainingSignature;
        $old = $signature->image_path;

        $signature->forceFill([
            'training_record_id' => $training->id,
            'slot' => $slot,
            'signer_name' => $request->input('signer_name'),
            'image_path' => $request->file('signature')->store('training-signatures'),
            'signed_at' => now(),
            'signed_by' => $request->user()->id,
        ])->save();

        if ($old) {
            Storage::delete($old);
        }

        return new TrainingResource($this->loaded($training));
    }

    public function destroy(Request $request, TrainingRecord $training, SignatureSlot $slot)
    {
        $this->authorizeSlot($request, $slot);

        $signature = $training->signatures()->where('slot', $slot->value)->first();
        if ($signature) {
            Storage::delete($signature->image_path);
            $signature->delete();
        }

        return new TrainingResource($this->loaded($training));
    }

    private function authorizeSlot(Request $request, SignatureSlot $slot): void
    {
        abort_if(
            $slot->adminOnly() && $request->user()->role->value !== 'admin',
            403,
            'Only the admin can record the signature of a supervising authority.',
        );
    }

    private function loaded(TrainingRecord $training): TrainingRecord
    {
        return $training->load(['student.teacher:id,name', 'teacher:id,name', 'days', 'signatures.signer:id,name']);
    }
}
