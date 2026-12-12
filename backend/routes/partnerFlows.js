import express from 'express';
import PartnerFlow from '../models/PartnerFlow.js';
import {
  round2,
  isFinitePositive,
  isValidObjectId,
  parseValidDate,
  parseStartEndBounds
} from '../utils/validation.js';

const router = express.Router();

// GET partner flows (with optional date filtering and pagination)
router.get('/', async (req, res) => {
  try {
    const { page, limit, startDate, endDate, partnerName, type, withMeta } = req.query;
    const filter = {};

    if (startDate || endDate) {
      const { start, end } = parseStartEndBounds(startDate, endDate);
      if (start || end) {
        filter.date = {};
        if (start) filter.date.$gte = start;
        if (end) filter.date.$lte = end;
      }
    }
    if (typeof partnerName === 'string' && partnerName.trim()) filter.partnerName = partnerName.trim();
    if (typeof type === 'string' && type.trim()) filter.type = type.trim();

    let query = PartnerFlow.find(filter).sort({ date: -1, createdAt: -1 });

    if (limit !== undefined && Number(limit) > 0) {
      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(500, Math.max(1, Number(limit)));
      const skip = (pageNum - 1) * limitNum;

      if (withMeta === 'true') {
        const [flows, totalCount] = await Promise.all([
          query.skip(skip).limit(limitNum),
          PartnerFlow.countDocuments(filter)
        ]);
        return res.json({
          flows,
          totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
          currentPage: pageNum
        });
      }

      query = query.skip(skip).limit(limitNum);
    }

    const flows = await query;
    res.json(flows);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving partner flows', error: error.message });
  }
});

// POST a new partner flow
router.post('/', async (req, res) => {
  try {
    const { date, partnerName, type, amount, description } = req.body || {};

    if (typeof partnerName !== 'string' || partnerName.trim() === '') {
      return res.status(400).json({ message: 'Partner name is required' });
    }
    if (typeof description !== 'string' || description.trim() === '') {
      return res.status(400).json({ message: 'Description is required' });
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

    const newFlow = new PartnerFlow({
      date: parsedDate,
      partnerName: partnerName.trim(),
      type,
      amount: round2(amount),
      description: description.trim()
    });

    const saved = await newFlow.save();
    res.status(201).json(saved);
  } catch (error) {
    res.status(400).json({ message: 'Error saving partner flow', error: error.message });
  }
});

// PUT (update) an existing partner flow
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid partner flow ID' });
    }

    const { date, partnerName, type, amount, description } = req.body || {};

    if (partnerName !== undefined && (typeof partnerName !== 'string' || partnerName.trim() === '')) {
      return res.status(400).json({ message: 'Partner name cannot be empty' });
    }
    if (description !== undefined && (typeof description !== 'string' || description.trim() === '')) {
      return res.status(400).json({ message: 'Description cannot be empty' });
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
    if (partnerName !== undefined) updatePayload.partnerName = partnerName.trim();
    if (type !== undefined) updatePayload.type = type;
    if (amount !== undefined) updatePayload.amount = round2(amount);
    if (description !== undefined) updatePayload.description = description.trim();

    const updated = await PartnerFlow.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ message: 'Partner flow not found' });
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: 'Error updating partner flow', error: error.message });
  }
});

// DELETE a partner flow
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid partner flow ID' });
    }

    const deleted = await PartnerFlow.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Partner flow not found' });
    }

    res.json({ message: 'Partner flow successfully deleted', id });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting partner flow', error: error.message });
  }
});

export default router;
