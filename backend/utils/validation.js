import mongoose from 'mongoose';

/**
 * Safely escape regular expression special characters to prevent ReDoS & regex injection
 */
export const escapeRegex = (str) => {
  return String(str).replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
};

/**
 * Round monetary amount to 2 decimal places accurately
 */
export const round2 = (num) => {
  const n = Number(num);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

/**
 * Check if value is a finite number > 0
 */
export const isFinitePositive = (val) => {
  if (val === undefined || val === null || val === '') return false;
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
};

/**
 * Check if value is a finite number >= 0
 */
export const isFiniteNonNegative = (val) => {
  if (val === undefined || val === null || val === '') return false;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0;
};

/**
 * Validate MongoDB ObjectId string
 */
export const isValidObjectId = (id) => {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
};

/**
 * Parse a date input safely; returns Date or null if invalid
 */
export const parseValidDate = (input) => {
  if (!input) return null;
  const str = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
    if (!isNaN(dt.getTime())) return dt;
    return null;
  }
  const dt = new Date(input);
  return isNaN(dt.getTime()) ? null : dt;
};

/**
 * Build start/end Date bounds for YYYY-MM-DD or ISO date strings without timezone day-shift
 */
export const parseStartEndBounds = (startDate, endDate) => {
  let start = null;
  let end = null;

  if (startDate) {
    const str = String(startDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-').map(Number);
      start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
    } else {
      const dt = new Date(startDate);
      if (!isNaN(dt.getTime())) {
        dt.setUTCHours(0, 0, 0, 0);
        start = dt;
      }
    }
  }

  if (endDate) {
    const str = String(endDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-').map(Number);
      end = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
    } else {
      const dt = new Date(endDate);
      if (!isNaN(dt.getTime())) {
        dt.setUTCHours(23, 59, 59, 999);
        end = dt;
      }
    }
  }

  return { start, end };
};

/**
 * Check if a transaction category represents an internal cash/bank transfer (non-P&L)
 */
export const isInternalTransferCategory = (cat) => {
  const c = String(cat || '').toLowerCase().trim();
  return (
    c === 'atm cash withdrawal' ||
    c === 'cash transfer' ||
    c === 'internal transfer' ||
    c === 'transfer'
  );
};

/**
 * Check if a transaction category represents COGS / inventory purchases
 */
export const isPurchaseCategory = (cat) => {
  const c = String(cat || '').toLowerCase().trim();
  return (
    c === 'purchase' ||
    c === 'stock' ||
    c === 'purchases' ||
    c === 'raw materials' ||
    c === 'wholesale purchase' ||
    c.includes('wholesale')
  );
};
