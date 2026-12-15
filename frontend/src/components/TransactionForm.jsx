import React, { useState, useEffect } from 'react';
import { X, Calendar, IndianRupee, FileText, Layers } from 'lucide-react';
import { getTodayLocalDate, toLocalDateString } from '../utils/helpers';

export default function TransactionForm({ isOpen, onClose, onSubmit, transaction = null, categories: masterCategories = [] }) {
  const [formData, setFormData] = useState({
    date: getTodayLocalDate(),
    description: '',
    category: 'Sales',
    type: 'Credit',
    amount: '',
    isHandCash: false
  });
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (transaction) {
      const formattedDate = toLocalDateString(transaction.date);
      setFormData({
        date: formattedDate,
        description: transaction.description || '',
        category: transaction.category || 'Sales',
        type: transaction.type || 'Credit',
        amount: transaction.amount || '',
        isHandCash: transaction.isHandCash || false
      });
      setErrors({});
      setIsCustomCategory(false);
      setCustomCategoryName('');
    } else {
      setFormData({
        date: getTodayLocalDate(),
        description: '',
        category: 'Sales',
        type: 'Credit',
        amount: '',
        isHandCash: false
      });
      setErrors({});
      setIsCustomCategory(false);
      setCustomCategoryName('');
    }
  }, [transaction, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleTypeChange = (type) => {
    setFormData(prev => ({
      ...prev,
      type
    }));
  };

  const handleToggleHandCash = () => {
    setFormData(prev => ({
      ...prev,
      isHandCash: !prev.isHandCash
    }));
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.description.trim()) {
      newErrors.description = 'Description is required';
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;
    
    setIsSubmitting(true);
    try {
      await onSubmit({
        ...formData,
        amount: Number(formData.amount)
      });
    } catch (err) {
      console.error('Error submitting form:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const defaultCategories = ['Sales', 'Purchase', 'Logistics', 'Marketing', 'Office Expense', 'ATM Cash Withdrawal', 'Others'];
  const baseCategories = Array.from(new Set([
    ...((masterCategories && masterCategories.length > 0) ? masterCategories : defaultCategories)
  ])).filter(Boolean);
  const categories = formData.category && !baseCategories.includes(formData.category)
    ? [...baseCategories, formData.category]
    : baseCategories;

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
            {isEdit ? '✏️ Edit Transaction' : '➕ Add Money'}
          </h2>
          <button 
            onClick={onClose}
            className={`transition-colors p-1.5 rounded-xl cursor-pointer ${styles.closeBtnHover}`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto min-h-0 p-5 sm:p-6 space-y-5">
          {/* Type Toggle */}
          <div>
            <label className={`block text-xs font-bold mb-2 uppercase tracking-wider ${styles.label}`}>Transaction Type</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleTypeChange('Credit')}
                className={`py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 border cursor-pointer transition-all duration-200 ${
                  formData.type === 'Credit'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 shadow-sm'
                    : styles.toggleInactive
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${formData.type === 'Credit' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                Credit (Cash In)
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('Debit')}
                className={`py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 border cursor-pointer transition-all duration-200 ${
                  formData.type === 'Debit'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 shadow-sm'
                    : styles.toggleInactive
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${formData.type === 'Debit' ? 'bg-rose-500' : 'bg-slate-400'}`} />
                Debit (Cash Out)
              </button>
            </div>
          </div>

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
                    errors.amount 
                      ? 'border-red-500/40 focus:ring-red-500/10 focus:border-red-500/30' 
                      : ''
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

            {/* Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={`block text-xs font-bold uppercase tracking-wider ${styles.label}`}>
                  Description / Note
                </label>
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                  {formData.description.length} / 1000 Max
                </span>
              </div>
              <div className="relative">
                <div className={`absolute top-3 left-3.5 pointer-events-none ${styles.icon}`}>
                  <FileText size={14} />
                </div>
                <textarea
                  name="description"
                  rows={4}
                  maxLength={1000}
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Enter detailed expense notes, vendor details, reference numbers, or remarks..."
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm leading-relaxed focus:ring-2 resize-y min-h-[100px] ${styles.input} ${
                    errors.description 
                      ? 'border-red-500/40 focus:ring-red-500/10 focus:border-red-500/30' 
                      : ''
                  }`}
                />
              </div>
              {errors.description && <p className="text-red-500 dark:text-red-400 text-xs mt-1.5 font-medium">{errors.description}</p>}
            </div>

          {/* Category */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`block text-xs font-bold uppercase tracking-wider ${styles.label}`}>Category</label>
              <button
                type="button"
                onClick={() => {
                  const next = !isCustomCategory;
                  setIsCustomCategory(next);
                  if (!next && !formData.category) {
                    setFormData(prev => ({ ...prev, category: baseCategories[0] || 'Others' }));
                  }
                }}
                className="text-xs text-violet-600 dark:text-violet-400 hover:underline font-semibold cursor-pointer"
              >
                {isCustomCategory ? 'Choose from list' : '+ Custom category'}
              </button>
            </div>
            {!isCustomCategory ? (
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <Layers size={14} />
                </div>
                <select
                  name="category"
                  value={formData.category}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomCategory(true);
                      setCustomCategoryName('');
                      setFormData(prev => ({ ...prev, category: '' }));
                    } else {
                      handleChange(e);
                    }
                  }}
                  className={`block w-full pl-9 pr-10 py-2.5 border rounded-xl text-sm focus:ring-2 appearance-none cursor-pointer ${styles.input}`}
                >
                  {categories.map(cat => (
                    <option key={cat} value={cat} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                      {cat}
                    </option>
                  ))}
                  <option value="__CUSTOM__" className="bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 font-semibold">
                    + Add Custom Category...
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400 dark:text-slate-500">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            ) : (
              <div className="relative">
                <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${styles.icon}`}>
                  <Layers size={14} />
                </div>
                <input
                  type="text"
                  value={customCategoryName}
                  onChange={(e) => {
                    setCustomCategoryName(e.target.value);
                    setFormData(prev => ({ ...prev, category: e.target.value }));
                  }}
                  placeholder="Type custom category (e.g. Staff Salary, Rent)"
                  className={`block w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 ${styles.input}`}
                  autoFocus
                />
              </div>
            )}
          </div>

          {/* In Hand Cash Toggle */}
          <div className="flex items-center justify-between p-3.5 border rounded-xl bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">💵 Save as In Hand Cash</span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">Record this transaction in physical cash-in-hand</span>
            </div>
            <button
              type="button"
              onClick={handleToggleHandCash}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                formData.isHandCash ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  formData.isHandCash ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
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
