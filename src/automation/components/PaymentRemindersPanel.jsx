import React, { useState } from 'react';
import { Send, ExternalLink, Copy, Check, Landmark, Filter, Loader2 } from 'lucide-react';

function PaymentRemindersPanel({
  remindersData,
  minDays,
  minAmount,
  onMinDaysChange,
  onMinAmountChange,
  onApplyFilters,
  onSendSingle,
  onSendBulk,
  sendingId,
  sendingBulk,
}) {
  const [copiedId, setCopiedId] = useState(null);

  if (!remindersData) return null;

  const { items = [], total_consignors = 0, total_outstanding = 0, default_bank = null } = remindersData;

  const handleCopy = (item) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(item.message || '').catch(() => {});
    }
    setCopiedId(item.consignor_id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Bulk Action Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Overdue ≥ Days:</span>
            <input
              type="number"
              min="0"
              value={minDays}
              onChange={(e) => onMinDaysChange(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-xs font-bold border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Min Due (₹):</span>
            <input
              type="number"
              min="0"
              value={minAmount}
              onChange={(e) => onMinAmountChange(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-xs font-bold border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={onApplyFilters}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            <Filter size={13} /> Apply Filter
          </button>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-right">
            <span className="text-[10px] font-black text-gray-400 uppercase block">Total Overdue ({total_consignors} Clients)</span>
            <span className="text-sm font-black text-red-600">
              ₹{Number(total_outstanding || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <button
            type="button"
            onClick={onSendBulk}
            disabled={sendingBulk || items.length === 0}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
          >
            {sendingBulk ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            Send Reminders ({Math.min(items.length, 25)})
          </button>
        </div>
      </div>

      {/* Included Bank Account Info */}
      {default_bank ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs text-amber-900">
          <Landmark size={16} className="text-amber-700 flex-shrink-0" />
          <span className="font-black uppercase text-[10px] tracking-wider">Bank Details Attached in Reminders:</span>
          <span className="font-bold">
            {default_bank.holder_name} • {default_bank.bank_name} • A/C {default_bank.account_number} • IFSC {default_bank.ifsc_code}
          </span>
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-600 font-semibold">
          Tip: Add a default company bank account in Security Settings → Bank Account Details to include it automatically in reminders.
        </div>
      )}

      {/* Consignors Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
              <tr>
                <th className="px-4 py-3">Consignor</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-center">Pending GCs</th>
                <th className="px-4 py-3">Oldest Due</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-10 text-center text-gray-400 font-bold">
                    No consignor balances match the current filter.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.consignor_id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3">
                      <p className="font-black text-gray-800 uppercase">{item.consignor_name}</p>
                      <p className="text-[10px] text-gray-400 font-bold">
                        {item.branch_name || 'N/A'} • GCs: {(item.sample_gcs || []).join(', ')}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-gray-700">{item.phone || '—'}</td>
                    <td className="px-4 py-3 text-center font-black">{item.gc_count}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 font-black text-[10px]">
                        {item.oldest_days} days
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-black text-red-600">
                      ₹{Number(item.total_outstanding || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          title="Copy Reminder Message"
                          className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
                        >
                          {copiedId === item.consignor_id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        </button>
                        {item.direct_wa_url && (
                          <a
                            href={item.direct_wa_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in WhatsApp"
                            className="p-1.5 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg transition-colors"
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={!item.phone || sendingId === item.consignor_id}
                          onClick={() => onSendSingle(item.consignor_id)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase flex items-center gap-1 disabled:opacity-40 transition-colors"
                        >
                          {sendingId === item.consignor_id ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                          Send
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default PaymentRemindersPanel;
