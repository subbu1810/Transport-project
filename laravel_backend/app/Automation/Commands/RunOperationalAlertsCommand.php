<?php

namespace App\Automation\Commands;

use App\Automation\Services\AutomationService;
use Illuminate\Console\Command;

class RunOperationalAlertsCommand extends Command
{
    protected $signature = 'automation:operational-alerts {--force}';
    protected $description = 'Send Delayed Delivery (>48h) and Missing POD (>24h) operational alerts';

    public function handle(AutomationService $automation): int
    {
        $settings = $automation->getSettings();
        if (!$settings['alerts_enabled'] && !$this->option('force')) {
            $this->info('Operational alerts automation is disabled in settings.');
            return self::SUCCESS;
        }

        $alerts = $automation->getOperationalAlerts();
        $totalCount = ($alerts['counts']['delayed_deliveries'] ?? 0) + ($alerts['counts']['missing_pods'] ?? 0);
        if ($totalCount === 0) {
            $this->info('No delayed deliveries or missing POD alerts right now.');
            return self::SUCCESS;
        }

        $rawPhones = $settings['alert_phones'] ?: $settings['owner_phones'];
        $phones = $automation->parsePhoneList((string) $rawPhones);
        if (empty($phones)) {
            $automation->logRun('operational_alerts', 'scheduled', 'Operations Alert', null, 'skipped', 'No alert phone numbers configured');
            $this->warn('No alert phone numbers configured.');
            return self::SUCCESS;
        }

        foreach ($phones as $phone) {
            $res = $automation->dispatchWhatsAppMessage($phone, $alerts['message'], 'Operations Alert', 'operational_alerts', 'scheduled');
            $this->info("Operational alerts -> {$phone}: " . ($res['sent_via_api'] ? 'sent' : 'logged'));
        }

        return self::SUCCESS;
    }
}
