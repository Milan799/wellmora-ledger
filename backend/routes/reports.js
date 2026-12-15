import express from 'express';
import Transaction from '../models/Transaction.js';
import BankTransaction from '../models/BankTransaction.js';
import BankAccount from '../models/BankAccount.js';
import PartnerFlow from '../models/PartnerFlow.js';
import WholesalePurchase from '../models/WholesalePurchase.js';
import {
  parseStartEndBounds,
  isInternalTransferCategory,
  isPurchaseCategory,
  round2
} from '../utils/validation.js';

const router = express.Router();

// Helper to filter items by date range (strictly between start and end date, timezone-safe)
function filterByDate(items, startDate, endDate) {
  if (!startDate && !endDate) return items;
  const { start, end } = parseStartEndBounds(startDate, endDate);

  return items.filter(item => {
    const d = new Date(item.date || item.createdAt);
    if (isNaN(d.getTime())) return false;
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });
}

// Helper to filter items cumulatively up to as-of end date (for Balance Sheet point-in-time snapshot)
function filterCumulative(items, endDate) {
  if (!endDate) return items;
  const { end } = parseStartEndBounds(null, endDate);
  if (!end) return items;
  return items.filter(item => {
    const d = new Date(item.date || item.createdAt);
    if (isNaN(d.getTime())) return false;
    return d <= end;
  });
}

// Compute financial metric breakdown for a given list of data
function computeStatementMetrics(
  periodTrans,
  periodPartner,
  periodWholesale,
  cumulativeTrans,
  cumulativeBank,
  cumulativePartner,
  cumulativeWholesale,
  bankOpeningBalance = 0
) {
  // 1. Profit & Loss Metrics (Calculated for the specified fiscal period; excludes internal transfers)
  const revenue = round2(
    periodTrans
      .filter(t => t.type === 'Credit' && !isInternalTransferCategory(t.category))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );

  const purchases = round2(
    periodTrans
      .filter(t => t.type === 'Debit' && isPurchaseCategory(t.category))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );

  const operatingExpenses = round2(
    periodTrans
      .filter(t => t.type === 'Debit' && !isPurchaseCategory(t.category) && !isInternalTransferCategory(t.category))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );

  const totalExpenses = round2(purchases + operatingExpenses);
  const grossProfit = round2(revenue - purchases);
  const netIncome = round2(revenue - totalExpenses);

  // Wholesale purchases billed vs paid in period
  const periodWholesaleBilled = round2(
    (periodWholesale || []).reduce((sum, p) => sum + Number(p.totalAmount || 0), 0)
  );
  const periodWholesalePaid = round2(
    (periodWholesale || []).reduce((sum, p) => sum + Number(p.paidAmount || 0), 0)
  );

  // 2. Balance Sheet Metrics (Cumulative snapshot as of statement end date)
  const inHandCashInflow = cumulativeTrans
    .filter(t => t.isHandCash && t.type === 'Credit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const inHandCashOutflow = cumulativeTrans
    .filter(t => t.isHandCash && t.type === 'Debit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const inHandCashNet = round2(inHandCashInflow - inHandCashOutflow);

  // Bank Balances (Completed only; includes Withdrawal and ATM Withdrawal)
  const bankDeposits = cumulativeBank
    .filter(t => t.type === 'Deposit' && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const bankWithdrawals = cumulativeBank
    .filter(t => (t.type === 'Withdrawal' || t.type === 'ATM Withdrawal') && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const bankNet = round2(bankOpeningBalance + bankDeposits - bankWithdrawals);

  // Total Liquid Assets as of date
  const totalAssets = round2(inHandCashNet + bankNet);

  // Liabilities: Unpaid Wholesale Accounts Payable as of date
  const accountsPayable = round2(
    (cumulativeWholesale || [])
      .filter(p => p.paymentStatus !== 'Done' && p.paymentStatus !== 'Paid')
      .reduce((sum, p) => {
        const pend = p.pendingAmount !== undefined
          ? Number(p.pendingAmount)
          : Math.max(0, Number(p.totalAmount || 0) - Number(p.paidAmount || 0));
        return sum + Math.max(0, pend);
      }, 0)
  );
  const totalLiabilities = accountsPayable;

  // Cumulative Partner Equity as of date
  const partnerContributions = round2(
    cumulativePartner
      .filter(t => t.type === 'Capital Contribution')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );
  const partnerDrawings = round2(
    cumulativePartner
      .filter(t => t.type === 'Profit Withdrawal' || t.type === 'Share Distribution')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );
  const netPartnerEquity = round2(partnerContributions - partnerDrawings);

  // Cumulative retained earnings (excludes internal transfers)
  const cumulativeRevenue = cumulativeTrans
    .filter(t => t.type === 'Credit' && !isInternalTransferCategory(t.category))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const cumulativeExpenses = cumulativeTrans
    .filter(t => t.type === 'Debit' && !isInternalTransferCategory(t.category))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const cumulativeRetainedEarnings = round2(cumulativeRevenue - cumulativeExpenses);

  // Cash Flow for active period (strictly period-scoped!)
  const operatingCashFlow = netIncome;
  const periodPartnerContrib = (periodPartner || [])
    .filter(t => t.type === 'Capital Contribution')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const periodPartnerDraw = (periodPartner || [])
    .filter(t => t.type === 'Profit Withdrawal' || t.type === 'Share Distribution')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const periodFinancingCashFlow = round2(periodPartnerContrib - periodPartnerDraw);
  const netCashFlow = round2(operatingCashFlow + periodFinancingCashFlow);

  return {
    pnl: {
      revenue,
      purchases,
      grossProfit,
      operatingExpenses,
      totalExpenses,
      netIncome,
      wholesaleBilled: periodWholesaleBilled,
      wholesalePaid: periodWholesalePaid
    },
    balanceSheet: {
      assets: {
        inHandCash: inHandCashNet,
        bankBalance: bankNet,
        totalAssets
      },
      liabilities: {
        accountsPayable,
        totalLiabilities
      },
      netWorth: round2(totalAssets - totalLiabilities),
      equity: {
        partnerCapital: partnerContributions,
        partnerDrawings,
        netPartnerEquity,
        retainedEarnings: cumulativeRetainedEarnings,
        totalEquity: round2(netPartnerEquity + cumulativeRetainedEarnings)
      }
    },
    cashFlow: {
      operatingCashFlow,
      financingCashFlow: periodFinancingCashFlow,
      bankNet,
      netCashFlow
    }
  };
}

// GET /api/reports/financial-statements
router.get('/financial-statements', async (req, res, next) => {
  try {
    const { startDate, endDate, compareStartDate, compareEndDate } = req.query;

    const [allTransactions, allBankTransactions, allPartnerFlows, allWholesalePurchases, allBankAccounts] = await Promise.all([
      Transaction.find({}).lean(),
      BankTransaction.find({}).lean(),
      PartnerFlow.find({}).lean(),
      WholesalePurchase.find({}).lean(),
      BankAccount.find({}).lean()
    ]);

    const totalBankOpening = round2(
      (allBankAccounts || []).reduce((sum, acc) => sum + Number(acc.openingBalance || 0), 0)
    );

    const period1Trans = filterByDate(allTransactions, startDate, endDate);
    const period1Partner = filterByDate(allPartnerFlows, startDate, endDate);
    const period1Wholesale = filterByDate(allWholesalePurchases, startDate, endDate);
    const cum1Trans = filterCumulative(allTransactions, endDate);
    const cum1Bank = filterCumulative(allBankTransactions, endDate);
    const cum1Partner = filterCumulative(allPartnerFlows, endDate);
    const cum1Wholesale = filterCumulative(allWholesalePurchases, endDate);

    const primaryMetrics = computeStatementMetrics(
      period1Trans,
      period1Partner,
      period1Wholesale,
      cum1Trans,
      cum1Bank,
      cum1Partner,
      cum1Wholesale,
      totalBankOpening
    );

    let comparisonMetrics = null;
    let variance = null;

    if (compareStartDate || compareEndDate) {
      const period2Trans = filterByDate(allTransactions, compareStartDate, compareEndDate);
      const period2Partner = filterByDate(allPartnerFlows, compareStartDate, compareEndDate);
      const period2Wholesale = filterByDate(allWholesalePurchases, compareStartDate, compareEndDate);
      const cum2Trans = filterCumulative(allTransactions, compareEndDate);
      const cum2Bank = filterCumulative(allBankTransactions, compareEndDate);
      const cum2Partner = filterCumulative(allPartnerFlows, compareEndDate);
      const cum2Wholesale = filterCumulative(allWholesalePurchases, compareEndDate);

      comparisonMetrics = computeStatementMetrics(
        period2Trans,
        period2Partner,
        period2Wholesale,
        cum2Trans,
        cum2Bank,
        cum2Partner,
        cum2Wholesale,
        totalBankOpening
      );

      const calcVar = (val1, val2) => {
        const diff = round2(val1 - val2);
        let pct = 0;
        if (val2 !== 0) {
          pct = Number(((diff / Math.abs(val2)) * 100).toFixed(1));
        } else if (val1 > 0) {
          pct = 100;
        } else if (val1 < 0) {
          pct = -100;
        }
        return { diff, pct };
      };

      variance = {
        pnl: {
          revenue: calcVar(primaryMetrics.pnl.revenue, comparisonMetrics.pnl.revenue),
          totalExpenses: calcVar(primaryMetrics.pnl.totalExpenses, comparisonMetrics.pnl.totalExpenses),
          netIncome: calcVar(primaryMetrics.pnl.netIncome, comparisonMetrics.pnl.netIncome)
        },
        balanceSheet: {
          totalAssets: calcVar(primaryMetrics.balanceSheet.assets.totalAssets, comparisonMetrics.balanceSheet.assets.totalAssets),
          totalLiabilities: calcVar(primaryMetrics.balanceSheet.liabilities.totalLiabilities, comparisonMetrics.balanceSheet.liabilities.totalLiabilities),
          totalEquity: calcVar(primaryMetrics.balanceSheet.equity.totalEquity, comparisonMetrics.balanceSheet.equity.totalEquity)
        },
        cashFlow: {
          netCashFlow: calcVar(primaryMetrics.cashFlow.netCashFlow, comparisonMetrics.cashFlow.netCashFlow)
        }
      };
    }

    res.json({
      primary: primaryMetrics,
      comparison: comparisonMetrics,
      variance,
      dates: {
        primary: { startDate, endDate },
        comparison: { compareStartDate, compareEndDate }
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/reports/trends - 6-Month Cashflow & P&L Monthly Trend Series
router.get('/trends', async (req, res, next) => {
  try {
    const monthsCount = Math.min(24, Math.max(3, parseInt(req.query.months, 10) || 6));

    const [transactions, bankTransactions, partnerFlows] = await Promise.all([
      Transaction.find({}).lean(),
      BankTransaction.find({ status: 'Completed' }).lean(),
      PartnerFlow.find({}).lean()
    ]);

    // Build month buckets in IST (+05:30) ending with current month
    const nowIst = new Date(Date.now() + 330 * 60000);
    const curYear = nowIst.getUTCFullYear();
    const curMonth = nowIst.getUTCMonth(); // 0..11

    const buckets = [];
    const bucketMap = new Map();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(curYear, curMonth - i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const bucket = {
        key,
        label: `${monthNames[m]} ${String(y).slice(-2)}`,
        fullLabel: `${monthNames[m]} ${y}`,
        revenue: 0,
        purchases: 0,
        operatingExpenses: 0,
        totalExpenses: 0,
        netProfit: 0,
        bankInflow: 0,
        bankOutflow: 0,
        partnerNet: 0,
        netCashflow: 0
      };
      buckets.push(bucket);
      bucketMap.set(key, bucket);
    }

    const toIstMonthKey = (dateVal) => {
      if (!dateVal) return '';
      const str = String(dateVal).trim();
      const isoMatch = str.match(/^(\d{4}-\d{2})/);
      if (isoMatch && (str.length === 10 || str.includes('T00:00:00') || str.includes('T12:00:00'))) {
        return isoMatch[1];
      }
      const dt = new Date(dateVal);
      if (isNaN(dt.getTime())) return '';
      const ist = new Date(dt.getTime() + 330 * 60000);
      return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}`;
    };

    for (const tx of transactions) {
      const key = toIstMonthKey(tx.date || tx.createdAt);
      const b = bucketMap.get(key);
      if (!b || isInternalTransferCategory(tx.category)) continue;
      const amt = Number(tx.amount || 0);
      if (tx.type === 'Credit') {
        b.revenue = round2(b.revenue + amt);
      } else if (tx.type === 'Debit') {
        if (isPurchaseCategory(tx.category)) {
          b.purchases = round2(b.purchases + amt);
        } else {
          b.operatingExpenses = round2(b.operatingExpenses + amt);
        }
      }
    }

    for (const bt of bankTransactions) {
      if (bt.isTransfer) continue;
      const key = toIstMonthKey(bt.date || bt.createdAt);
      const b = bucketMap.get(key);
      if (!b) continue;
      const amt = Number(bt.amount || 0);
      if (bt.type === 'Deposit') {
        b.bankInflow = round2(b.bankInflow + amt);
      } else {
        b.bankOutflow = round2(b.bankOutflow + amt);
      }
    }

    for (const pf of partnerFlows) {
      const key = toIstMonthKey(pf.date || pf.createdAt);
      const b = bucketMap.get(key);
      if (!b) continue;
      const amt = Number(pf.amount || 0);
      if (pf.type === 'Capital Contribution') {
        b.partnerNet = round2(b.partnerNet + amt);
      } else {
        b.partnerNet = round2(b.partnerNet - amt);
      }
    }

    for (const b of buckets) {
      b.totalExpenses = round2(b.purchases + b.operatingExpenses);
      b.netProfit = round2(b.revenue - b.totalExpenses);
      b.netCashflow = round2(b.netProfit + b.partnerNet);
    }

    res.json({ months: monthsCount, series: buckets });
  } catch (error) {
    next(error);
  }
});

// GET /api/reports/reconciliation - Cross-ledger anomaly, sync integrity, and payables aging audit
router.get('/reconciliation', async (req, res, next) => {
  try {
    const [transactions, bankTransactions, partnerFlows, wholesalePurchases, bankAccounts] = await Promise.all([
      Transaction.find({}).lean(),
      BankTransaction.find({}).lean(),
      PartnerFlow.find({}).lean(),
      WholesalePurchase.find({}).lean(),
      BankAccount.find({}).lean()
    ]);

    const txById = new Map(transactions.map(t => [String(t._id), t]));
    const wpById = new Map(wholesalePurchases.map(w => [String(w._id), w]));

    const issues = [];

    // 1. Check In-Hand Cash integrity
    const cashIn = transactions.filter(t => t.isHandCash && t.type === 'Credit').reduce((s, t) => s + Number(t.amount || 0), 0);
    const cashOut = transactions.filter(t => t.isHandCash && t.type === 'Debit').reduce((s, t) => s + Number(t.amount || 0), 0);
    const cashBalance = round2(cashIn - cashOut);
    if (cashBalance < 0) {
      issues.push({
        severity: 'warning',
        code: 'NEGATIVE_HAND_CASH',
        message: `In-Hand Cash balance is negative (₹${cashBalance.toLocaleString('en-IN')}). Check if ATM withdrawals or cash inflows are missing.`
      });
    }

    // 2. Check Bank account negative balances & pending items (including Saved Bank Account opening balances)
    const bankAccountMap = new Map();
    for (const acc of bankAccounts) {
      const key = `${acc.bankName} (${acc.accountNumber})`;
      bankAccountMap.set(key, Number(acc.openingBalance || 0));
    }
    let pendingBankCount = 0;
    let pendingBankAmount = 0;
    for (const b of bankTransactions) {
      if (b.status === 'Pending') {
        pendingBankCount += 1;
        pendingBankAmount += Number(b.amount || 0);
        continue;
      }
      if (b.status !== 'Completed') continue;
      const key = `${b.bankName} (${b.accountNumber})`;
      const curr = bankAccountMap.get(key) || 0;
      if (b.type === 'Deposit') bankAccountMap.set(key, curr + Number(b.amount || 0));
      else bankAccountMap.set(key, curr - Number(b.amount || 0));
    }
    for (const [account, bal] of bankAccountMap.entries()) {
      if (bal < 0) {
        issues.push({
          severity: 'warning',
          code: 'BANK_OVERDRAFT',
          message: `Bank account "${account}" shows a negative balance of ₹${round2(bal).toLocaleString('en-IN')}.`
        });
      }
    }

    // 3. Check WholesalePurchase <-> Transaction sync integrity
    let unlinkedWholesaleCount = 0;
    let amountMismatchCount = 0;
    for (const wp of wholesalePurchases) {
      const linkedTx = wp.linkedTransactionId ? txById.get(String(wp.linkedTransactionId)) : null;
      if (!linkedTx) {
        unlinkedWholesaleCount += 1;
      } else {
        const txPaid = round2(linkedTx.amount);
        const wpPaid = round2(wp.paidAmount);
        if (Math.abs(txPaid - wpPaid) > 0.01) {
          amountMismatchCount += 1;
        }
      }
    }
    if (unlinkedWholesaleCount > 0) {
      issues.push({
        severity: 'warning',
        code: 'UNLINKED_WHOLESALE',
        message: `${unlinkedWholesaleCount} wholesale purchase(s) are missing a linked Expense Ledger entry.`
      });
    }
    if (amountMismatchCount > 0) {
      issues.push({
        severity: 'error',
        code: 'WHOLESALE_TX_MISMATCH',
        message: `${amountMismatchCount} wholesale purchase(s) have a paid-amount mismatch with their linked Expense Ledger entry.`
      });
    }

    // Check orphaned wholesale transactions
    let orphanedWholesaleTxCount = 0;
    for (const tx of transactions) {
      if (tx.wholesalePurchaseId && !wpById.has(String(tx.wholesalePurchaseId))) {
        orphanedWholesaleTxCount += 1;
      }
    }
    if (orphanedWholesaleTxCount > 0) {
      issues.push({
        severity: 'warning',
        code: 'ORPHANED_WHOLESALE_TX',
        message: `${orphanedWholesaleTxCount} Expense Ledger entry/entries reference a deleted Wholesale Purchase.`
      });
    }

    // 4. Wholesale Payables Aging Summary
    const now = Date.now();
    const aging = { current0to7: 0, days8to30: 0, over30Days: 0, totalPending: 0 };
    const sellerPending = {};
    for (const wp of wholesalePurchases) {
      const pend = round2(wp.pendingAmount !== undefined ? wp.pendingAmount : Math.max(0, Number(wp.totalAmount || 0) - Number(wp.paidAmount || 0)));
      if (pend <= 0) continue;
      aging.totalPending = round2(aging.totalPending + pend);
      const ageDays = Math.floor((now - new Date(wp.date || wp.createdAt).getTime()) / 86400000);
      if (ageDays <= 7) aging.current0to7 = round2(aging.current0to7 + pend);
      else if (ageDays <= 30) aging.days8to30 = round2(aging.days8to30 + pend);
      else aging.over30Days = round2(aging.over30Days + pend);

      const seller = (wp.sellerName === 'Other' && wp.customSellerName) ? wp.customSellerName : (wp.sellerName || 'Other');
      sellerPending[seller] = round2((sellerPending[seller] || 0) + pend);
    }

    // 5. Duplicate Transaction Heuristic Check (same date YYYY-MM-DD, type, amount, description)
    const seenKeys = new Set();
    let potentialDuplicates = 0;
    for (const tx of transactions) {
      const day = tx.date ? new Date(tx.date).toISOString().split('T')[0] : '';
      const key = `${day}|${tx.type}|${round2(tx.amount)}|${String(tx.description || '').trim().toLowerCase()}`;
      if (seenKeys.has(key)) {
        potentialDuplicates += 1;
      } else {
        seenKeys.add(key);
      }
    }
    if (potentialDuplicates > 0) {
      issues.push({
        severity: 'info',
        code: 'POTENTIAL_DUPLICATES',
        message: `${potentialDuplicates} potentially duplicate expense/cash entry/entries detected (same date, type, amount, and description).`
      });
    }

    res.json({
      healthy: issues.filter(i => i.severity === 'error' || i.severity === 'warning').length === 0,
      checkedAt: new Date().toISOString(),
      summary: {
        cashBalance,
        pendingBankCount,
        pendingBankAmount: round2(pendingBankAmount),
        totalTransactions: transactions.length,
        totalBankTransactions: bankTransactions.length,
        totalPartnerFlows: partnerFlows.length,
        totalWholesalePurchases: wholesalePurchases.length
      },
      payablesAging: aging,
      sellerPending,
      issues
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/reports/partner-dividends - Calculate & allocate partner dividends
router.post('/partner-dividends', async (req, res, next) => {
  try {
    const { netProfit, equityPercentages, periodName } = req.body || {};
    const profitVal = parseFloat(netProfit) || 0;

    let partners = [];
    if (equityPercentages && typeof equityPercentages === 'object') {
      partners = Object.keys(equityPercentages);
    } else {
      const dbPartners = await PartnerFlow.distinct('partnerName');
      partners = dbPartners.length > 0
        ? dbPartners
        : ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'];
    }

    const defaultEqualPct = partners.length > 0 ? (100 / partners.length) : 0;
    const eqMap = equityPercentages || {};

    const distributions = partners.map(name => {
      const pct = eqMap[name] !== undefined ? parseFloat(eqMap[name]) : defaultEqualPct;
      const amount = (profitVal * pct) / 100;
      return {
        partnerName: name,
        equityPct: Number(pct.toFixed(2)),
        dividendAmount: Number(amount.toFixed(2))
      };
    });

    res.json({
      netProfit: profitVal,
      periodName: periodName || 'Custom Fiscal Period',
      distributions
    });
  } catch (error) {
    next(error);
  }
});

export default router;
