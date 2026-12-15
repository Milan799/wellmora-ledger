import React, { useState, useEffect, useMemo } from 'react';
import { Calendar, Search, RefreshCw, Trash2, Edit2, ArrowUpRight, ArrowDownRight, CreditCard, Wallet, Landmark, ArrowRightLeft, Plus } from 'lucide-react';
import ExportDropdown from './ExportDropdown';
import Pagination from './Pagination';
import { matchesDateRange, toLocalDateString, exportTableToExcel } from '../utils/helpers';

export default function BankLedger({
  transactions,
  bankAccounts = [],
  onEdit,
  onDelete,
  loading,
  onRefresh,
  onAddClick,
  onAddAccountClick,
  onEditAccountClick,
  onDeleteAccountClick,
  onTransferClick
}) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const formatDate = (dateInput) => {
    if (!dateInput) return 'N/A';
    try {
      const str = String(dateInput).trim();
      if (str.includes('T')) {
        const [datePart] = str.split('T');
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
          const [y, m, d] = datePart.split('-').map(Number);
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          return `${d} ${months[m - 1]} ${y}`;
        }
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        const [y, m, d] = str.split('-').map(Number);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${d} ${months[m - 1]} ${y}`;
      }
      const dt = new Date(dateInput);
      if (isNaN(dt.getTime())) return 'N/A';
      return dt.toLocaleDateString('en-IN', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) {
      return 'N/A';
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case 'Pending':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      case 'Failed':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      default:
        return 'bg-amber-500/10 text-amber-600';
    }
  };

  const safeTransactions = transactions || [];

  const normalizeKey = (val) => String(val || '').replace(/\s+/g, ' ').trim().toLowerCase();

  // Compute live per-account balances directly from completed transactions so cards always stay synced
  const { savedAccountStats, unsavedAccountStats } = useMemo(() => {
    const accounts = Array.isArray(bankAccounts) ? bankAccounts : [];
    const accNumCounts = new Map();
    accounts.forEach(acc => {
      const aKey = normalizeKey(acc.accountNumber);
      if (aKey) accNumCounts.set(aKey, (accNumCounts.get(aKey) || 0) + 1);
    });

    const statsByAccId = new Map();
    accounts.forEach(acc => {
      statsByAccId.set(String(acc._id), { deposits: 0, withdrawals: 0, count: 0 });
    });

    const unsavedMap = new Map();

    safeTransactions.forEach(tx => {
      if (tx.status !== 'Completed') return;
      const amt = Number(tx.amount || 0);
      const isDeposit = tx.type === 'Deposit';

      let matchedAcc = null;
      if (tx.bankAccountId) {
        matchedAcc = accounts.find(a => String(a._id) === String(tx.bankAccountId)) || null;
      }
      if (!matchedAcc) {
        const bKey = normalizeKey(tx.bankName);
        const aKey = normalizeKey(tx.accountNumber);
        matchedAcc = accounts.find(
          a => normalizeKey(a.bankName) === bKey && normalizeKey(a.accountNumber) === aKey
        ) || null;

        if (!matchedAcc && aKey && accNumCounts.get(aKey) === 1) {
          matchedAcc = accounts.find(a => normalizeKey(a.accountNumber) === aKey) || null;
        }
      }

      if (matchedAcc) {
        const entry = statsByAccId.get(String(matchedAcc._id));
        if (entry) {
          if (isDeposit) entry.deposits += amt;
          else entry.withdrawals += amt;
          entry.count += 1;
        }
      } else {
        const uKey = `${normalizeKey(tx.bankName)}|${normalizeKey(tx.accountNumber)}`;
        if (!unsavedMap.has(uKey)) {
          unsavedMap.set(uKey, {
            bankName: String(tx.bankName || 'Unknown').replace(/\s+/g, ' ').trim(),
            accountNumber: String(tx.accountNumber || '').trim(),
            deposits: 0,
            withdrawals: 0,
            count: 0
          });
        }
        const uEntry = unsavedMap.get(uKey);
        if (isDeposit) uEntry.deposits += amt;
        else uEntry.withdrawals += amt;
        uEntry.count += 1;
      }
    });

    const saved = accounts.map(acc => {
      const s = statsByAccId.get(String(acc._id)) || { deposits: 0, withdrawals: 0, count: 0 };
      const opening = Number(acc.openingBalance || 0);
      return {
        ...acc,
        deposits: s.deposits,
        withdrawals: s.withdrawals,
        txCount: s.count,
        liveBalance: opening + s.deposits - s.withdrawals
      };
    });

    const unsaved = Array.from(unsavedMap.values()).map(u => ({
      ...u,
      net: u.deposits - u.withdrawals
    }));

    return { savedAccountStats: saved, unsavedAccountStats: unsaved };
  }, [bankAccounts, safeTransactions]);

  const filtered = safeTransactions.filter(t => {
    const matchesSearch = 
      (t.bankName || '').toLowerCase().includes(search.toLowerCase()) || 
      (t.description || '').toLowerCase().includes(search.toLowerCase()) ||
      (t.accountNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      (t.referenceNumber || '').toLowerCase().includes(search.toLowerCase());
    const matchesType = filterType === 'All' || t.type === filterType;
    const matchesStatus = filterStatus === 'All' || t.status === filterStatus;
    if (!matchesSearch || !matchesType || !matchesStatus) return false;

    // Date filtering (timezone-safe local YYYY-MM-DD)
    return matchesDateRange(t.date || t.createdAt, dateRange, startDate, endDate);
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterType, filterStatus, dateRange, startDate, endDate]);

  const effectiveItemsPerPage = itemsPerPage === 'all' ? filtered.length : Number(itemsPerPage);
  const paginatedFiltered = itemsPerPage === 'all'
    ? filtered
    : filtered.slice((currentPage - 1) * effectiveItemsPerPage, currentPage * effectiveItemsPerPage);

  // Calculates settled stats for selected date filter (Completed only, consistent with Financial Overview & reports)
  const totalDeposit = filtered
    .filter(t => t.type === 'Deposit' && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalWithdrawal = filtered
    .filter(t => (t.type === 'Withdrawal' || t.type === 'ATM Withdrawal') && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const hasActiveFilters = search || filterType !== 'All' || filterStatus !== 'All' || dateRange !== 'all' || startDate || endDate;

  const totalOpeningBalance = (!hasActiveFilters && Array.isArray(bankAccounts))
    ? bankAccounts.reduce((sum, acc) => sum + Number(acc.openingBalance || 0), 0)
    : 0;
  const netBalance = totalOpeningBalance + totalDeposit - totalWithdrawal;

  const handleClearFilters = () => {
    setSearch('');
    setFilterType('All');
    setFilterStatus('All');
    setDateRange('all');
    setStartDate('');
    setEndDate('');
  };

  // Exporter for Bank (XSS-safe & timezone-safe)
  const handleExport = (range, startDateParam, endDateParam) => {
    const toExport = transactions.filter(t =>
      matchesDateRange(t.date || t.createdAt, range, startDateParam, endDateParam)
    );

    if (toExport.length === 0) {
      alert('No bank records found in the specified range.');
      return;
    }

    const headers = ['Date', 'Bank Name', 'Account Number', 'Type', 'Amount (INR)', 'Status', 'Description'];
    const rows = toExport.map(t => [
      toLocalDateString(t.date || t.createdAt),
      t.bankName,
      t.accountNumber,
      t.type,
      t.amount,
      t.status,
      t.description || ''
    ]);

    exportTableToExcel({
      headers,
      rows,
      filename: `wellmora_bank_ledger_${range}.xls`,
      sheetName: 'Bank Report',
      title: 'Wellmora Enterprise - Bank Ledger Report'
    });
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 tracking-tight">Appliance Bank Ledger</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
          <button
            onClick={onRefresh}
            className="p-2 bg-slate-100/50 dark:bg-slate-900/50 hover:bg-slate-200/50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-all active:scale-95 cursor-pointer shrink-0"
            title="Refresh bank ledger"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          
          <div className="shrink-0">
            <ExportDropdown onExport={handleExport} />
          </div>

          {onTransferClick && (
            <button
              type="button"
              onClick={onTransferClick}
              className="px-3.5 py-2 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 rounded-xl text-sky-600 dark:text-sky-400 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
            >
              <ArrowRightLeft size={14} />
              Transfer
            </button>
          )}

          <button
            onClick={onAddClick}
            className="flex-1 sm:flex-initial px-4 py-2 wm-gradient-btn active:scale-95 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 whitespace-nowrap"
          >
            Add Transaction
          </button>
        </div>
      </div>

      {/* Saved Bank Accounts Master Strip */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark size={16} className="text-violet-600 dark:text-violet-400" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Saved Bank Accounts ({bankAccounts.length})
            </h3>
          </div>
          {onAddAccountClick && (
            <button
              type="button"
              onClick={onAddAccountClick}
              className="px-3 py-1.5 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 text-violet-600 dark:text-violet-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> Add Bank Account
            </button>
          )}
        </div>

        {savedAccountStats.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save your business bank accounts (e.g. HDFC, SBI) to track per-bank balances, set opening balances, and execute Bank-to-Bank transfers.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedAccountStats.map((acc) => {
              const bal = Number(acc.liveBalance || 0);
              return (
                <div
                  key={acc._id}
                  onClick={() => setSearch(prev => (prev === acc.accountNumber ? '' : acc.accountNumber))}
                  className={`p-3.5 rounded-xl border bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-2 cursor-pointer transition-all ${
                    search === acc.accountNumber
                      ? 'border-violet-500 ring-1 ring-violet-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                  title="Click to filter transactions for this account"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">{acc.bankName}</span>
                        {acc.isDefault && (
                          <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-violet-500/15 text-violet-600 dark:text-violet-400">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {acc.accountNumber} • {acc.accountType || 'Current'} ({acc.txCount} tx)
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {onEditAccountClick && (
                        <button
                          type="button"
                          onClick={() => onEditAccountClick(acc)}
                          className="p-1 text-slate-400 hover:text-violet-600 cursor-pointer"
                          title="Edit Bank Account"
                        >
                          <Edit2 size={12} />
                        </button>
                      )}
                      {onDeleteAccountClick && (
                        <button
                          type="button"
                          onClick={() => onDeleteAccountClick(acc)}
                          className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          title="Remove Bank Account"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 pt-1">
                    <span className="text-emerald-600 dark:text-emerald-400">+{formatCurrency(acc.deposits)}</span>
                    <span className="text-rose-500 dark:text-rose-400">-{formatCurrency(acc.withdrawals)}</span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200/70 dark:border-slate-800/70">
                    <span className="text-[10px] text-slate-400 font-semibold">
                      Opening: {formatCurrency(acc.openingBalance || 0)}
                    </span>
                    <span className={`text-sm font-black ${bal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {formatCurrency(bal)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {unsavedAccountStats.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
              Other Accounts in Transactions (Not Saved Above — included in Net Bank Balance)
            </span>
            <div className="flex flex-wrap gap-2">
              {unsavedAccountStats.map((u) => (
                <button
                  type="button"
                  key={`${u.bankName}|${u.accountNumber}`}
                  onClick={() => setSearch(prev => (prev === u.accountNumber ? '' : (u.accountNumber || u.bankName)))}
                  className="px-3 py-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 text-xs font-bold flex items-center gap-2 cursor-pointer hover:bg-amber-500/15"
                  title="Click to filter these transactions"
                >
                  <span className="text-slate-800 dark:text-slate-100">{u.bankName} ({u.accountNumber || 'N/A'})</span>
                  <span className={u.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                    {u.net >= 0 ? '+' : ''}{formatCurrency(u.net)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dashboard Top Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in">
        {/* Total Deposit */}
        <div className="glass-panel glass-panel-hover rounded-xl p-4.5 glow-green relative overflow-hidden transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full -mr-6 -mt-6 blur-2xl"></div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 dark:text-slate-400 font-bold text-[10px] tracking-wider uppercase">Total Deposits</span>
            <div className="p-2 bg-emerald-500/10 dark:bg-emerald-500/20 rounded-lg text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight size={16} />
            </div>
          </div>
          <h3 className="text-xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            {formatCurrency(totalDeposit)}
          </h3>
          <p className="text-slate-400 dark:text-slate-500 text-[10px] mt-1.5">
            Net cash settled in accounts
          </p>
        </div>

        {/* Total Withdrawal */}
        <div className="glass-panel glass-panel-hover rounded-xl p-4.5 glow-rose relative overflow-hidden transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full -mr-6 -mt-6 blur-2xl"></div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 dark:text-slate-400 font-bold text-[10px] tracking-wider uppercase">Total Withdrawals</span>
            <div className="p-2 bg-rose-500/10 dark:bg-rose-500/20 rounded-lg text-rose-600 dark:text-rose-400">
              <ArrowDownRight size={16} />
            </div>
          </div>
          <h3 className="text-xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {formatCurrency(totalWithdrawal)}
          </h3>
          <p className="text-slate-400 dark:text-slate-500 text-[10px] mt-1.5">
            Total payouts & cash drawdowns
          </p>
        </div>

        {/* Net Bank Balance */}
        <div className={`glass-panel glass-panel-hover rounded-xl p-4.5 relative overflow-hidden transition-all duration-300 ${
          netBalance >= 0 ? 'glow-green' : 'glow-rose'
        }`}>
          <div className={`absolute top-0 right-0 w-24 h-24 rounded-full -mr-6 -mt-6 blur-2xl ${
            netBalance >= 0 ? 'bg-emerald-500/5' : 'bg-rose-500/5'
          }`}></div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 dark:text-slate-400 font-bold text-[10px] tracking-wider uppercase">Net Bank Balance</span>
            <div className={`p-2 rounded-lg ${
              netBalance >= 0 
                ? 'bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' 
                : 'bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400'
            }`}>
              <Wallet size={14} />
            </div>
          </div>
          <h3 className={`text-xl font-black tracking-tight ${
            netBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
          }`}>
            {formatCurrency(netBalance)}
          </h3>
          <p className="text-slate-400 dark:text-slate-500 text-[10px] mt-1.5">
            {netBalance >= 0 ? 'Liquid bank positive surplus' : 'Negative liquid overdraft'}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-panel rounded-xl p-4 border border-slate-200 dark:border-slate-800/60 shadow-sm animate-fade-in">
        <div className="flex flex-col md:flex-row gap-3 items-end justify-between">
          <div className="w-full md:flex-1">
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">Search Bank / Description</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                <Search size={14} />
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by bank name or description..."
                className="block w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-xs focus:ring-2 focus:ring-violet-500/10 focus:border-violet-500/40"
              />
            </div>
          </div>

          <div className="w-full md:w-40">
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">Type</label>
            <div className="relative">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="block w-full pl-3 pr-8 py-1.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 text-xs focus:ring-2 focus:ring-violet-500/10 focus:border-violet-500/40 appearance-none cursor-pointer"
              >
                <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Types</option>
                <option value="Deposit" className="bg-white dark:bg-slate-900 text-emerald-600 font-semibold">Deposit</option>
                <option value="Withdrawal" className="bg-white dark:bg-slate-900 text-rose-600 font-semibold">Withdrawal</option>
                <option value="ATM Withdrawal" className="bg-white dark:bg-slate-900 text-amber-600 font-semibold">ATM Withdrawal</option>
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400 dark:text-slate-500">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>

          <div className="w-full md:w-40">
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">Status</label>
            <div className="relative">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="block w-full pl-3 pr-8 py-1.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 text-xs focus:ring-2 focus:ring-violet-500/10 focus:border-violet-500/40 appearance-none cursor-pointer"
              >
                <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Statuses</option>
                <option value="Completed" className="bg-white dark:bg-slate-900 text-emerald-600 font-semibold">Completed</option>
                <option value="Pending" className="bg-white dark:bg-slate-900 text-amber-600 font-semibold">Pending</option>
                <option value="Failed" className="bg-white dark:bg-slate-900 text-rose-600 font-semibold">Failed</option>
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-400 dark:text-slate-500">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              onClick={handleClearFilters}
              className="w-full md:w-auto px-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 active:scale-95 shrink-0"
            >
              <RefreshCw size={12} />
              Reset
            </button>
          )}
        </div>

        {/* Date Range Selector Row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-2.5 mt-3 border-t border-slate-200/60 dark:border-slate-800/60 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 sm:pb-0 w-full sm:w-auto">
            <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center gap-1 shrink-0">
              <Calendar size={13} />
              Date Period:
            </span>

            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'Past 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'quarter', label: 'This Quarter' },
              { id: 'year', label: 'This Year' },
              { id: 'custom', label: 'Custom Range' }
            ].map(range => (
              <button
                key={range.id}
                onClick={() => setDateRange(range.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                  dateRange === range.id
                    ? 'bg-slate-900 dark:bg-slate-100 text-slate-100 dark:text-slate-900 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                {range.label}
              </button>
            ))}
          </div>

          {dateRange === 'custom' && (
            <div className="flex items-center gap-2 bg-slate-100/60 dark:bg-slate-900/60 p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 w-full sm:w-auto justify-between sm:justify-start">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-semibold text-slate-800 dark:text-slate-200"
              />
              <span className="text-slate-400 font-bold text-xs">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-semibold text-slate-800 dark:text-slate-200"
              />
            </div>
          )}
        </div>
      </div>

      {/* Main Table view */}
      {loading ? (
        <div className="glass-panel rounded-xl p-12 text-center border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center">
          <div className="w-6 h-6 border-2 border-violet-500/20 border-t-violet-500 rounded-full animate-spin mb-3"></div>
          <span className="text-slate-500 dark:text-slate-400 text-xs font-semibold">Loading bank records...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel rounded-xl p-10 text-center border border-slate-200 dark:border-slate-800 animate-fade-in">
          <div className="mx-auto w-12 h-12 bg-slate-100/50 dark:bg-slate-900/50 rounded-xl flex items-center justify-center text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-800/50 mb-3">
            <CreditCard size={22} />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 mb-1">No bank records found</h3>
          <p className="text-slate-500 dark:text-slate-400 text-xs max-w-sm mx-auto">
            Try adjusting your filters or add a new transaction to populate the table.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800/60 shadow-lg animate-fade-in">
          {/* Mobile Card Feed (block md:hidden) */}
          <div className="block md:hidden divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {paginatedFiltered.map((t) => (
              <div key={`mobile_${t._id}`} className="p-4 space-y-2.5 hover:bg-slate-100/40 dark:hover:bg-slate-900/40 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="flex items-center gap-1 font-bold text-slate-900 dark:text-slate-100 text-xs">
                      <Calendar size={13} className="text-slate-400 shrink-0" />
                      {formatDate(t.date)}
                    </span>
                    <span className="px-2 py-0.5 bg-sky-500/10 text-sky-700 dark:text-sky-400 rounded-md text-[10px] font-bold border border-sky-500/20">
                      {t.bankName} (A/C: {t.accountNumber})
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onEdit(t)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 bg-slate-100 dark:bg-slate-900 rounded-lg"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      onClick={() => onDelete(t)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 bg-slate-100 dark:bg-slate-900 rounded-lg"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {t.description || '—'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${getStatusBadge(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    {t.type === 'Deposit' ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <ArrowUpRight size={10} />
                        Deposit
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        <ArrowDownRight size={10} />
                        Withdrawal
                      </span>
                    )}
                  </div>

                  <div className={`text-base font-black ${
                    t.type === 'Deposit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}>
                    {t.type === 'Deposit' ? '+' : '-'}{formatCurrency(t.amount)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Data Table (hidden md:block) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Bank / Account</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/40 text-xs text-slate-700 dark:text-slate-200">
                {paginatedFiltered.map((t, idx) => (
                  <tr 
                    key={t._id} 
                    className="hover:bg-slate-100/30 dark:hover:bg-slate-900/20 transition-colors group"
                    style={{ animationDelay: `${idx * 30}ms` }}
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-medium text-[11px]">
                        <Calendar size={13} className="text-slate-400 dark:text-slate-500" />
                        {formatDate(t.date)}
                      </div>
                    </td>
                    
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-slate-50 text-xs">{t.bankName}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">A/C: {t.accountNumber}</div>
                    </td>
                    
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {t.type === 'Deposit' ? (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          <ArrowUpRight size={10} />
                          Deposit
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                          <ArrowDownRight size={10} />
                          Withdrawal
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 max-w-xs truncate text-slate-800 dark:text-slate-200 font-medium">
                      {t.description || '—'}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${getStatusBadge(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                    
                    <td className={`px-4 py-3.5 text-right whitespace-nowrap font-bold text-xs ${
                      t.type === 'Deposit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}>
                      {t.type === 'Deposit' ? '+' : '-'}{formatCurrency(t.amount)}
                    </td>
                    
                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => onEdit(t)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg cursor-pointer transition-colors"
                          title="Edit entry"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => onDelete(t)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer transition-colors"
                          title="Delete entry"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <Pagination
            currentPage={currentPage}
            totalItems={filtered.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(limit) => {
              setItemsPerPage(limit);
              setCurrentPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}
