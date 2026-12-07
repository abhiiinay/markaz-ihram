<?php

namespace App\Http\Controllers;

use App\Models\CounselingClient;
use App\Models\TrainingRecord;
use App\Support\ActivityLog;
use Illuminate\Http\Request;

/**
 * Writes an activity log entry whenever a user prints a client file or training record.
 */
class PrintLogController extends Controller
{
    public function counseling(Request $request, CounselingClient $client)
    {
        ActivityLog::record(
            'counseling',
            'printed',
            $client,
            $request->user(),
            properties: [
                'file_no' => $client->file_no,
                'summary' => "Printed the file of client {$client->file_no}",
            ],
        );

        return response()->noContent();
    }

    public function training(Request $request, TrainingRecord $training)
    {
        $training->loadMissing('student:id,reg_no');
        $regNo = $training->student->reg_no;

        ActivityLog::record(
            'remedial',
            'printed',
            $training,
            $request->user(),
            properties: [
                'reg_no' => $regNo,
                'summary' => "Printed the {$training->subject->label()} training record of {$regNo}",
            ],
        );

        return response()->noContent();
    }
}

