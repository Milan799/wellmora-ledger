import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  FileSpreadsheet,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Scale,
  BarChart3,
  Download,
  FileText
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  exportTableToExcel,
  isInternalTransferCategory,
  isNativeMobileApp,
  saveExportedFile,
  formatDisplayDate
} from '../utils/helpers';

export function SixMonthTrendsCard({
  apiBaseUrl,
  transactions = [],
  bankTransactions = [],
  partnerTransactions = []
}) {
  const [mode, setMode] = useState('pnl'); // 'pnl' | 'cashflow'
  const [monthsCount, setMonthsCount] = useState(6);
  const [serverSeries, setServerSeries] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(null);

  const fetchTrends = async (months = monthsCount) => {
    if (!apiBaseUrl) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${apiBaseUrl}/reports/trends?months=${months}&_t=${Date.now()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.series)) {
          setServerSeries(data.series);
        }
      }
    } catch {
      // Offline fallback computed below
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrends(monthsCount);
  }, [monthsCount, transactions.length, bankTransactions.length, partnerTransactions.length]);

  // Client-side fallback series (used if offline or before server responds)
  const fallbackSeries = useMemo(() => {
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const buckets = [];
    const map = new Map();

    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const b = {
        key,
        label: `${monthNames[m]} ${String(y).slice(-2)}`,
        fullLabel: `${monthNames[m]} ${y}`,
        revenue: 0,
        totalExpenses: 0,
        netProfit: 0,
        bankInflow: 0,
        bankOutflow: 0,
        partnerNet: 0,
        netCashflow: 0
      };
      buckets.push(b);
      map.set(key, b);
    }

    const toKey = (val) => {
      if (!val) return '';
      const str = String(val).trim();
      const m = str.match(/^(\d{4}-\d{2})/);
      if (m) return m[1];
      const dt = new Date(val);
      if (isNaN(dt.getTime())) return '';
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    };

    transactions.forEach(tx => {
      const b = map.get(toKey(tx.date || tx.createdAt));
      if (!b || isInternalTransferCategory(tx.category)) return;
      const amt = Number(tx.amount || 0);
      if (tx.type === 'Credit') b.revenue += amt;
      else if (tx.type === 'Debit') b.totalExpenses += amt;
    });

    bankTransactions.forEach(bt => {
      if (bt.status !== 'Completed' || bt.isTransfer) return;
      const b = map.get(toKey(bt.date || bt.createdAt));
      if (!b) return;
      const amt = Number(bt.amount || 0);
      if (bt.type === 'Deposit') b.bankInflow += amt;
      else b.bankOutflow += amt;
    });

    partnerTransactions.forEach(pf => {
      const b = map.get(toKey(pf.date || pf.createdAt));
      if (!b) return;
      const amt = Number(pf.amount || 0);
      if (pf.type === 'Capital Contribution') b.partnerNet += amt;
      else b.partnerNet -= amt;
    });

    buckets.forEach(b => {
      b.netProfit = b.revenue - b.totalExpenses;
      b.netCashflow = b.netProfit + b.partnerNet;
    });

    return buckets;
  }, [monthsCount, transactions, bankTransactions, partnerTransactions]);

  const series = serverSeries || fallbackSeries;
  const activeIdx = selectedIdx !== null && series[selectedIdx] ? selectedIdx : series.length - 1;
  const activeItem = series[activeIdx] || {};

  const maxVal = useMemo(() => {
    let m = 1;
    series.forEach(item => {
      if (mode === 'pnl') {
        m = Math.max(m, Number(item.revenue || 0), Number(item.totalExpenses || 0), Math.abs(Number(item.netProfit || 0)));
      } else {
        m = Math.max(m, Number(item.bankInflow || 0), Number(item.bankOutflow || 0), Math.abs(Number(item.netCashflow || 0)));
      }
    });
    return m;
  }, [series, mode]);

  const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

  return (
    <div className="glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-slate-800/60">
        <div>
          <h3 className="text-xs font-black uppercase text-slate-900 dark:text-slate-100 tracking-wider flex items-center gap-2">
            <TrendingUp size={16} className="text-violet-600 dark:text-violet-400" />
            {monthsCount}-Month Cashflow & P&L Trend
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Tap any month bar to inspect Revenue, Expenses, Net Profit & Bank Cashflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('pnl')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                mode === 'pnl'
                  ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              P&L Trend
            </button>
            <button
              type="button"
              onClick={() => setMode('cashflow')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                mode === 'cashflow'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Cashflow & Bank
            </button>
          </div>

          <select
            value={monthsCount}
            onChange={(e) => {
              setMonthsCount(Number(e.target.value));
              setSelectedIdx(null);
            }}
            className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value={6}>Last 6 Months</option>
            <option value={12}>Last 12 Months</option>
          </select>

          <button
            type="button"
            onClick={() => fetchTrends(monthsCount)}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Refresh trend chart"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
        {mode === 'pnl' ? (
          <>
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Revenue (Inflow)
            </span>
            <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Total Expenses
            </span>
            <span className="flex items-center gap-1.5 text-violet-600 dark:text-violet-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" /> Net Profit / Loss
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Bank Deposits
            </span>
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Bank Withdrawals
            </span>
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Net Cashflow
            </span>
          </>
        )}
      </div>

      {/* Bars */}
      <div className="overflow-x-auto pb-1">
        <div className="grid gap-2 min-w-[460px]" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
          {series.map((item, idx) => {
            const v1 = mode === 'pnl' ? Number(item.revenue || 0) : Number(item.bankInflow || 0);
            const v2 = mode === 'pnl' ? Number(item.totalExpenses || 0) : Number(item.bankOutflow || 0);
            const v3 = mode === 'pnl' ? Number(item.netProfit || 0) : Number(item.netCashflow || 0);

            const h1 = Math.max(v1 > 0 ? 6 : 0, Math.round((v1 / maxVal) * 120));
            const h2 = Math.max(v2 > 0 ? 6 : 0, Math.round((v2 / maxVal) * 120));
            const h3 = Math.max(v3 !== 0 ? 6 : 0, Math.round((Math.abs(v3) / maxVal) * 120));
            const isSelected = idx === activeIdx;

            return (
              <button
                type="button"
                key={item.key}
                onClick={() => setSelectedIdx(idx)}
                className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col justify-end ${
                  isSelected
                    ? 'border-violet-500/40 bg-violet-500/10'
                    : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-slate-100/60 dark:hover:bg-slate-900/60'
                }`}
              >
                <div className="h-[128px] flex items-end justify-center gap-1.5 w-full px-1">
                  <div
                    className={`w-3 sm:w-4 rounded-t-md transition-all duration-500 ${mode === 'pnl' ? 'bg-emerald-500' : 'bg-sky-500'}`}
                    style={{ height: `${h1}px` }}
                    title={formatINR(v1)}
                  />
                  <div
                    className={`w-3 sm:w-4 rounded-t-md transition-all duration-500 ${mode === 'pnl' ? 'bg-rose-500' : 'bg-amber-500'}`}
                    style={{ height: `${h2}px` }}
                    title={formatINR(v2)}
                  />
                  <div
                    className={`w-3 sm:w-4 rounded-t-md transition-all duration-500 ${
                      v3 >= 0 ? (mode === 'pnl' ? 'bg-violet-500' : 'bg-emerald-500') : 'bg-rose-700'
                    }`}
                    style={{ height: `${h3}px` }}
                    title={formatINR(v3)}
                  />
                </div>
                <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 w-full">
                  {item.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Month Readout */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Selected Month</span>
          <span className="font-black text-slate-900 dark:text-slate-100">{activeItem.fullLabel || '—'}</span>
        </div>
        {mode === 'pnl' ? (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Revenue</span>
              <span className="font-black text-emerald-600 dark:text-emerald-400">{formatINR(activeItem.revenue)}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Expenses</span>
              <span className="font-black text-rose-600 dark:text-rose-400">{formatINR(activeItem.totalExpenses)}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Net Profit</span>
              <span className={`font-black ${(activeItem.netProfit || 0) >= 0 ? 'text-violet-600 dark:text-violet-400' : 'text-rose-600'}`}>
                {formatINR(activeItem.netProfit)}
              </span>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Bank Deposits</span>
              <span className="font-black text-sky-600 dark:text-sky-400">{formatINR(activeItem.bankInflow)}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Bank Withdrawals</span>
              <span className="font-black text-amber-600 dark:text-amber-400">{formatINR(activeItem.bankOutflow)}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Net Cashflow</span>
              <span className={`font-black ${(activeItem.netCashflow || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                {formatINR(activeItem.netCashflow)}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function FinancialStatementsPanel({ apiBaseUrl }) {
  const [preset, setPreset] = useState('month'); // 'month' | 'quarter' | 'year' | 'all' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [compareEnabled, setCompareEnabled] = useState(true);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const computeRangeDates = (p) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

    if (p === 'month') {
      const s = new Date(y, m, 1);
      const e = new Date(y, m + 1, 0);
      const cs = new Date(y, m - 1, 1);
      const ce = new Date(y, m, 0);
      return { s: fmt(s), e: fmt(e), cs: fmt(cs), ce: fmt(ce) };
    }
    if (p === 'quarter') {
      const qStartM = Math.floor(m / 3) * 3;
      const s = new Date(y, qStartM, 1);
      const e = new Date(y, qStartM + 3, 0);
      const cs = new Date(y, qStartM - 3, 1);
      const ce = new Date(y, qStartM, 0);
      return { s: fmt(s), e: fmt(e), cs: fmt(cs), ce: fmt(ce) };
    }
    if (p === 'year') {
      const s = new Date(y, 0, 1);
      const e = new Date(y, 11, 31);
      const cs = new Date(y - 1, 0, 1);
      const ce = new Date(y - 1, 11, 31);
      return { s: fmt(s), e: fmt(e), cs: fmt(cs), ce: fmt(ce) };
    }
    if (p === 'custom') {
      return { s: startDate, e: endDate, cs: '', ce: '' };
    }
    return { s: '', e: '', cs: '', ce: '' };
  };

  const fetchStatements = async () => {
    if (!apiBaseUrl) return;
    setLoading(true);
    setError('');
    try {
      const { s, e, cs, ce } = computeRangeDates(preset);
      const params = new URLSearchParams();
      if (s) params.set('startDate', s);
      if (e) params.set('endDate', e);
      if (compareEnabled && cs && ce) {
        params.set('compareStartDate', cs);
        params.set('compareEndDate', ce);
      }
      params.set('_t', String(Date.now()));

      const token = localStorage.getItem('authToken');
      const res = await fetch(`${apiBaseUrl}/reports/financial-statements?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Failed to load financial statements');
      const data = await res.json();
      setReport(data);
    } catch (err) {
      setError(err.message || 'Could not load P&L and Balance Sheet from server');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatements();
  }, [preset, startDate, endDate, compareEnabled]);

  const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(val || 0);

  const renderVarianceBadge = (v) => {
    if (!v) return null;
    const up = v.pct >= 0;
    return (
      <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
        up ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
      }`}>
        {up ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
        {v.pct > 0 ? `+${v.pct}%` : `${v.pct}%`}
      </span>
    );
  };

  const handleExportStatements = () => {
    if (!report?.primary) return;
    const { pnl, balanceSheet, cashFlow } = report.primary;
    const headers = ['Section', 'Line Item', 'Amount (INR)'];
    const rows = [
      ['P&L', 'Operating Revenue', pnl.revenue],
      ['P&L', 'Purchases / COGS', pnl.purchases],
      ['P&L', 'Gross Profit', pnl.grossProfit],
      ['P&L', 'Operating Expenses', pnl.operatingExpenses],
      ['P&L', 'Total Expenses', pnl.totalExpenses],
      ['P&L', 'Net Income / Profit', pnl.netIncome],
      ['Balance Sheet', 'In-Hand Cash', balanceSheet.assets.inHandCash],
      ['Balance Sheet', 'Bank Accounts Balance', balanceSheet.assets.bankBalance],
      ['Balance Sheet', 'Total Liquid Assets', balanceSheet.assets.totalAssets],
      ['Balance Sheet', 'Wholesale Accounts Payable (Liabilities)', balanceSheet.liabilities.accountsPayable],
      ['Balance Sheet', 'Net Worth', balanceSheet.netWorth],
      ['Balance Sheet', 'Net Partner Equity', balanceSheet.equity.netPartnerEquity],
      ['Balance Sheet', 'Retained Earnings', balanceSheet.equity.retainedEarnings],
      ['Cash Flow', 'Operating Cash Flow', cashFlow.operatingCashFlow],
      ['Cash Flow', 'Financing Cash Flow (Partner Net)', cashFlow.financingCashFlow],
      ['Cash Flow', 'Net Cash Flow', cashFlow.netCashFlow]
    ];
    exportTableToExcel({
      headers,
      rows,
      filename: `wellmora_pnl_balance_sheet_${preset}.xls`,
      sheetName: 'P&L and Balance Sheet',
      title: 'Wellmora Enterprise - Profit & Loss and Balance Sheet'
    });
  };

  const handleExportStatementsPdf = async () => {
    if (!report?.primary) return;
    const { pnl, balanceSheet, cashFlow } = report.primary;
    const fmtPdf = (val) => {
      const n = Number(val || 0);
      const absStr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(n));
      return `${n < 0 ? '-' : ''}Rs. ${absStr}`;
    };

    const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const marginL = 14;
    const contentW = pageW - 28;

    doc.setFillColor(67, 56, 202);
    doc.rect(0, 0, pageW, 26, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text('WELLMORA ENTERPRISE', marginL, 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(224, 231, 255);
    doc.text(`Profit & Loss, Balance Sheet & Cash Flow (${preset.toUpperCase()})`, marginL, 18.5);
    doc.text(`Generated: ${formatDisplayDate(new Date())}`, pageW - marginL, 18.5, { align: 'right' });

    const drawSection = (title, rows, startY) => {
      let y = startY;
      doc.setFillColor(30, 41, 59);
      doc.rect(marginL, y, contentW, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(title, marginL + 3, y + 5.5);
      doc.text('AMOUNT (INR)', pageW - marginL - 3, y + 5.5, { align: 'right' });
      y += 8;

      rows.forEach(([label, val, highlight], idx) => {
        if (highlight) {
          doc.setFillColor(245, 243, 255);
          doc.rect(marginL, y, contentW, 8.5, 'F');
        } else if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginL, y, contentW, 8.5, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.line(marginL, y + 8.5, marginL + contentW, y + 8.5);
        doc.setFont('helvetica', highlight ? 'bold' : 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        doc.text(label, marginL + 3, y + 5.7);
        doc.text(fmtPdf(val), pageW - marginL - 3, y + 5.7, { align: 'right' });
        y += 8.5;
      });
      return y + 7;
    };

    let y = 34;
    y = drawSection('PROFIT & LOSS STATEMENT', [
      ['Operating Revenue (Sales / Credits)', pnl.revenue, false],
      ['Purchases / COGS', -pnl.purchases, false],
      ['Gross Profit', pnl.grossProfit, true],
      ['Operating Expenses', -pnl.operatingExpenses, false],
      ['Total Expenses', pnl.totalExpenses, false],
      ['Net Income / Profit', pnl.netIncome, true]
    ], y);

    y = drawSection('BALANCE SHEET SNAPSHOT', [
      ['In-Hand Cash', balanceSheet.assets.inHandCash, false],
      ['Bank Accounts Balance', balanceSheet.assets.bankBalance, false],
      ['Total Liquid Assets', balanceSheet.assets.totalAssets, true],
      ['Wholesale Accounts Payable (Liabilities)', balanceSheet.liabilities.accountsPayable, false],
      ['Net Worth (Assets - Liabilities)', balanceSheet.netWorth, true],
      ['Net Partner Equity', balanceSheet.equity.netPartnerEquity, false],
      ['Cumulative Retained Earnings', balanceSheet.equity.retainedEarnings, false]
    ], y);

    drawSection('CASH FLOW SUMMARY', [
      ['Operating Cash Flow', cashFlow.operatingCashFlow, false],
      ['Financing Cash Flow (Partner Net)', cashFlow.financingCashFlow, false],
      ['Net Cash Flow', cashFlow.netCashFlow, true]
    ], y);

    const pdfFilename = `Wellmora_PnL_BalanceSheet_${preset}.pdf`;
    if (isNativeMobileApp()) {
      await saveExportedFile({
        filename: pdfFilename,
        mimeType: 'application/pdf',
        base64Data: doc.output('datauristring')
      });
    } else {
      doc.save(pdfFilename);
    }
  };

  const primary = report?.primary;
  const variance = report?.variance;

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'month', label: 'This Month' },
            { id: 'quarter', label: 'This Quarter' },
            { id: 'year', label: 'This Year' },
            { id: 'all', label: 'All Time' },
            { id: 'custom', label: 'Custom' }
          ].map(p => (
            <button
              type="button"
              key={p.id}
              onClick={() => setPreset(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                preset === p.id
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {preset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800" />
              <span>to</span>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800" />
            </div>
          )}

          {preset !== 'all' && preset !== 'custom' && (
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={compareEnabled}
                onChange={(e) => setCompareEnabled(e.target.checked)}
                className="rounded"
              />
              Compare Previous Period
            </label>
          )}

          <button
            type="button"
            onClick={fetchStatements}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Refresh statements"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          {primary && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportStatements}
                className="px-3 py-2 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 text-violet-600 dark:text-violet-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> Excel
              </button>
              <button
                type="button"
                onClick={handleExportStatementsPdf}
                className="px-3 py-2 rounded-xl wm-gradient-btn text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText size={14} /> PDF
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold">
          {error}
        </div>
      )}

      {!primary ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-500">
          {loading ? 'Generating Profit & Loss and Balance Sheet...' : 'No statement data loaded yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* P&L Statement */}
          <div className="glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-slate-800/60">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileSpreadsheet size={16} className="text-emerald-500" />
                Profit & Loss (P&L) Statement
              </h3>
              <span className="text-[10px] font-bold text-slate-400 uppercase">{preset}</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Operating Revenue (Sales / Credits)</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.pnl?.revenue)}
                  <span className="font-black text-emerald-600 dark:text-emerald-400">{formatINR(primary.pnl.revenue)}</span>
                </div>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Purchases / COGS</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">-{formatINR(primary.pnl.purchases)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-2.5 rounded-lg">
                <span className="font-extrabold text-slate-800 dark:text-slate-100">Gross Profit</span>
                <span className="font-black text-slate-900 dark:text-white">{formatINR(primary.pnl.grossProfit)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Operating Expenses (Logistics, Marketing, Office...)</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">-{formatINR(primary.pnl.operatingExpenses)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="font-semibold text-slate-500">Total Expenses</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.pnl?.totalExpenses)}
                  <span className="font-bold text-slate-700 dark:text-slate-300">{formatINR(primary.pnl.totalExpenses)}</span>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                <span className="font-black text-slate-900 dark:text-white">Net Income / Profit</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.pnl?.netIncome)}
                  <span className={`text-sm font-black ${primary.pnl.netIncome >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                    {formatINR(primary.pnl.netIncome)}
                  </span>
                </div>
              </div>
              <div className="pt-1 text-[11px] text-slate-500 flex items-center justify-between">
                <span>Wholesale Billed in Period: <strong>{formatINR(primary.pnl.wholesaleBilled)}</strong></span>
                <span>Wholesale Paid: <strong>{formatINR(primary.pnl.wholesalePaid)}</strong></span>
              </div>
            </div>
          </div>

          {/* Balance Sheet + Cash Flow */}
          <div className="glass-panel rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-slate-800/60">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Scale size={16} className="text-sky-500" />
                Balance Sheet & Cash Flow Snapshot
              </h3>
              <span className="text-[10px] font-bold text-slate-400 uppercase">As of End Date</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300">In-Hand Cash</span>
                <span className="font-bold">{formatINR(primary.balanceSheet.assets.inHandCash)}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300">Bank Accounts Balance</span>
                <span className="font-bold">{formatINR(primary.balanceSheet.assets.bankBalance)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <span className="font-extrabold text-emerald-700 dark:text-emerald-300">Total Liquid Assets</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.balanceSheet?.totalAssets)}
                  <span className="font-black text-emerald-700 dark:text-emerald-300">{formatINR(primary.balanceSheet.assets.totalAssets)}</span>
                </div>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="text-slate-600 dark:text-slate-300">Wholesale Accounts Payable (Liabilities)</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.balanceSheet?.totalLiabilities)}
                  <span className="font-black text-rose-600 dark:text-rose-400">{formatINR(primary.balanceSheet.liabilities.accountsPayable)}</span>
                </div>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20">
                <span className="font-black text-slate-900 dark:text-white">Net Worth (Assets - Liabilities)</span>
                <span className="text-sm font-black text-sky-600 dark:text-sky-400">{formatINR(primary.balanceSheet.netWorth)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Partner Net Equity</span>
                  <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">{formatINR(primary.balanceSheet.equity.netPartnerEquity)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Retained Earnings</span>
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{formatINR(primary.balanceSheet.equity.retainedEarnings)}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 flex items-center gap-1"><BarChart3 size={12} /> Period Net Cash Flow:</span>
                <div className="flex items-center gap-2">
                  {renderVarianceBadge(variance?.cashFlow?.netCashFlow)}
                  <strong className={primary.cashFlow.netCashFlow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}>
                    {formatINR(primary.cashFlow.netCashFlow)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
