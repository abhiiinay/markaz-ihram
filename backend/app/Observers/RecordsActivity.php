<?php

namespace App\Observers;

use App\Support\ActivityLog;
use Illuminate\Database\Eloquent\Model;

/**
 * Logs create, update, delete and restore on a model.
 *
 * Only fields listed in $visible have their old and new values written to the
 * log; every other changed field is written by name only. So a field added to
 * a model later is still logged, without its (possibly private) value.
 */
abstract class RecordsActivity
{
    /** The log the lines go to, such as "staff" or "counseling". */
    protected string $log;

    /** @var list<string> Fields whose values may appear in the log. */
    protected array $visible = [];

    /** @var list<string> Fields never logged, not even by name. */
    protected array $ignored = [];

    /** @var array<string, string> A field whose change is logged as its own event, e.g. password => password_changed. */
    protected array $ownEvents = [];

    private const ALWAYS_IGNORED = ['created_at', 'updated_at', 'deleted_at'];

    public function created(Model $model): void
    {
        ActivityLog::record($this->log, 'created', $model,
            changes: ['attributes' => $this->values($model, $this->visible, fn ($field) => $model->getAttribute($field))],
            properties: $this->extra($model, 'created', []),
        );
    }

    public function updated(Model $model): void
    {
        $changed = array_values(array_diff(
            array_keys($model->getChanges()),
            self::ALWAYS_IGNORED,
            $this->ignored,
        ));

        foreach ($this->ownEvents as $field => $event) {
            if (in_array($field, $changed, true)) {
                ActivityLog::record($this->ownLog($field), $event, $model,
                    properties: $this->extra($model, $event, [$field]));
            }
        }
        $changed = array_values(array_diff($changed, array_keys($this->ownEvents)));

        if ($changed === []) {
            return;
        }

        $shown = array_values(array_intersect($changed, $this->visible));

        ActivityLog::record($this->log, 'updated', $model,
            changes: [
                'attributes' => $this->values($model, $shown, fn ($field) => $model->getAttribute($field)),
                'old' => $this->values($model, $shown, fn ($field) => $model->getOriginal($field)),
            ],
            properties: [
                'changed' => $changed,
                ...$this->extra($model, 'updated', $changed),
            ],
        );
    }

    public function deleted(Model $model): void
    {
        $extra = $this->extra($model, 'deleted', []);
        $req = request();
        if ($req->isMethod('DELETE') && filled($req->input('reason'))) {
            $extra['reason'] = trim((string) $req->input('reason'));
        }

        ActivityLog::record($this->log, 'deleted', $model, properties: $extra);
    }

    public function restored(Model $model): void
    {
        ActivityLog::record($this->log, 'restored', $model, properties: $this->extra($model, 'restored', []));
    }

    /**
     * Anything else worth keeping with the line, such as names that make ids readable.
     *
     * @param  list<string>  $changed
     * @return array<string, mixed>
     */
    protected function extra(Model $model, string $event, array $changed): array
    {
        return [];
    }

    /** The log for a field's own event; defaults to this model's log. */
    protected function ownLog(string $field): string
    {
        return $this->log;
    }

    /**
     * @param  list<string>  $fields
     * @return array<string, mixed>
     */
    private function values(Model $model, array $fields, callable $read): array
    {
        $values = [];
        foreach ($fields as $field) {
            $values[$field] = ActivityLog::plain($read($field));
        }

        return $values;
    }
}
