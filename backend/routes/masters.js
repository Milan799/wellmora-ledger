import express from 'express';
import Settings from '../models/Settings.js';
import Transaction from '../models/Transaction.js';
import PartnerFlow from '../models/PartnerFlow.js';
import WholesalePurchase from '../models/WholesalePurchase.js';

const router = express.Router();

export const DEFAULT_MASTERS = {
  suppliers: ['Dev', 'Sneh'],
  partners: ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'],
  categories: ['Sales', 'Purchase', 'Logistics', 'Marketing', 'Office Expense', 'ATM Cash Withdrawal', 'Others']
};

const VALID_TYPES = ['suppliers', 'partners', 'categories'];

function normalizeList(arr = []) {
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    if (typeof raw !== 'string') continue;
    const val = raw.trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

export async function getPersistedMasters() {
  const doc = await Settings.findOne({ key: 'appMasters' }).lean();
  const saved = doc?.value || {};
  return {
    suppliers: normalizeList(Array.isArray(saved.suppliers) && saved.suppliers.length > 0 ? saved.suppliers : DEFAULT_MASTERS.suppliers),
    partners: normalizeList(Array.isArray(saved.partners) && saved.partners.length > 0 ? saved.partners : DEFAULT_MASTERS.partners),
    categories: normalizeList(Array.isArray(saved.categories) && saved.categories.length > 0 ? saved.categories : DEFAULT_MASTERS.categories)
  };
}

async function savePersistedMasters(masters) {
  const payload = {
    suppliers: normalizeList(masters.suppliers),
    partners: normalizeList(masters.partners),
    categories: normalizeList(masters.categories)
  };
  const updated = await Settings.findOneAndUpdate(
    { key: 'appMasters' },
    { key: 'appMasters', value: payload },
    { upsert: true, new: true }
  ).lean();
  return updated.value;
}

// GET /api/masters - Return dynamic Suppliers, Partners, and Categories merged with existing DB records
router.get('/', async (req, res, next) => {
  try {
    const [base, dbCats, dbPartners, dbSellers, dbCustomSellers] = await Promise.all([
      getPersistedMasters(),
      Transaction.distinct('category'),
      PartnerFlow.distinct('partnerName'),
      WholesalePurchase.distinct('sellerName'),
      WholesalePurchase.distinct('customSellerName')
    ]);

    const suppliers = normalizeList([
      ...base.suppliers,
      ...dbSellers.filter(s => s && String(s).toLowerCase() !== 'other'),
      ...dbCustomSellers
    ]);
    const partners = normalizeList([...base.partners, ...dbPartners]);
    const categories = normalizeList([...base.categories, ...dbCats]);

    res.json({
      suppliers,
      partners,
      categories,
      defaults: DEFAULT_MASTERS
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/masters - Replace or update dynamic master lists
router.put('/', async (req, res, next) => {
  try {
    const current = await getPersistedMasters();
    const { suppliers, partners, categories } = req.body || {};

    const nextMasters = {
      suppliers: Array.isArray(suppliers) && suppliers.length > 0 ? suppliers : current.suppliers,
      partners: Array.isArray(partners) && partners.length > 0 ? partners : current.partners,
      categories: Array.isArray(categories) && categories.length > 0 ? categories : current.categories
    };

    const saved = await savePersistedMasters(nextMasters);
    res.json({ message: 'Master lists updated successfully', ...saved });
  } catch (error) {
    next(error);
  }
});

// POST /api/masters/:type - Quick-add a single supplier, partner, or category
router.post('/:type', async (req, res, next) => {
  try {
    const { type } = req.params;
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Invalid master type. Must be suppliers, partners, or categories.' });
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const current = await getPersistedMasters();
    current[type] = normalizeList([...current[type], name]);
    const saved = await savePersistedMasters(current);

    res.status(201).json({ message: `Added "${name}" to ${type}`, ...saved });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/masters/:type/:name - Remove an item from saved master list
router.delete('/:type/:name', async (req, res, next) => {
  try {
    const { type, name } = req.params;
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Invalid master type' });
    }

    const target = decodeURIComponent(name || '').trim().toLowerCase();
    const current = await getPersistedMasters();
    const filtered = current[type].filter(item => item.toLowerCase() !== target);

    if (filtered.length === 0) {
      return res.status(400).json({ message: `At least one item must remain in ${type}.` });
    }

    current[type] = filtered;
    const saved = await savePersistedMasters(current);
    res.json({ message: 'Removed successfully', ...saved });
  } catch (error) {
    next(error);
  }
});

export default router;
