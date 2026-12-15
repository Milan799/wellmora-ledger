import React, { useState, useEffect } from 'react';
import { X, Landmark, CreditCard, IndianRupee, User, FileText } from 'lucide-react';

export default function BankAccountModal({ isOpen, onClose, onSubmit, account = null }) {
  const [formData, setFormData] = useState({
    bankName: '',
    accountNumber: '',
    accountHolder: 'Wellmora Enterprise',
    accountType: 'Current',
    openingBalance: '0',
    isDefault: false,
    notes: ''
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (account) {
      setFormData({
        bankName: account.bankName || '',
        accountNumber: account.accountNumber || '',
        accountHolder: account.accountHolder || 'Wellmora Enterprise',
        accountType: account.accountType || 'Current',
        openingBalance: account.openingBalance !== undefined ? String(account.openingBalance) : '0',
        isDefault: Boolean(account.isDefault),
        notes: account.notes || ''
      });
    } else {
      setFormData({
        bankName: '',
        accountNumber: '',
        accountHolder: 'Wellmora Enterprise',
        accountType: 'Current',
        openingBalance: '0',
        isDefault: false,
        notes: ''
      });
    }
    setError('');
  }, [account, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.bankName.trim() || !formData.accountNumber.trim()) {
      setError('Bank Name and Account Number are required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        ...formData,
        bankName: formData.bankName.trim(),
        accountNumber: formData.accountNumber.trim(),
        openingBalance: Number(formData.openingBalance || 0)
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save bank account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-modal safe-bottom">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 shrink-0">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Landmark size={18} className="text-violet-600 dark:text-violet-400" />
            {account ? 'Edit Saved Bank Account' : 'Add Saved Bank Account'}
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Bank Name *</label>
              <div className="relative">
                <Landmark size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData(p => ({ ...p, bankName: e.target.value }))}
                  placeholder="e.g. HDFC Bank"
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Account Number *</label>
              <div className="relative">
                <CreditCard size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={formData.accountNumber}
                  onChange={(e) => setFormData(p => ({ ...p, accountNumber: e.target.value }))}
                  placeholder="e.g. 50100987654"
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Account Type</label>
              <select
                value={formData.accountType}
                onChange={(e) => setFormData(p => ({ ...p, accountType: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Current">Current</option>
                <option value="Savings">Savings</option>
                <option value="Overdraft">Overdraft</option>
                <option value="UPI Wallet">UPI Wallet</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Opening Balance (₹)</label>
              <div className="relative">
                <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  step="0.01"
                  value={formData.openingBalance}
                  onChange={(e) => setFormData(p => ({ ...p, openingBalance: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Account Holder</label>
            <div className="relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={formData.accountHolder}
                onChange={(e) => setFormData(p => ({ ...p, accountHolder: e.target.value }))}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Notes (Optional)</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={formData.notes}
                onChange={(e) => setFormData(p => ({ ...p, notes: e.target.value }))}
                placeholder="e.g. Primary UPI & Payout account"
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isDefault}
              onChange={(e) => setFormData(p => ({ ...p, isDefault: e.target.checked }))}
              className="rounded"
            />
            Set as Default Bank Account for UPI / Wholesale payments
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-5 py-2 wm-gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50">
              {submitting ? 'Saving...' : account ? 'Save Changes' : 'Add Bank Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
