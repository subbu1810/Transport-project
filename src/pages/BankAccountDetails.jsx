import React, { useState, useEffect } from 'react';
import {
  Landmark, Plus, Edit2, Trash2, CheckCircle2, AlertCircle,
  Loader2, Search, Star, X, RefreshCw
} from 'lucide-react';
import { API_BASE_URL } from '../config/api';

const EMPTY_FORM = {
  bank_name: '',
  account_number: '',
  holder_name: '',
  ifsc_code: '',
  note: '',
  is_default: false,
  is_active: true,
};

function BankAccountDetails() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [popup, setPopup] = useState({ type: '', text: '' });

  const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    if (popup.text && popup.type === 'success') {
      const timer = setTimeout(() => setPopup({ type: '', text: '' }), 2500);
      return () => clearTimeout(timer);
    }
  }, [popup]);

  const fetchAccounts = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/bank-accounts`, {
        headers: getHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setAccounts(data.data || []);
      } else {
        setPopup({ type: 'error', text: data.message || 'Failed to load bank accounts' });
      }
    } catch (err) {
      console.error('Error fetching bank accounts:', err);
      setPopup({ type: 'error', text: 'Unable to reach server while fetching bank accounts.' });
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingAccount(null);
    setFormData({
      ...EMPTY_FORM,
      is_default: accounts.length === 0,
    });
    setShowFormModal(true);
  };

  const openEditModal = (account) => {
    setEditingAccount(account);
    setFormData({
      bank_name: account.bank_name || '',
      account_number: account.account_number || '',
      holder_name: account.holder_name || '',
      ifsc_code: account.ifsc_code || '',
      note: account.note || '',
      is_default: Boolean(account.is_default),
      is_active: account.is_active !== false,
    });
    setShowFormModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.bank_name.trim() || !formData.account_number.trim() || !formData.holder_name.trim() || !formData.ifsc_code.trim()) {
      setPopup({ type: 'error', text: 'Bank Name, Account Number, Holder Name, and IFSC Code are required.' });
      return;
    }

    setSaving(true);
    try {
      const url = editingAccount
        ? `${API_BASE_URL}/bank-accounts/${editingAccount.id}`
        : `${API_BASE_URL}/bank-accounts`;
      const method = editingAccount ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify({
          bank_name: formData.bank_name.trim(),
          account_number: formData.account_number.trim(),
          holder_name: formData.holder_name.trim(),
          ifsc_code: formData.ifsc_code.trim().toUpperCase(),
          note: formData.note.trim(),
          is_default: formData.is_default,
          is_active: formData.is_active,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setShowFormModal(false);
        setPopup({
          type: 'success',
          text: editingAccount ? 'Bank account updated successfully!' : 'Bank account added successfully!',
        });
        fetchAccounts();
      } else {
        setPopup({ type: 'error', text: data.message || 'Failed to save bank account.' });
      }
    } catch (err) {
      console.error('Error saving bank account:', err);
      setPopup({ type: 'error', text: 'Network error while saving bank account.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (account) => {
    try {
      const response = await fetch(`${API_BASE_URL}/bank-accounts/${account.id}/set-default`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setPopup({ type: 'success', text: `"${account.bank_name}" set as default bank account.` });
        fetchAccounts();
      } else {
        setPopup({ type: 'error', text: data.message || 'Failed to update default account.' });
      }
    } catch (err) {
      setPopup({ type: 'error', text: 'Network error updating default account.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const response = await fetch(`${API_BASE_URL}/bank-accounts/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setDeleteTarget(null);
        setPopup({ type: 'success', text: 'Bank account deleted successfully.' });
        fetchAccounts();
      } else {
        setDeleteTarget(null);
        setPopup({ type: 'error', text: data.message || 'Failed to delete bank account.' });
      }
    } catch (err) {
      setDeleteTarget(null);
      setPopup({ type: 'error', text: 'Network error deleting bank account.' });
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      (acc.bank_name || '').toLowerCase().includes(q) ||
      (acc.account_number || '').toLowerCase().includes(q) ||
      (acc.holder_name || '').toLowerCase().includes(q) ||
      (acc.ifsc_code || '').toLowerCase().includes(q) ||
      (acc.note || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 space-y-4 bg-gray-50/50 min-h-screen">
      {/* Header Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-sm">
            <Landmark size={20} />
          </div>
          <div>
            <h1 className="text-sm font-black text-gray-800 uppercase tracking-tight">
              Bank Account Details
            </h1>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">
              Security Settings • Company Bank Accounts & IFSC Registry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
            <input
              type="text"
              placeholder="Search bank, A/C, IFSC..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-500 bg-gray-50 font-semibold w-52"
            />
          </div>
          <button
            onClick={fetchAccounts}
            title="Refresh"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors"
          >
            <RefreshCw size={14} />
          </button>
          <button
            onClick={openAddModal}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Plus size={14} /> Add Bank Account
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Bank Name</th>
                <th className="px-4 py-3">Holder Name</th>
                <th className="px-4 py-3">Account Number</th>
                <th className="px-4 py-3">IFSC Code</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-gray-400">
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 size={24} className="animate-spin text-emerald-600" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Loading Bank Accounts...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-gray-400 font-bold">
                    No bank accounts found. Click &ldquo;Add Bank Account&rdquo; to store bank details.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc, idx) => (
                  <tr key={acc.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3 font-bold text-gray-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-black text-gray-800 uppercase">
                      <div className="flex items-center gap-2">
                        <span>{acc.bank_name}</span>
                        {acc.is_default && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                            <Star size={10} className="fill-amber-500 text-amber-600" /> DEFAULT
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-700 uppercase">{acc.holder_name}</td>
                    <td className="px-4 py-3 font-mono font-bold text-gray-800">{acc.account_number}</td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700 uppercase">{acc.ifsc_code}</td>
                    <td className="px-4 py-3 text-gray-500 max-w-xs truncate" title={acc.note || ''}>
                      {acc.note || '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                          acc.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {acc.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {!acc.is_default && (
                          <button
                            onClick={() => handleSetDefault(acc)}
                            title="Set as Default"
                            className="px-2 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded text-[10px] font-black uppercase transition-colors border border-amber-200"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          onClick={() => openEditModal(acc)}
                          title="Edit"
                          className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(acc)}
                          title="Delete"
                          className="p-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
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

      {/* Add / Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
                  <Landmark size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-black text-gray-800 uppercase tracking-tight">
                    {editingAccount ? 'Edit Bank Account' : 'Add Bank Account'}
                  </h2>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                    Enter verified bank details
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                    Bank Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. State Bank of India"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-bold border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                    Holder Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Account holder name"
                    value={formData.holder_name}
                    onChange={(e) => setFormData({ ...formData, holder_name: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-bold border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                    Account Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter account number"
                    value={formData.account_number}
                    onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                    IFSC Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SBIN0001234"
                    value={formData.ifsc_code}
                    onChange={(e) => setFormData({ ...formData, ifsc_code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold uppercase border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                  Note
                </label>
                <textarea
                  rows={3}
                  placeholder="Optional branch info, usage note, or remarks..."
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-semibold border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700">
                  <input
                    type="checkbox"
                    checked={formData.is_default}
                    onChange={(e) => setFormData({ ...formData, is_default: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  Set as Default Account
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  Active
                </label>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null}
                  {editingAccount ? 'Update Details' : 'Save Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <Trash2 size={22} />
            </div>
            <div>
              <h3 className="text-sm font-black text-gray-800 uppercase">Delete Bank Account?</h3>
              <p className="text-xs text-gray-500 font-semibold mt-1">
                Remove <span className="font-black text-gray-700">{deleteTarget.bank_name}</span> ({deleteTarget.account_number})? This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-black uppercase"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black uppercase"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Popup */}
      {popup.text && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className={`bg-white rounded-2xl shadow-2xl w-full max-w-xs overflow-hidden border-2 ${popup.type === 'error' ? 'border-red-100' : 'border-emerald-100'}`}>
            <div className={`p-6 text-center space-y-3 ${popup.type === 'error' ? 'bg-red-50/50' : 'bg-emerald-50/50'}`}>
              <div className="flex justify-center">
                <div className={`p-3 rounded-full ${popup.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                  {popup.type === 'error' ? <AlertCircle size={28} /> : <CheckCircle2 size={28} />}
                </div>
              </div>
              <p className="text-xs font-bold text-gray-700">{popup.text}</p>
            </div>
            <div className="p-3 bg-white">
              <button
                onClick={() => setPopup({ type: '', text: '' })}
                className={`w-full py-2 rounded-xl text-white text-xs font-black uppercase tracking-wider ${popup.type === 'error' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BankAccountDetails;
