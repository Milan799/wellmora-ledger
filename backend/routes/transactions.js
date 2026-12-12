import express from 'express';
import Transaction from '../models/Transaction.js';
import WholesalePurchase from '../models/WholesalePurchase.js';
import {
  round2,
  isFinitePositive,
  isFiniteNonNegative,
  isValidObjectId,
  parseValidDate,
  parseStartEndBounds
} from '../utils/validation.js';

const router = express.Router();

// GET transactions (with optional date filtering and pagination)
router.get('/', async (req, res) => {
  try {
    const { page, limit, startDate, endDate, category, type, withMeta } = req.query;
    const filter = {};

    if (startDate || endDate) {
      const { start, end } = parseStartEndBounds(startDate, endDate);
      if (start || end) {
        filter.date = {};
        if (start) filter.date.$gte = start;
        if (end) filter.date.$lte = end;
      }
    }
    if (typeof category === 'string' && category.trim()) filter.category = category.trim();
    if (typeof type === 'string' && type.trim()) filter.type = type.trim();

    let query = Transaction.find(filter).sort({ date: -1, createdAt: -1 });

    if (limit !== undefined && Number(limit) > 0) {
      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(500, Math.max(1, Number(limit)));
      const skip = (pageNum - 1) * limitNum;

      if (withMeta === 'true') {
        const [transactions, totalCount] = await Promise.all([
          query.skip(skip).limit(limitNum),
          Transaction.countDocuments(filter)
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
    res.status(500).json({ message: 'Error retrieving transactions', error: error.message });
  }
});

// POST a new transaction
router.post('/', async (req, res) => {
  try {
    const {
      date,
      description,
      category,
      type,
      amount,
      isHandCash,
      isWholesalePurchase,
      sellerName,
      quantity,
      unitPrice,
      totalAmount,
      paidAmount,
      pendingAmount,
      paymentStatus,
      billNumber,
      notes,
      wholesalePurchaseId
    } = req.body || {};

    const isWholesale = !!isWholesalePurchase || category === 'Wholesale Purchase' || !!sellerName;

    if (typeof description !== 'string' || description.trim() === '') {
      return res.status(400).json({ message: 'Description is required' });
    }

    if (isWholesale) {
      if (!isFiniteNonNegative(amount)) {
        return res.status(400).json({ message: 'Amount must be a valid non-negative number' });
      }
    } else if (!isFinitePositive(amount)) {
      return res.status(400).json({ message: 'Amount must be a valid number greater than 0' });
    }

    let parsedDate = new Date();
    if (date) {
      const d = parseValidDate(date);
      if (!d) return res.status(400).json({ message: 'Invalid date provided' });
      parsedDate = d;
    }

    const finalTotal = totalAmount !== undefined && totalAmount !== null && totalAmount !== ''
      ? round2(totalAmount)
      : round2(amount);
    const finalPaid = paidAmount !== undefined && paidAmount !== null && paidAmount !== ''
      ? round2(paidAmount)
      : (paymentStatus === 'Pending' ? 0 : round2(amount));
    const finalPending = pendingAmount !== undefined && pendingAmount !== null && pendingAmount !== ''
      ? round2(pendingAmount)
      : Math.max(0, round2(finalTotal - finalPaid));

    const newTransaction = new Transaction({
      date: parsedDate,
      description: description.trim(),
      category: typeof category === 'string' && category.trim() ? category.trim() : (isWholesale ? 'Purchase' : 'Others'),
      type: type || 'Debit',
      amount: isWholesale ? finalPaid : round2(amount),
      isHandCash: !!isHandCash,
      isWholesalePurchase: isWholesale,
      sellerName: typeof sellerName === 'string' && sellerName.trim() ? sellerName.trim() : undefined,
      quantity: quantity !== undefined && isFinitePositive(quantity) ? Number(quantity) : undefined,
      unitPrice: unitPrice !== undefined && isFiniteNonNegative(unitPrice) ? Number(unitPrice) : undefined,
      totalAmount: isWholesale ? finalTotal : undefined,
      paidAmount: isWholesale ? finalPaid : undefined,
      pendingAmount: isWholesale ? finalPending : undefined,
      paymentStatus: paymentStatus || (isWholesale ? (finalPending > 0 ? (finalPaid > 0 ? 'Partial' : 'Pending') : 'Done') : 'Done'),
      billNumber: typeof billNumber === 'string' ? billNumber.trim() : '',
      wholesalePurchaseId: isValidObjectId(wholesalePurchaseId) ? wholesalePurchaseId : undefined
    });

    const savedTransaction = await newTransaction.save();

    // If this is a wholesale purchase submitted via transactions route and not yet linked to WholesalePurchase
    if (isWholesale && !wholesalePurchaseId) {
      try {
        const cleanDesc = description
          .replace(/^\[Wholesale:\s*[^\]]+\]\s*/gi, '')
          .replace(/\s*\(\d+(?:\.\d+)?\s*pcs\s*@\s*₹?\d+(?:\.\d+)?\)$/gi, '')
          .trim();

        const rawSeller = typeof sellerName === 'string' ? sellerName.trim() : '';
        const isDev = rawSeller.toLowerCase() === 'dev';
        const isSneh = rawSeller.toLowerCase() === 'sneh';
        const canonicalSeller = isDev ? 'Dev' : (isSneh ? 'Sneh' : 'Other');
        const customSeller = isDev || isSneh ? '' : (rawSeller !== 'Other' ? rawSeller : '');

        const wp = new WholesalePurchase({
          sellerName: canonicalSeller,
          customSellerName: customSeller,
          description: cleanDesc || description.trim(),
          quantity: isFinitePositive(quantity) ? Number(quantity) : 1,
          unitPrice: isFinitePositive(unitPrice) ? Number(unitPrice) : (finalTotal || 1),
          totalAmount: finalTotal || 1,
          date: savedTransaction.date,
          paymentStatus: savedTransaction.paymentStatus || 'Done',
          paidAmount: finalPaid,
          pendingAmount: finalPending,
          paymentMode: isHandCash ? 'Cash' : 'Bank',
          billNumber: typeof billNumber === 'string' ? billNumber.trim() : '',
          notes: typeof notes === 'string' ? notes.trim() : '',
          linkedTransactionId: savedTransaction._id,
          paymentHistory: finalPaid > 0
            ? [{ amount: finalPaid, paymentMode: isHandCash ? 'Cash' : 'Bank', date: savedTransaction.date, notes: 'Initial purchase payment' }]
            : []
        });
        const savedWp = await wp.save();
        savedTransaction.wholesalePurchaseId = savedWp._id;
        await savedTransaction.save();
      } catch (wpErr) {
        console.warn('Could not auto-create WholesalePurchase in fallback route:', wpErr.message);
      }
    }

    res.status(201).json(savedTransaction);
  } catch (error) {
    res.status(400).json({ message: 'Error saving transaction', error: error.message });
  }
});

// PUT (update) an existing transaction
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid transaction ID' });
    }

    const existing = await Transaction.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    const {
      date,
      description,
      category,
      type,
      amount,
      isHandCash,
      isWholesalePurchase,
      sellerName,
      quantity,
      unitPrice,
      totalAmount,
      paidAmount,
      pendingAmount,
      paymentStatus,
      billNumber,
      notes,
      wholesalePurchaseId
    } = req.body || {};

    if (description !== undefined && (typeof description !== 'string' || description.trim() === '')) {
      return res.status(400).json({ message: 'Description cannot be empty' });
    }

    const effectiveWholesale = isWholesalePurchase !== undefined
      ? !!isWholesalePurchase
      : (existing.isWholesalePurchase || category === 'Wholesale Purchase' || existing.category === 'Wholesale Purchase');

    if (amount !== undefined) {
      if (effectiveWholesale ? !isFiniteNonNegative(amount) : !isFinitePositive(amount)) {
        return res.status(400).json({
          message: effectiveWholesale ? 'Amount must be a valid non-negative number' : 'Amount must be greater than 0'
        });
      }
    }
    if (paidAmount !== undefined && !isFiniteNonNegative(paidAmount)) {
      return res.status(400).json({ message: 'Paid amount cannot be negative' });
    }

    const updatePayload = {};
    if (date !== undefined) {
      const parsedDate = parseValidDate(date);
      if (!parsedDate) return res.status(400).json({ message: 'Invalid date provided' });
      updatePayload.date = parsedDate;
    }
    if (description !== undefined) updatePayload.description = description.trim();
    if (category !== undefined && typeof category === 'string') updatePayload.category = category.trim();
    if (type !== undefined) updatePayload.type = type;
    if (amount !== undefined) updatePayload.amount = round2(amount);
    if (paidAmount !== undefined && (effectiveWholesale || category === 'Purchase' || existing.category === 'Purchase')) {
      updatePayload.amount = round2(paidAmount);
    }
    if (isHandCash !== undefined) updatePayload.isHandCash = !!isHandCash;
    if (isWholesalePurchase !== undefined) updatePayload.isWholesalePurchase = !!isWholesalePurchase;
    if (sellerName !== undefined && typeof sellerName === 'string') updatePayload.sellerName = sellerName.trim();
    if (quantity !== undefined && isFinitePositive(quantity)) updatePayload.quantity = Number(quantity);
    if (unitPrice !== undefined && isFiniteNonNegative(unitPrice)) updatePayload.unitPrice = Number(unitPrice);
    if (totalAmount !== undefined && isFiniteNonNegative(totalAmount)) updatePayload.totalAmount = round2(totalAmount);
    if (paidAmount !== undefined) updatePayload.paidAmount = round2(paidAmount);
    if (pendingAmount !== undefined && isFiniteNonNegative(pendingAmount)) updatePayload.pendingAmount = round2(pendingAmount);
    if (paymentStatus !== undefined) updatePayload.paymentStatus = paymentStatus;
    if (billNumber !== undefined && typeof billNumber === 'string') updatePayload.billNumber = billNumber.trim();
    if (wholesalePurchaseId !== undefined && isValidObjectId(wholesalePurchaseId)) {
      updatePayload.wholesalePurchaseId = wholesalePurchaseId;
    }

    const updatedTransaction = await Transaction.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    );

    // Synchronize linked WholesalePurchase if present
    const targetWpId = updatedTransaction.wholesalePurchaseId;
    if (targetWpId) {
      try {
        const wpUpdate = {};
        if (date !== undefined) wpUpdate.date = updatePayload.date;
        if (description !== undefined) {
          wpUpdate.description = description
            .replace(/^\[Wholesale:\s*[^\]]+\]\s*/gi, '')
            .replace(/\s*\(\d+(?:\.\d+)?\s*pcs\s*@\s*₹?\d+(?:\.\d+)?\)$/gi, '')
            .trim();
        }
        if (sellerName !== undefined && typeof sellerName === 'string') {
          const s = sellerName.trim();
          const isDev = s.toLowerCase() === 'dev';
          const isSneh = s.toLowerCase() === 'sneh';
          wpUpdate.sellerName = isDev ? 'Dev' : (isSneh ? 'Sneh' : 'Other');
          if (!isDev && !isSneh && s !== 'Other') {
            wpUpdate.customSellerName = s;
          }
        }
        if (updatePayload.quantity !== undefined) wpUpdate.quantity = updatePayload.quantity;
        if (updatePayload.unitPrice !== undefined) wpUpdate.unitPrice = updatePayload.unitPrice;
        if (updatePayload.totalAmount !== undefined) wpUpdate.totalAmount = updatePayload.totalAmount;
        if (updatePayload.paidAmount !== undefined) wpUpdate.paidAmount = updatePayload.paidAmount;
        else if (updatePayload.amount !== undefined && effectiveWholesale) wpUpdate.paidAmount = updatePayload.amount;
        if (updatePayload.pendingAmount !== undefined) wpUpdate.pendingAmount = updatePayload.pendingAmount;
        if (paymentStatus !== undefined) wpUpdate.paymentStatus = paymentStatus === 'Paid' ? 'Done' : paymentStatus;
        if (billNumber !== undefined) wpUpdate.billNumber = updatePayload.billNumber;
        if (isHandCash !== undefined) wpUpdate.paymentMode = isHandCash ? 'Cash' : 'Bank';
        if (notes !== undefined && typeof notes === 'string') wpUpdate.notes = notes.trim();

        if (Object.keys(wpUpdate).length > 0) {
          await WholesalePurchase.findByIdAndUpdate(targetWpId, { $set: wpUpdate });
        }
      } catch (syncErr) {
        console.warn('Could not sync update to WholesalePurchase:', syncErr.message);
      }
    }

    res.json(updatedTransaction);
  } catch (error) {
    res.status(400).json({ message: 'Error updating transaction', error: error.message });
  }
});

// DELETE a transaction
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid transaction ID' });
    }

    const deletedTransaction = await Transaction.findByIdAndDelete(id);
    if (!deletedTransaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    try {
      if (deletedTransaction.wholesalePurchaseId) {
        await WholesalePurchase.findByIdAndDelete(deletedTransaction.wholesalePurchaseId);
      }
      await WholesalePurchase.deleteMany({ linkedTransactionId: id });
    } catch (wpErr) {
      console.warn('Could not delete linked WholesalePurchase on transaction delete:', wpErr.message);
    }

    res.json({ message: 'Transaction successfully deleted', id });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting transaction', error: error.message });
  }
});

export default router;
