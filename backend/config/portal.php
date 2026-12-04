<?php

return [

    /*
    | Where the React app is opened. Password reset emails link here.
    | Development: http://localhost:5173. Production: the portal's own URL.
    */

    'frontend_url' => env('FRONTEND_URL', env('APP_URL', 'http://localhost')),

];
