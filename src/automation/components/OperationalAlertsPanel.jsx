import React, { useState } from 'react';
import { Clock, CameraOff, Send, Filter, Copy, Check } from 'lucide-react';

function OperationalAlertsPanel({
  alertsData,
  delayHours,
  podHours,
  onDelayHoursChange,
  onPodHoursChange,
  onApplyThresholds,
  onSendAlerts,
  sending,
}) {
  const [subTab, setSubTab] = useState('delayed');
  const [copied, setCopied] = useState(false);

  if (!alertsData) return null;

  const { counts = {}, delayed_deliveries = [], missing_pods = [], message = '' } = alertsData;

  const handleCopyDigest = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(message).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Inward Delay &gt; (Hrs):</span>
            <input
              type="number"
              min="1"
              value={delayHours}
              onChange={(e) => onDelayHoursChange(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-xs font-bold border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Missing POD &gt; (Hrs):</span>
            <input
              type="number"
              min="1"
              value={podHours}
              onChange={(e) => onPodHoursChange(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-xs font-bold border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={onApplyThresholds}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5"
          >
            <Filter size={13} /> Refresh
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyDigest}
            className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5"
          >
            {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Digest'}
          </button>
          <button
            type="button"
            onClick={onSendAlerts}
            disabled={sending}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Send size={14} /> {sending ? 'Sending...' : 'Send Alerts Digest'}
          </button>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSubTab('delayed')}
          className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all ${
            subTab === 'delayed'
              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
          }`}
        >
          <Clock size={14} /> Delayed Deliveries ({counts.delayed_deliveries || 0})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pods')}
          className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all ${
            subTab === 'pods'
              ? 'bg-red-600 text-white border-red-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
          }`}
        >
          <CameraOff size={14} /> Missing PODs ({counts.missing_pods || 0})
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          {subTab === 'delayed' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
                <tr>
                  <th className="px-4 py-3">GC No</th>
                  <th className="px-4 py-3">Current Branch</th>
                  <th className="px-4 py-3">Origin</th>
                  <th className="px-4 py-3">Consignee</th>
                  <th className="px-4 py-3">Inward Time</th>
                  <th className="px-4 py-3 text-center">Waiting</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {delayed_deliveries.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-10 text-center text-gray-400 font-bold">
                      No GCs waiting beyond {delayHours} hours after inward.
                    </td>
                  </tr>
                ) : (
                  delayed_deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3 font-black text-blue-700">{d.gc_number}</td>
                      <td className="px-4 py-3 font-bold text-gray-800 uppercase">{d.branch_name}</td>
                      <td className="px-4 py-3 text-gray-500 uppercase">{d.origin_branch}</td>
                      <td className="px-4 py-3 font-bold text-gray-700 uppercase">
                        {d.consignee_name}
                        {d.consignee_phone ? <span className="block text-[10px] text-gray-400 font-mono">{d.consignee_phone}</span> : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-gray-500">{d.inward_at}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-black text-[10px]">
                          {d.hours_waiting}h
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-black text-gray-800">
                        ₹{Number(d.grand_total || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-black text-gray-500 uppercase">
                <tr>
                  <th className="px-4 py-3">GC No</th>
                  <th className="px-4 py-3">Delivered Branch</th>
                  <th className="px-4 py-3">Consignor</th>
                  <th className="px-4 py-3">Consignee</th>
                  <th className="px-4 py-3">Delivered At</th>
                  <th className="px-4 py-3 text-center">Missing Since</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {missing_pods.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-10 text-center text-gray-400 font-bold">
                      All delivered GCs beyond {podHours} hours have POD uploaded.
                    </td>
                  </tr>
                ) : (
                  missing_pods.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3 font-black text-blue-700">{p.gc_number}</td>
                      <td className="px-4 py-3 font-bold text-gray-800 uppercase">{p.branch_name}</td>
                      <td className="px-4 py-3 text-gray-600 uppercase">{p.consignor_name}</td>
                      <td className="px-4 py-3 font-bold text-gray-700 uppercase">{p.consignee_name}</td>
                      <td className="px-4 py-3 font-mono text-gray-500">{p.delivered_at}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-black text-[10px]">
                          {p.hours_missing}h
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-black text-gray-800">
                        ₹{Number(p.grand_total || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default OperationalAlertsPanel;
