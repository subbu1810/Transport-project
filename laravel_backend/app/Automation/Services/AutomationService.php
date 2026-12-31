<?php

namespace App\Automation\Services;

use App\Models\BankAccount;
use App\Models\Branch;
use App\Models\CashBookEntry;
use App\Models\Consignor;
use App\Models\MessageLog;
use App\Models\Setting;
use App\Models\Transport;
use App\Models\Waybill;
use App\Models\WhatsAppIntegration;
use App\Services\MetaWhatsAppService;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class AutomationService
{
    public const DEFAULT_SETTINGS = [
        'automation_owner_summary_enabled'    => '1',
        'automation_owner_summary_time'       => '21:00',
        'automation_owner_phones'             => '',
        'automation_payment_reminder_enabled' => '0',
        'automation_payment_min_days'         => '7',
        'automation_payment_min_amount'       => '500',
        'automation_alerts_enabled'           => '0',
        'automation_delayed_delivery_hours'   => '48',
        'automation_missing_pod_hours'        => '24',
        'automation_alert_phones'             => '',
    ];

    public function getSettings(): array
    {
        $stored = Setting::whereIn('key', array_keys(self::DEFAULT_SETTINGS))
            ->pluck('value', 'key')
            ->toArray();

        $merged = [];
        foreach (self::DEFAULT_SETTINGS as $key => $default) {
            $merged[$key] = $stored[$key] ?? $default;
        }

        return [
            'owner_summary_enabled'    => filter_var($merged['automation_owner_summary_enabled'], FILTER_VALIDATE_BOOLEAN),
            'owner_summary_time'       => $merged['automation_owner_summary_time'] ?: '21:00',
            'owner_phones'             => $merged['automation_owner_phones'],
            'payment_reminder_enabled' => filter_var($merged['automation_payment_reminder_enabled'], FILTER_VALIDATE_BOOLEAN),
            'payment_min_days'         => (int) ($merged['automation_payment_min_days'] ?: 7),
            'payment_min_amount'       => (float) ($merged['automation_payment_min_amount'] ?: 500),
            'alerts_enabled'           => filter_var($merged['automation_alerts_enabled'], FILTER_VALIDATE_BOOLEAN),
            'delayed_delivery_hours'   => (int) ($merged['automation_delayed_delivery_hours'] ?: 48),
            'missing_pod_hours'        => (int) ($merged['automation_missing_pod_hours'] ?: 24),
            'alert_phones'             => $merged['automation_alert_phones'],
        ];
    }

    public function saveSettings(array $input): array
    {
        $map = [
            'owner_summary_enabled'    => ['key' => 'automation_owner_summary_enabled', 'type' => 'bool'],
            'owner_summary_time'       => ['key' => 'automation_owner_summary_time', 'type' => 'string'],
            'owner_phones'             => ['key' => 'automation_owner_phones', 'type' => 'string'],
            'payment_reminder_enabled' => ['key' => 'automation_payment_reminder_enabled', 'type' => 'bool'],
            'payment_min_days'         => ['key' => 'automation_payment_min_days', 'type' => 'int'],
            'payment_min_amount'       => ['key' => 'automation_payment_min_amount', 'type' => 'float'],
            'alerts_enabled'           => ['key' => 'automation_alerts_enabled', 'type' => 'bool'],
            'delayed_delivery_hours'   => ['key' => 'automation_delayed_delivery_hours', 'type' => 'int'],
            'missing_pod_hours'        => ['key' => 'automation_missing_pod_hours', 'type' => 'int'],
            'alert_phones'             => ['key' => 'automation_alert_phones', 'type' => 'string'],
        ];

        foreach ($map as $field => $cfg) {
            if (!array_key_exists($field, $input)) {
                continue;
            }
            $val = $input[$field];
            if ($cfg['type'] === 'bool') {
                $storeVal = filter_var($val, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
            } elseif ($cfg['type'] === 'int') {
                $storeVal = (string) max(0, (int) $val);
            } elseif ($cfg['type'] === 'float') {
                $storeVal = (string) max(0, (float) $val);
            } else {
                $storeVal = trim((string) $val);
            }

            Setting::updateOrCreate(['key' => $cfg['key']], ['value' => $storeVal]);
        }

        return $this->getSettings();
    }

    /**
     * 1. Daily 9 PM Owner Summary
     */
    public function getDailyOwnerSummary(?string $date = null): array
    {
        $targetDate = $date ?: Carbon::now('Asia/Kolkata')->toDateString();
        $settings = $this->getSettings();

        $waybills = Waybill::with('originBranch')
            ->whereDate('bill_date', $targetDate)
            ->where(function ($q) {
                $q->whereNull('status')->orWhereRaw('UPPER(status) != ?', ['CANCELLED']);
            })
            ->get();

        $cashEntries = CashBookEntry::whereDate('transaction_date', $targetDate)
            ->where('is_closing_entry', false)
            ->get();

        $branches = Branch::where('is_active', true)->get();

        $totals = [
            'gc_count'       => $waybills->count(),
            'total_articles' => (int) $waybills->sum('total_articles'),
            'total_booked'   => round((float) $waybills->sum('grand_total'), 2),
            'paid_count'     => 0,
            'paid_amount'    => 0.0,
            'topay_count'    => 0,
            'topay_amount'   => 0.0,
            'account_count'  => 0,
            'account_amount' => 0.0,
            'cash_in'        => round((float) $cashEntries->where('transaction_type', 'CREDIT')->sum('amount'), 2),
            'cash_out'       => round((float) $cashEntries->where('transaction_type', 'DEBIT')->sum('amount'), 2),
        ];

        $branchMap = [];
        foreach ($branches as $br) {
            $branchMap[$br->id] = [
                'branch_id'     => $br->id,
                'branch_name'   => $br->branch_name,
                'gc_count'      => 0,
                'total_booked'  => 0.0,
                'paid_amount'   => 0.0,
                'topay_amount'  => 0.0,
                'account_amount'=> 0.0,
                'cash_in'       => 0.0,
                'cash_out'      => 0.0,
            ];
        }

        foreach ($waybills as $wb) {
            $type = strtolower(trim((string) $wb->account_type));
            $amt = (float) $wb->grand_total;
            $bId = $wb->origin_branch_id;

            if (!isset($branchMap[$bId])) {
                $branchMap[$bId] = [
                    'branch_id'     => $bId,
                    'branch_name'   => $wb->originBranch->branch_name ?? "Branch #{$bId}",
                    'gc_count'      => 0,
                    'total_booked'  => 0.0,
                    'paid_amount'   => 0.0,
                    'topay_amount'  => 0.0,
                    'account_amount'=> 0.0,
                    'cash_in'       => 0.0,
                    'cash_out'      => 0.0,
                ];
            }

            $branchMap[$bId]['gc_count']++;
            $branchMap[$bId]['total_booked'] += $amt;

            if ($type === 'paid' || $type === 'cash') {
                $totals['paid_count']++;
                $totals['paid_amount'] += $amt;
                $branchMap[$bId]['paid_amount'] += $amt;
            } elseif ($type === 'account' || $type === 'tbb') {
                $totals['account_count']++;
                $totals['account_amount'] += $amt;
                $branchMap[$bId]['account_amount'] += $amt;
            } else {
                $totals['topay_count']++;
                $totals['topay_amount'] += $amt;
                $branchMap[$bId]['topay_amount'] += $amt;
            }
        }

        foreach ($cashEntries as $entry) {
            $bId = $entry->branch_id;
            if (!isset($branchMap[$bId])) {
                continue;
            }
            if ($entry->transaction_type === 'CREDIT') {
                $branchMap[$bId]['cash_in'] += (float) $entry->amount;
            } else {
                $branchMap[$bId]['cash_out'] += (float) $entry->amount;
            }
        }

        $totals['paid_amount'] = round($totals['paid_amount'], 2);
        $totals['topay_amount'] = round($totals['topay_amount'], 2);
        $totals['account_amount'] = round($totals['account_amount'], 2);
        $totals['net_cash'] = round($totals['cash_in'] - $totals['cash_out'], 2);

        $alerts = $this->getOperationalAlerts($settings['delayed_delivery_hours'], $settings['missing_pod_hours']);

        $branchLines = [];
        foreach ($branchMap as $b) {
            if ($b['gc_count'] === 0 && $b['cash_in'] == 0 && $b['cash_out'] == 0) {
                continue;
            }
            $branchLines[] = sprintf(
                "• %s: %d GCs | ₹%s (Paid ₹%s, ToPay ₹%s, Acct ₹%s)",
                $b['branch_name'],
                $b['gc_count'],
                number_format($b['total_booked'], 0),
                number_format($b['paid_amount'], 0),
                number_format($b['topay_amount'], 0),
                number_format($b['account_amount'], 0)
            );
        }

        $transportName = $this->getTransportName();
        $displayDate = Carbon::parse($targetDate)->format('d-m-Y');

        $message = "*{$transportName} — Daily Summary ({$displayDate})*\n"
            . "Total GCs: *{$totals['gc_count']}* (Articles: {$totals['total_articles']})\n"
            . "Total Booked: *₹" . number_format($totals['total_booked'], 2) . "*\n"
            . "• Paid ({$totals['paid_count']}): ₹" . number_format($totals['paid_amount'], 2) . "\n"
            . "• ToPay ({$totals['topay_count']}): ₹" . number_format($totals['topay_amount'], 2) . "\n"
            . "• Account ({$totals['account_count']}): ₹" . number_format($totals['account_amount'], 2) . "\n\n"
            . "*Cash Book:* In ₹" . number_format($totals['cash_in'], 2)
            . " | Out ₹" . number_format($totals['cash_out'], 2)
            . " | Net ₹" . number_format($totals['net_cash'], 2) . "\n";

        if (!empty($branchLines)) {
            $message .= "\n*Branch Breakdown:*\n" . implode("\n", $branchLines) . "\n";
        }

        $message .= "\n*Pending Attention:*\n"
            . "• Delayed Deliveries (>{$settings['delayed_delivery_hours']}h): {$alerts['counts']['delayed_deliveries']}\n"
            . "• Missing PODs (>{$settings['missing_pod_hours']}h): {$alerts['counts']['missing_pods']}";

        return [
            'date'          => $targetDate,
            'display_date'  => $displayDate,
            'transport'     => $transportName,
            'totals'        => $totals,
            'branches'      => array_values($branchMap),
            'alert_counts'  => $alerts['counts'],
            'thresholds'    => $alerts['thresholds'],
            'short_caption' => "{$transportName} ({$displayDate}) | Total GCs: {$totals['gc_count']} | Booked: Rs." . number_format($totals['total_booked'], 2) . " | Cash Net: Rs." . number_format($totals['net_cash'], 2),
            'message'       => $message,
        ];
    }

    /**
     * 2. Consignor Payment Reminders
     */
    public function getConsignorPaymentReminders(?int $minDays = null, ?float $minAmount = null): array
    {
        $settings = $this->getSettings();
        $daysThreshold = $minDays ?? $settings['payment_min_days'];
        $amountThreshold = $minAmount ?? $settings['payment_min_amount'];
        $cutoffDate = Carbon::now('Asia/Kolkata')->subDays($daysThreshold)->toDateString();

        $unpaidWaybills = Waybill::with(['consignor', 'originBranch'])
            ->where(function ($q) {
                $q->whereNull('status')->orWhereRaw('UPPER(status) != ?', ['CANCELLED']);
            })
            ->whereRaw('LOWER(account_type) IN (?, ?)', ['account', 'tbb'])
            ->whereRaw('grand_total > (COALESCE(amount_paid, 0) + 0.5)')
            ->when($daysThreshold > 0, fn ($q) => $q->whereDate('bill_date', '<=', $cutoffDate))
            ->orderBy('bill_date', 'asc')
            ->get();

        $defaultBank = Schema::hasTable('bank_accounts')
            ? BankAccount::where('is_active', true)
                ->orderByDesc('is_default')
                ->orderByDesc('id')
                ->first()
            : null;

        $grouped = [];
        foreach ($unpaidWaybills as $wb) {
            if (!$wb->consignor) {
                continue;
            }
            $cId = $wb->consignor_id;
            $due = max(0, (float) $wb->grand_total - (float) ($wb->amount_paid ?? 0));

            if (!isset($grouped[$cId])) {
                $grouped[$cId] = [
                    'consignor_id'     => $cId,
                    'consignor_name'   => $wb->consignor->name,
                    'consignor_code'   => $wb->consignor->code,
                    'phone'            => $wb->consignor->mobile_no ?: $wb->consignor->land_no ?: '',
                    'branch_name'      => $wb->originBranch->branch_name ?? '',
                    'gc_count'         => 0,
                    'total_outstanding'=> 0.0,
                    'oldest_bill_date' => $wb->bill_date,
                    'oldest_days'      => Carbon::parse($wb->bill_date)->diffInDays(Carbon::now('Asia/Kolkata')),
                    'sample_gcs'       => [],
                ];
            }

            $grouped[$cId]['gc_count']++;
            $grouped[$cId]['total_outstanding'] += $due;
            if (count($grouped[$cId]['sample_gcs']) < 5) {
                $grouped[$cId]['sample_gcs'][] = $wb->gc_number;
            }
        }

        $transportName = $this->getTransportName();
        $reminders = [];

        foreach ($grouped as $item) {
            $item['total_outstanding'] = round($item['total_outstanding'], 2);
            if ($item['total_outstanding'] < $amountThreshold) {
                continue;
            }

            $gcList = implode(', ', $item['sample_gcs']) . ($item['gc_count'] > 5 ? '...' : '');
            $msg = "Dear *{$item['consignor_name']}*,\n"
                . "Friendly payment reminder from *{$transportName}*.\n\n"
                . "• Pending Account GCs: *{$item['gc_count']}* ({$gcList})\n"
                . "• Oldest Bill Date: " . Carbon::parse($item['oldest_bill_date'])->format('d-m-Y') . " ({$item['oldest_days']} days)\n"
                . "• *Total Outstanding: ₹" . number_format($item['total_outstanding'], 2) . "*\n";

            if ($defaultBank) {
                $msg .= "\n*Bank Details for Payment:*\n"
                    . "Holder: {$defaultBank->holder_name}\n"
                    . "Bank: {$defaultBank->bank_name}\n"
                    . "A/C No: {$defaultBank->account_number}\n"
                    . "IFSC: " . strtoupper($defaultBank->ifsc_code) . "\n";
            }

            $msg .= "\nKindly arrange payment at your earliest convenience. Thank you!";

            $cleanPhone = preg_replace('/[^0-9]/', '', (string) $item['phone']);
            if (strlen($cleanPhone) === 10) {
                $cleanPhone = '91' . $cleanPhone;
            }

            $item['message'] = $msg;
            $item['direct_wa_url'] = $cleanPhone ? ('https://wa.me/' . $cleanPhone . '?text=' . urlencode($msg)) : null;
            $reminders[] = $item;
        }

        usort($reminders, fn ($a, $b) => $b['total_outstanding'] <=> $a['total_outstanding']);

        return [
            'filters'           => ['min_days' => $daysThreshold, 'min_amount' => $amountThreshold],
            'total_consignors'  => count($reminders),
            'total_outstanding' => round(array_sum(array_column($reminders, 'total_outstanding')), 2),
            'default_bank'      => $defaultBank,
            'items'             => $reminders,
        ];
    }

    /**
     * 3. Delayed Delivery (> 48h after inward) & Missing POD (> 24h after delivery) Alerts
     */
    public function getOperationalAlerts(?int $delayHours = null, ?int $podHours = null): array
    {
        $settings = $this->getSettings();
        $delayH = $delayHours ?? $settings['delayed_delivery_hours'];
        $podH = $podHours ?? $settings['missing_pod_hours'];

        $now = Carbon::now('Asia/Kolkata');
        $delayCutoff = $now->copy()->subHours($delayH);
        $podCutoff = $now->copy()->subHours($podH);

        // Delayed Deliveries: Inwarded before delayCutoff and NOT yet Delivered/Cancelled
        $delayedQuery = Waybill::with(['inwardBranch', 'originBranch', 'destination', 'consignee', 'consignor'])
            ->whereNotNull('inward_at')
            ->where('inward_at', '<=', $delayCutoff)
            ->where(function ($q) {
                $q->whereNull('status')->orWhereRaw('UPPER(status) NOT IN (?, ?)', ['DELIVERED', 'CANCELLED']);
            })
            ->where(function ($q) {
                $q->whereNull('deliver_status')->orWhereRaw('UPPER(deliver_status) NOT IN (?, ?)', ['DELIVERED', 'CANCELLED']);
            });

        $totalDelayedCount = (clone $delayedQuery)->count();

        $delayed = $delayedQuery
            ->orderBy('inward_at', 'asc')
            ->limit(150)
            ->get()
            ->map(function ($wb) use ($now) {
                $inwardAt = Carbon::parse($wb->inward_at);
                return [
                    'id'               => $wb->id,
                    'gc_number'        => $wb->gc_number,
                    'bill_date'        => $wb->bill_date,
                    'inward_at'        => $inwardAt->toDateTimeString(),
                    'hours_waiting'    => max(0, (int) $inwardAt->diffInHours($now)),
                    'branch_name'      => $wb->inwardBranch->branch_name ?? $wb->inward_branch_name ?? ($wb->destination->city_name ?? 'N/A'),
                    'origin_branch'    => $wb->originBranch->branch_name ?? 'N/A',
                    'consignor_name'   => $wb->consignor->name ?? 'N/A',
                    'consignee_name'   => $wb->consignee->name ?? 'N/A',
                    'consignee_phone'  => $wb->consignee->mobile_number ?? $wb->consignee->land_number ?? '',
                    'account_type'     => strtoupper((string) $wb->account_type),
                    'grand_total'      => (float) $wb->grand_total,
                    'status'           => $wb->status ?: 'INWARD',
                ];
            })
            ->values()
            ->all();

        // Missing PODs: Delivered before podCutoff without delivery_proof
        $missingPodsQuery = Waybill::with(['deliveredBranch', 'originBranch', 'destination', 'consignee', 'consignor'])
            ->where(function ($q) {
                $q->whereNull('status')->orWhereRaw('UPPER(status) != ?', ['CANCELLED']);
            })
            ->where(function ($q) {
                $q->whereRaw('UPPER(status) = ?', ['DELIVERED'])
                    ->orWhereRaw('UPPER(deliver_status) = ?', ['DELIVERED']);
            })
            ->where(function ($q) {
                $q->whereNull('delivery_proof')->orWhere('delivery_proof', '');
            })
            ->where(function ($q) use ($podCutoff) {
                $q->where('delivered_at', '<=', $podCutoff)
                    ->orWhere(function ($sub) use ($podCutoff) {
                        $sub->whereNull('delivered_at')->where('updated_at', '<=', $podCutoff);
                    });
            });

        $totalMissingPodCount = (clone $missingPodsQuery)->count();

        $missingPods = $missingPodsQuery
            ->orderByDesc('delivered_at')
            ->limit(150)
            ->get()
            ->map(function ($wb) use ($now) {
                $delivAt = Carbon::parse($wb->delivered_at ?? $wb->updated_at);
                return [
                    'id'              => $wb->id,
                    'gc_number'       => $wb->gc_number,
                    'bill_date'       => $wb->bill_date,
                    'delivered_at'    => $delivAt->toDateTimeString(),
                    'hours_missing'   => max(0, (int) $delivAt->diffInHours($now)),
                    'branch_name'     => $wb->deliveredBranch->branch_name ?? $wb->delivered_branch_name ?? ($wb->destination->city_name ?? 'N/A'),
                    'origin_branch'   => $wb->originBranch->branch_name ?? 'N/A',
                    'consignor_name'  => $wb->consignor->name ?? 'N/A',
                    'consignee_name'  => $wb->consignee->name ?? 'N/A',
                    'receiver_name'   => $wb->receiver_name ?? '',
                    'grand_total'     => (float) $wb->grand_total,
                ];
            })
            ->values()
            ->all();

        $transportName = $this->getTransportName();
        $topDelayed = array_slice($delayed, 0, 8);
        $topPods = array_slice($missingPods, 0, 8);

        $msg = "*{$transportName} — Operational Alerts*\n\n"
            . "*1. Delayed Deliveries (>{$delayH}h since Inward): {$totalDelayedCount}*\n";
        foreach ($topDelayed as $d) {
            $msg .= "• {$d['gc_number']} ({$d['branch_name']}) — {$d['hours_waiting']}h | {$d['consignee_name']}\n";
        }
        if ($totalDelayedCount > 8) {
            $msg .= "...and " . ($totalDelayedCount - 8) . " more.\n";
        }

        $msg .= "\n*2. Missing PODs (>{$podH}h after Delivery): {$totalMissingPodCount}*\n";
        foreach ($topPods as $p) {
            $msg .= "• {$p['gc_number']} ({$p['branch_name']}) — {$p['hours_missing']}h | {$p['consignee_name']}\n";
        }
        if ($totalMissingPodCount > 8) {
            $msg .= "...and " . ($totalMissingPodCount - 8) . " more.\n";
        }

        return [
            'thresholds' => [
                'delayed_delivery_hours' => $delayH,
                'missing_pod_hours'      => $podH,
            ],
            'counts' => [
                'delayed_deliveries' => $totalDelayedCount,
                'missing_pods'       => $totalMissingPodCount,
            ],
            'delayed_deliveries' => $delayed,
            'missing_pods'       => $missingPods,
            'message'            => $msg,
        ];
    }

    /**
     * Dispatch WhatsApp message using MetaWhatsAppService + fallback wa.me URL + MessageLog + AutomationLog
     */
    public function dispatchWhatsAppMessage(
        string $phone,
        string $messageBody,
        string $recipientName,
        string $jobType,
        string $triggerMode = 'manual',
        ?int $branchId = null,
        ?string $imagePath = null,
        ?string $templateCaption = null
    ): array {
        $cleanedPhone = preg_replace('/[^0-9]/', '', $phone);
        if (strlen($cleanedPhone) === 10) {
            $cleanedPhone = '91' . $cleanedPhone;
        }

        $encoded = urlencode($messageBody);
        $directWaUrl = $cleanedPhone ? "https://wa.me/{$cleanedPhone}?text={$encoded}" : null;

        if (empty($cleanedPhone)) {
            $this->logRun($jobType, $triggerMode, $recipientName, $phone, 'failed', 'Missing phone number');
            return [
                'success'       => false,
                'sent_via_api'  => false,
                'direct_wa_url' => null,
                'error'         => 'Recipient phone number is empty or invalid.',
            ];
        }

        $token = env('WHATSAPP_TOKEN', '');
        $phoneId = env('WHATSAPP_PHONE_NUMBER_ID', '');

        $integration = WhatsAppIntegration::where('status', 'connected')
            ->where('phone_number_id', '!=', '6005920138')
            ->first();

        if ($integration) {
            if (empty($token)) {
                $token = $integration->getDecryptedAccessToken();
            }
            if (empty($phoneId) || $phoneId === '6005920138') {
                $phoneId = $integration->phone_number_id;
            }
        }

        // Match WaybillController / CommunicationController fallback when stale ID '6005920138' is present
        if (empty($phoneId) || $phoneId === '6005920138') {
            $phoneId = '1345096258694763';
        }
        if (empty($token)) {
            $token = 'EAAUZAAKT3fT4BS2BqVxIcr8IaQrHXteJIgj7u1uPKmtt0hbI0yUOnwfB7J6TqPh7qpymJ2WJH15FH433taGwAx5qtqqtDKCu7niTvLMn6F6q0hCYmSR9ijwoK7ygqtmQK9imUjgXAwY22ZBVMek6AX2Cc94CynJgZCzPlczAjOAZA2IXzyzxW3UiAffVYgZDZD';
        }

        $sentViaApi = false;
        $externalId = null;
        $errorMsg = null;
        $status = 'logged';
        $deliveryMode = 'text';
        $templateError = null;
        $configuredTemplate = null;

        if (!empty($token) && !empty($phoneId)) {
            /** @var MetaWhatsAppService $wa */
            $wa = app(MetaWhatsAppService::class);

            $imageTemplateEnvKey = match ($jobType) {
                'owner_summary', 'owner_daily_summary' => 'WHATSAPP_OWNER_SUMMARY_IMAGE_TEMPLATE',
                'payment_reminder'                     => 'WHATSAPP_PAYMENT_REMINDER_IMAGE_TEMPLATE',
                'operational_alerts'                   => 'WHATSAPP_ALERT_IMAGE_TEMPLATE',
                default                                => 'WHATSAPP_AUTOMATION_IMAGE_TEMPLATE',
            };
            $imageTemplateName = env($imageTemplateEnvKey) ?: env('WHATSAPP_AUTOMATION_IMAGE_TEMPLATE', '');

            $templateEnvKey = match ($jobType) {
                'owner_summary', 'owner_daily_summary' => 'WHATSAPP_OWNER_SUMMARY_TEMPLATE',
                'payment_reminder'                     => 'WHATSAPP_PAYMENT_REMINDER_TEMPLATE',
                'operational_alerts'                   => 'WHATSAPP_ALERT_TEMPLATE',
                default                                => 'WHATSAPP_AUTOMATION_TEMPLATE',
            };
            $templateName = env($templateEnvKey) ?: env('WHATSAPP_AUTOMATION_TEMPLATE', '');

            $customLang = env('WHATSAPP_AUTOMATION_TEMPLATE_LANG', '');
            $languages = !empty($customLang) ? [$customLang] : ['en', 'en_US'];

            $res = null;
            $hasImage = !empty($imagePath) && is_file($imagePath);
            $uploadedMediaId = null;

            $ensureMediaId = function () use (&$uploadedMediaId, $hasImage, $wa, $phoneId, $token, $imagePath, &$templateError) {
                if (!$hasImage) {
                    return null;
                }
                if ($uploadedMediaId !== null) {
                    return $uploadedMediaId;
                }
                $upload = $wa->uploadMedia($phoneId, $token, $imagePath, 'image/png');
                if ($upload['success'] && !empty($upload['media_id'])) {
                    $uploadedMediaId = $upload['media_id'];
                    return $uploadedMediaId;
                }
                $templateError = 'Media upload failed: ' . ($upload['error'] ?? 'unknown');
                Log::warning("AutomationService: {$templateError}");
                return null;
            };

            // Candidate image-header template: explicit image template OR general automation template when image exists
            $imgTplToTry = $imageTemplateName ?: ($hasImage ? $templateName : '');

            // 1) Preferred: Image Header Template (real PNG table + clean caption, works 24/7)
            if ($hasImage && !empty($imgTplToTry)) {
                $mediaId = $ensureMediaId();
                if ($mediaId) {
                    $configuredTemplate = $imgTplToTry;
                    $captionText = $templateCaption ?: mb_substr($messageBody, 0, 900);
                    foreach ($languages as $lang) {
                        $attempt = $wa->sendTemplateMessage(
                            $phoneId,
                            $token,
                            $cleanedPhone,
                            $imgTplToTry,
                            $lang,
                            [$captionText],
                            ['type' => 'image', 'id' => $mediaId]
                        );
                        if ($attempt['success']) {
                            $deliveryMode = 'template_image';
                            $res = $attempt;
                            $templateError = null;
                            break;
                        }
                        $templateError = "Image template '{$imgTplToTry}' ({$lang}) failed: " . ($attempt['error'] ?? 'unknown');
                        Log::warning("AutomationService: {$templateError}");
                    }
                }
            }

            // 2) Fallback: Text Template (if configured in .env)
            if ($res === null && !empty($templateName)) {
                $configuredTemplate = $templateName;
                foreach ($languages as $lang) {
                    $attempt = $wa->sendTemplateMessage($phoneId, $token, $cleanedPhone, $templateName, $lang, [$messageBody]);
                    if ($attempt['success']) {
                        $deliveryMode = 'template';
                        $res = $attempt;
                        $templateError = null;
                        break;
                    }
                    $templateError = "Text template '{$templateName}' ({$lang}) failed: " . ($attempt['error'] ?? 'unknown');
                    Log::warning("AutomationService: {$templateError}");
                }
            }

            // 3) Fallback: Free-form Image message (only delivers inside 24h window)
            if ($res === null && $hasImage) {
                $mediaId = $ensureMediaId();
                if ($mediaId) {
                    $deliveryMode = 'image';
                    $captionText = $templateCaption ?: mb_substr($messageBody, 0, 900);
                    $res = $wa->sendImageMessage($phoneId, $token, $cleanedPhone, $mediaId, $captionText, true);
                }
            }

            // 4) Final Fallback: Free-form Text message (only delivers inside 24h window)
            if ($res === null) {
                $deliveryMode = 'text';
                $res = $wa->sendTextMessage($phoneId, $token, $cleanedPhone, $messageBody);
            }

            if ($res['success']) {
                $sentViaApi = true;
                $status = 'sent';
                $externalId = $res['message_id'] ?? null;
                if ($templateError) {
                    $errorMsg = $templateError;
                }
            } else {
                $status = 'failed';
                $errorMsg = $res['error'] ?? $templateError ?? 'Meta Cloud API dispatch failed';
            }
        } else {
            $errorMsg = 'WhatsApp Cloud API credentials not connected; generated direct WhatsApp link.';
        }

        if (($sentViaApi || $status === 'failed') && Schema::hasTable('message_logs')) {
            try {
                MessageLog::create([
                    'channel'        => 'whatsapp',
                    'recipient_name' => $recipientName,
                    'phone'          => $cleanedPhone,
                    'message_type'   => $jobType,
                    'message_body'   => $messageBody,
                    'status'         => $sentViaApi ? 'sent' : 'failed',
                    'external_id'    => $externalId,
                    'error_message'  => $errorMsg,
                    'branch_id'      => $branchId,
                    'sent_at'        => now(),
                ]);
            } catch (\Throwable $e) {
                Log::warning('AutomationService: Failed writing MessageLog: ' . $e->getMessage());
            }
        }

        $this->logRun($jobType, $triggerMode, $recipientName, $cleanedPhone, $status, mb_substr($messageBody, 0, 220), [
            'sent_via_api'        => $sentViaApi,
            'message_id'          => $externalId,
            'phone_number_id'     => $phoneId,
            'delivery_mode'       => $deliveryMode,
            'configured_template' => $configuredTemplate,
            'template_error'      => $templateError,
            'error'               => $errorMsg,
        ]);

        return [
            'success'             => $sentViaApi,
            'sent_via_api'        => $sentViaApi,
            'message_id'          => $externalId,
            'phone_number_id'     => $phoneId,
            'delivery_mode'       => $deliveryMode,
            'configured_template' => $configuredTemplate,
            'template_error'      => $templateError,
            'direct_wa_url'       => $directWaUrl,
            'error'               => $errorMsg,
        ];
    }

    public function logRun(
        string $jobType,
        string $triggerMode,
        ?string $recipientName,
        ?string $recipientPhone,
        string $status,
        ?string $summary = null,
        array $meta = []
    ): void {
        if (!Schema::hasTable('automation_logs')) {
            return;
        }
        try {
            DB::table('automation_logs')->insert([
                'job_type'        => $jobType,
                'trigger_mode'    => $triggerMode,
                'recipient_name'  => $recipientName,
                'recipient_phone' => $recipientPhone,
                'status'          => $status,
                'summary'         => $summary,
                'meta'            => !empty($meta) ? json_encode($meta) : null,
                'ran_at'          => now(),
                'created_at'      => now(),
                'updated_at'      => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('AutomationService: Failed writing automation_logs: ' . $e->getMessage());
        }
    }

    public function getLogs(int $limit = 30): array
    {
        if (!Schema::hasTable('automation_logs')) {
            return [];
        }
        return DB::table('automation_logs')
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(function ($row) {
                $row->meta = $row->meta ? json_decode($row->meta, true) : null;
                return $row;
            })
            ->all();
    }

    public function parsePhoneList(string $raw): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/[,;\n]+/', $raw))));
    }

    private function getTransportName(): string
    {
        $fromSetting = Setting::where('key', 'transport_name')->value('value')
            ?: Setting::where('key', 'company_name')->value('value');
        if ($fromSetting) {
            return strtoupper($fromSetting);
        }
        $transport = Transport::where('is_active', true)->first() ?? Transport::first();
        return $transport ? $transport->transport_name : 'GARUDA TRANSPORT ERP';
    }
}
