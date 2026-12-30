<?php

use App\Automation\Controllers\AutomationController;
use Illuminate\Support\Facades\Route;

// Isolated Phase-1 Automation Routes (/api/v1/automation/...)
Route::get('overview', [AutomationController::class, 'overview']);
Route::get('owner-summary', [AutomationController::class, 'ownerSummary']);
Route::post('owner-summary/send', [AutomationController::class, 'sendOwnerSummary']);

Route::get('payment-reminders', [AutomationController::class, 'paymentReminders']);
Route::post('payment-reminders/send', [AutomationController::class, 'sendPaymentReminders']);

Route::get('alerts', [AutomationController::class, 'alerts']);
Route::post('alerts/send', [AutomationController::class, 'sendAlerts']);

Route::get('settings', [AutomationController::class, 'getSettings']);
Route::post('settings', [AutomationController::class, 'saveSettings']);

Route::get('logs', [AutomationController::class, 'logs']);
