import React, { useState, useEffect } from 'react';
import { X, Calendar, IndianRupee, Landmark, FileText, Activity, ArrowRightLeft, Sparkles } from 'lucide-react';
import { getTodayLocalDate, toLocalDateString } from '../utils/helpers';

export default function BankForm({ isOpen, onClose, onSubmit, transaction = null, bankAccounts = [] }) {
  const [formData, setFormData] = useState({
    date: getTodayLocalDate(),
    bankAccountId: '',
    bankName: '',
    accountNumber: '',
    type: 'Deposit',
    amount: '',
    status: 'Completed',
    description: '',
    syncToCash: false
  });
  const [selectedAccountMode, setSelectedAccountMode] = useState('manual');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (transaction) {
      const formattedDate = toLocalDateString(transaction.date);
      const matched = (bankAccounts || []).find(
        acc => String(acc._id) === String(transaction.bankAccountId) ||
          (acc.bankName === transaction.bankName && acc.accountNumber === transaction.accountNumber)
      );
      setSelectedAccountMode(matched ? String(matched._id) : 'manual');
      setFormData({
        date: formattedDate,
        bankAccountId: matched?._id || transaction.bankAccountId || '',
        bankName: transaction.bankName || '',
        accountNumber: transaction.accountNumber || '',
        type: transaction.type || 'Deposit',
        amount: transaction.amount || '',
        status: transaction.status || 'Completed',
        description: transaction.description || '',
        syncToCash: transaction.syncToCash || (transaction.type === 'ATM Withdrawal')
      });
      setErrors({});
    } else {
      const defaultAcc = (bankAccounts || []).find(a => a.isDefault) || (bankAccounts || [])[0] || null;
      setSelectedAccountMode(defaultAcc ? String(defaultAcc._id) : 'manual');
      setFormData({
        date: getTodayLocalDate(),
        bankAccountId: defaultAcc?._id || '',
        bankName: defaultAcc?.bankName || '',
        accountNumber: defaultAcc?.accountNumber || '',
        type: 'Deposit',
        amount: '',
        status: 'Completed',
        description: '',
        syncToCash: false
      });
      setErrors({});
    }
  }, [transaction, isOpen, bankAccounts]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleTypeChange = (type) => {
    setFormData(prev => ({
      ...prev,
      type,
      // Auto-enable Cash Transfer sync when selecting ATM Withdrawal or Withdrawal
      syncToCash: type === 'ATM Withdrawal' ? true : (type === 'Deposit' ? false : prev.syncToCash)
    }));
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.bankName.trim()) newErrors.bankName = 'Bank name is required';
    if (!formData.accountNumber.trim()) newErrors.accountNumber = 'Account number is required';
    if (!formData.amount || Number(formData.amount) <= 0) newErrors.amount = 'Amount must be greater than 0';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;
    
    setIsSubmitting(true);
    try {
      await onSubmit({ ...formData, amount: Number(formData.amount) });
    } catch (err) {
      console.error('Error submitting bank flow:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdit = !!transaction;

  // Unified theme styling
  const styles = {
    backdrop: 'bg-slate-950/70',
    panel: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
    headerBg: 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 shrink-0',
    headerText: 'text-slate-900 dark:text-slate-50',
    closeBtnHover: 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300',
    input: 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:ring-violet-500/10 focus:border-violet-500/40',
    icon: 'text-slate-400 dark:text-slate-500',
    label: 'text-slate-700 dark:text-slate-300',
    toggleInactive: 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-200/50 dark:hover:bg-slate-900/50',
    cancelBtn: 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800',
    submitBtn: 'bg-violet-600 hover:bg-violet-500 shadow-violet-500/10 dark:shadow-violet-900/15 border-violet-500/20'
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-md animate-fade-in ${styles.backdrop}`}>
      <div className={`w-full max-w-lg max-h-[92dvh] sm:max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border ${styles.panel} animate-modal safe-bottom`}>
        {/* Header */}
        <div className={`flex items-center justify-between px-6 py-4 border-b ${styles.headerBg}`}>
          <h2 className={`text-lg font-bold tracking-tight ${styles.headerText}`}>
            {isEdit ? '✏️ Edit Bank Transaction' : '➕ Add Bank Money'}
          </h2>
          <button onClick={onClose} className={`transition-colors p-1.5 rounded-xl cursor-pointer ${styles.closeBtnHover}`}>
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto min-h-0 p-5 sm:p-6 space-y-5">
          {/* Type Toggle */}
          <div>
            <label className={`block text-xs font-bold mb-2 uppercase tracking-wider ${styles.label}`}>Transaction Type</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleTypeChange('Deposit')}
                className={`py-2.5 px-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 border cursor-pointer transition-all duration-200 ${
                  formData.type === 'Deposit'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 shadow-sm font-bold'
                    : styles.toggleInactive
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${formData.type === 'Deposit' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                Deposit
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('Withdrawal')}
                className={`py-2.5 px-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 border cursor-pointer transition-all duration-200 ${
                  formData.type === 'Withdrawal'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 shadow-sm font-bold'
                    : styles.toggleInactive
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${formData.type === 'Withdrawal' ? 'bg-rose-500' : 'bg-slate-400'}`} />
                Withdrawal
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('ATM Withdrawal')}
                className={`py-2.5 px-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 border cursor-pointer transition-all duration-200 ${
                  formData.type === 'ATM Withdrawal'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 shadow-sm font-bold ring-2 ring-amber-500/30'
                    : styles.toggleInactive
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${formData.type === 'ATM Withdrawal' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                ATM Cash
              </button>
            </div>
          </div>

          {/* Cash Transfer Auto-Sync Toggle Switch */}
          <div className={`p-4 rounded-2xl border transition-all ${
            formData.syncToCash 
              ? 'bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-emerald-500/10 border-blue-500/30 shadow-md' 
              : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
          }`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                  formData.syncToCash 
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' 
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}>
                  <ArrowRightLeft size={18} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Sync to Cash-in-Hand (Cash Ledger)</span>
                    {formData.type === 'ATM Withdrawal' && (
                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-black rounded-md uppercase flex items-center gap-1">
                        <Sparkles size={10} /> Auto-Sync
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-normal">
                    {isEdit
                      ? 'Linked Cash-in-Hand entries automatically update if status or amount changes.'
                      : 'Automatically adds a Cash Credit entry to your Cash Ledger when withdrawing from Bank (only when Status is Completed).'}
                  </p>
                </div>
              </div>

              {/* Toggle Switch */}
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, syncToCash: !prev.syncToCash }))}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  formData.syncToCash ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                    formData.syncToCash ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {bankAccounts && bankAccounts.length > 0 && (
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Saved Bank Account</label>
              <select
                value={selectedAccountMode}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAccountMode(val);
                  if (val === 'manual') {
                    setFormData(prev => ({ ...prev, bankAccountId: '' }));
                  } else {
                    const acc = bankAccounts.find(a => String(a._id) === val);
                    if (acc) {
                      setFormData(prev => ({
                        ...prev,
                        bankAccountId: acc._id,
                        bankName: acc.bankName,
                        accountNumber: acc.accountNumber
                      }));
                      setErrors(prev => ({ ...prev, bankName: '', accountNumber: '' }));
                    }
                  }
                }}
                className={`block w-full px-3 py-2.5 border rounded-xl text-sm focus:ring-2 cursor-pointer ${styles.input}`}
              >
                {bankAccounts.map(acc => (
                  <option key={acc._id} value={String(acc._id)} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {acc.bankName} ({acc.accountNumber}) — Bal: ₹{Number(acc.currentBalance || 0).toLocaleString('en-IN')}
                  </option>
                ))}
                <option value="manual" className="bg-white dark:bg-slate-900 text-violet-600 font-semibold">
                  + Enter Bank Name / Account Manually
                </option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Bank Name */}
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Bank Name</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <Landmark size={14} />
                </div>
                <input
                  type="text"
                  name="bankName"
                  value={formData.bankName}
                  onChange={handleChange}
                  placeholder="e.g. HDFC Bank, SBI"
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input} ${
                    errors.bankName ? 'border-red-500/40 focus:ring-red-500/10' : ''
                  }`}
                />
              </div>
              {errors.bankName && <p className="text-red-500 dark:text-red-400 text-xs mt-1.5 font-medium">{errors.bankName}</p>}
            </div>

            {/* Account Number */}
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Account Number</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <FileText size={14} />
                </div>
                <input
                  type="text"
                  name="accountNumber"
                  value={formData.accountNumber}
                  onChange={handleChange}
                  placeholder="e.g. 50100987654"
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input} ${
                    errors.accountNumber ? 'border-red-500/40 focus:ring-red-500/10' : ''
                  }`}
                />
              </div>
              {errors.accountNumber && <p className="text-red-500 dark:text-red-400 text-xs mt-1.5 font-medium">{errors.accountNumber}</p>}
            </div>
          </div>

          {bankAccounts && bankAccounts.length > 0 && (
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Saved Bank Account</label>
              <select
                value={selectedAccountMode}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAccountMode(val);
                  if (val === 'manual') {
                    setFormData(prev => ({ ...prev, bankAccountId: '' }));
                  } else {
                    const acc = bankAccounts.find(a => String(a._id) === val);
                    if (acc) {
                      setFormData(prev => ({
                        ...prev,
                        bankAccountId: acc._id,
                        bankName: acc.bankName,
                        accountNumber: acc.accountNumber
                      }));
                      setErrors(prev => ({ ...prev, bankName: '', accountNumber: '' }));
                    }
                  }
                }}
                className={`block w-full px-3 py-2.5 border rounded-xl text-sm focus:ring-2 cursor-pointer ${styles.input}`}
              >
                {bankAccounts.map(acc => (
                  <option key={acc._id} value={String(acc._id)} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {acc.bankName} ({acc.accountNumber}) — Bal: ₹{Number(acc.currentBalance || 0).toLocaleString('en-IN')}
                  </option>
                ))}
                <option value="manual" className="bg-white dark:bg-slate-900 text-violet-600 font-semibold">
                  + Enter Bank Name / Account Manually
                </option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Amount */}
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Amount (₹)</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <IndianRupee size={14} />
                </div>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  min="0.01"
                  value={formData.amount}
                  onChange={handleChange}
                  placeholder="0.00"
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input} ${
                    errors.amount ? 'border-red-500/40 focus:ring-red-500/10' : ''
                  }`}
                />
              </div>
              {errors.amount && <p className="text-red-500 dark:text-red-400 text-xs mt-1.5 font-medium">{errors.amount}</p>}
            </div>

            {/* Date */}
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Date</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <Calendar size={14} />
                </div>
                <input
                  type="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input}`}
                />
              </div>
            </div>
          </div>

          {/* Status & Description */}
          {bankAccounts && bankAccounts.length > 0 && (
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Saved Bank Account</label>
              <select
                value={selectedAccountMode}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAccountMode(val);
                  if (val === 'manual') {
                    setFormData(prev => ({ ...prev, bankAccountId: '' }));
                  } else {
                    const acc = bankAccounts.find(a => String(a._id) === val);
                    if (acc) {
                      setFormData(prev => ({
                        ...prev,
                        bankAccountId: acc._id,
                        bankName: acc.bankName,
                        accountNumber: acc.accountNumber
                      }));
                      setErrors(prev => ({ ...prev, bankName: '', accountNumber: '' }));
                    }
                  }
                }}
                className={`block w-full px-3 py-2.5 border rounded-xl text-sm focus:ring-2 cursor-pointer ${styles.input}`}
              >
                {bankAccounts.map(acc => (
                  <option key={acc._id} value={String(acc._id)} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {acc.bankName} ({acc.accountNumber}) — Bal: ₹{Number(acc.currentBalance || 0).toLocaleString('en-IN')}
                  </option>
                ))}
                <option value="manual" className="bg-white dark:bg-slate-900 text-violet-600 font-semibold">
                  + Enter Bank Name / Account Manually
                </option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Status</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <Activity size={14} />
                </div>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className={`block w-full pl-9 pr-10 py-2.5 border rounded-xl text-sm focus:ring-2 appearance-none cursor-pointer ${styles.input}`}
                >
                  <option value="Completed" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Completed</option>
                  <option value="Pending" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Pending</option>
                  <option value="Failed" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Failed</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400 dark:text-slate-500">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            </div>

            <div>
              <label className={`block text-xs font-bold mb-1.5 uppercase tracking-wider ${styles.label}`}>Description</label>
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <FileText size={14} />
                </div>
                <input
                  type="text"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="e.g. Salary transfer, vendor pay"
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input}`}
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className={`px-5 py-2.5 text-sm font-semibold rounded-xl border border-transparent cursor-pointer transition-all duration-200 ${styles.cancelBtn} ${
                isSubmitting ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-5 py-2.5 text-sm font-bold text-white active:scale-95 rounded-xl border transition-all duration-200 ${
                isSubmitting ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              } ${styles.submitBtn}`}
            >
              {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
