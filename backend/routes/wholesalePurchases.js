import express from 'express';
import WholesalePurchase from '../models/WholesalePurchase.js';
import Transaction from '../models/Transaction.js';
import {
  escapeRegex,
  round2,
  isFinitePositive,
  isFiniteNonNegative,
  isValidObjectId,
  parseValidDate,
  parseStartEndBounds
} from '../utils/validation.js';

const router = express.Router();

function resolveCanonicalSeller(sellerName, customSellerName) {
  const effectiveSeller = (typeof sellerName === 'string' ? sellerName : '').trim();
  let canonicalSeller = 'Other';
  let canonicalCustomSeller = typeof customSellerName === 'string' ? customSellerName.trim() : '';

  if (effectiveSeller.toLowerCase() === 'dev') {
    canonicalSeller = 'Dev';
    canonicalCustomSeller = '';
  } else if (effectiveSeller.toLowerCase() === 'sneh') {
    canonicalSeller = 'Sneh';
    canonicalCustomSeller = '';
  } else if (effectiveSeller.toLowerCase() === 'other') {
    canonicalSeller = 'Other';
  } else {
    canonicalSeller = 'Other';
    if (!canonicalCustomSeller) {
      canonicalCustomSeller = effectiveSeller;
    }
  }
  return { canonicalSeller, canonicalCustomSeller };
}

function getDisplaySeller(purchase) {
  return purchase.sellerName === 'Other' && purchase.customSellerName
    ? purchase.customSellerName
    : purchase.sellerName;
}

async function syncLinkedTransaction(purchase) {
  const displaySeller = getDisplaySeller(purchase);
  const txPayload = {
    date: purchase.date,
    description: `[Wholesale: ${displaySeller}] ${purchase.description} (${purchase.quantity} pcs @ ₹${purchase.unitPrice})`,
    category: 'Purchase',
    type: 'Debit',
    amount: round2(purchase.paidAmount),
    isHandCash: (purchase.paymentMode || '').toLowerCase().includes('cash'),
    isWholesalePurchase: true,
    sellerName: displaySeller,
    quantity: purchase.quantity,
    unitPrice: purchase.unitPrice,
    totalAmount: round2(purchase.totalAmount),
    paidAmount: round2(purchase.paidAmount),
    pendingAmount: round2(purchase.pendingAmount),
    paymentStatus: purchase.paymentStatus,
    billNumber: purchase.billNumber || '',
    wholesalePurchaseId: purchase._id
  };

  if (purchase.linkedTransactionId) {
    const updatedTx = await Transaction.findByIdAndUpdate(
      purchase.linkedTransactionId,
      { $set: txPayload },
      { new: true }
    );
    if (updatedTx) return updatedTx;
  }

  const newTx = new Transaction(txPayload);
  const savedTx = await newTx.save();
  purchase.linkedTransactionId = savedTx._id;
  await purchase.save();
  return savedTx;
}

// GET all wholesale purchases with optional filtering
router.get('/', async (req, res) => {
  try {
    const { sellerName, paymentStatus, startDate, endDate, search } = req.query;
    const filter = {};

    if (typeof sellerName === 'string' && sellerName.trim() && sellerName !== 'All') {
      filter.sellerName = new RegExp(`^${escapeRegex(sellerName.trim())}$`, 'i');
    }

    if (typeof paymentStatus === 'string' && paymentStatus !== 'All') {
      if (paymentStatus === 'Done' || paymentStatus === 'Paid') {
        filter.paymentStatus = { $in: ['Done', 'Paid'] };
      } else {
        filter.paymentStatus = paymentStatus;
      }
    }

    if (startDate || endDate) {
      const { start, end } = parseStartEndBounds(startDate, endDate);
      if (start || end) {
        filter.date = {};
        if (start) filter.date.$gte = start;
        if (end) filter.date.$lte = end;
      }
    }

    if (typeof search === 'string' && search.trim()) {
      const q = escapeRegex(search.trim());
      filter.$or = [
        { description: { $regex: q, $options: 'i' } },
        { sellerName: { $regex: q, $options: 'i' } },
        { customSellerName: { $regex: q, $options: 'i' } },
        { billNumber: { $regex: q, $options: 'i' } },
        { notes: { $regex: q, $options: 'i' } }
      ];
    }

    const purchases = await WholesalePurchase.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(purchases);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving wholesale purchases', error: error.message });
  }
});

// GET single wholesale purchase by ID
router.get('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid wholesale purchase ID' });
    }
    const purchase = await WholesalePurchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ message: 'Wholesale purchase not found' });
    }
    res.json(purchase);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving purchase', error: error.message });
  }
});

// POST a new wholesale purchase
router.post('/', async (req, res) => {
  try {
    const {
      sellerName,
      customSellerName,
      description,
      quantity,
      unitPrice,
      totalAmount,
      date,
      paymentStatus,
      paidAmount,
      paymentMode,
      billNumber,
      notes
    } = req.body || {};

    const effectiveSeller = (typeof sellerName === 'string' ? sellerName : '').trim();
    if (!effectiveSeller) {
      return res.status(400).json({ message: 'Seller name is required' });
    }

    const { canonicalSeller, canonicalCustomSeller } = resolveCanonicalSeller(sellerName, customSellerName);
    if (canonicalSeller === 'Other' && !canonicalCustomSeller) {
      return res.status(400).json({ message: 'Please specify wholesaler name for Other seller' });
    }

    if (typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ message: 'Product / Goods description is required' });
    }

    if (!isFinitePositive(quantity)) {
      return res.status(400).json({ message: 'Quantity bought must be a valid number greater than 0' });
    }
    const parsedQty = Number(quantity);

    if (!isFinitePositive(unitPrice)) {
      return res.status(400).json({ message: 'Price of product must be a valid number greater than 0' });
    }
    const parsedPrice = Number(unitPrice);

    const calculatedTotal = round2(parsedQty * parsedPrice);
    const finalTotal = totalAmount !== undefined && totalAmount !== null && totalAmount !== ''
      ? round2(totalAmount)
      : calculatedTotal;
    if (!isFinitePositive(finalTotal)) {
      return res.status(400).json({ message: 'Total amount must be greater than 0' });
    }

    let normalizedStatus = (typeof paymentStatus === 'string' ? paymentStatus : 'Pending').trim();
    if (normalizedStatus === 'Paid') normalizedStatus = 'Done';
    if (!['Done', 'Pending', 'Partial'].includes(normalizedStatus)) {
      return res.status(400).json({ message: 'Payment status must be Done, Pending, or Partial' });
    }

    let finalPaid = paidAmount !== undefined && paidAmount !== null && paidAmount !== '' ? round2(paidAmount) : 0;
    if (!isFiniteNonNegative(paidAmount !== undefined && paidAmount !== null && paidAmount !== '' ? paidAmount : 0)) {
      return res.status(400).json({ message: 'Paid amount cannot be negative' });
    }

    if (normalizedStatus === 'Done') {
      finalPaid = finalTotal;
    } else if (normalizedStatus === 'Pending') {
      finalPaid = 0;
    } else if (normalizedStatus === 'Partial') {
      if (finalPaid <= 0) {
        return res.status(400).json({ message: 'For partial payment, paid amount must be greater than 0' });
      }
      if (finalPaid >= finalTotal) {
        normalizedStatus = 'Done';
        finalPaid = finalTotal;
      }
    }

    if (finalPaid > finalTotal) {
      return res.status(400).json({
        message: `Paid amount (₹${finalPaid}) cannot exceed total product cost (₹${finalTotal})`
      });
    }

    const finalPending = Math.max(0, round2(finalTotal - finalPaid));

    let purchaseDate = new Date();
    if (date) {
      const parsedDate = parseValidDate(date);
      if (!parsedDate) {
        return res.status(400).json({ message: 'Invalid purchase date provided' });
      }
      purchaseDate = parsedDate;
    }

    const mode = typeof paymentMode === 'string' && paymentMode.trim() ? paymentMode.trim() : 'Cash';
    const paymentHistory = finalPaid > 0
      ? [{ amount: finalPaid, paymentMode: mode, date: purchaseDate, notes: 'Initial purchase payment' }]
      : [];

    const newPurchase = new WholesalePurchase({
      sellerName: canonicalSeller,
      customSellerName: canonicalCustomSeller,
      description: description.trim(),
      quantity: parsedQty,
      unitPrice: parsedPrice,
      totalAmount: finalTotal,
      date: purchaseDate,
      paymentStatus: normalizedStatus,
      paidAmount: finalPaid,
      pendingAmount: finalPending,
      paymentMode: mode,
      billNumber: typeof billNumber === 'string' ? billNumber.trim() : '',
      notes: typeof notes === 'string' ? notes.trim() : '',
      paymentHistory
    });

    const savedPurchase = await newPurchase.save();

    try {
      await syncLinkedTransaction(savedPurchase);
    } catch (txErr) {
      console.warn('Could not auto-link Transaction for wholesale purchase:', txErr.message);
    }

    res.status(201).json(savedPurchase);
  } catch (error) {
    res.status(400).json({ message: 'Error saving wholesale purchase', error: error.message });
  }
});

// POST /settle-seller: Batch settle all pending/partial bills for a wholesaler
router.post('/settle-seller', async (req, res) => {
  try {
    const { sellerName, paymentMode, notes } = req.body || {};
    if (typeof sellerName !== 'string' || !sellerName.trim()) {
      return res.status(400).json({ message: 'Seller name is required' });
    }
    const target = sellerName.trim();
    const mode = typeof paymentMode === 'string' && paymentMode.trim() ? paymentMode.trim() : 'Cash';

    const query = {
      pendingAmount: { $gt: 0 },
      $or: [
        { sellerName: new RegExp(`^${escapeRegex(target)}$`, 'i') },
        { customSellerName: new RegExp(`^${escapeRegex(target)}$`, 'i') }
      ]
    };

    const pendingPurchases = await WholesalePurchase.find(query);
    if (pendingPurchases.length === 0) {
      return res.status(404).json({ message: `No pending wholesale purchases found for ${target}` });
    }

    const updatedPurchases = [];
    let totalSettled = 0;

    for (const purchase of pendingPurchases) {
      const rem = round2(purchase.totalAmount - purchase.paidAmount);
      if (rem <= 0) continue;

      purchase.paidAmount = round2(purchase.totalAmount);
      purchase.pendingAmount = 0;
      purchase.paymentStatus = 'Done';
      purchase.paymentMode = mode;
      purchase.paymentHistory.push({
        amount: rem,
        paymentMode: mode,
        date: new Date(),
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : `Bulk settlement for ${target}`
      });
      if (typeof notes === 'string' && notes.trim()) {
        purchase.notes = purchase.notes
          ? `${purchase.notes} | Settled ₹${rem}: ${notes.trim()}`
          : `Settled ₹${rem}: ${notes.trim()}`;
      }

      const saved = await purchase.save();
      await syncLinkedTransaction(saved);
      updatedPurchases.push(saved);
      totalSettled = round2(totalSettled + rem);
    }

    res.json({
      message: `Settled ${updatedPurchases.length} pending bill(s) for ${target} totaling ₹${totalSettled}`,
      settledCount: updatedPurchases.length,
      totalSettled,
      purchases: updatedPurchases
    });
  } catch (error) {
    res.status(400).json({ message: 'Error settling seller balance', error: error.message });
  }
});

// PUT (update) an existing wholesale purchase
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid wholesale purchase ID' });
    }

    const {
      sellerName,
      customSellerName,
      description,
      quantity,
      unitPrice,
      totalAmount,
      date,
      paymentStatus,
      paidAmount,
      paymentMode,
      billNumber,
      notes
    } = req.body || {};

    const existing = await WholesalePurchase.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Wholesale purchase not found' });
    }

    if (sellerName !== undefined) {
      if (typeof sellerName !== 'string' || !sellerName.trim()) {
        return res.status(400).json({ message: 'Seller name cannot be empty' });
      }
      const { canonicalSeller, canonicalCustomSeller } = resolveCanonicalSeller(sellerName, customSellerName);
      existing.sellerName = canonicalSeller;
      existing.customSellerName = canonicalCustomSeller;
    } else if (customSellerName !== undefined) {
      existing.customSellerName = typeof customSellerName === 'string' ? customSellerName.trim() : '';
    }

    if (description !== undefined) {
      if (typeof description !== 'string' || !description.trim()) {
        return res.status(400).json({ message: 'Description cannot be empty' });
      }
      existing.description = description.trim();
    }
    if (quantity !== undefined) {
      if (!isFinitePositive(quantity)) return res.status(400).json({ message: 'Quantity must be greater than 0' });
      existing.quantity = Number(quantity);
    }
    if (unitPrice !== undefined) {
      if (!isFinitePositive(unitPrice)) return res.status(400).json({ message: 'Price of product must be greater than 0' });
      existing.unitPrice = Number(unitPrice);
    }

    const computedTotal = round2(existing.quantity * existing.unitPrice);
    existing.totalAmount = (totalAmount !== undefined && totalAmount !== null && totalAmount !== '')
      ? round2(totalAmount)
      : computedTotal;

    if (!isFinitePositive(existing.totalAmount)) {
      return res.status(400).json({ message: 'Total amount must be greater than 0' });
    }

    if (date !== undefined) {
      const parsedDate = parseValidDate(date);
      if (!parsedDate) return res.status(400).json({ message: 'Invalid date provided' });
      existing.date = parsedDate;
    }
    if (paymentMode !== undefined && typeof paymentMode === 'string' && paymentMode.trim()) {
      existing.paymentMode = paymentMode.trim();
    }
    if (billNumber !== undefined) existing.billNumber = typeof billNumber === 'string' ? billNumber.trim() : '';
    if (notes !== undefined) existing.notes = typeof notes === 'string' ? notes.trim() : '';

    let status = typeof paymentStatus === 'string' ? paymentStatus.trim() : existing.paymentStatus;
    if (status === 'Paid') status = 'Done';
    if (!['Done', 'Pending', 'Partial'].includes(status)) {
      return res.status(400).json({ message: 'Payment status must be Done, Pending, or Partial' });
    }

    let paid = existing.paidAmount;
    if (paidAmount !== undefined && paidAmount !== null && paidAmount !== '') {
      if (!isFiniteNonNegative(paidAmount)) {
        return res.status(400).json({ message: 'Paid amount cannot be negative' });
      }
      paid = round2(paidAmount);
    }

    if (status === 'Done') {
      paid = existing.totalAmount;
    } else if (status === 'Pending') {
      paid = 0;
    } else if (status === 'Partial') {
      if (paid <= 0) return res.status(400).json({ message: 'Paid amount must be > 0 for partial payment' });
      if (paid >= existing.totalAmount) {
        status = 'Done';
        paid = existing.totalAmount;
      }
    }

    if (paid > existing.totalAmount) {
      return res.status(400).json({
        message: `Paid amount (₹${paid}) cannot exceed total product cost (₹${existing.totalAmount})`
      });
    }

    existing.paymentStatus = status;
    existing.paidAmount = paid;
    existing.pendingAmount = Math.max(0, round2(existing.totalAmount - paid));

    const updatedPurchase = await existing.save();

    try {
      await syncLinkedTransaction(updatedPurchase);
    } catch (txErr) {
      console.warn('Could not sync linked Transaction on update:', txErr.message);
    }

    res.json(updatedPurchase);
  } catch (error) {
    res.status(400).json({ message: 'Error updating wholesale purchase', error: error.message });
  }
});

// PATCH pay: Atomically record a quick payment towards an existing pending wholesale purchase
router.patch('/:id/pay', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid wholesale purchase ID' });
    }

    const { paymentAmount, paymentMode, notes } = req.body || {};
    if (!isFinitePositive(paymentAmount)) {
      return res.status(400).json({ message: 'Payment amount must be a valid number greater than 0' });
    }
    const payVal = round2(paymentAmount);

    const existing = await WholesalePurchase.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Wholesale purchase not found' });
    }

    const expectedPrevPaid = round2(existing.paidAmount);
    const newPaid = round2(expectedPrevPaid + payVal);
    if (newPaid > round2(existing.totalAmount)) {
      return res.status(400).json({
        message: `Payment of ₹${payVal} exceeds remaining pending balance of ₹${round2(existing.totalAmount - expectedPrevPaid)}`
      });
    }

    const newPending = Math.max(0, round2(existing.totalAmount - newPaid));
    const newStatus = newPending <= 0 ? 'Done' : 'Partial';
    const nextMode = typeof paymentMode === 'string' && paymentMode.trim() ? paymentMode.trim() : existing.paymentMode;
    const noteText = typeof notes === 'string' ? notes.trim() : '';
    const nextNotes = noteText
      ? (existing.notes ? `${existing.notes} | Paid ₹${payVal}: ${noteText}` : `Paid ₹${payVal}: ${noteText}`)
      : existing.notes;

    // Atomic conditional update prevents concurrent double-payment race condition
    const updatedPurchase = await WholesalePurchase.findOneAndUpdate(
      { _id: id, paidAmount: existing.paidAmount },
      {
        $set: {
          paidAmount: newPaid,
          pendingAmount: newPending,
          paymentStatus: newStatus,
          paymentMode: nextMode,
          notes: nextNotes
        },
        $push: {
          paymentHistory: {
            amount: payVal,
            paymentMode: nextMode,
            date: new Date(),
            notes: noteText
          }
        }
      },
      { new: true }
    );

    if (!updatedPurchase) {
      return res.status(409).json({ message: 'Payment conflict detected. Please refresh and try again.' });
    }

    // Update or create linked Transaction (including isHandCash update!)
    try {
      await syncLinkedTransaction(updatedPurchase);
    } catch (txErr) {
      console.warn('Could not sync linked transaction on payment:', txErr.message);
    }

    res.json(updatedPurchase);
  } catch (error) {
    res.status(400).json({ message: 'Error recording payment', error: error.message });
  }
});

// DELETE a wholesale purchase
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid wholesale purchase ID' });
    }

    const purchase = await WholesalePurchase.findById(id);
    if (!purchase) {
      return res.status(404).json({ message: 'Wholesale purchase not found' });
    }

    try {
      if (purchase.linkedTransactionId) {
        await Transaction.findByIdAndDelete(purchase.linkedTransactionId);
      }
      await Transaction.deleteMany({ wholesalePurchaseId: id });
    } catch (txErr) {
      console.warn('Could not delete linked transaction:', txErr.message);
    }

    await WholesalePurchase.findByIdAndDelete(id);
    res.json({ message: 'Wholesale purchase and linked ledger entry deleted successfully', id });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting wholesale purchase', error: error.message });
  }
});

export default router;
