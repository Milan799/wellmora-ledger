import React, { useState, useEffect } from 'react';
import { X, Calculator, Check, AlertCircle, DollarSign, ArrowRight, Layers, Users, RefreshCw, PieChart, Sparkles } from 'lucide-react';
import { getTodayLocalDate, isInternalTransferCategory } from '../utils/helpers';

export default function DividendCalculatorModal({ 
  isOpen = true, 
  onClose, 
  transactions = [], 
  partnerTransactions = [],
  partners: masterPartners = [],
  onPostShareDistribution,
  isEmbedded = false 
}) {
  const defaultPartners = ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'];
  const seedPartners = (masterPartners && masterPartners.length > 0) ? masterPartners : defaultPartners;

  const [partnersList, setPartnersList] = useState(() => {
    const list = Array.from(new Set([
      ...seedPartners,
      ...partnerTransactions.map(t => t.partnerName).filter(Boolean)
    ]));
    return list.length > 0 ? list : defaultPartners;
  });

  const [newPartnerName, setNewPartnerName] = useState('');
  const [showAddPartner, setShowAddPartner] = useState(false);

  const partnerColorsMap = {
    'Milan Javiya': { bg: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400', border: 'border-indigo-500/20', lightBg: 'bg-indigo-50 dark:bg-indigo-950/40' },
    'Krushang Prajapati': { bg: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/20', lightBg: 'bg-emerald-50 dark:bg-emerald-950/40' },
    'Umang Prajapati': { bg: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/20', lightBg: 'bg-amber-50 dark:bg-amber-950/40' },
    'Moksh Shah': { bg: 'bg-purple-500', text: 'text-purple-600 dark:text-purple-400', border: 'border-purple-500/20', lightBg: 'bg-purple-50 dark:bg-purple-950/40' }
  };

  const dynamicPalette = [
    { bg: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400', border: 'border-rose-500/20', lightBg: 'bg-rose-50 dark:bg-rose-950/40' },
    { bg: 'bg-cyan-500', text: 'text-cyan-600 dark:text-cyan-400', border: 'border-cyan-500/20', lightBg: 'bg-cyan-50 dark:bg-cyan-950/40' },
    { bg: 'bg-lime-500', text: 'text-lime-600 dark:text-lime-400', border: 'border-lime-500/20', lightBg: 'bg-lime-50 dark:bg-lime-950/40' },
    { bg: 'bg-fuchsia-500', text: 'text-fuchsia-600 dark:text-fuchsia-400', border: 'border-fuchsia-500/20', lightBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/40' },
    { bg: 'bg-teal-500', text: 'text-teal-600 dark:text-teal-400', border: 'border-teal-500/20', lightBg: 'bg-teal-50 dark:bg-teal-950/40' }
  ];

  const getPartnerColor = (name) => {
    if (partnerColorsMap[name]) return partnerColorsMap[name];
    const hash = Math.abs(String(name).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0));
    return dynamicPalette[hash % dynamicPalette.length];
  };

  // Equity split state
  const [equityPcts, setEquityPcts] = useState({
    'Milan Javiya': 35,
    'Krushang Prajapati': 25,
    'Umang Prajapati': 20,
    'Moksh Shah': 20
  });

  const [netProfitInput, setNetProfitInput] = useState('0');
  const [periodName, setPeriodName] = useState('FY 2026-27 Q1');
  const [isPosting, setIsPosting] = useState(false);
  const [postedSuccess, setPostedSuccess] = useState(false);

  // Sync partners if masterPartners or partnerTransactions change
  useEffect(() => {
    const base = (masterPartners && masterPartners.length > 0) ? masterPartners : defaultPartners;
    const distinct = Array.from(new Set([
      ...base,
      ...partnerTransactions.map(t => t.partnerName).filter(Boolean)
    ]));
    if (distinct.length > 0) {
      setPartnersList(prev => Array.from(new Set([...prev, ...distinct])));
    }
  }, [partnerTransactions, masterPartners]);

  // Calculate default net profit from operating ledger (excluding internal bank<->cash transfers)
  useEffect(() => {
    if (transactions.length > 0) {
      const revenue = transactions
        .filter(t => t.type === 'Credit' && !isInternalTransferCategory(t.category))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const expenses = transactions
        .filter(t => t.type === 'Debit' && !isInternalTransferCategory(t.category))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const calculatedProfit = Math.max(0, Math.round((revenue - expenses) * 100) / 100);
      setNetProfitInput(calculatedProfit.toString());
    }
  }, [transactions]);

  if (!isEmbedded && !isOpen) return null;

  const totalPct = partnersList.reduce((sum, p) => sum + (parseFloat(equityPcts[p]) || 0), 0);
  const isValidPct = Math.abs(totalPct - 100) < 0.01;

  const profitVal = parseFloat(netProfitInput) || 0;

  const handlePctChange = (partner, val) => {
    setEquityPcts(prev => ({
      ...prev,
      [partner]: val
    }));
  };

  const handleAddPartner = (e) => {
    e.preventDefault();
    const trimmed = newPartnerName.trim();
    if (!trimmed) return;
    if (!partnersList.includes(trimmed)) {
      setPartnersList(prev => [...prev, trimmed]);
      setEquityPcts(prev => ({ ...prev, [trimmed]: 0 }));
    }
    setNewPartnerName('');
    setShowAddPartner(false);
  };

  const handleRemovePartner = (partnerToRemove) => {
    if (partnersList.length <= 1) return;
    setPartnersList(prev => prev.filter(p => p !== partnerToRemove));
    setEquityPcts(prev => {
      const copy = { ...prev };
      delete copy[partnerToRemove];
      return copy;
    });
  };

  const handleSplitEqually = () => {
    if (partnersList.length === 0) return;
    const count = partnersList.length;
    const basePct = Math.floor((100 / count) * 10) / 10;
    const remainder = Math.round((100 - (basePct * count)) * 10) / 10;
    const updated = {};
    partnersList.forEach((p, idx) => {
      updated[p] = idx === 0 ? Number((basePct + remainder).toFixed(1)) : basePct;
    });
    setEquityPcts(updated);
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  const handlePostAllToLedger = async () => {
    if (!isValidPct || profitVal <= 0) return;
    setIsPosting(true);
    try {
      for (const partner of partnersList) {
        const pct = parseFloat(equityPcts[partner]) || 0;
        const amount = Math.round(((profitVal * pct) / 100) * 100) / 100;
        if (amount > 0) {
          await onPostShareDistribution({
            partnerName: partner,
            type: 'Share Distribution',
            amount: amount,
            date: getTodayLocalDate(),
            description: `Dividend Distribution - ${periodName} (${pct}% equity share)`
          });
        }
      }
      setPostedSuccess(true);
      setTimeout(() => {
        setPostedSuccess(false);
        if (onClose) onClose();
      }, 1500);
    } catch (err) {
      alert('Error posting dividend entries: ' + err.message);
    } finally {
      setIsPosting(false);
    }
  };

  const mainContent = (
    <div className="space-y-6">
      {/* Top Banner Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-slate-900 text-white shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20">
              <Calculator size={24} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                Partner Profit Sharing & Dividend Calculator
                <Sparkles size={16} className="text-amber-300 animate-pulse" />
              </h2>
              <p className="text-violet-200 text-xs mt-0.5 font-medium">
                Compute partner equity profit distributions and post payouts directly to capital flows.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-xl text-xs font-extrabold backdrop-blur-md border ${
              isValidPct 
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' 
                : 'bg-rose-500/20 text-rose-300 border-rose-400/30'
            }`}>
              Ownership Split: {totalPct.toFixed(1)}% {isValidPct ? '✓ Valid' : '⚠️ Must total 100%'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Form & Calculation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Controls: Inputs & Partner Ownership Sliders */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-5">
            <h3 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider flex items-center gap-2">
              <DollarSign size={16} className="text-violet-600 dark:text-violet-400" />
              1. Distribution Pool Parameters
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Total Net Profit Pool (INR)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 font-black text-sm">₹</span>
                  <input
                    type="number"
                    value={netProfitInput}
                    onChange={(e) => setNetProfitInput(e.target.value)}
                    placeholder="e.g. 1000000"
                    className="w-full pl-8 pr-3 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-sm font-black text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Fiscal Period / Distribution Notes
                </label>
                <input
                  type="text"
                  value={periodName}
                  onChange={(e) => setPeriodName(e.target.value)}
                  placeholder="e.g. Q1 2026 Distribution"
                  className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-colors"
                />
              </div>
            </div>

            {/* Equity Split Section */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider flex items-center gap-2">
                  <Users size={16} className="text-indigo-600 dark:text-indigo-400" />
                  2. Partner Equity Ownership (%)
                </h4>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSplitEqually}
                    className="text-[11px] font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Split Equally
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => setShowAddPartner(!showAddPartner)}
                    className="text-[11px] font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    {showAddPartner ? 'Cancel' : '+ Add Partner'}
                  </button>
                </div>
              </div>

              {showAddPartner && (
                <form onSubmit={handleAddPartner} className="flex gap-2 p-3 bg-violet-50/50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-900/40 rounded-2xl">
                  <input
                    type="text"
                    placeholder="Enter Partner Name..."
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="space-y-3">
                {partnersList.map(partner => {
                  const pct = parseFloat(equityPcts[partner]) || 0;
                  const colorConfig = getPartnerColor(partner);
                  return (
                    <div key={partner} className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800/80 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-3 h-3 rounded-full ${colorConfig.bg}`} />
                          <span className="text-xs font-black text-slate-900 dark:text-slate-100">{partner}</span>
                          {partnersList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemovePartner(partner)}
                              className="text-slate-300 hover:text-rose-500 dark:text-slate-600 dark:hover:text-rose-400 transition-colors p-0.5 cursor-pointer"
                              title="Remove from split"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 w-28">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={equityPcts[partner] || ''}
                            onChange={(e) => handlePctChange(partner, e.target.value)}
                            className="w-full px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-black text-slate-900 dark:text-slate-100 text-right focus:ring-2 focus:ring-violet-500/20"
                          />
                          <span className="text-xs font-bold text-slate-400">%</span>
                        </div>
                      </div>

                      {/* Visual Weight Bar */}
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div 
                          className={`h-full ${colorConfig.bg} transition-all duration-300`}
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Output Card: Calculated Payout Summary & Live Breakdown */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-5">
            <h3 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider flex items-center gap-2">
              <PieChart size={16} className="text-emerald-600 dark:text-emerald-400" />
              3. Calculated Partner Payouts
            </h3>

            {/* Proportional Distribution Bar */}
            <div className="space-y-1.5">
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {partnersList.map(partner => {
                  const pct = parseFloat(equityPcts[partner]) || 0;
                  const colorConfig = getPartnerColor(partner);
                  if (pct <= 0) return null;
                  return (
                    <div 
                      key={`bar_${partner}`}
                      className={`h-full ${colorConfig.bg} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                      title={`${partner}: ${pct}%`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold px-1">
                <span>0%</span>
                <span>Proportional Ownership Distribution</span>
                <span>100%</span>
              </div>
            </div>

            {/* Detailed Payout List */}
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {partnersList.map(partner => {
                const pct = parseFloat(equityPcts[partner]) || 0;
                const payout = (profitVal * pct) / 100;
                const colorConfig = getPartnerColor(partner);

                return (
                  <div key={`payout_card_${partner}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${colorConfig.bg}`} />
                      <div>
                        <div className="text-xs font-black text-slate-900 dark:text-slate-100">{partner}</div>
                        <div className="text-[10px] font-bold text-slate-400">Equity Share: {pct}%</div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(payout)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Post Action Box */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <button
                disabled={!isValidPct || profitVal <= 0 || isPosting}
                onClick={handlePostAllToLedger}
                className={`w-full py-3.5 px-5 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg ${
                  postedSuccess 
                    ? 'bg-emerald-600 text-white' 
                    : (!isValidPct || profitVal <= 0 || isPosting)
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                      : 'bg-violet-600 hover:bg-violet-500 text-white active:scale-95 shadow-violet-500/20'
                }`}
              >
                {postedSuccess ? (
                  <>
                    <Check size={16} /> Posted Distributions to Partner Ledger!
                  </>
                ) : isPosting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    Posting Payout Entries...
                  </span>
                ) : (
                  <>
                    Post All Payouts to Partner Capital Ledger
                    <ArrowRight size={16} />
                  </>
                )}
              </button>

              <p className="text-[10px] text-center text-slate-400 font-medium">
                Clicking post will automatically add individual Share Distribution records for each partner into the Capital Flows ledger.
              </p>
            </div>

          </div>
        </div>

      </div>
    </div>
  );

  if (isEmbedded) {
    return mainContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[85vh] sm:max-h-[90vh] my-auto flex flex-col rounded-3xl overflow-hidden shadow-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Calculator size={18} />
            </div>
            <h3 className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-slate-100">
              Partner Profit Sharing & Dividend Calculator
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Scroll Body */}
        <div className="flex-1 overflow-y-auto min-h-0 p-6 bg-white dark:bg-slate-900">
          {mainContent}
        </div>
      </div>
    </div>
  );
}
