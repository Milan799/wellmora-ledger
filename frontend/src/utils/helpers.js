/**
 * Shared utility helpers for Wellmora Ledger
 * Ensures clean date handling, timezone preservation (local YYYY-MM-DD),
 * internal-transfer classification, and XSS/formula-safe spreadsheet exports.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

const NativeFileExport = registerPlugin('NativeFileExport');

export const isNativeMobileApp = () => {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
};

// Returns current local date in YYYY-MM-DD format (respects user's local timezone like IST UTC+05:30)
export const getTodayLocalDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Formats any date input into YYYY-MM-DD local string
export const toLocalDateString = (dateInput) => {
  if (!dateInput) return getTodayLocalDate();
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim();
  }
  const str = String(dateInput).trim();
  // Preserve explicit YYYY-MM-DD date prefix from ISO timestamps stored at midnight/noon UTC
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoMatch && (str.endsWith('T00:00:00.000Z') || str.endsWith('T12:00:00.000Z') || str.endsWith('T00:00:00Z') || str.endsWith('T12:00:00Z'))) {
    return isoMatch[1];
  }
  const dt = new Date(dateInput);
  if (isNaN(dt.getTime())) return getTodayLocalDate();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Timezone-safe date range matcher using local YYYY-MM-DD comparisons
export const matchesDateRange = (dateInput, dateRange = 'all', startDate = '', endDate = '') => {
  if (!dateRange || dateRange === 'all') return true;
  if (!dateInput) return true;

  const itemStr = toLocalDateString(dateInput);
  const now = new Date();
  const todayStr = getTodayLocalDate();

  if (dateRange === 'today') {
    return itemStr === todayStr;
  }

  if (dateRange === 'week') {
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const weekStr = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
    return itemStr >= weekStr && itemStr <= todayStr;
  }

  if (dateRange === 'month' || dateRange === 'monthly') {
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return itemStr >= monthStart;
  }

  if (dateRange === 'quarter' || dateRange === 'quarterly') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    const qStart = `${now.getFullYear()}-${String(qMonth + 1).padStart(2, '0')}-01`;
    return itemStr >= qStart;
  }

  if (dateRange === 'year' || dateRange === 'yearly') {
    const yStart = `${now.getFullYear()}-01-01`;
    return itemStr >= yStart;
  }

  if (dateRange === 'custom') {
    if (startDate && endDate && startDate > endDate) {
      return itemStr >= endDate && itemStr <= startDate;
    }
    if (startDate && itemStr < startDate) return false;
    if (endDate && itemStr > endDate) return false;
    return true;
  }

  return true;
};

// Check whether a transaction category is an internal cash/bank transfer (non-P&L)
export const isInternalTransferCategory = (cat) => {
  const c = String(cat || '').toLowerCase().trim();
  return (
    c === 'atm cash withdrawal' ||
    c === 'cash transfer' ||
    c === 'internal transfer' ||
    c === 'transfer'
  );
};

// Clean wholesale product description: strips [Wholesale: Seller] and (X pcs @ ₹Y) prefixes/suffixes
export const cleanWholesaleDescription = (desc) => {
  if (!desc) return '';
  return String(desc)
    .replace(/^\[Wholesale:\s*[^\]]+\]\s*/gi, '')
    .replace(/\s*\(\d+(?:\.\d+)?\s*pcs\s*@\s*₹?\d+(?:\.\d+)?\)$/gi, '')
    .replace(/^\[Wholesale:\s*[^\]]+\]\s*/gi, '')
    .trim();
};

// Format a wholesale description for standard ledger / expenses table
export const formatWholesaleLedgerDescription = (seller, description, quantity, unitPrice) => {
  const clean = cleanWholesaleDescription(description);
  const sellerLabel = seller || 'Wholesaler';
  const qty = Number(quantity) || 1;
  const price = Number(unitPrice) || 0;
  return `[Wholesale: ${sellerLabel}] ${clean} (${qty} pcs @ ₹${price})`;
};

// Format INR currency
export const formatCurrencyINR = (val) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(val || 0);
};

// Robust display date formatting (e.g. "28 Sep 2026")
export const formatDisplayDate = (dateInput) => {
  if (!dateInput) return 'N/A';
  try {
    const str = String(dateInput).trim();
    if (str.includes('T')) {
      const [datePart] = str.split('T');
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        const [y, m, d] = datePart.split('-').map(Number);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${d} ${months[m - 1]} ${y}`;
      }
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-').map(Number);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${d} ${months[m - 1]} ${y}`;
    }
    const dt = new Date(dateInput);
    if (isNaN(dt.getTime())) return 'N/A';
    return dt.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch (e) {
    return 'N/A';
  }
};

// Escape HTML entities to prevent XSS inside exported HTML tables
export const escapeHtml = (val) => {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Neutralize spreadsheet formula injection for string cells while preserving numeric cells
export const sanitizeSpreadsheetCell = (val) => {
  if (typeof val === 'number') return String(val);
  const str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
};

let exportToastTimer = null;

const removeExistingExportToast = () => {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('wm-native-export-toast');
  if (existing) existing.remove();
  if (exportToastTimer) {
    clearTimeout(exportToastTimer);
    exportToastTimer = null;
  }
};

const showNativeExportToast = ({ filename, mimeType, location, isError = false, errorMessage = '' }) => {
  if (typeof document === 'undefined') return;
  removeExistingExportToast();

  const toast = document.createElement('div');
  toast.id = 'wm-native-export-toast';
  toast.setAttribute('role', 'status');
  toast.style.cssText = [
    'position: fixed',
    'left: 12px',
    'right: 12px',
    'bottom: calc(env(safe-area-inset-bottom, 0px) + 16px)',
    'max-width: 440px',
    'margin: 0 auto',
    'z-index: 99999',
    'border-radius: 16px',
    'padding: 12px 14px',
    'box-shadow: 0 18px 38px rgba(15, 23, 42, 0.35)',
    'border: 1px solid ' + (isError ? 'rgba(244, 63, 94, 0.45)' : 'rgba(16, 185, 129, 0.45)'),
    'background: #0f172a',
    'color: #f8fafc',
    'font-family: system-ui, -apple-system, sans-serif',
    'display: flex',
    'flex-direction: column',
    'gap: 10px'
  ].join(';');

  const topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:10px;';

  const textWrap = document.createElement('div');
  textWrap.style.cssText = 'min-width:0;flex:1;';

  const titleEl = document.createElement('div');
  titleEl.style.cssText = 'font-size:12px;font-weight:800;color:' + (isError ? '#fda4af' : '#6ee7b7') + ';';
  titleEl.textContent = isError ? 'Download Failed' : 'Saved to Downloads';

  const subEl = document.createElement('div');
  subEl.style.cssText = 'font-size:11px;font-weight:600;color:#cbd5e1;margin-top:2px;word-break:break-word;';
  subEl.textContent = isError
    ? (errorMessage || 'Unable to export file on this device.')
    : (location || filename);

  textWrap.appendChild(titleEl);
  textWrap.appendChild(subEl);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.style.cssText = 'background:transparent;border:none;color:#94a3b8;font-size:18px;line-height:1;padding:2px 6px;cursor:pointer;';
  closeBtn.onclick = removeExistingExportToast;

  topRow.appendChild(textWrap);
  topRow.appendChild(closeBtn);
  toast.appendChild(topRow);

  if (!isError) {
    const actionsRow = document.createElement('div');
    actionsRow.style.cssText = 'display:flex;align-items:center;gap:8px;';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.textContent = 'Open File';
    openBtn.style.cssText = 'flex:1;padding:8px 12px;border-radius:10px;border:none;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;';
    openBtn.onclick = async () => {
      try {
        await NativeFileExport.openFile({ filename, mimeType });
      } catch (err) {
        alert(err?.message || 'No app found to open this file. Try Share instead.');
      }
    };

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.textContent = 'Share';
    shareBtn.style.cssText = 'flex:1;padding:8px 12px;border-radius:10px;border:1px solid rgba(148, 163, 184, 0.35);background:rgba(255, 255, 255, 0.08);color:#f8fafc;font-size:12px;font-weight:700;cursor:pointer;';
    shareBtn.onclick = async () => {
      try {
        await NativeFileExport.shareFile({ filename, mimeType });
      } catch (err) {
        alert(err?.message || 'Unable to share file.');
      }
    };

    actionsRow.appendChild(openBtn);
    actionsRow.appendChild(shareBtn);
    toast.appendChild(actionsRow);
  }

  document.body.appendChild(toast);
  exportToastTimer = setTimeout(removeExistingExportToast, 10000);
};

// Cross-platform file downloader (Native Capacitor Android/iOS + Web Browser)
export const saveExportedFile = async ({ filename, mimeType, textData = null, base64Data = null }) => {
  if (isNativeMobileApp()) {
    try {
      const res = await NativeFileExport.saveFile({
        filename,
        mimeType,
        ...(base64Data !== null ? { base64Data } : { textData })
      });
      showNativeExportToast({
        filename: res?.filename || filename,
        mimeType: res?.mimeType || mimeType,
        location: res?.location || `Downloads/${filename}`
      });
      return res;
    } catch (err) {
      console.error('Native mobile export failed:', err);
      showNativeExportToast({
        filename,
        mimeType,
        isError: true,
        errorMessage: err?.message || 'Could not save file to device Downloads.'
      });
      throw err;
    }
  }

  // Standard Web Browser download via Blob URL
  let blob;
  if (base64Data !== null) {
    const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const binary = atob(rawBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    blob = new Blob([bytes], { type: mimeType });
  } else {
    blob = new Blob([textData ?? ''], { type: mimeType });
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, filename };
};

// Safe MS Excel HTML Table Exporter with cleanup
export const exportTableToExcel = ({ headers, rows, filename, sheetName = 'Report', title = '' }) => {
  const safeSheet = escapeHtml(sheetName);
  const titleHtml = title
    ? `<h2 style="font-family: Arial; color: #4f46e5;">${escapeHtml(title)}</h2><p style="font-family: Arial; font-size: 12px; color: #64748b;">Report Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))}</p>`
    : '';

  const htmlContent = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="content-type" content="text/html; charset=UTF-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>${safeSheet}</x:Name>
              <x:WorksheetOptions>
                <x:DisplayGridlines/>
              </x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
    </head>
    <body>
      ${titleHtml}
      <table border="1" style="border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12px;">
        <thead>
          <tr style="background-color: #6366f1; color: white; font-weight: bold;">
            ${headers.map(h => `<th style="padding: 8px;">${escapeHtml(h)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows.map(row => `<tr>${row.map(cell => `<td style="padding: 6px;">${escapeHtml(sanitizeSpreadsheetCell(cell))}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </body>
    </html>
  `;

  return saveExportedFile({
    filename,
    mimeType: 'application/vnd.ms-excel;charset=utf-8;',
    textData: htmlContent
  });
};

// Safe CSV Exporter with BOM and formula-injection protection
export const exportTableToCsv = ({ headers, rows, filename }) => {
  const formatCsvCell = (val) => {
    const safe = sanitizeSpreadsheetCell(val);
    if (typeof val === 'number') return String(val);
    return `"${String(safe).replace(/"/g, '""')}"`;
  };
  const csvLines = [
    headers.map(h => formatCsvCell(h)).join(','),
    ...rows.map(r => r.map(c => formatCsvCell(c)).join(','))
  ].join('\n');

  return saveExportedFile({
    filename,
    mimeType: 'text/csv;charset=utf-8;',
    textData: '\uFEFF' + csvLines
  });
};
