import React, { useState, useMemo } from 'react';
import { X, Download, Printer, ShieldCheck, Calendar, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import {
  matchesDateRange,
  formatDisplayDate,
  toLocalDateString,
  isNativeMobileApp,
  saveExportedFile
} from '../utils/helpers';

// Sanitize text for standard Type1 Helvetica encoding in jsPDF
const toPdfSafeText = (val) => {
  return String(val ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const formatPdfINR = (val, showSign = false) => {
  const num = Number(val || 0);
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(num));
  if (showSign) {
    return `${num >= 0 ? '+' : '-'}Rs. ${absFormatted}`;
  }
  return `${num < 0 ? '-' : ''}Rs. ${absFormatted}`;
};

export default function PartnerCapitalStatement({
  isOpen,
  onClose,
  partnerTransactions = [],
  partners: masterPartners = [],
  initialPartnerName = 'Milan Javiya'
}) {
  const [selectedPartner, setSelectedPartner] = useState(initialPartnerName);
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const defaultPartners = ['Milan Javiya', 'Krushang Prajapati', 'Umang Prajapati', 'Moksh Shah'];
  const basePartners = (masterPartners && masterPartners.length > 0) ? masterPartners : defaultPartners;
  const partners = Array.from(new Set([
    ...basePartners,
    ...partnerTransactions.map(t => t.partnerName).filter(Boolean)
  ]));

  const currentPartner = partners.includes(selectedPartner) ? selectedPartner : (partners[0] || 'Milan Javiya');

  const docId = useMemo(() => {
    return `STMT-${Date.now().toString().slice(-6)}`;
  }, [isOpen, currentPartner]);

  // Chronological entries + running balance
  const statementRows = useMemo(() => {
    const targetLower = String(currentPartner || '').trim().toLowerCase();
    const filtered = (partnerTransactions || [])
      .filter(t => String(t.partnerName || '').trim().toLowerCase() === targetLower)
      .filter(t => matchesDateRange(t.date || t.createdAt, dateRange, startDate, endDate))
      .sort((a, b) => {
        const da = toLocalDateString(a.date || a.createdAt);
        const db = toLocalDateString(b.date || b.createdAt);
        if (da !== db) return da.localeCompare(db);
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      });

    let running = 0;
    return filtered.map(t => {
      const amt = Number(t.amount || 0);
      const isCredit = t.type === 'Capital Contribution';
      running += isCredit ? amt : -amt;
      return {
        ...t,
        isCredit,
        signedAmount: isCredit ? amt : -amt,
        runningBalance: running
      };
    });
  }, [partnerTransactions, currentPartner, dateRange, startDate, endDate]);

  if (!isOpen) return null;

  const totalContributions = statementRows
    .filter(t => t.isCredit)
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalDrawings = statementRows
    .filter(t => !t.isCredit)
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const netEquity = totalContributions - totalDrawings;

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  const periodLabel = dateRange === 'all'
    ? 'All Historical Flows to Date'
    : dateRange === 'custom'
      ? `${startDate || 'Start'} to ${endDate || 'Present'}`
      : `Current ${dateRange.charAt(0).toUpperCase() + dateRange.slice(1)}`;

  // Pure vector multi-page PDF generator (crisp typography, wrapped text, no oklch/canvas bugs)
  const handleDownloadPDF = async () => {
    setIsExporting(true);
    try {
      const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth(); // 210
      const pageHeight = doc.internal.pageSize.getHeight(); // 297
      const marginL = 14;
      const marginR = 14;
      const contentW = pageWidth - marginL - marginR; // 182

      // Top Header Band
      doc.setFillColor(67, 56, 202); // Indigo-700
      doc.rect(0, 0, pageWidth, 30, 'F');
      doc.setFillColor(109, 40, 217); // Violet accent strip
      doc.rect(0, 28.5, pageWidth, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.setTextColor(255, 255, 255);
      doc.text('WELLMORA ENTERPRISE', marginL, 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(224, 231, 255);
      doc.text('Official Partner Capital & Equity Position Statement', marginL, 19.5);
      doc.text('Business Expense & Partner Ledger System', marginL, 24.5);

      // Right Header Meta + Verified Pill
      doc.setFillColor(16, 185, 129);
      doc.roundedRect(pageWidth - marginR - 32, 7, 32, 6, 3, 3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text('AUDIT VERIFIED', pageWidth - marginR - 16, 11.1, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(224, 231, 255);
      doc.text(`Doc ID: ${docId}`, pageWidth - marginR, 18.5, { align: 'right' });
      doc.text(`Generated: ${toPdfSafeText(formatDisplayDate(new Date()))}`, pageWidth - marginR, 23.5, { align: 'right' });

      // Partner Info Card
      let y = 36;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginL, y, contentW, 20, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('PARTNER FULL NAME', marginL + 5, y + 6);
      doc.text('STATEMENT PERIOD', marginL + 82, y + 6);
      doc.text('TOTAL ENTRIES', marginL + 150, y + 6);

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(toPdfSafeText(currentPartner), marginL + 5, y + 13.5);

      doc.setFontSize(9.5);
      doc.text(toPdfSafeText(periodLabel), marginL + 82, y + 13.5);
      doc.text(String(statementRows.length), marginL + 150, y + 13.5);

      // 3 Summary Cards
      y = 62;
      const gap = 4;
      const cardW = (contentW - gap * 2) / 3;
      const cards = [
        {
          title: 'TOTAL CAPITAL CONTRIBUTED',
          value: formatPdfINR(totalContributions),
          fill: [236, 253, 245],
          border: [167, 243, 208],
          labelColor: [6, 95, 70],
          valColor: [4, 120, 87]
        },
        {
          title: 'TOTAL DRAWINGS & DIVIDENDS',
          value: formatPdfINR(totalDrawings),
          fill: [255, 241, 242],
          border: [254, 205, 211],
          labelColor: [159, 18, 57],
          valColor: [190, 18, 60]
        },
        {
          title: 'CLOSING NET EQUITY',
          value: formatPdfINR(netEquity),
          fill: [245, 243, 255],
          border: [221, 214, 254],
          labelColor: [91, 33, 182],
          valColor: netEquity >= 0 ? [91, 33, 182] : [190, 18, 60]
        }
      ];

      cards.forEach((c, idx) => {
        const cx = marginL + idx * (cardW + gap);
        doc.setFillColor(...c.fill);
        doc.setDrawColor(...c.border);
        doc.roundedRect(cx, y, cardW, 21, 2.5, 2.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...c.labelColor);
        doc.text(c.title, cx + 4, y + 6.5);

        doc.setFontSize(11.5);
        doc.setTextColor(...c.valColor);
        doc.text(c.value, cx + 4, y + 15);
      });

      // Section Heading
      y = 91;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text('ITEMIZED CAPITAL ACTIVITY LOG', marginL, y);
      y += 4;

      // Table column geometry (sum = 182mm)
      const colDate = { x: marginL, w: 24 };
      const colType = { x: marginL + 24, w: 36 };
      const colDesc = { x: marginL + 60, w: 62 };
      const colAmt = { x: marginL + 122, w: 30 };
      const colBal = { x: marginL + 152, w: 30 };

      const drawTableHeader = (topY) => {
        doc.setFillColor(30, 41, 59);
        doc.rect(marginL, topY, contentW, 8.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(255, 255, 255);
        doc.text('DATE', colDate.x + 2.5, topY + 5.7);
        doc.text('FLOW TYPE', colType.x + 2, topY + 5.7);
        doc.text('DESCRIPTION', colDesc.x + 2, topY + 5.7);
        doc.text('AMOUNT (INR)', colAmt.x + colAmt.w - 2.5, topY + 5.7, { align: 'right' });
        doc.text('BALANCE (INR)', colBal.x + colBal.w - 2.5, topY + 5.7, { align: 'right' });
        return topY + 8.5;
      };

      y = drawTableHeader(y);

      if (statementRows.length === 0) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.rect(marginL, y, contentW, 14, 'FD');
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('No partner transactions recorded for the selected period.', pageWidth / 2, y + 8.5, { align: 'center' });
        y += 16;
      } else {
        statementRows.forEach((row, idx) => {
          const descText = toPdfSafeText(row.description || '-');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          const descLines = doc.splitTextToSize(descText, colDesc.w - 4);
          const typeLines = doc.splitTextToSize(toPdfSafeText(row.type || ''), colType.w - 3);
          const maxLines = Math.max(descLines.length, typeLines.length, 1);
          const rowH = Math.max(8.5, maxLines * 4 + 4);

          if (y + rowH > pageHeight - 26) {
            doc.addPage();
            // Continuation page banner
            doc.setFillColor(248, 250, 252);
            doc.rect(0, 0, pageWidth, 14, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(67, 56, 202);
            doc.text(`WELLMORA ENTERPRISE - ${toPdfSafeText(currentPartner)} (${docId})`, marginL, 9);
            y = 18;
            y = drawTableHeader(y);
          }

          if (idx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(marginL, y, contentW, rowH, 'F');
          }
          doc.setDrawColor(226, 232, 240);
          doc.line(marginL, y + rowH, marginL + contentW, y + rowH);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(51, 65, 85);
          doc.text(toPdfSafeText(formatDisplayDate(row.date || row.createdAt)), colDate.x + 2.5, y + 5.5);

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(30, 41, 59);
          doc.text(typeLines, colType.x + 2, y + 5.5);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(descLines, colDesc.x + 2, y + 5.5);

          doc.setFont('helvetica', 'bold');
          if (row.isCredit) {
            doc.setTextColor(4, 120, 87);
          } else {
            doc.setTextColor(190, 18, 60);
          }
          doc.text(formatPdfINR(row.signedAmount, true), colAmt.x + colAmt.w - 2.5, y + 5.5, { align: 'right' });

          doc.setTextColor(15, 23, 42);
          doc.text(formatPdfINR(row.runningBalance), colBal.x + colBal.w - 2.5, y + 5.5, { align: 'right' });

          y += rowH;
        });

        // Closing Totals Summary Bar
        if (y + 12 > pageHeight - 26) {
          doc.addPage();
          y = 20;
        }
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.rect(marginL, y, contentW, 10, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text('CLOSING NET EQUITY BALANCE', colDate.x + 2.5, y + 6.4);
        doc.setTextColor(netEquity >= 0 ? 91 : 190, netEquity >= 0 ? 33 : 18, netEquity >= 0 ? 182 : 60);
        doc.text(formatPdfINR(netEquity), colBal.x + colBal.w - 2.5, y + 6.4, { align: 'right' });
        y += 14;
      }

      // Signature Section
      if (y + 28 > pageHeight - 18) {
        doc.addPage();
        y = 24;
      } else {
        y += 8;
      }

      doc.setDrawColor(148, 163, 184);
      doc.line(marginL, y + 12, marginL + 48, y + 12);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('Wellmora Authority', marginL + 24, y + 9.5, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('AUTHORIZED STAMP & SIGNATURE', marginL, y + 17);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('Confidential Partner Capital Statement', pageWidth - marginR, y + 12, { align: 'right' });
      doc.text('Generated by Wellmora Enterprise Ledger', pageWidth - marginR, y + 17, { align: 'right' });

      // Page numbers on all pages
      const totalPages = doc.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setDrawColor(226, 232, 240);
        doc.line(marginL, pageHeight - 13, pageWidth - marginR, pageHeight - 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text('Wellmora Enterprise • Automated Financial Statement', marginL, pageHeight - 8);
        doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginR, pageHeight - 8, { align: 'right' });
      }

      const safePartnerSlug = currentPartner.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Partner';
      const pdfFilename = `Capital_Statement_${safePartnerSlug}.pdf`;

      if (isNativeMobileApp()) {
        await saveExportedFile({
          filename: pdfFilename,
          mimeType: 'application/pdf',
          base64Data: doc.output('datauristring')
        });
      } else {
        doc.save(pdfFilename);
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      alert('Could not generate PDF automatically. Please click Print and choose "Save as PDF".');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in">
      <div className="w-full max-w-4xl max-h-[94dvh] sm:max-h-[92vh] my-auto flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 safe-bottom">

        {/* Modal Toolbar */}
        <div className="flex flex-col gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={16} className="text-violet-600 dark:text-violet-400 shrink-0" />
              <label className="text-[11px] font-bold uppercase text-slate-500 shrink-0">Partner:</label>
              <select
                value={currentPartner}
                onChange={(e) => setSelectedPartner(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-extrabold focus:ring-2 focus:ring-violet-500 max-w-[190px] sm:max-w-xs"
              >
                {partners.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer size={14} /> <span className="hidden sm:inline">Print</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadPDF}
                className="flex-1 sm:flex-initial px-4 py-2 wm-gradient-btn font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95 disabled:opacity-50"
              >
                <Download size={14} />
                {isExporting ? 'Generating PDF...' : 'Download PDF'}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close Statement"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Statement Period Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase flex items-center gap-1 shrink-0">
                <Calendar size={12} /> Period:
              </span>
              {[
                { id: 'all', label: 'All Time' },
                { id: 'month', label: 'This Month' },
                { id: 'quarter', label: 'This Quarter' },
                { id: 'year', label: 'This Year' },
                { id: 'custom', label: 'Custom' }
              ].map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDateRange(r.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors shrink-0 ${
                    dateRange === r.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="flex-1 sm:flex-initial px-2 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="flex-1 sm:flex-initial px-2 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Printable Statement Preview */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-100 dark:bg-slate-950">
          <div className="max-w-3xl mx-auto bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 overflow-hidden">

            {/* Executive Letterhead Banner */}
            <div className="bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 text-white px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-2xl font-black tracking-tight">WELLMORA ENTERPRISE</h1>
                <p className="text-xs text-indigo-100 font-semibold">Official Partner Capital & Equity Position Statement</p>
              </div>
              <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500 text-white rounded-full text-[10px] font-extrabold shadow-sm">
                  <ShieldCheck size={12} /> Audit Verified
                </span>
                <div className="text-[10px] text-indigo-100 font-mono">
                  {docId} • {formatDisplayDate(new Date())}
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-7 space-y-5">
              {/* Partner Details Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Partner Full Name</span>
                  <span className="text-sm sm:text-base font-black text-slate-900">{currentPartner}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Statement Period</span>
                  <span className="text-xs font-bold text-slate-800">{periodLabel}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Activity Entries</span>
                  <span className="text-xs font-extrabold text-slate-800">{statementRows.length} Record(s)</span>
                </div>
              </div>

              {/* Capital Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">Total Capital Contributed</span>
                  <span className="text-lg font-black text-emerald-700 mt-1 block">{formatCurrency(totalContributions)}</span>
                </div>

                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-800 block">Total Drawings & Dividends</span>
                  <span className="text-lg font-black text-rose-700 mt-1 block">{formatCurrency(totalDrawings)}</span>
                </div>

                <div className="p-3.5 bg-violet-50 border border-violet-200 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-violet-800 block">Closing Net Equity</span>
                  <span className={`text-lg font-black mt-1 block ${netEquity >= 0 ? 'text-violet-900' : 'text-rose-700'}`}>
                    {formatCurrency(netEquity)}
                  </span>
                </div>
              </div>

              {/* Itemized Flow Table */}
              <div>
                <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider mb-2.5">Itemized Activity Log</h3>
                {statementRows.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 italic border border-dashed border-slate-300 rounded-xl">
                    No transactions recorded for {currentPartner} in the selected period.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-800 text-white font-bold uppercase text-[9px]">
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Flow Type</th>
                          <th className="py-2.5 px-3">Description</th>
                          <th className="py-2.5 px-3 text-right">Amount (INR)</th>
                          <th className="py-2.5 px-3 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {statementRows.map((t, idx) => (
                          <tr key={t._id || idx} className={idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}>
                            <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                              {formatDisplayDate(t.date || t.createdAt)}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                                t.isCredit
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}>
                                {t.type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{t.description || '—'}</td>
                            <td className={`py-2.5 px-3 text-right font-extrabold whitespace-nowrap ${
                              t.isCredit ? 'text-emerald-700' : 'text-rose-700'
                            }`}>
                              {t.isCredit ? '+' : '-'}{formatCurrency(t.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                              {formatCurrency(t.runningBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-300 font-black">
                          <td colSpan={4} className="py-2.5 px-3 text-slate-800 uppercase text-[10px]">
                            Closing Net Equity Balance
                          </td>
                          <td className={`py-2.5 px-3 text-right text-sm whitespace-nowrap ${netEquity >= 0 ? 'text-violet-900' : 'text-rose-700'}`}>
                            {formatCurrency(netEquity)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Signature & Verification Footer */}
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="w-36 h-10 border-b border-slate-400 flex items-end justify-center pb-1">
                    <span className="font-serif italic text-slate-600 text-xs">Wellmora Authority</span>
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1 block">
                    Authorized Stamp & Signature
                  </span>
                </div>

                <div className="sm:text-right">
                  <p className="text-[9px] text-slate-400 italic">Confidential & Proprietary Statement</p>
                  <p className="text-[9px] text-slate-400 font-semibold">Wellmora Enterprise Ledger System</p>
                </div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
