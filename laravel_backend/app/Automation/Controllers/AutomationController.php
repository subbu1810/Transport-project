<?php

namespace App\Automation\Controllers;

use App\Automation\Services\AutomationService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AutomationController extends Controller
{
    public function __construct(protected AutomationService $automation)
    {
    }

    public function overview(Request $request): JsonResponse
    {
        try {
            $date = $request->query('date');
            $settings = $this->automation->getSettings();

            return response()->json([
                'success' => true,
                'data'    => [
                    'settings'          => $settings,
                    'owner_summary'     => $this->automation->getDailyOwnerSummary($date),
                    'payment_reminders' => $this->automation->getConsignorPaymentReminders(),
                    'alerts'            => $this->automation->getOperationalAlerts(),
                    'logs'              => $this->automation->getLogs(30),
                ],
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to load automation overview: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function ownerSummary(Request $request): JsonResponse
    {
        try {
            return response()->json([
                'success' => true,
                'data'    => $this->automation->getDailyOwnerSummary($request->query('date')),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function sendOwnerSummary(Request $request): JsonResponse
    {
        try {
            $settings = $this->automation->getSettings();
            $summary = $this->automation->getDailyOwnerSummary($request->input('date'));
            $rawPhones = $request->input('phones') ?: $settings['owner_phones'];
            $phones = $this->automation->parsePhoneList((string) $rawPhones);

            if (empty($phones)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Please enter at least one Owner phone number (or save it in Schedule & Settings).',
                ], 422);
            }

            $renderedImage = app(\App\Automation\Services\SummaryImageRenderer::class)->renderDailySummary($summary);
            $imagePath = $renderedImage['path'] ?? null;
            $shortCaption = $summary['short_caption'] ?? null;

            $results = [];
            foreach ($phones as $phone) {
                $results[] = array_merge(
                    ['phone' => $phone],
                    $this->automation->dispatchWhatsAppMessage($phone, $summary['message'], 'Owner Summary', 'owner_summary', 'manual', null, $imagePath, $shortCaption)
                );
            }

            $sentCount = count(array_filter($results, fn ($r) => $r['sent_via_api']));
            return response()->json([
                'success'      => true,
                'sent_via_api' => $sentCount > 0,
                'image_url'    => $renderedImage['url'] ?? null,
                'message'      => $sentCount > 0
                    ? "Daily Summary sent to {$sentCount} owner number(s) via WhatsApp API."
                    : 'WhatsApp Cloud API is not connected; direct WhatsApp web link(s) generated.',
                'results'      => $results,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function paymentReminders(Request $request): JsonResponse
    {
        try {
            $minDays = $request->has('min_days') ? (int) $request->query('min_days') : null;
            $minAmount = $request->has('min_amount') ? (float) $request->query('min_amount') : null;

            return response()->json([
                'success' => true,
                'data'    => $this->automation->getConsignorPaymentReminders($minDays, $minAmount),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function sendPaymentReminders(Request $request): JsonResponse
    {
        try {
            $minDays = $request->has('min_days') ? (int) $request->input('min_days') : null;
            $minAmount = $request->has('min_amount') ? (float) $request->input('min_amount') : null;
            $consignorId = $request->input('consignor_id');

            $data = $this->automation->getConsignorPaymentReminders($minDays, $minAmount);
            $items = $data['items'];

            if ($consignorId) {
                $items = array_values(array_filter($items, fn ($i) => (int) $i['consignor_id'] === (int) $consignorId));
            } else {
                $items = array_slice($items, 0, 25); // Safe batch cap
            }

            if (empty($items)) {
                return response()->json([
                    'success' => false,
                    'message' => 'No matching consignors found with pending balances.',
                ], 404);
            }

            $results = [];
            foreach ($items as $item) {
                $results[] = array_merge(
                    ['consignor_name' => $item['consignor_name'], 'phone' => $item['phone']],
                    $this->automation->dispatchWhatsAppMessage(
                        (string) $item['phone'],
                        $item['message'],
                        $item['consignor_name'],
                        'payment_reminder',
                        'manual'
                    )
                );
            }

            $sentCount = count(array_filter($results, fn ($r) => $r['sent_via_api']));
            return response()->json([
                'success'      => true,
                'sent_via_api' => $sentCount > 0,
                'message'      => $sentCount > 0
                    ? "Dispatched payment reminder(s) via WhatsApp API ({$sentCount} sent)."
                    : 'WhatsApp Cloud API is not connected; use the direct WhatsApp buttons or check logs.',
                'results'      => $results,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function alerts(Request $request): JsonResponse
    {
        try {
            $delayH = $request->has('delay_hours') ? (int) $request->query('delay_hours') : null;
            $podH = $request->has('pod_hours') ? (int) $request->query('pod_hours') : null;

            return response()->json([
                'success' => true,
                'data'    => $this->automation->getOperationalAlerts($delayH, $podH),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function sendAlerts(Request $request): JsonResponse
    {
        try {
            $settings = $this->automation->getSettings();
            $delayH = $request->has('delay_hours') ? (int) $request->input('delay_hours') : null;
            $podH = $request->has('pod_hours') ? (int) $request->input('pod_hours') : null;
            $alerts = $this->automation->getOperationalAlerts($delayH, $podH);

            $rawPhones = $request->input('phones') ?: $settings['alert_phones'] ?: $settings['owner_phones'];
            $phones = $this->automation->parsePhoneList((string) $rawPhones);

            if (empty($phones)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Please enter at least one recipient phone number in Schedule & Settings.',
                ], 422);
            }

            $results = [];
            foreach ($phones as $phone) {
                $results[] = array_merge(
                    ['phone' => $phone],
                    $this->automation->dispatchWhatsAppMessage($phone, $alerts['message'], 'Operations Alert', 'operational_alerts', 'manual')
                );
            }

            $sentCount = count(array_filter($results, fn ($r) => $r['sent_via_api']));
            return response()->json([
                'success'      => true,
                'sent_via_api' => $sentCount > 0,
                'message'      => $sentCount > 0
                    ? "Operational alerts sent to {$sentCount} recipient(s) via WhatsApp API."
                    : 'WhatsApp Cloud API is not connected; direct WhatsApp link(s) generated.',
                'results'      => $results,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getSettings(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => $this->automation->getSettings(),
        ]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'owner_summary_enabled'    => 'sometimes|boolean',
            'owner_summary_time'       => 'sometimes|string|max:10',
            'owner_phones'             => 'nullable|string|max:500',
            'payment_reminder_enabled' => 'sometimes|boolean',
            'payment_min_days'         => 'sometimes|integer|min:0|max:365',
            'payment_min_amount'       => 'sometimes|numeric|min:0',
            'alerts_enabled'           => 'sometimes|boolean',
            'delayed_delivery_hours'   => 'sometimes|integer|min:1|max:720',
            'missing_pod_hours'        => 'sometimes|integer|min:1|max:720',
            'alert_phones'             => 'nullable|string|max:500',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Automation schedule & settings saved successfully.',
            'data'    => $this->automation->saveSettings($validated),
        ]);
    }

    public function logs(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => $this->automation->getLogs(50),
        ]);
    }
}
