<?php

namespace App\Models;

use App\Enums\SignatureSlot;
use App\Observers\TrainingSignatureActivityObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A drawn signature on a training record. The image is a PNG on the private disk;
 * every field is set by the controller.
 */
#[ObservedBy([TrainingSignatureActivityObserver::class])]
class TrainingSignature extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'slot' => SignatureSlot::class,
            'signed_at' => 'datetime',
        ];
    }

    public function trainingRecord(): BelongsTo
    {
        return $this->belongsTo(TrainingRecord::class);
    }

    public function signer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'signed_by');
    }
}
