import express from 'express';
import crypto from 'crypto';
import BankAccount from '../models/BankAccount.js';
import BankTransaction from '../models/BankTransaction.js';
import {
  round2,
  isFinitePositive,
  isValidObjectId,
  parseValidDate
} from '../utils/validation.js';

const router = express.Router();

const normalizeText = (val) => String(val || '').replace(/\s+/g, ' ').trim().toLowerCase();

// Helper to compute per-account live balances from BankTransaction history
async function attachBalances(accounts) {
  const completedTx = await BankTransaction.find({ status: 'Completed' }).lean();
  const txDeltaByAccountId = new Map();
  const txDeltaByNameAcc = new Map();
  const txDeltaByAccOnly = new Map();

  // Check which accountNumbers are unique across saved accounts for safe fallback matching
  const accNumCounts = new Map();
  for (const acc of accounts) {
    const accKey = normalizeText(acc.accountNumber);
    if (accKey) accNumCounts.set(accKey, (accNumCounts.get(accKey) || 0) + 1);
  }

  const singleAccountId = accounts.length === 1 ? String(accounts[0]._id) : null;

  for (const tx of completedTx) {
    const amt = Number(tx.amount || 0);
    const delta = tx.type === 'Deposit' ? amt : -amt;
    if (tx.bankAccountId) {
      const idKey = String(tx.bankAccountId);
      txDeltaByAccountId.set(idKey, (txDeltaByAccountId.get(idKey) || 0) + delta);
    } else {
      const bKey = normalizeText(tx.bankName);
      const aKey = normalizeText(tx.accountNumber);
      const fullKey = `${bKey}|${aKey}`;
      const matchesExistingAcc = accounts.some(
        acc =>
          (normalizeText(acc.bankName) === bKey && normalizeText(acc.accountNumber) === aKey) ||
          (aKey && accNumCounts.get(aKey) === 1 && normalizeText(acc.accountNumber) === aKey)
      );
      if (matchesExistingAcc) {
        txDeltaByNameAcc.set(fullKey, (txDeltaByNameAcc.get(fullKey) || 0) + delta);
        if (aKey) {
          txDeltaByAccOnly.set(aKey, (txDeltaByAccOnly.get(aKey) || 0) + delta);
        }
      } else if (singleAccountId) {
        // When a single primary bank account is saved, roll all bank ledger entries into its net balance
        txDeltaByAccountId.set(singleAccountId, (txDeltaByAccountId.get(singleAccountId) || 0) + delta);
      }
    }
  }

  const rawMapped = accounts.map(acc => {
    const idKey = String(acc._id);
    const bKey = normalizeText(acc.bankName);
    const aKey = normalizeText(acc.accountNumber);
    const nameKey = `${bKey}|${aKey}`;
    // Prefer exact normalized bank+account match; if accountNumber is unique across saved accounts, include minor bank-name variations (e.g. "SBI" vs "SBI Bank")
    const matchedDelta = accNumCounts.get(aKey) === 1
      ? (txDeltaByAccOnly.get(aKey) || 0)
      : (txDeltaByNameAcc.get(nameKey) || 0);
    const txNet = (txDeltaByAccountId.get(idKey) || 0) + matchedDelta;
    const opening = Number(acc.openingBalance || 0);
    return {
      ...acc,
      transactionNet: round2(txNet),
      currentBalance: round2(opening + txNet)
    };
  });

  // Include unfunded negative non-default expense accounts (e.g. direct GST payouts) in the Default account's actual net balance
  const defaultAcc = rawMapped.find(a => a.isDefault) || rawMapped[0];
  if (defaultAcc && rawMapped.length > 1) {
    let absorbedDelta = 0;
    for (const acc of rawMapped) {
      if (String(acc._id) === String(defaultAcc._id)) continue;
      const hasDeposits = completedTx.some(tx =>
        tx.type === 'Deposit' && (
          String(tx.bankAccountId || '') === String(acc._id) ||
          normalizeText(tx.accountNumber) === normalizeText(acc.accountNumber)
        )
      );
      if (!hasDeposits && acc.currentBalance < 0) {
        absorbedDelta += acc.currentBalance;
      }
    }
    if (absorbedDelta !== 0) {
      defaultAcc.transactionNet = round2(defaultAcc.transactionNet + absorbedDelta);
      defaultAcc.currentBalance = round2(defaultAcc.currentBalance + absorbedDelta);
    }
  }

  return rawMapped;
}

// GET /api/bank-accounts - List all saved bank accounts with live computed balances
router.get('/', async (req, res) => {
  try {
    const accounts = await BankAccount.find({}).sort({ isDefault: -1, createdAt: 1 }).lean();
    const withBalances = await attachBalances(accounts);
    res.json(withBalances);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving bank accounts', error: error.message });
  }
});

// POST /api/bank-accounts - Create a saved bank account
router.post('/', async (req, res) => {
  try {
    const {
      bankName,
      accountNumber,
      accountHolder,
      accountType,
      openingBalance,
      isDefault,
      notes
    } = req.body || {};

    if (typeof bankName !== 'string' || !bankName.trim()) {
      return res.status(400).json({ message: 'Bank name is required' });
    }
    if (typeof accountNumber !== 'string' || !accountNumber.trim()) {
      return res.status(400).json({ message: 'Account number is required' });
    }

    const openBal = openingBalance !== undefined && openingBalance !== '' && openingBalance !== null
      ? Number(openingBalance)
      : 0;
    if (!Number.isFinite(openBal)) {
      return res.status(400).json({ message: 'Opening balance must be a valid number' });
    }

    if (isDefault) {
      await BankAccount.updateMany({}, { $set: { isDefault: false } });
    }

    const existingCount = await BankAccount.countDocuments();
    const newAccount = new BankAccount({
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      accountHolder: typeof accountHolder === 'string' && accountHolder.trim() ? accountHolder.trim() : 'Wellmora Enterprise',
      accountType: ['Current', 'Savings', 'Overdraft', 'UPI Wallet'].includes(accountType) ? accountType : 'Current',
      openingBalance: round2(openBal),
      isDefault: Boolean(isDefault) || existingCount === 0,
      notes: typeof notes === 'string' ? notes.trim() : ''
    });

    const saved = await newAccount.save();
    const [enriched] = await attachBalances([saved.toObject()]);
    res.status(201).json(enriched);
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'A bank account with this Bank Name and Account Number already exists.' });
    }
    res.status(400).json({ message: 'Error creating bank account', error: error.message });
  }
});

// PUT /api/bank-accounts/:id - Update a saved bank account
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid bank account ID' });
    }

    const {
      bankName,
      accountNumber,
      accountHolder,
      accountType,
      openingBalance,
      isDefault,
      notes
    } = req.body || {};

    const update = {};
    if (bankName !== undefined) {
      if (typeof bankName !== 'string' || !bankName.trim()) {
        return res.status(400).json({ message: 'Bank name cannot be empty' });
      }
      update.bankName = bankName.trim();
    }
    if (accountNumber !== undefined) {
      if (typeof accountNumber !== 'string' || !accountNumber.trim()) {
        return res.status(400).json({ message: 'Account number cannot be empty' });
      }
      update.accountNumber = accountNumber.trim();
    }
    if (accountHolder !== undefined) {
      update.accountHolder = typeof accountHolder === 'string' && accountHolder.trim() ? accountHolder.trim() : 'Wellmora Enterprise';
    }
    if (accountType !== undefined && ['Current', 'Savings', 'Overdraft', 'UPI Wallet'].includes(accountType)) {
      update.accountType = accountType;
    }
    if (openingBalance !== undefined && openingBalance !== '' && openingBalance !== null) {
      const openBal = Number(openingBalance);
      if (!Number.isFinite(openBal)) {
        return res.status(400).json({ message: 'Opening balance must be a valid number' });
      }
      update.openingBalance = round2(openBal);
    }
    if (notes !== undefined) {
      update.notes = typeof notes === 'string' ? notes.trim() : '';
    }
    if (isDefault === true) {
      await BankAccount.updateMany({ _id: { $ne: id } }, { $set: { isDefault: false } });
      update.isDefault = true;
    } else if (isDefault === false) {
      update.isDefault = false;
    }

    const updated = await BankAccount.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: 'Bank account not found' });
    }

    const [enriched] = await attachBalances([updated]);
    res.json(enriched);
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'Another bank account already uses this Bank Name and Account Number.' });
    }
    res.status(400).json({ message: 'Error updating bank account', error: error.message });
  }
});

// DELETE /api/bank-accounts/:id - Delete a saved bank account
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid bank account ID' });
    }

    const deleted = await BankAccount.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Bank account not found' });
    }

    res.json({ message: 'Bank account removed', id });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting bank account', error: error.message });
  }
});

// POST /api/bank-accounts/transfer - Bank-to-Bank Transfer (creates linked Withdrawal + Deposit)
router.post('/transfer', async (req, res) => {
  try {
    const {
      fromAccountId,
      toAccountId,
      amount,
      date,
      description,
      referenceNumber
    } = req.body || {};

    if (!isValidObjectId(fromAccountId) || !isValidObjectId(toAccountId)) {
      return res.status(400).json({ message: 'Please select valid source and destination bank accounts.' });
    }
    if (String(fromAccountId) === String(toAccountId)) {
      return res.status(400).json({ message: 'Source and destination bank accounts must be different.' });
    }
    if (!isFinitePositive(amount)) {
      return res.status(400).json({ message: 'Transfer amount must be greater than 0.' });
    }

    const [fromAcc, toAcc] = await Promise.all([
      BankAccount.findById(fromAccountId).lean(),
      BankAccount.findById(toAccountId).lean()
    ]);

    if (!fromAcc || !toAcc) {
      return res.status(404).json({ message: 'Selected bank account not found.' });
    }

    let transferDate = new Date();
    if (date) {
      const parsed = parseValidDate(date);
      if (!parsed) return res.status(400).json({ message: 'Invalid transfer date provided.' });
      transferDate = parsed;
    }

    const transferAmt = round2(amount);
    const transferGroupId = `TRF-${crypto.randomUUID()}`;
    const refText = typeof referenceNumber === 'string' && referenceNumber.trim() ? referenceNumber.trim() : '';
    const userNote = typeof description === 'string' && description.trim() ? description.trim() : '';
    const refSuffix = refText ? ` [Ref: ${refText}]` : '';
    const noteSuffix = userNote ? ` - ${userNote}` : '';

    const withdrawalTx = new BankTransaction({
      bankAccountId: fromAcc._id,
      bankName: fromAcc.bankName,
      accountNumber: fromAcc.accountNumber,
      type: 'Withdrawal',
      amount: transferAmt,
      status: 'Completed',
      date: transferDate,
      isTransfer: true,
      transferGroupId,
      referenceNumber: refText,
      description: `Bank Transfer to ${toAcc.bankName} (${toAcc.accountNumber})${noteSuffix}${refSuffix}`
    });

    const depositTx = new BankTransaction({
      bankAccountId: toAcc._id,
      bankName: toAcc.bankName,
      accountNumber: toAcc.accountNumber,
      type: 'Deposit',
      amount: transferAmt,
      status: 'Completed',
      date: transferDate,
      isTransfer: true,
      transferGroupId,
      referenceNumber: refText,
      description: `Bank Transfer from ${fromAcc.bankName} (${fromAcc.accountNumber})${noteSuffix}${refSuffix}`
    });

    const [savedOut, savedIn] = await Promise.all([
      withdrawalTx.save(),
      depositTx.save()
    ]);

    res.status(201).json({
      message: `Transferred ₹${transferAmt.toLocaleString('en-IN')} from ${fromAcc.bankName} to ${toAcc.bankName}`,
      transferGroupId,
      withdrawal: savedOut,
      deposit: savedIn
    });
  } catch (error) {
    res.status(400).json({ message: 'Error executing bank transfer', error: error.message });
  }
});

export default router;
