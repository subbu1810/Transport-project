import React, { useState } from 'react';
import { Send, Copy, Check, RefreshCw, Calendar, IndianRupee, Package, AlertTriangle, ExternalLink } from 'lucide-react';

function OwnerSummaryPanel({
  summary,
  summaryDate,
  onDateChange,
  onRefreshDate,
  onSendSummary,
  sending,
  ownerPhones,
  lastDispatchResults,
}) {
  const [copied, setCopied] = useState(false);

  if (!summary) return null;

  const { totals = {}, branches = [], alert_counts = {}, message = '' } = summary;

  const handleCopyMessage = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(message).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const firstPhone = (ownerPhones || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)[0] || '';
  const cleanedFirstPhone = firstPhone.replace(/[^0-9]/g, '');
  const waPhone = cleanedFirstPhone.length === 10 ? `91${cleanedFirstPhone}` : cleanedFirstPhone;
  const fallbackWaUrl = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}` : null;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-gray-400" />
            <span className="text-[11px] font-black text-gray-500 uppercase tracking-wider">Summary Date:</span>
            <input
              type="date"
              value={summaryDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={() => onRefreshDate(summaryDate)}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw size={13} /> Load Date
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopyMessage}
            className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
          {fallbackWaUrl && (
            <a
              href={fallbackWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink size={14} /> Open WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={onSendSummary}
            disabled={sending}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
          >
            <Send size={14} /> {sending ? 'Sending...' : 'Send 9 PM Summary Now'}
          </button>
        </div>
      </div>

      {/* Dispatch Results Banner */}
      {lastDispatchResults && lastDispatchResults.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
          <p className="font-black text-emerald-800 uppercase text-[10px] tracking-wider">Last Send Result</p>
          {lastDispatchResults.map((r, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-emerald-900 font-semibold">
              <span>{r.phone}: {r.sent_via_api ? 'Sent via Meta WhatsApp API' : (r.error || 'Logged')}</span>
              {r.direct_wa_url && (
                <a href={r.direct_wa_url} target="_blank" rel="noopener noreferrer" className="underline font-black text-emerald-700">
                  Open wa.me
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Booked GCs</span>
            <Package size={15} className="text-blue-600" />
          </div>
          <p className="text-2xl font-black text-gray-800 mt-1">{totals.gc_count || 0}</p>
          <p className="text-[11px] text-gray-500 font-bold mt-0.5">{totals.total_articles || 0} Articles</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Total Booked</span>
            <IndianRupee size={15} className="text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-1">
            ₹{Number(totals.total_booked || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-gray-500 font-bold mt-0.5">
            Paid ₹{Number(totals.paid_amount || 0).toLocaleString('en-IN')} | ToPay ₹{Number(totals.topay_amount || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Cash Book (Net)</span>
            <IndianRupee size={15} className="text-indigo-600" />
          </div>
          <p className="text-2xl font-black text-indigo-700 mt-1">
            ₹{Number(totals.net_cash || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-gray-500 font-bold mt-0.5">
            In ₹{Number(totals.cash_in || 0).toLocaleString('en-IN')} | Out ₹{Number(totals.cash_out || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Open Alerts</span>
            <AlertTriangle size={15} className="text-amber-600" />
          </div>
          <p className="text-2xl font-black text-amber-700 mt-1">
            {(alert_counts.delayed_deliveries || 0) + (alert_counts.missing_pods || 0)}
          </p>
          <p className="text-[11px] text-gray-500 font-bold mt-0.5">
            Delayed: {alert_counts.delayed_deliveries || 0} | No POD: {alert_counts.missing_pods || 0}
          </p>
        </div>
      </div>

      {/* Branch Breakdown + WhatsApp Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
            <h3 className="text-[11px] font-black text-gray-700 uppercase tracking-wider">
              Branch Breakdown ({summary.display_date})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/70 border-b border-gray-100 text-[10px] font-black text-gray-500 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Branch</th>
                  <th className="px-3 py-2.5 text-center">GCs</th>
                  <th className="px-3 py-2.5 text-right">Paid</th>
                  <th className="px-3 py-2.5 text-right">ToPay</th>
                  <th className="px-3 py-2.5 text-right">Account</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {branches.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-8 text-center text-gray-400 font-bold">
                      No branch activity recorded for this date.
                    </td>
                  </tr>
                ) : (
                  branches.map((b) => (
                    <tr key={b.branch_id || b.branch_name} className="hover:bg-gray-50/70">
                      <td className="px-3 py-2.5 font-black text-gray-800 uppercase">{b.branch_name}</td>
                      <td className="px-3 py-2.5 text-center font-bold">{b.gc_count}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-blue-700">₹{Number(b.paid_amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-orange-700">₹{Number(b.topay_amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-purple-700">₹{Number(b.account_amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right font-black text-gray-900">₹{Number(b.total_booked || 0).toLocaleString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
            <h3 className="text-[11px] font-black text-emerald-900 uppercase tracking-wider">WhatsApp Message Preview</h3>
            <span className="text-[10px] font-bold text-emerald-700">9:00 PM IST</span>
          </div>
          <pre className="p-4 text-[11px] font-sans whitespace-pre-wrap text-gray-700 leading-relaxed flex-1 bg-slate-50/60 overflow-auto max-h-96">
            {message}
          </pre>
        </div>
      </div>
    </div>
  );
}

export default OwnerSummaryPanel;
