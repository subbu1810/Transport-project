<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('automation_logs', function (Blueprint $table) {
            $table->id();
            $table->string('job_type', 64)->index(); // owner_summary, payment_reminder, operational_alerts
            $table->string('trigger_mode', 32)->default('manual'); // manual, scheduled
            $table->string('recipient_name')->nullable();
            $table->string('recipient_phone', 32)->nullable();
            $table->string('status', 32)->default('preview'); // sent, failed, logged
            $table->text('summary')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('ran_at')->useCurrent();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('automation_logs');
    }
};
