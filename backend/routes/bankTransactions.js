import express from 'express';
import BankTransaction from '../models/BankTransaction.js';
import Transaction from '../models/Transaction.js';
import {
  round2,
  isFinitePositive,
  isValidObjectId,
  parseValidDate,
  parseStartEndBounds
} from '../utils/validation.js';

const router = express.Router();

// GET bank transactions (with optional date filtering and pagination)
router.get('/', async (req, res) => {
  try {
    const { page, limit, startDate, endDate, bankName, type, status, withMeta } = req.query;
    const filter = {};

    if (startDate || endDate) {
      const { start, end } = parseStartEndBounds(startDate, endDate);
      if (start || end) {
        filter.date = {};
        if (start) filter.date.$gte = start;
        if (end) filter.date.$lte = end;
      }
    }
    if (typeof bankName === 'string' && bankName.trim()) filter.bankName = bankName.trim();
    if (typeof type === 'string' && type.trim()) filter.type = type.trim();
    if (typeof status === 'string' && status.trim()) filter.status = status.trim();

    let query = BankTransaction.find(filter).sort({ date: -1, createdAt: -1 });

    if (limit !== undefined && Number(limit) > 0) {
      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(500, Math.max(1, Number(limit)));
      const skip = (pageNum - 1) * limitNum;

      if (withMeta === 'true') {
        const [transactions, totalCount] = await Promise.all([
          query.skip(skip).limit(limitNum),
          BankTransaction.countDocuments(filter)
        ]);
        return res.json({
          transactions,
          totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
          currentPage: pageNum
        });
      }

      query = query.skip(skip).limit(limitNum);
    }

    const transactions = await query;
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving bank transactions', error: error.message });
  }
});

// POST a new bank transaction
router.post('/', async (req, res) => {
  try {
    const { date, bankName, accountNumber, type, amount, status, description, linkedCashTransactionId, bankAccountId, referenceNumber } = req.body || {};

    if (typeof bankName !== 'string' || bankName.trim() === '') {
      return res.status(400).json({ message: 'Bank name is required' });
    }
    if (typeof accountNumber !== 'string' || accountNumber.trim() === '') {
      return res.status(400).json({ message: 'Account number is required' });
    }
    if (!isFinitePositive(amount)) {
      return res.status(400).json({ message: 'Amount must be a valid number greater than 0' });
    }

    let parsedDate = new Date();
    if (date) {
      const d = parseValidDate(date);
      if (!d) return res.status(400).json({ message: 'Invalid date provided' });
      parsedDate = d;
    }

    const newTransaction = new BankTransaction({
      date: parsedDate,
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      type,
      amount: round2(amount),
      status: status || 'Completed',
      description: typeof description === 'string' ? description.trim() : '',
      ...(isValidObjectId(linkedCashTransactionId) ? { linkedCashTransactionId } : {}),
      ...(isValidObjectId(bankAccountId) ? { bankAccountId } : {}),
      ...(typeof referenceNumber === 'string' && referenceNumber.trim() ? { referenceNumber: referenceNumber.trim() } : {})
    });

    const savedTransaction = await newTransaction.save();
    res.status(201).json(savedTransaction);
  } catch (error) {
    res.status(400).json({ message: 'Error saving bank transaction', error: error.message });
  }
});

// PUT (update) an existing bank transaction
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid bank transaction ID' });
    }

    const { date, bankName, accountNumber, type, amount, status, description, linkedCashTransactionId, bankAccountId, referenceNumber } = req.body || {};

    if (bankName !== undefined && (typeof bankName !== 'string' || bankName.trim() === '')) {
      return res.status(400).json({ message: 'Bank name cannot be empty' });
    }
    if (accountNumber !== undefined && (typeof accountNumber !== 'string' || accountNumber.trim() === '')) {
      return res.status(400).json({ message: 'Account number cannot be empty' });
    }
    if (amount !== undefined && !isFinitePositive(amount)) {
      return res.status(400).json({ message: 'Amount must be a valid number greater than 0' });
    }

    const updatePayload = {};
    if (date !== undefined) {
      const d = parseValidDate(date);
      if (!d) return res.status(400).json({ message: 'Invalid date provided' });
      updatePayload.date = d;
    }
    if (bankName !== undefined) updatePayload.bankName = bankName.trim();
    if (accountNumber !== undefined) updatePayload.accountNumber = accountNumber.trim();
    if (type !== undefined) updatePayload.type = type;
    if (amount !== undefined) updatePayload.amount = round2(amount);
    if (status !== undefined) updatePayload.status = status;
    if (description !== undefined && typeof description === 'string') updatePayload.description = description.trim();
    if (linkedCashTransactionId !== undefined && isValidObjectId(linkedCashTransactionId)) {
      updatePayload.linkedCashTransactionId = linkedCashTransactionId;
    }

    const updated = await BankTransaction.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ message: 'Bank transaction not found' });
    }

    // Keep linked cash transaction in sync if present
    if (updated.linkedCashTransactionId) {
      try {
        if (updated.status !== 'Completed' || updated.type === 'Deposit') {
          await Transaction.findByIdAndDelete(updated.linkedCashTransactionId);
          updated.linkedCashTransactionId = undefined;
          await updated.save();
        } else {
          await Transaction.findByIdAndUpdate(updated.linkedCashTransactionId, {
            $set: {
              date: updated.date,
              amount: updated.amount,
              description: updated.description
                ? `ATM Cash Withdrawal (${updated.description}) - ${updated.bankName}`
                : `ATM Cash Withdrawal from ${updated.bankName} (${updated.accountNumber || 'Bank'})`
            }
          });
        }
      } catch (syncErr) {
        console.warn('Could not sync linked cash transaction on bank update:', syncErr.message);
      }
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: 'Error updating bank transaction', error: error.message });
  }
});

// DELETE a bank transaction
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid bank transaction ID' });
    }

    const deleted = await BankTransaction.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Bank transaction not found' });
    }

    if (deleted.linkedCashTransactionId) {
      try {
        await Transaction.findByIdAndDelete(deleted.linkedCashTransactionId);
      } catch (syncErr) {
        console.warn('Could not delete linked cash transaction:', syncErr.message);
      }
    }

    // If this was part of a Bank-to-Bank transfer, remove its paired transfer leg too
    let deletedPairedTransferCount = 0;
    if (deleted.transferGroupId) {
      try {
        const pairRes = await BankTransaction.deleteMany({
          transferGroupId: deleted.transferGroupId,
          _id: { $ne: deleted._id }
        });
        deletedPairedTransferCount = pairRes.deletedCount || 0;
      } catch (trfErr) {
        console.warn('Could not delete paired transfer leg:', trfErr.message);
      }
    }

    res.json({
      message: 'Bank transaction successfully deleted',
      id,
      deletedLinkedCashId: deleted.linkedCashTransactionId || null,
      deletedPairedTransferCount
    });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting bank transaction', error: error.message });
  }
});

export default router;
