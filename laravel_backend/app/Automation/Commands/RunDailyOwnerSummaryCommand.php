<?php

namespace App\Automation\Commands;

use App\Automation\Services\AutomationService;
use Illuminate\Console\Command;

class RunDailyOwnerSummaryCommand extends Command
{
    protected $signature = 'automation:owner-summary {--date=} {--force}';
    protected $description = 'Send the Daily 9 PM Owner Summary via WhatsApp';

    public function handle(AutomationService $automation): int
    {
        $settings = $automation->getSettings();
        if (!$settings['owner_summary_enabled'] && !$this->option('force')) {
            $this->info('Daily Owner Summary automation is disabled in settings.');
            return self::SUCCESS;
        }

        $phones = $automation->parsePhoneList((string) $settings['owner_phones']);
        if (empty($phones)) {
            $automation->logRun('owner_summary', 'scheduled', 'Owner Summary', null, 'skipped', 'No owner phone numbers configured');
            $this->warn('No owner phone numbers configured.');
            return self::SUCCESS;
        }

        $summary = $automation->getDailyOwnerSummary($this->option('date'));
        $renderedImage = app(\App\Automation\Services\SummaryImageRenderer::class)->renderDailySummary($summary);
        $imagePath = $renderedImage['path'] ?? null;
        $shortCaption = $summary['short_caption'] ?? null;

        foreach ($phones as $phone) {
            $res = $automation->dispatchWhatsAppMessage($phone, $summary['message'], 'Owner Summary', 'owner_summary', 'scheduled', null, $imagePath, $shortCaption);
            $this->info("Owner summary -> {$phone}: " . ($res['sent_via_api'] ? 'sent' : 'logged'));
        }

        return self::SUCCESS;
    }
}
