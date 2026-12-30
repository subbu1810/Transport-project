import React, { useState, useEffect } from 'react';
import { Save, Loader2, Server } from 'lucide-react';

function AutomationSettingsPanel({ settings, onSave, saving }) {
  const [form, setForm] = useState(settings || {});

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Daily 9 PM Owner Summary */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">1. Daily 9 PM Owner Summary</h3>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.owner_summary_enabled)}
                onChange={(e) => setForm({ ...form, owner_summary_enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
              Enabled
            </label>
          </div>
          <div>
            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
              Owner WhatsApp Number(s)
            </label>
            <textarea
              rows={3}
              placeholder="Comma-separated numbers, e.g. 9886663373, 7022477479"
              value={form.owner_phones || ''}
              onChange={(e) => setForm({ ...form, owner_phones: e.target.value })}
              className="w-full px-3 py-2 text-xs font-semibold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
          <p className="text-[11px] text-gray-400 font-semibold">
            Scheduled daily at 21:00 (9:00 PM IST) via Laravel Scheduler (<code className="text-gray-600">automation:owner-summary</code>).
          </p>
        </div>

        {/* 2. Consignor Payment Reminders */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">2. Consignor Payment Reminders</h3>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.payment_reminder_enabled)}
                onChange={(e) => setForm({ ...form, payment_reminder_enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                Min Age (Days)
              </label>
              <input
                type="number"
                min="0"
                value={form.payment_min_days ?? 7}
                onChange={(e) => setForm({ ...form, payment_min_days: e.target.value })}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                Min Due (₹)
              </label>
              <input
                type="number"
                min="0"
                value={form.payment_min_amount ?? 500}
                onChange={(e) => setForm({ ...form, payment_min_amount: e.target.value })}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <p className="text-[11px] text-gray-400 font-semibold">
            Scheduled every Monday 10:00 AM IST (<code className="text-gray-600">automation:payment-reminders</code>), attaching default Bank Account details.
          </p>
        </div>

        {/* 3. Delayed Delivery & Missing POD Alerts */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">3. Operational Alerts</h3>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.alerts_enabled)}
                onChange={(e) => setForm({ ...form, alerts_enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                Delay Alert (Hrs)
              </label>
              <input
                type="number"
                min="1"
                value={form.delayed_delivery_hours ?? 48}
                onChange={(e) => setForm({ ...form, delayed_delivery_hours: e.target.value })}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                No POD Alert (Hrs)
              </label>
              <input
                type="number"
                min="1"
                value={form.missing_pod_hours ?? 24}
                onChange={(e) => setForm({ ...form, missing_pod_hours: e.target.value })}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
              Alert Recipient Phone(s)
            </label>
            <input
              type="text"
              placeholder="Defaults to Owner phones if blank"
              value={form.alert_phones || ''}
              onChange={(e) => setForm({ ...form, alert_phones: e.target.value })}
              className="w-full px-3 py-2 text-xs font-semibold border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Save + Cron Reminder */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-600">
          <Server size={16} className="text-slate-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-bold text-slate-700">VPS Cron Requirement (run once per server):</p>
            <code className="text-[11px] bg-slate-100 px-2 py-0.5 rounded block mt-1 text-slate-800">
              * * * * * cd /path/to/laravel_backend &amp;&amp; php artisan schedule:run &gt;&gt; /dev/null 2&gt;&amp;1
            </code>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm disabled:opacity-50 flex-shrink-0"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Save Settings
        </button>
      </div>
    </form>
  );
}

export default AutomationSettingsPanel;
