import React, { useState, useEffect } from 'react';
import { Zap, RefreshCw, Loader2, BarChart2, CreditCard, AlertTriangle, Settings, History, CheckCircle2, AlertCircle } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import OwnerSummaryPanel from './components/OwnerSummaryPanel';
import PaymentRemindersPanel from './components/PaymentRemindersPanel';
import OperationalAlertsPanel from './components/OperationalAlertsPanel';
import AutomationSettingsPanel from './components/AutomationSettingsPanel';

const getLocalToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function AutomationDashboard() {
  const [activeTab, setActiveTab] = useState('summary');
  const [loading, setLoading] = useState(true);
  const [summaryDate, setSummaryDate] = useState(getLocalToday);

  const [settings, setSettings] = useState(null);
  const [ownerSummary, setOwnerSummary] = useState(null);
  const [remindersData, setRemindersData] = useState(null);
  const [alertsData, setAlertsData] = useState(null);
  const [logs, setLogs] = useState([]);

  // Local filter inputs
  const [minDays, setMinDays] = useState(7);
  const [minAmount, setMinAmount] = useState(500);
  const [delayHours, setDelayHours] = useState(48);
  const [podHours, setPodHours] = useState(24);

  // Action states
  const [sendingSummary, setSendingSummary] = useState(false);
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [sendingBulkReminders, setSendingBulkReminders] = useState(false);
  const [sendingAlerts, setSendingAlerts] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [lastDispatchResults, setLastDispatchResults] = useState([]);
  const [toast, setToast] = useState(null);

  const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    fetchOverview(summaryDate);
  }, []);

  const fetchOverview = async (date = summaryDate) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/overview?date=${encodeURIComponent(date)}`, {
        headers: getHeaders(),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        setSettings(d.settings);
        setOwnerSummary(d.owner_summary);
        setRemindersData(d.payment_reminders);
        setAlertsData(d.alerts);
        setLogs(d.logs || []);
        if (d.settings) {
          setMinDays(d.settings.payment_min_days);
          setMinAmount(d.settings.payment_min_amount);
          setDelayHours(d.settings.delayed_delivery_hours);
          setPodHours(d.settings.missing_pod_hours);
        }
      } else {
        showToast('error', json.message || 'Failed to load automation data');
      }
    } catch (err) {
      showToast('error', 'Unable to connect to Automation API');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshSummaryDate = async (date) => {
    try {
      const res = await fetch(`${API_BASE_URL}/automation/owner-summary?date=${encodeURIComponent(date)}`, {
        headers: getHeaders(),
      });
      const json = await res.json();
      if (json.success) {
        setOwnerSummary(json.data);
      }
    } catch (err) {
      showToast('error', 'Failed to refresh owner summary');
    }
  };

  const handleSendOwnerSummary = async () => {
    setSendingSummary(true);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/owner-summary/send`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ date: summaryDate }),
      });
      const json = await res.json();
      setLastDispatchResults(json.results || []);
      showToast(json.success ? 'success' : 'error', json.message || 'Summary request completed');
      fetchLogsOnly();
    } catch (err) {
      showToast('error', 'Failed to send daily summary');
    } finally {
      setSendingSummary(false);
    }
  };

  const handleApplyReminderFilters = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/automation/payment-reminders?min_days=${encodeURIComponent(minDays)}&min_amount=${encodeURIComponent(minAmount)}`,
        { headers: getHeaders() }
      );
      const json = await res.json();
      if (json.success) {
        setRemindersData(json.data);
      }
    } catch (err) {
      showToast('error', 'Failed to load payment reminders');
    }
  };

  const handleSendSingleReminder = async (consignorId) => {
    setSendingReminderId(consignorId);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/payment-reminders/send`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ consignor_id: consignorId, min_days: minDays, min_amount: minAmount }),
      });
      const json = await res.json();
      showToast(json.success ? 'success' : 'error', json.message || 'Reminder dispatched');
      fetchLogsOnly();
    } catch (err) {
      showToast('error', 'Failed to send reminder');
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleSendBulkReminders = async () => {
    setSendingBulkReminders(true);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/payment-reminders/send`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ min_days: minDays, min_amount: minAmount }),
      });
      const json = await res.json();
      showToast(json.success ? 'success' : 'error', json.message || 'Bulk reminders dispatched');
      fetchLogsOnly();
    } catch (err) {
      showToast('error', 'Failed to send bulk reminders');
    } finally {
      setSendingBulkReminders(false);
    }
  };

  const handleApplyAlertThresholds = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/automation/alerts?delay_hours=${encodeURIComponent(delayHours)}&pod_hours=${encodeURIComponent(podHours)}`,
        { headers: getHeaders() }
      );
      const json = await res.json();
      if (json.success) {
        setAlertsData(json.data);
      }
    } catch (err) {
      showToast('error', 'Failed to load operational alerts');
    }
  };

  const handleSendAlerts = async () => {
    setSendingAlerts(true);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/alerts/send`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ delay_hours: delayHours, pod_hours: podHours }),
      });
      const json = await res.json();
      showToast(json.success ? 'success' : 'error', json.message || 'Alerts dispatched');
      fetchLogsOnly();
    } catch (err) {
      showToast('error', 'Failed to send operational alerts');
    } finally {
      setSendingAlerts(false);
    }
  };

  const handleSaveSettings = async (newSettings) => {
    setSavingSettings(true);
    try {
      const res = await fetch(`${API_BASE_URL}/automation/settings`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(newSettings),
      });
      const json = await res.json();
      if (json.success) {
        setSettings(json.data);
        showToast('success', json.message || 'Settings saved');
      } else {
        showToast('error', json.message || 'Failed to save settings');
      }
    } catch (err) {
      showToast('error', 'Network error saving settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const fetchLogsOnly = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/automation/logs`, { headers: getHeaders() });
      const json = await res.json();
      if (json.success) setLogs(json.data || []);
    } catch {}
  };

  const tabs = [
    { id: 'summary', label: 'Daily 9 PM Summary', icon: BarChart2 },
    { id: 'reminders', label: `Payment Reminders (${remindersData?.total_consignors || 0})`, icon: CreditCard },
    {
      id: 'alerts',
      label: `Delayed / No POD (${(alertsData?.counts?.delayed_deliveries || 0) + (alertsData?.counts?.missing_pods || 0)})`,
      icon: AlertTriangle,
    },
    { id: 'settings', label: 'Schedule & Settings', icon: Settings },
    { id: 'logs', label: `Run Logs (${logs.length})`, icon: History },
  ];

  return (
    <div className="p-4 space-y-4 bg-gray-50/50 min-h-screen">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-sm">
            <Zap size={20} />
          </div>
          <div>
            <h1 className="text-sm font-black text-gray-800 uppercase tracking-tight">
              Automation Hub
            </h1>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">
              Phase 1 • Daily Owner Summary • Payment Reminders • Delivery &amp; POD Alerts
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchOverview(summaryDate)}
          disabled={loading}
          className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh All
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 border transition-all ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={32} className="animate-spin text-indigo-600" />
          <span className="text-[11px] font-black text-gray-400 uppercase tracking-widest">
            Loading Automation Insights...
          </span>
        </div>
      ) : (
        <>
          {activeTab === 'summary' && (
            <OwnerSummaryPanel
              summary={ownerSummary}
              summaryDate={summaryDate}
              onDateChange={setSummaryDate}
              onRefreshDate={handleRefreshSummaryDate}
              onSendSummary={handleSendOwnerSummary}
              sending={sendingSummary}
              ownerPhones={settings?.owner_phones}
              lastDispatchResults={lastDispatchResults}
            />
          )}

          {activeTab === 'reminders' && (
            <PaymentRemindersPanel
              remindersData={remindersData}
              minDays={minDays}
              minAmount={minAmount}
              onMinDaysChange={setMinDays}
              onMinAmountChange={setMinAmount}
              onApplyFilters={handleApplyReminderFilters}
              onSendSingle={handleSendSingleReminder}
              onSendBulk={handleSendBulkReminders}
              sendingId={sendingReminderId}
              sendingBulk={sendingBulkReminders}
            />
          )}

          {activeTab === 'alerts' && (
            <OperationalAlertsPanel
              alertsData={alertsData}
              delayHours={delayHours}
              podHours={podHours}
              onDelayHoursChange={setDelayHours}
              onPodHoursChange={setPodHours}
              onApplyThresholds={handleApplyAlertThresholds}
              onSendAlerts={handleSendAlerts}
              sending={sendingAlerts}
            />
          )}

          {activeTab === 'settings' && (
            <AutomationSettingsPanel
              settings={settings}
              onSave={handleSaveSettings}
              saving={savingSettings}
            />
          )}

          {activeTab === 'logs' && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Job</th>
                      <th className="px-4 py-3">Trigger</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="py-10 text-center text-gray-400 font-bold">
                          No automation runs logged yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.id} className="hover:bg-gray-50/70">
                          <td className="px-4 py-3 font-mono text-gray-500 whitespace-nowrap">{log.ran_at}</td>
                          <td className="px-4 py-3 font-black uppercase text-gray-800">{log.job_type}</td>
                          <td className="px-4 py-3 uppercase text-gray-500 font-bold">{log.trigger_mode}</td>
                          <td className="px-4 py-3 font-semibold text-gray-700">
                            {log.recipient_name || '—'} {log.recipient_phone ? `(${log.recipient_phone})` : ''}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                log.status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : log.status === 'failed'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 max-w-md truncate" title={log.summary || ''}>
                            {log.summary || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default AutomationDashboard;
