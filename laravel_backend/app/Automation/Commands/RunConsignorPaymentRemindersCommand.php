<?php

namespace App\Automation\Commands;

use App\Automation\Services\AutomationService;
use Illuminate\Console\Command;

class RunConsignorPaymentRemindersCommand extends Command
{
    protected $signature = 'automation:payment-reminders {--force}';
    protected $description = 'Send payment reminders to consignors with overdue Account balances';

    public function handle(AutomationService $automation): int
    {
        $settings = $automation->getSettings();
        if (!$settings['payment_reminder_enabled'] && !$this->option('force')) {
            $this->info('Consignor payment reminders automation is disabled in settings.');
            return self::SUCCESS;
        }

        $data = $automation->getConsignorPaymentReminders();
        $items = array_slice($data['items'], 0, 50);

        if (empty($items)) {
            $automation->logRun('payment_reminder', 'scheduled', 'Consignor Reminders', null, 'skipped', 'No overdue consignor balances matched thresholds');
            $this->info('No consignor reminders to send.');
            return self::SUCCESS;
        }

        foreach ($items as $item) {
            if (empty($item['phone'])) {
                continue;
            }
            $res = $automation->dispatchWhatsAppMessage(
                (string) $item['phone'],
                $item['message'],
                $item['consignor_name'],
                'payment_reminder',
                'scheduled'
            );
            $this->info("Reminder -> {$item['consignor_name']} ({$item['phone']}): " . ($res['sent_via_api'] ? 'sent' : 'logged'));
        }

        return self::SUCCESS;
    }
}
