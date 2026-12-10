<?php

use Illuminate\Support\Facades\Route;

/*
| The portal's screens. `npm run build` in the frontend folder puts the app in
| public/spa; every address that is not the API opens it, and the app shows
| the right page (/dashboard, /counseling/cn-2026-0001, /reset-password, …).
| Its files under /spa/ are served by the web server directly.
*/
$app = function () {
    // An unknown API address or a missing app file is a real 404, not the app.
    abort_if(request()->is('api', 'api/*', 'sanctum/*', 'spa/*'), 404);

    $index = (string) config('portal.spa_index');
    if (! is_file($index)) {
        return response('The portal screens are not built yet: run npm run build in the frontend folder.', 503, [
            'Content-Type' => 'text/plain; charset=UTF-8',
        ]);
    }

    // Always ask for the latest copy, so a new version shows straight after an update.
    return response((string) file_get_contents($index), 200, [
        'Content-Type' => 'text/html; charset=UTF-8',
        'Cache-Control' => 'no-cache, private',
    ]);
};

Route::get('/', $app);
Route::fallback($app);
