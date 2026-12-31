<?php

namespace App\Automation\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

class SummaryImageRenderer
{
    /**
     * Render a crisp Daily Business Summary PNG table card using PHP GD.
     *
     * @return array{path: string, url: string, filename: string}|null
     */
    public function renderDailySummary(array $summary): ?array
    {
        if (!extension_loaded('gd')) {
            Log::warning('SummaryImageRenderer: PHP GD extension is not loaded.');
            return null;
        }

        $branches = array_values(array_filter(
            $summary['branches'] ?? [],
            fn ($b) => ($b['gc_count'] ?? 0) > 0 || ($b['cash_in'] ?? 0) > 0 || ($b['cash_out'] ?? 0) > 0
        ));

        $fontRegular = $this->findFont(false);
        $fontBold    = $this->findFont(true) ?: $fontRegular;
        $useTtf      = $fontRegular !== null && function_exists('imagettftext');

        $width       = 1120;
        $padX        = 36;
        $rowHeight   = 44;
        $branchRows  = max(1, count($branches));
        $tableHeight = 52 + ($branchRows * $rowHeight) + 48; // header + rows + total row

        // Dynamic canvas height
        $height = 132   // Top banner
            + 24        // gap
            + 138       // KPI cards row
            + 28        // gap
            + 38        // Branch Breakdown title
            + $tableHeight
            + 26        // gap
            + 92        // Pending Attention & Cash Book bar
            + 44;       // Footer

        $im = imagecreatetruecolor($width, $height);
        if (!$im) {
            return null;
        }

        imageantialias($im, true);

        // Colors
        $bgWhite      = imagecolorallocate($im, 248, 250, 252); // #f8fafc
        $cardWhite    = imagecolorallocate($im, 255, 255, 255);
        $bannerGreen  = imagecolorallocate($im, 20, 83, 45);    // #14532d
        $bannerAccent = imagecolorallocate($im, 234, 179, 8);   // #eab308
        $tableHeader  = imagecolorallocate($im, 30, 41, 59);    // #1e293b
        $zebraRow     = imagecolorallocate($im, 241, 245, 249); // #f1f5f9
        $totalRowBg   = imagecolorallocate($im, 220, 252, 231); // #dcfce7
        $borderGray   = imagecolorallocate($im, 203, 213, 225); // #cbd5e1
        $textDark     = imagecolorallocate($im, 15, 23, 42);    // #0f172a
        $textMuted    = imagecolorallocate($im, 71, 85, 105);   // #475569
        $textWhite    = imagecolorallocate($im, 255, 255, 255);
        $greenText    = imagecolorallocate($im, 21, 128, 61);   // #15803d
        $amberBg      = imagecolorallocate($im, 254, 243, 199); // #fef3c7
        $amberBorder  = imagecolorallocate($im, 245, 158, 11);  // #f59e0b
        $amberText    = imagecolorallocate($im, 146, 64, 14);   // #92400e

        imagefilledrectangle($im, 0, 0, $width, $height, $bgWhite);

        // ── 1. Top Banner ──────────────────────────────────────────────────────
        imagefilledrectangle($im, 0, 0, $width, 132, $bannerGreen);
        imagefilledrectangle($im, 0, 126, $width, 132, $bannerAccent);

        $transportName = strtoupper((string) ($summary['transport'] ?? 'TRANSPORT ERP'));
        $displayDate   = (string) ($summary['display_date'] ?? Carbon::now('Asia/Kolkata')->format('d-m-Y'));
        $genTime       = Carbon::now('Asia/Kolkata')->format('d-m-Y h:i A') . ' IST';

        $this->drawText($im, $transportName, $padX, 52, 22, $textWhite, $fontBold, $useTtf);
        $this->drawText($im, "DAILY BUSINESS SUMMARY  |  DATE: {$displayDate}", $padX, 94, 14, $bannerAccent, $fontBold, $useTtf);
        $this->drawTextRight($im, "Generated: {$genTime}", $width - $padX, 94, 11, $textWhite, $fontRegular, $useTtf);

        // ── 2. KPI Cards Row ───────────────────────────────────────────────────
        $totals = $summary['totals'] ?? [];
        $y = 156;
        $cardGap = 18;
        $cardW = (int) (($width - (2 * $padX) - (3 * $cardGap)) / 4);
        $cardH = 134;

        $kpis = [
            [
                'label' => 'TOTAL GCs BOOKED',
                'value' => (string) ($totals['gc_count'] ?? 0),
                'sub'   => 'Articles: ' . number_format((int) ($totals['total_articles'] ?? 0)),
                'color' => $textDark,
            ],
            [
                'label' => 'TOTAL BOOKING VALUE',
                'value' => 'Rs. ' . number_format((float) ($totals['total_booked'] ?? 0), 2),
                'sub'   => 'Paid ' . ($totals['paid_count'] ?? 0) . ' | ToPay ' . ($totals['topay_count'] ?? 0) . ' | Acct ' . ($totals['account_count'] ?? 0),
                'color' => $greenText,
            ],
            [
                'label' => 'PAYMENT TYPE SPLIT',
                'value' => 'ToPay: Rs.' . number_format((float) ($totals['topay_amount'] ?? 0), 0),
                'sub'   => 'Paid: Rs.' . number_format((float) ($totals['paid_amount'] ?? 0), 0) . '  |  Acct: Rs.' . number_format((float) ($totals['account_amount'] ?? 0), 0),
                'color' => $textDark,
            ],
            [
                'label' => 'CASH BOOK NET',
                'value' => 'Rs. ' . number_format((float) ($totals['net_cash'] ?? 0), 2),
                'sub'   => 'In: Rs.' . number_format((float) ($totals['cash_in'] ?? 0), 0) . '  |  Out: Rs.' . number_format((float) ($totals['cash_out'] ?? 0), 0),
                'color' => ((float) ($totals['net_cash'] ?? 0)) >= 0 ? $greenText : $amberText,
            ],
        ];

        foreach ($kpis as $idx => $kpi) {
            $cx = $padX + ($idx * ($cardW + $cardGap));
            imagefilledrectangle($im, $cx, $y, $cx + $cardW, $y + $cardH, $cardWhite);
            imagerectangle($im, $cx, $y, $cx + $cardW, $y + $cardH, $borderGray);
            imagefilledrectangle($im, $cx, $y, $cx + $cardW, $y + 5, $bannerGreen);

            $valFontSize = strlen($kpi['value']) > 15 ? 13.5 : (strlen($kpi['value']) > 12 ? 15 : 17);
            $this->drawText($im, $kpi['label'], $cx + 14, $y + 34, 10, $textMuted, $fontBold, $useTtf);
            $this->drawText($im, $kpi['value'], $cx + 14, $y + 76, $valFontSize, $kpi['color'], $fontBold, $useTtf);
            $this->drawText($im, $kpi['sub'], $cx + 14, $y + 112, 9.5, $textMuted, $fontRegular, $useTtf);
        }

        // ── 3. Branch-Wise Breakdown Table ─────────────────────────────────────
        $y += $cardH + 28;
        $this->drawText($im, 'BRANCH-WISE BOOKING & COLLECTION BREAKDOWN', $padX, $y + 20, 13, $textDark, $fontBold, $useTtf);
        $y += 38;

        $tableW = $width - (2 * $padX);
        // Column widths summing to 1048px (1120 - 72)
        $cols = [
            ['title' => 'BRANCH',       'w' => 278, 'align' => 'left'],
            ['title' => 'GCs',          'w' => 90,  'align' => 'right'],
            ['title' => 'PAID (Rs.)',   'w' => 165, 'align' => 'right'],
            ['title' => 'TO PAY (Rs.)', 'w' => 170, 'align' => 'right'],
            ['title' => 'ACCT (Rs.)',   'w' => 165, 'align' => 'right'],
            ['title' => 'TOTAL (Rs.)',  'w' => 180, 'align' => 'right'],
        ];

        // Header Row
        imagefilledrectangle($im, $padX, $y, $padX + $tableW, $y + 52, $tableHeader);
        $curX = $padX;
        foreach ($cols as $col) {
            if ($col['align'] === 'right') {
                $this->drawTextRight($im, $col['title'], $curX + $col['w'] - 14, $y + 33, 11, $textWhite, $fontBold, $useTtf);
            } else {
                $this->drawText($im, $col['title'], $curX + 14, $y + 33, 11, $textWhite, $fontBold, $useTtf);
            }
            $curX += $col['w'];
        }
        $y += 52;

        // Data Rows
        if (empty($branches)) {
            imagefilledrectangle($im, $padX, $y, $padX + $tableW, $y + $rowHeight, $cardWhite);
            imagerectangle($im, $padX, $y, $padX + $tableW, $y + $rowHeight, $borderGray);
            $this->drawText($im, 'No GC bookings or cash entries recorded on this date.', $padX + 14, $y + 28, 11, $textMuted, $fontRegular, $useTtf);
            $y += $rowHeight;
        } else {
            foreach ($branches as $rIdx => $b) {
                $rowBg = ($rIdx % 2 === 0) ? $cardWhite : $zebraRow;
                imagefilledrectangle($im, $padX, $y, $padX + $tableW, $y + $rowHeight, $rowBg);
                imagerectangle($im, $padX, $y, $padX + $tableW, $y + $rowHeight, $borderGray);

                $cells = [
                    mb_strimwidth((string) ($b['branch_name'] ?? 'N/A'), 0, 24, '..'),
                    (string) ((int) ($b['gc_count'] ?? 0)),
                    number_format((float) ($b['paid_amount'] ?? 0), 0),
                    number_format((float) ($b['topay_amount'] ?? 0), 0),
                    number_format((float) ($b['account_amount'] ?? 0), 0),
                    number_format((float) ($b['total_booked'] ?? 0), 0),
                ];

                $curX = $padX;
                foreach ($cols as $cIdx => $col) {
                    $cellFont = ($cIdx === 0 || $cIdx === 5) ? $fontBold : $fontRegular;
                    if ($col['align'] === 'right') {
                        $this->drawTextRight($im, $cells[$cIdx], $curX + $col['w'] - 14, $y + 28, 11.5, $textDark, $cellFont, $useTtf);
                    } else {
                        $this->drawText($im, $cells[$cIdx], $curX + 14, $y + 28, 11.5, $textDark, $cellFont, $useTtf);
                    }
                    if ($cIdx > 0) {
                        imageline($im, $curX, $y, $curX, $y + $rowHeight, $borderGray);
                    }
                    $curX += $col['w'];
                }
                $y += $rowHeight;
            }
        }

        // Totals Row
        imagefilledrectangle($im, $padX, $y, $padX + $tableW, $y + 48, $totalRowBg);
        imagerectangle($im, $padX, $y, $padX + $tableW, $y + 48, $borderGray);
        $totalCells = [
            'GRAND TOTAL',
            (string) ((int) ($totals['gc_count'] ?? 0)),
            number_format((float) ($totals['paid_amount'] ?? 0), 0),
            number_format((float) ($totals['topay_amount'] ?? 0), 0),
            number_format((float) ($totals['account_amount'] ?? 0), 0),
            number_format((float) ($totals['total_booked'] ?? 0), 0),
        ];
        $curX = $padX;
        foreach ($cols as $cIdx => $col) {
            if ($col['align'] === 'right') {
                $this->drawTextRight($im, $totalCells[$cIdx], $curX + $col['w'] - 14, $y + 30, 12, $bannerGreen, $fontBold, $useTtf);
            } else {
                $this->drawText($im, $totalCells[$cIdx], $curX + 14, $y + 30, 12, $bannerGreen, $fontBold, $useTtf);
            }
            if ($cIdx > 0) {
                imageline($im, $curX, $y, $curX, $y + 48, $borderGray);
            }
            $curX += $col['w'];
        }
        $y += 48 + 26;

        // ── 4. Pending Attention Box ───────────────────────────────────────────
        $alertCounts = $summary['alert_counts'] ?? [];
        $thresholds  = $summary['thresholds'] ?? [];
        $delayH      = (int) ($thresholds['delayed_delivery_hours'] ?? 48);
        $podH        = (int) ($thresholds['missing_pod_hours'] ?? 24);
        $delayedCnt  = (int) ($alertCounts['delayed_deliveries'] ?? 0);
        $podCnt      = (int) ($alertCounts['missing_pods'] ?? 0);

        imagefilledrectangle($im, $padX, $y, $padX + $tableW, $y + 84, $amberBg);
        imagerectangle($im, $padX, $y, $padX + $tableW, $y + 84, $amberBorder);

        $this->drawText($im, 'PENDING OPERATIONAL ATTENTION', $padX + 18, $y + 32, 11.5, $amberText, $fontBold, $useTtf);
        $this->drawText(
            $im,
            "Delayed Deliveries (>{$delayH}h since Inward): {$delayedCnt}     |     Missing POD Uploads (>{$podH}h after Delivery): {$podCnt}",
            $padX + 18,
            $y + 62,
            12,
            $textDark,
            $fontBold,
            $useTtf
        );
        $y += 84;

        // Footer
        $this->drawText($im, 'Automated Daily Report  •  Garuda Transport ERP', $padX, $y + 28, 10, $textMuted, $fontRegular, $useTtf);

        // Save PNG to public storage (accessible via /storage/automation-reports/...)
        $dir = storage_path('app/public/automation-reports');
        if (!File::isDirectory($dir)) {
            File::makeDirectory($dir, 0755, true);
        }

        // Cleanup generated reports older than 7 days to avoid filling disk
        foreach (glob($dir . DIRECTORY_SEPARATOR . 'daily-summary-*.png') ?: [] as $oldFile) {
            if (@filemtime($oldFile) < (time() - 7 * 86400)) {
                @unlink($oldFile);
            }
        }

        $safeDate = preg_replace('/[^0-9\-]/', '', (string) ($summary['date'] ?? date('Y-m-d')));
        $filename = 'daily-summary-' . $safeDate . '-' . time() . '.png';
        $fullPath = $dir . DIRECTORY_SEPARATOR . $filename;

        $saved = imagepng($im, $fullPath, 6);
        imagedestroy($im);

        if (!$saved || !file_exists($fullPath)) {
            return null;
        }

        $appUrl = rtrim((string) config('app.url', env('APP_URL', '')), '/');
        $publicUrl = ($appUrl ? "{$appUrl}/storage/automation-reports/{$filename}" : "/storage/automation-reports/{$filename}");

        return [
            'path'     => $fullPath,
            'url'      => $publicUrl,
            'filename' => $filename,
        ];
    }

    protected function findFont(bool $bold): ?string
    {
        $candidates = $bold ? [
            '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
            '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
            '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
            'C:\\Windows\\Fonts\\segoeuib.ttf',
            'C:\\Windows\\Fonts\\arialbd.ttf',
        ] : [
            '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
            '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
            '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
            'C:\\Windows\\Fonts\\segoeui.ttf',
            'C:\\Windows\\Fonts\\arial.ttf',
        ];

        foreach ($candidates as $path) {
            if (is_file($path) && is_readable($path)) {
                return $path;
            }
        }

        return null;
    }

    protected function drawText($im, string $text, int $x, int $y, float $sizePt, int $color, ?string $fontPath, bool $useTtf): void
    {
        if ($useTtf && $fontPath) {
            imagettftext($im, $sizePt, 0, $x, $y, $color, $fontPath, $text);
            return;
        }
        $gdFont = $sizePt >= 16 ? 5 : ($sizePt >= 12 ? 4 : 3);
        imagestring($im, $gdFont, $x, max(0, $y - 16), $text, $color);
    }

    protected function drawTextRight($im, string $text, int $rightX, int $y, float $sizePt, int $color, ?string $fontPath, bool $useTtf): void
    {
        if ($useTtf && $fontPath) {
            $box = imagettfbbox($sizePt, 0, $fontPath, $text);
            $textW = abs(($box[2] ?? 0) - ($box[0] ?? 0));
            imagettftext($im, $sizePt, 0, max(0, $rightX - $textW), $y, $color, $fontPath, $text);
            return;
        }
        $gdFont = $sizePt >= 16 ? 5 : ($sizePt >= 12 ? 4 : 3);
        $textW = imagefontwidth($gdFont) * strlen($text);
        imagestring($im, $gdFont, max(0, $rightX - $textW), max(0, $y - 16), $text, $color);
    }
}
