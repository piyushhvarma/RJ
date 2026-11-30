var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
function numberToIndianWords(num) {
    if (!num || isNaN(num))
        return 'Zero Rupees Only';
    const a = [
        '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
        'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
    ];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function inWords(n) {
        if (n < 20)
            return a[n];
        if (n < 100)
            return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
        if (n < 1000)
            return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' and ' + inWords(n % 100) : '');
        if (n < 100000)
            return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '');
        if (n < 10000000)
            return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '');
        return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 !== 0 ? ' ' + inWords(n % 10000000) : '');
    }
    const integerPart = Math.floor(num);
    return `${inWords(integerPart)} Rupees Only`;
}
function formatDate(date) {
    if (!date)
        return 'N/A';
    const d = new Date(date);
    if (isNaN(d.getTime()))
        return 'N/A';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
}
let PdfGeneratorService = class PdfGeneratorService {
    streamToBuffer(doc) {
        return new Promise((resolve, reject) => {
            const chunks = [];
            doc.on('data', (chunk) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', (err) => reject(err));
        });
    }
    drawHeader(doc, title, docCode) {
        doc.rect(40, 30, 532, 4).fill('#b45309');
        doc.fillColor('#78350f').fontSize(16).font('Helvetica-Bold')
            .text('RADHIKA JEWELLERS / SILVERANSH', 40, 42, { align: 'center' });
        doc.fillColor('#4b5563').fontSize(8).font('Helvetica')
            .text('Main Road, Murtizapur, Dist. Akola (Maharashtra) - 444107 | Mobile: +91 98220 00000', 40, 60, { align: 'center' })
            .text('Registered Gold Loan & Girvi Pawn Broking Services | RBI & Maharashtra Pawn Brokers Act Compliant', 40, 71, { align: 'center' });
        doc.moveTo(40, 85).lineTo(572, 85).strokeColor('#d1d5db').lineWidth(1).stroke();
        doc.rect(40, 92, 532, 22).fill('#fef3c7');
        doc.fillColor('#92400e').fontSize(11).font('Helvetica-Bold')
            .text(title.toUpperCase(), 40, 98, { align: 'center' });
        if (docCode) {
            doc.fillColor('#6b7280').fontSize(8).font('Helvetica')
                .text(`Doc Ref: ${docCode}`, 420, 72, { align: 'right' });
        }
    }
    async generatePledgeAgreement(loan, renewalMeta) {
        const margin = 14.17;
        const pageW = 595.28;
        const pageH = 419.53;
        const doc = new PDFDocument({
            size: [pageW, pageH],
            margins: { top: margin, bottom: margin, left: margin, right: margin },
            autoFirstPage: true,
        });
        const bufferPromise = this.streamToBuffer(doc);
        const x0 = margin + 8;
        const iw = pageW - (margin + 8) * 2;
        const cust = loan.customer ?? {};
        const photoUrl = renewalMeta?.customerPhotoUrl ?? cust.photoUrl;
        const signatureUrl = renewalMeta?.customerSignatureUrl ?? cust.signatureUrl;
        doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2)
            .strokeColor('#000000')
            .lineWidth(0.75)
            .stroke();
        let y = margin + 8;
        if (renewalMeta?.isRenewed) {
            doc.roundedRect(x0, y, 68, 17, 3).fill('#111827');
            doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9)
                .text('RENEW', x0, y + 4, { width: 68, align: 'center', lineBreak: false });
        }
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(17)
            .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center' });
        y += 22;
        doc.moveTo(x0, y).lineTo(x0 + iw, y).strokeColor('#000000').lineWidth(0.75).stroke();
        y += 6;
        const subW = 165;
        const subX = x0 + (iw - subW) / 2;
        doc.rect(subX, y, subW, 18).fill('#e5e7eb');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10.5)
            .text('PLEDGE AGREEMENT', subX, y + 4, { width: subW, align: 'center' });
        y += 24;
        const metaH = 22;
        doc.rect(x0, y, iw, metaH).strokeColor('#000000').lineWidth(0.6).stroke();
        const boxRaw = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
        const boxNum = String(boxRaw).replace(/^Box\s*/i, '').trim() || '—';
        const metaCols = [
            { label: 'Pledge No.: ', value: loan.loanCode || '—', w: iw * 0.31 },
            { label: 'Date: ', value: formatDate(loan.sanctionedDate || loan.createdAt), w: iw * 0.24 },
            { label: 'Serial No.: ', value: loan.legacyPledgeNo || '—', w: iw * 0.24 },
            { label: 'Box No.: ', value: boxNum, w: iw * 0.21 },
        ];
        let mx = x0;
        metaCols.forEach((col, idx) => {
            if (idx > 0) {
                doc.moveTo(mx, y + 4).lineTo(mx, y + metaH - 4).strokeColor('#4b5563').lineWidth(0.5).stroke();
            }
            doc.font('Helvetica').fontSize(8.5).fillColor('#111827')
                .text(col.label, mx + 8, y + 6, { continued: true, lineBreak: false })
                .font('Helvetica-Bold').fillColor('#000000')
                .text(col.value, { lineBreak: false });
            mx += col.w;
        });
        y += metaH + 8;
        const photoW = 112;
        const gap = 12;
        const leftW = iw - photoW - gap;
        const rowH = 17;
        const borrowerH = 18 + rowH * 5;
        doc.rect(x0, y, leftW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(x0, y, leftW, 18).fillAndStroke('#e5e7eb', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9)
            .text('BORROWER DETAILS', x0 + 8, y + 5, { lineBreak: false });
        const pAmt = loan.principalAmount || 0;
        const rate = loan.interestRate || 0;
        const rateMonthly = (rate / 12).toFixed(2);
        const village = [cust.city, cust.address].filter(Boolean).join(', ') || '—';
        const borrowerRows = [
            ['Name', cust.fullName || '—'],
            ['Village', village],
            ['Phone No.', cust.mobile || '—'],
            ['Loan Amount', `Rs. ${pAmt.toLocaleString('en-IN')} (${numberToIndianWords(pAmt)})`],
            ['Monthly Interest', `${rateMonthly}% p.m.`],
        ];
        borrowerRows.forEach(([label, val], idx) => {
            const ry = y + 18 + idx * rowH;
            if (idx > 0) {
                doc.moveTo(x0, ry).lineTo(x0 + leftW, ry).strokeColor('#9ca3af').lineWidth(0.4).stroke();
            }
            doc.font('Helvetica').fontSize(8.5).fillColor('#111827')
                .text(label, x0 + 8, ry + 4.5, { width: 85, lineBreak: false })
                .text(':', x0 + 94, ry + 4.5, { lineBreak: false });
            doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000')
                .text(val, x0 + 104, ry + 4.5, { width: leftW - 112, ellipsis: true, lineBreak: false });
        });
        const divX = x0 + leftW + gap / 2;
        doc.moveTo(divX, y + 4).lineTo(divX, y + borrowerH - 4).strokeColor('#9ca3af').lineWidth(0.5).stroke();
        const photoX = x0 + leftW + gap;
        doc.rect(photoX, y, photoW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        const photoDrawn = this.drawDataUriImage(doc, photoUrl, photoX + 4, y + 4, photoW - 8, borrowerH - 8);
        if (!photoDrawn) {
            doc.font('Helvetica-Bold').fontSize(8).fillColor('#4b5563')
                .text('CUSTOMER\nPHOTO', photoX, y + borrowerH / 2 - 10, { width: photoW, align: 'center' });
        }
        y += borrowerH + 8;
        doc.rect(x0, y, iw, 17).fillAndStroke('#e5e7eb', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9)
            .text('ORNAMENT DETAILS', x0 + 8, y + 4.5, { lineBreak: false });
        y += 17 + 4;
        const sigBoxH = 62;
        const sigY = pageH - margin - 8 - sigBoxH;
        const items = loan.jewelleryItems || [];
        const maxTableH = sigY - y - 8;
        const headerH = 18;
        const availableRowsH = Math.max(20, maxTableH - headerH);
        const displayItems = items.length > 0 ? items : [{ description: '—', quantity: null, grossWeight: 0, netWeight: 0, purityKarat: '—' }];
        const itemRowH = Math.min(20, Math.max(13, Math.floor(availableRowsH / displayItems.length)));
        const maxVisibleRows = Math.max(1, Math.floor(availableRowsH / itemRowH));
        const visibleItems = displayItems.slice(0, maxVisibleRows);
        const cols = [
            { title: 'Ornament', w: iw * 0.40, align: 'left' },
            { title: 'Qty', w: iw * 0.12, align: 'center' },
            { title: 'Gross Wt.', w: iw * 0.17, align: 'center' },
            { title: 'Net Wt.', w: iw * 0.17, align: 'center' },
            { title: 'Purity', w: iw * 0.14, align: 'center' },
        ];
        const tableH = headerH + visibleItems.length * itemRowH;
        doc.rect(x0, y, iw, tableH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(x0, y, iw, headerH).fillAndStroke('#f3f4f6', '#000000');
        let cx = x0;
        cols.forEach((col, i) => {
            if (i > 0) {
                doc.moveTo(cx, y).lineTo(cx, y + tableH).strokeColor('#4b5563').lineWidth(0.5).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text(col.title, cx + 6, y + 4.5, { width: col.w - 12, align: col.align, lineBreak: false });
            cx += col.w;
        });
        visibleItems.forEach((it, rIdx) => {
            const ry = y + headerH + rIdx * itemRowH;
            if (rIdx > 0) {
                doc.moveTo(x0, ry).lineTo(x0 + iw, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
            }
            const isOverflowSummary = rIdx === maxVisibleRows - 1 && displayItems.length > maxVisibleRows;
            const desc = isOverflowSummary
                ? `${it.description || it.category || 'Ornament'} (+${displayItems.length - maxVisibleRows} more)`
                : (it.description || it.category || '—');
            const qtyStr = it.quantity ? String(it.quantity) : '—';
            const grossStr = it.grossWeight ? `${Number(it.grossWeight).toFixed(3)} g` : '0.000 g';
            const netStr = it.netWeight ? `${Number(it.netWeight).toFixed(3)} g` : '0.000 g';
            const purityStr = it.purityKarat || '—';
            const vals = [desc, qtyStr, grossStr, netStr, purityStr];
            let vx = x0;
            vals.forEach((val, cIdx) => {
                doc.font(cIdx === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#000000')
                    .text(val, vx + 6, ry + (itemRowH - 9) / 2, {
                    width: cols[cIdx].w - 12,
                    align: cols[cIdx].align,
                    ellipsis: true,
                    lineBreak: false,
                });
                vx += cols[cIdx].w;
            });
        });
        doc.rect(x0, sigY, iw, sigBoxH).strokeColor('#000000').lineWidth(0.6).stroke();
        const midX = x0 + iw / 2;
        doc.moveTo(midX, sigY + 10).lineTo(midX, sigY + sigBoxH - 10).strokeColor('#000000').lineWidth(0.5).stroke();
        this.drawDataUriImage(doc, signatureUrl, x0 + 55, sigY + 5, 150, 34);
        const lineY = sigY + sigBoxH - 22;
        doc.moveTo(x0 + 36, lineY).lineTo(midX - 36, lineY).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.font('Helvetica').fontSize(8.5).fillColor('#000000')
            .text('Borrower Signature / Thumb Impression', x0 + 10, lineY + 5, { width: iw / 2 - 20, align: 'center', lineBreak: false });
        doc.moveTo(midX + 36, lineY).lineTo(x0 + iw - 36, lineY).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.font('Helvetica').fontSize(8.5).fillColor('#000000')
            .text('Authorized Signatory', midX + 10, lineY + 5, { width: iw / 2 - 20, align: 'center', lineBreak: false });
        doc.end();
        return bufferPromise;
    }
    async generateJewelleryAnnexure(loan) {
        const pageW = 595.28;
        const pageH = 419.53;
        const margin = 14.17;
        const doc = new PDFDocument({ size: [pageW, pageH], margin: 0 });
        const bufferPromise = this.streamToBuffer(doc);
        const x0 = margin + 8;
        const iw = pageW - (margin + 8) * 2;
        const cust = loan.customer ?? {};
        const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
        doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2)
            .strokeColor('#000000')
            .lineWidth(0.75)
            .stroke();
        let y = margin + 8;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(16)
            .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 20;
        const pillW = 240;
        const pillX = x0 + (iw - pillW) / 2;
        doc.rect(pillX, y, pillW, 17).fill('#e5e7eb');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text('SCHEDULE OF PLEDGED ORNAMENTS', pillX, y + 3.5, { width: pillW, align: 'center', lineBreak: false });
        y += 23;
        const metaH = 20;
        doc.rect(x0, y, iw, metaH).strokeColor('#000000').lineWidth(0.6).stroke();
        const metaText = `Loan No.: ${loan.loanCode || '—'}   |   Date: ${formatDate(loan.sanctionedDate || loan.createdAt)}   |   Customer: ${cust.fullName || '—'}   |   Box No.: ${boxLabel}`;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text(metaText, x0 + 6, y + 6, { width: iw - 12, align: 'center', ellipsis: true, lineBreak: false });
        y += metaH + 8;
        const items = loan.jewelleryItems || [];
        let totalGross = 0;
        let totalStone = 0;
        let totalNet = 0;
        let totalVal = 0;
        for (const it of items) {
            totalGross += it.grossWeight || 0;
            totalStone += it.stoneWeight || 0;
            totalNet += it.netWeight || 0;
            totalVal += it.valuation || 0;
        }
        const sigBoxH = 56;
        const sigY = pageH - margin - 8 - sigBoxH;
        const noteH = 20;
        const noteY = sigY - 8 - noteH;
        const hdrH = 18;
        const totH = 18;
        const maxBodyH = Math.max(24, noteY - y - hdrH - totH - 6);
        const displayItems = items.length > 0 ? items : [{ description: '—', metalType: 'GOLD', grossWeight: 0, stoneWeight: 0, netWeight: 0, purityKarat: '—', valuation: 0 }];
        const rowH = Math.min(20, Math.max(14, Math.floor(maxBodyH / displayItems.length)));
        const maxRows = Math.max(1, Math.floor(maxBodyH / rowH));
        const visibleItems = displayItems.slice(0, maxRows);
        const cols = [
            { title: '#', w: iw * 0.06, align: 'center' },
            { title: 'Ornament / Description', w: iw * 0.30, align: 'left' },
            { title: 'Metal', w: iw * 0.10, align: 'center' },
            { title: 'Gross Wt.', w: iw * 0.13, align: 'right' },
            { title: 'Stone Wt.', w: iw * 0.11, align: 'right' },
            { title: 'Net Wt.', w: iw * 0.13, align: 'right' },
            { title: 'Purity', w: iw * 0.07, align: 'center' },
            { title: 'Valuation', w: iw * 0.10, align: 'right' },
        ];
        const bodyH = visibleItems.length * rowH;
        const tableH = hdrH + bodyH + totH;
        doc.rect(x0, y, iw, tableH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(x0, y, iw, hdrH).fillAndStroke('#e5e7eb', '#000000');
        let cx = x0;
        cols.forEach((col, i) => {
            if (i > 0) {
                doc.moveTo(cx, y).lineTo(cx, y + hdrH + bodyH).strokeColor('#4b5563').lineWidth(0.5).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(7.8)
                .text(col.title, cx + 4, y + 5, { width: col.w - 8, align: col.align, lineBreak: false });
            cx += col.w;
        });
        visibleItems.forEach((it, rIdx) => {
            const ry = y + hdrH + rIdx * rowH;
            if (rIdx > 0) {
                doc.moveTo(x0, ry).lineTo(x0 + iw, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
            }
            const isOverflow = rIdx === maxRows - 1 && displayItems.length > maxRows;
            const desc = isOverflow
                ? `${it.description || it.category || 'Ornament'} (+${displayItems.length - maxRows} more)`
                : (it.description || it.category || '—');
            const rowVals = [
                String(rIdx + 1),
                desc,
                it.metalType || 'GOLD',
                `${Number(it.grossWeight || 0).toFixed(3)} g`,
                `${Number(it.stoneWeight || 0).toFixed(3)} g`,
                `${Number(it.netWeight || 0).toFixed(3)} g`,
                it.purityKarat || '—',
                `Rs. ${Number(it.valuation || 0).toLocaleString('en-IN')}`,
            ];
            let vx = x0;
            rowVals.forEach((val, cIdx) => {
                doc.fillColor('#000000').font(cIdx === 1 || cIdx === 5 ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.8)
                    .text(val, vx + 4, ry + Math.max(3, (rowH - 9) / 2), {
                    width: cols[cIdx].w - 8,
                    align: cols[cIdx].align,
                    ellipsis: true,
                    lineBreak: false,
                });
                vx += cols[cIdx].w;
            });
        });
        const totY = y + hdrH + bodyH;
        doc.rect(x0, totY, iw, totH).fillAndStroke('#f3f4f6', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text(`TOTAL ARTICLES: ${items.length}`, x0 + 6, totY + 5, { lineBreak: false });
        const gX = x0 + cols[0].w + cols[1].w + cols[2].w;
        doc.text(`${totalGross.toFixed(3)} g`, gX + 4, totY + 5, { width: cols[3].w - 8, align: 'right', lineBreak: false });
        doc.text(`${totalStone.toFixed(3)} g`, gX + cols[3].w + 4, totY + 5, { width: cols[4].w - 8, align: 'right', lineBreak: false });
        doc.text(`${totalNet.toFixed(3)} g`, gX + cols[3].w + cols[4].w + 4, totY + 5, { width: cols[5].w - 8, align: 'right', lineBreak: false });
        doc.text(`Rs. ${totalVal.toLocaleString('en-IN')}`, x0 + iw - cols[7].w - 16, totY + 5, {
            width: cols[7].w + 12,
            align: 'right',
            lineBreak: false,
        });
        doc.rect(x0, noteY, iw, noteH).strokeColor('#000000').lineWidth(0.5).stroke();
        doc.fillColor('#000000').font('Helvetica').fontSize(7.5)
            .text('Appraiser Certification: All articles listed above were tested for purity, weighed, and valued in the physical presence of the borrower.', x0 + 6, noteY + 6, { width: iw - 12, align: 'center', lineBreak: false });
        doc.rect(x0, sigY, iw, sigBoxH).strokeColor('#000000').lineWidth(0.6).stroke();
        const midX = x0 + iw / 2;
        doc.moveTo(midX, sigY + 6).lineTo(midX, sigY + sigBoxH - 6).strokeColor('#000000').lineWidth(0.5).stroke();
        this.drawDataUriImage(doc, cust.signatureUrl, x0 + 55, sigY + 4, 150, 32);
        const lineY = sigY + sigBoxH - 18;
        doc.moveTo(x0 + 36, lineY).lineTo(midX - 36, lineY).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.font('Helvetica').fontSize(8.2).fillColor('#000000')
            .text('Borrower Signature / Thumb Impression', x0 + 10, lineY + 4, { width: iw / 2 - 20, align: 'center', lineBreak: false });
        doc.moveTo(midX + 36, lineY).lineTo(x0 + iw - 36, lineY).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.font('Helvetica').fontSize(8.2).fillColor('#000000')
            .text('Authorized Appraiser / Signatory', midX + 10, lineY + 4, { width: iw / 2 - 20, align: 'center', lineBreak: false });
        doc.end();
        return bufferPromise;
    }
    async generatePaymentReceipt(payment) {
        const doc = new PDFDocument({ size: [595.28, 419.53], margin: 0 });
        const bufferPromise = this.streamToBuffer(doc);
        const pageW = 595.28;
        const pageH = 419.53;
        const x0 = 28;
        const iw = pageW - x0 * 2;
        const cust = payment.loan?.customer;
        const formatAmt = (n) => n.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
        const modeMap = {
            CASH: 'Cash',
            UPI: 'UPI',
            BANK_TRANSFER: 'Bank Transfer',
            CHEQUE: 'Cheque',
            OTHER: 'Other',
        };
        const modeLabel = modeMap[payment.mode] ?? (payment.mode || 'Cash');
        const interestAmt = (payment.interestComponent || 0) +
            (payment.penaltyComponent || 0) +
            (payment.otherCharges || 0);
        const principalAmt = payment.principalComponent || 0;
        const totalAmt = payment.amount || 0;
        const remainingPrincipal = payment.loan?.ledgerEntries?.[0]?.balanceAfter ??
            payment.loan?.principalAmount ??
            0;
        let y = 26;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(20)
            .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 26;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10.5)
            .text('PAYMENT / COLLECTION RECEIPT', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 20;
        doc.moveTo(x0, y).lineTo(x0 + iw, y).strokeColor('#4b5563').lineWidth(0.7).stroke();
        y += 10;
        const metaCols = [
            ['RECEIPT NO.', payment.receiptNumber || payment.paymentCode || '—', x0],
            ['LOAN NO.', payment.loan?.loanCode || '—', x0 + iw * 0.35],
            ['PAYMENT DATE', formatDate(payment.paymentDate), x0 + iw * 0.75],
        ];
        metaCols.forEach(([lbl, val, cx]) => {
            doc.fillColor('#4b5563').font('Helvetica').fontSize(8)
                .text(lbl, cx, y, { lineBreak: false });
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10.5)
                .text(val, cx, y + 13, { lineBreak: false });
        });
        y += 32;
        doc.moveTo(x0, y).lineTo(x0 + iw, y).strokeColor('#4b5563').lineWidth(0.7).stroke();
        y += 12;
        const leftValX = x0 + 96;
        const rightLblX = x0 + iw * 0.75;
        const rightValX = x0 + iw - 110;
        doc.fillColor('#374151').font('Helvetica').fontSize(9.5)
            .text('Customer name', x0, y, { lineBreak: false });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text(cust?.fullName || '—', leftValX, y, { width: 220, ellipsis: true, lineBreak: false });
        doc.fillColor('#374151').font('Helvetica').fontSize(9.5)
            .text('Village', rightLblX, y, { lineBreak: false });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text(cust?.city || '—', rightValX, y, { width: 110, align: 'right', ellipsis: true, lineBreak: false });
        y += 20;
        doc.fillColor('#374151').font('Helvetica').fontSize(9.5)
            .text('Phone no.', x0, y, { lineBreak: false });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text(cust?.mobile || '—', leftValX, y, { lineBreak: false });
        doc.fillColor('#374151').font('Helvetica').fontSize(9.5)
            .text('Payment mode', rightLblX, y, { lineBreak: false });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text(modeLabel, rightValX, y, { width: 110, align: 'right', lineBreak: false });
        y += 24;
        const hdrH = 22;
        const rowH = 24;
        const tblH = hdrH + rowH * 4;
        doc.rect(x0, y, iw, hdrH).fillAndStroke('#e5e7eb', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9)
            .text('PAYMENT DETAILS', x0 + 10, y + 7, { lineBreak: false })
            .text('AMOUNT (RS.)', x0 + iw - 140, y + 7, { width: 130, align: 'right', lineBreak: false });
        const rows = [
            { label: 'Interest received', amount: formatAmt(interestAmt), bold: false, shaded: false },
            { label: 'Principal received', amount: formatAmt(principalAmt), bold: false, shaded: false },
            { label: 'Total received', amount: formatAmt(totalAmt), bold: true, shaded: true },
            { label: 'Remaining principal balance', amount: formatAmt(remainingPrincipal), bold: true, shaded: false },
        ];
        rows.forEach((row, idx) => {
            const ry = y + hdrH + idx * rowH;
            if (row.shaded) {
                doc.rect(x0, ry, iw, rowH).fill('#f3f4f6');
            }
            doc.moveTo(x0, ry).lineTo(x0 + iw, ry).strokeColor('#4b5563').lineWidth(0.5).stroke();
            doc.fillColor('#000000')
                .font(row.bold ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(10)
                .text(row.label, x0 + 10, ry + 7, { lineBreak: false })
                .text(row.amount, x0 + iw - 160, ry + 7, { width: 150, align: 'right', lineBreak: false });
        });
        doc.rect(x0, y, iw, tblH).strokeColor('#000000').lineWidth(0.6).stroke();
        y += tblH + 14;
        doc.fillColor('#374151').font('Helvetica').fontSize(9)
            .text(`Amount in words: ${numberToIndianWords(totalAmt)}.`, x0, y, { width: iw, lineBreak: false });
        const sigW = 165;
        const sigX = x0 + iw - sigW;
        const sigY = pageH - 42;
        doc.moveTo(sigX, sigY).lineTo(sigX + sigW, sigY).strokeColor('#4b5563').lineWidth(0.7).stroke();
        doc.fillColor('#111827').font('Helvetica').fontSize(9)
            .text('Received by / Authorized signature', sigX, sigY + 7, {
            width: sigW,
            align: 'center',
            lineBreak: false,
        });
        doc.end();
        return bufferPromise;
    }
    async generateClosureReceipt(loan) {
        const pageW = 595.28;
        const pageH = 419.53;
        const margin = 14;
        const doc = new PDFDocument({ size: [pageW, pageH], margin: 0 });
        const bufferPromise = this.streamToBuffer(doc);
        const x0 = margin;
        const y0 = margin;
        const iw = pageW - margin * 2;
        const ih = pageH - margin * 2;
        const cust = loan.customer ?? {};
        const items = loan.jewelleryItems || [];
        let totalGross = 0;
        let totalNet = 0;
        for (const it of items) {
            totalGross += it.grossWeight || 0;
            totalNet += it.netWeight || 0;
        }
        const payments = loan.payments || [];
        const totalPrincipalPaid = payments.reduce((sum, p) => sum + (p.principalComponent || 0), 0) || loan.principalAmount || 0;
        const totalInterestPaid = payments.reduce((sum, p) => sum + (p.interestComponent || 0) + (p.penaltyComponent || 0), 0);
        const totalSettled = totalPrincipalPaid + totalInterestPaid;
        const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
        const closedDate = loan.closedAt || new Date();
        const ornamentSummary = items.length > 0
            ? items.map((it) => it.description || it.category).join(', ')
            : 'Gold Ornaments';
        doc.rect(x0, y0, iw, ih).strokeColor('#000000').lineWidth(0.9).stroke();
        doc.roundedRect(x0 + 10, y0 + 8, 108, 18, 3).fill('#111827');
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5)
            .text('CLOSED / RELEASED', x0 + 10, y0 + 12.5, { width: 108, align: 'center', lineBreak: false });
        doc.roundedRect(x0 + iw - 122, y0 + 8, 112, 18, 3).strokeColor('#000000').lineWidth(0.7).stroke();
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text('BIOMETRIC VERIFIED', x0 + iw - 122, y0 + 12.5, { width: 112, align: 'center', lineBreak: false });
        let y = y0 + 7;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(16)
            .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 19;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text('GOLD RELEASE & CLOSURE VOUCHER', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 16;
        const metaX = x0 + 8;
        const metaW = iw - 16;
        doc.rect(metaX, y, metaW, 19).strokeColor('#000000').lineWidth(0.6).stroke();
        const metaText = `Release Ref: CLOSE-${loan.loanCode}   |   Loan No.: ${loan.loanCode}   |   Closure Date: ${formatDate(closedDate)}   |   Box No.: ${boxLabel}`;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text(metaText, metaX + 6, y + 5.5, { width: metaW - 12, align: 'center', lineBreak: false });
        y += 24;
        const gap = 8;
        const photoW = 132;
        const leftW = metaW - gap - photoW;
        const bHeaderH = 15;
        const bRowH = 17;
        const bRows = [
            ['Borrower Name', cust.fullName || '—'],
            ['Village / Mobile', `${cust.city || '—'}  |  ${cust.mobile || '—'}`],
            ['Packet & Custody', `${loan.packet?.packetCode || '—'}  |  ${items.length} Article(s)  |  Net Wt: ${totalNet.toFixed(3)} g`],
        ];
        const borrowerH = bHeaderH + bRows.length * bRowH;
        doc.rect(metaX, y, leftW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(metaX, y, leftW, bHeaderH).fillAndStroke('#e5e7eb', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
            .text('BORROWER & RELEASE PARTICULARS', metaX + 7, y + 3.5, { lineBreak: false });
        bRows.forEach(([label, val], idx) => {
            const ry = y + bHeaderH + idx * bRowH;
            if (idx > 0) {
                doc.moveTo(metaX, ry).lineTo(metaX + leftW, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.2)
                .text(label, metaX + 8, ry + 4.5, { width: 88, lineBreak: false });
            doc.text(':', metaX + 98, ry + 4.5, { lineBreak: false });
            doc.font('Helvetica').fontSize(8.2).fillColor('#000000')
                .text(val, metaX + 106, ry + 4.5, { width: leftW - 114, ellipsis: true, lineBreak: false });
        });
        const photoX = metaX + leftW + gap;
        doc.rect(photoX, y, photoW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        const photoDrawn = this.drawDataUriImage(doc, cust.photoUrl, photoX + 4, y + 4, photoW - 8, borrowerH - 8);
        if (!photoDrawn) {
            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#4b5563')
                .text('CUSTOMER\nPHOTO', photoX, y + borrowerH / 2 - 9, { width: photoW, align: 'center' });
        }
        y += borrowerH + 6;
        const tRowH = 16;
        const tblH = tRowH * 4;
        const cWidths = [metaW * 0.34, metaW * 0.22, metaW * 0.22, metaW * 0.22];
        doc.rect(metaX, y, metaW, tblH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(metaX, y, metaW, tRowH).fillAndStroke('#e5e7eb', '#000000');
        const headers = ['Settlement Particulars', 'Principal', 'Interest & Charges', 'Total Settled'];
        let cx = metaX;
        headers.forEach((h, i) => {
            if (i > 0) {
                doc.moveTo(cx, y).lineTo(cx, y + tRowH * 3).strokeColor('#4b5563').lineWidth(0.5).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.1)
                .text(h, cx + 6, y + 4, { width: cWidths[i] - 12, align: i === 0 ? 'left' : 'center', lineBreak: false });
            cx += cWidths[i];
        });
        const row1Y = y + tRowH;
        doc.moveTo(metaX, row1Y).lineTo(metaX + metaW, row1Y).strokeColor('#9ca3af').lineWidth(0.45).stroke();
        const paidRow = [
            'Account Settlement (Paid)',
            `Rs. ${totalPrincipalPaid.toLocaleString('en-IN')}`,
            `Rs. ${totalInterestPaid.toLocaleString('en-IN')}`,
            `Rs. ${totalSettled.toLocaleString('en-IN')}`,
        ];
        let colX = metaX;
        paidRow.forEach((v, cIdx) => {
            doc.fillColor('#000000').font(cIdx === 0 || cIdx === 3 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.2)
                .text(v, colX + 6, row1Y + 4, { width: cWidths[cIdx] - 12, align: cIdx === 0 ? 'left' : 'center', lineBreak: false });
            colX += cWidths[cIdx];
        });
        const row2Y = y + tRowH * 2;
        doc.moveTo(metaX, row2Y).lineTo(metaX + metaW, row2Y).strokeColor('#9ca3af').lineWidth(0.45).stroke();
        const balRow = ['Closing Account Balance', 'Rs. 0', 'Rs. 0', 'NIL (Rs. 0.00)'];
        colX = metaX;
        balRow.forEach((v, cIdx) => {
            doc.fillColor('#000000').font(cIdx === 0 || cIdx === 3 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.1)
                .text(v, colX + 6, row2Y + 4, { width: cWidths[cIdx] - 12, align: cIdx === 0 ? 'left' : 'center', lineBreak: false });
            colX += cWidths[cIdx];
        });
        const relY = y + tRowH * 3;
        doc.rect(metaX + cWidths[0], relY, metaW - cWidths[0], tRowH).fill('#f3f4f6');
        doc.rect(metaX, relY, metaW, tRowH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.moveTo(metaX + cWidths[0], relY).lineTo(metaX + cWidths[0], relY + tRowH).strokeColor('#4b5563').lineWidth(0.6).stroke();
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text('Released Ornaments', metaX + 6, relY + 4, { width: cWidths[0] - 12, align: 'left', lineBreak: false });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(7.9)
            .text(`${ornamentSummary} (Gross: ${totalGross.toFixed(3)} g, Net: ${totalNet.toFixed(3)} g)`, metaX + cWidths[0] + 6, relY + 4, { width: metaW - cWidths[0] - 12, align: 'center', ellipsis: true, lineBreak: false });
        y += tblH + 6;
        doc.rect(metaX, y, metaW, 28).fillAndStroke('#f3f4f6', '#000000');
        doc.fillColor('#000000').font('Helvetica').fontSize(7.5)
            .text('Discharge Declaration: I confirm receipt of all pledged ornaments listed above in full weight and undamaged condition. The loan account stands fully closed with NIL balance and no further claims.', metaX + 8, y + 5, { width: metaW - 16, align: 'center', lineGap: 1.5 });
        const sigBoxH = 56;
        const sigY = y0 + ih - 8 - sigBoxH;
        doc.rect(metaX, sigY, metaW, sigBoxH).strokeColor('#000000').lineWidth(0.6).stroke();
        const halfW = metaW / 2;
        doc.moveTo(metaX + halfW, sigY).lineTo(metaX + halfW, sigY + sigBoxH)
            .strokeColor('#000000').lineWidth(0.5).stroke();
        this.drawDataUriImage(doc, cust.signatureUrl, metaX + halfW / 2 - 65, sigY + 4, 130, 32);
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
            .text('Borrower Signature / Thumb Impression', metaX, sigY + 40, {
            width: halfW,
            align: 'center',
            lineBreak: false,
        });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
            .text('Authorized Release Signatory', metaX + halfW, sigY + 40, {
            width: halfW,
            align: 'center',
            lineBreak: false,
        });
        doc.end();
        return bufferPromise;
    }
    drawDataUriImage(doc, dataUri, x, y, width, height) {
        if (!dataUri || typeof dataUri !== 'string' || !dataUri.startsWith('data:image/')) {
            return false;
        }
        try {
            const base64 = dataUri.split(';base64,').pop();
            if (!base64)
                return false;
            doc.image(Buffer.from(base64, 'base64'), x, y, {
                fit: [width, height],
                align: 'center',
                valign: 'center',
            });
            return true;
        }
        catch {
            return false;
        }
    }
    async generateRenewalReceipt(loan, renewalData) {
        const isRenew = renewalData?.mode !== 'DIRECT_TOPUP';
        const isPartialPrincipalRenew = renewalData?.mode === 'RENEW_PARTIAL_PRINCIPAL';
        const isInterestOnlyRenew = renewalData?.mode === 'RENEW_INTEREST_ONLY';
        const isTopupRenew = renewalData?.mode === 'RENEW_WITH_INTEREST_DEDUCTED';
        const topupAmt = renewalData?.topupAmount ?? 0;
        const principalPaid = renewalData?.principalPaid ?? 0;
        const intDeducted = renewalData?.interestDeducted ?? 0;
        const netDisbursed = renewalData?.netDisbursed ?? (topupAmt - intDeducted);
        const newPrincipal = renewalData?.afterPrincipal ?? loan.principalAmount ?? 0;
        const prevPrincipal = renewalData?.previousPrincipal ?? (newPrincipal - topupAmt + principalPaid);
        const txDate = renewalData?.transactionDate ?? new Date();
        const cust = loan.customer;
        const photoUrl = renewalData?.customerPhotoUrl ?? cust?.photoUrl;
        const signatureUrl = renewalData?.customerSignatureUrl ?? cust?.signatureUrl;
        if (isRenew) {
            const doc = new PDFDocument({
                size: [595.28, 419.53],
                margin: 0,
            });
            const bufferPromise = this.streamToBuffer(doc);
            const pageW = 595.28;
            const pageH = 419.53;
            const margin = 14;
            const x0 = margin;
            const y0 = margin;
            const iw = pageW - margin * 2;
            const ih = pageH - margin * 2;
            let y = y0 + 2;
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(17)
                .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
            doc.moveTo(x0 + 18, y + 10).lineTo(x0 + 170, y + 10).strokeColor('#000000').lineWidth(0.7).stroke();
            doc.moveTo(x0 + iw - 170, y + 10).lineTo(x0 + iw - 18, y + 10).strokeColor('#000000').lineWidth(0.7).stroke();
            y += 22;
            const pillW = 210;
            const pillX = x0 + (iw - pillW) / 2;
            doc.roundedRect(pillX, y, pillW, 18, 4).fill('#111827');
            doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10.5)
                .text('LOAN RENEWAL RECEIPT', pillX, y + 4, { width: pillW, align: 'center', lineBreak: false });
            y += 24;
            doc.roundedRect(x0, y, iw, 22, 4).strokeColor('#000000').lineWidth(0.6).stroke();
            const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
            const renewalNo = `RNW-${loan.loanCode}`;
            const metaText = `Renewal No.: ${renewalNo}   |   Loan No.: ${loan.loanCode}   |   Renewal Date: ${formatDate(txDate)}   |   Box No.: ${boxLabel}`;
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.2)
                .text(metaText, x0 + 8, y + 7, { width: iw - 16, align: 'center', lineBreak: false });
            y += 29;
            const gap = 14;
            const photoW = 132;
            const leftW = iw - gap - photoW;
            const bRowH = 19;
            const bHeaderH = 16;
            const bRows = [
                ['Name', cust?.fullName || '—'],
                ['Village', cust?.city || '—'],
                ['Phone No.', cust?.mobile || '—'],
            ];
            const borrowerH = bHeaderH + bRows.length * bRowH;
            doc.roundedRect(x0, y, leftW, borrowerH, 4).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.rect(x0, y, 130, bHeaderH).fillAndStroke('#e5e7eb', '#000000');
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('BORROWER DETAILS', x0 + 8, y + 4, { lineBreak: false });
            bRows.forEach(([label, val], idx) => {
                const ry = y + bHeaderH + idx * bRowH;
                if (idx > 0) {
                    doc.moveTo(x0, ry).lineTo(x0 + leftW, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
                }
                doc.fillColor('#000000').font('Helvetica').fontSize(8.5)
                    .text(label, x0 + 10, ry + 5, { width: 78, lineBreak: false });
                doc.text(':', x0 + 92, ry + 5, { lineBreak: false });
                doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000')
                    .text(val, x0 + 102, ry + 5, { width: leftW - 110, ellipsis: true, lineBreak: false });
            });
            const divX = x0 + leftW + gap / 2;
            doc.moveTo(divX, y + 2).lineTo(divX, y + borrowerH - 2).strokeColor('#4b5563').lineWidth(0.6).stroke();
            const photoX = x0 + leftW + gap;
            doc.roundedRect(photoX, y, photoW, borrowerH, 4).strokeColor('#000000').lineWidth(0.6).stroke();
            const photoDrawn = this.drawDataUriImage(doc, photoUrl, photoX + 4, y + 4, photoW - 8, borrowerH - 8);
            if (!photoDrawn) {
                doc.font('Helvetica').fontSize(8).fillColor('#374151')
                    .text('Customer\nPhoto', photoX, y + borrowerH / 2 - 10, { width: photoW, align: 'center' });
            }
            y += borrowerH + 9;
            const rHeaderH = 16;
            const typeRowH = 23;
            const tRowH = 19;
            const tableRowsCount = 5;
            const tableH = tableRowsCount * tRowH;
            const renewalBoxH = rHeaderH + typeRowH + tableH + 8;
            doc.roundedRect(x0, y, iw, renewalBoxH, 4).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.rect(x0, y, 130, rHeaderH).fillAndStroke('#e5e7eb', '#000000');
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('RENEWAL DETAILS', x0 + 8, y + 4, { lineBreak: false });
            const typeY = y + rHeaderH + 4;
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('Renewal Type', x0 + 10, typeY + 3, { lineBreak: false });
            doc.text(':', x0 + 82, typeY + 3, { lineBreak: false });
            const drawCheckbox = (cx, cy, checked) => {
                doc.roundedRect(cx, cy, 12, 12, 2).strokeColor('#000000').lineWidth(0.8).stroke();
                if (checked) {
                    doc.moveTo(cx + 2.5, cy + 6.2)
                        .lineTo(cx + 5, cy + 9)
                        .lineTo(cx + 9.5, cy + 3)
                        .strokeColor('#000000')
                        .lineWidth(1.4)
                        .stroke();
                }
            };
            const cb1X = x0 + 96;
            drawCheckbox(cb1X, typeY + 1, isInterestOnlyRenew);
            doc.fillColor('#000000').font(isInterestOnlyRenew ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
                .text('Interest Paid (Tenure Extended)', cb1X + 16, typeY + 3, { lineBreak: false });
            const cb2X = x0 + 258;
            drawCheckbox(cb2X, typeY + 1, isPartialPrincipalRenew);
            doc.fillColor('#000000').font(isPartialPrincipalRenew ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
                .text('Part Principal + Interest', cb2X + 16, typeY + 3, { lineBreak: false });
            const cb3X = x0 + 408;
            drawCheckbox(cb3X, typeY + 1, isTopupRenew);
            doc.fillColor('#000000').font(isTopupRenew ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
                .text('Renew + Extra Money', cb3X + 16, typeY + 3, { lineBreak: false });
            const tblX = x0 + 8;
            const tblY = y + rHeaderH + typeRowH;
            const tblW = iw - 16;
            const cWidths = [tblW * 0.27, tblW * 0.22, tblW * 0.27, tblW * 0.24];
            doc.rect(tblX, tblY, tblW, tableH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.rect(tblX, tblY, tblW, tRowH).fillAndStroke('#e5e7eb', '#000000');
            const headers = ['Particulars', 'Previous', 'This Renewal', 'After Renewal'];
            let cx = tblX;
            headers.forEach((h, i) => {
                if (i > 0) {
                    doc.moveTo(cx, tblY).lineTo(cx, tblY + tRowH * 4).strokeColor('#4b5563').lineWidth(0.5).stroke();
                }
                doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
                    .text(h, cx + 6, tblY + 5, {
                    width: cWidths[i] - 12,
                    align: i === 0 ? 'left' : 'center',
                    lineBreak: false,
                });
                cx += cWidths[i];
            });
            const principalChangeText = isTopupRenew
                ? `+Rs. ${topupAmt.toLocaleString('en-IN')}`
                : principalPaid > 0
                    ? `-Rs. ${principalPaid.toLocaleString('en-IN')}`
                    : '—';
            const thirdRowLabel = isTopupRenew ? 'Net Cash Disbursed' : 'Total Paid';
            const thirdRowVal = isTopupRenew
                ? `Rs. ${netDisbursed.toLocaleString('en-IN')}`
                : `Rs. ${(principalPaid + intDeducted).toLocaleString('en-IN')}`;
            const bodyRows = [
                ['Principal Amount', `Rs. ${prevPrincipal.toLocaleString('en-IN')}`, principalChangeText, `Rs. ${newPrincipal.toLocaleString('en-IN')}`, false],
                [isTopupRenew ? 'Interest Deducted (-)' : 'Interest Amount', '—', `Rs. ${intDeducted.toLocaleString('en-IN')}`, '—', false],
                [thirdRowLabel, '—', thirdRowVal, '—', true],
            ];
            bodyRows.forEach(([col0, col1, col2, col3, isBold], rIdx) => {
                const ry = tblY + tRowH * (rIdx + 1);
                doc.moveTo(tblX, ry).lineTo(tblX + tblW, ry).strokeColor('#9ca3af').lineWidth(0.5).stroke();
                const vals = [col0, col1, col2, col3];
                let colX = tblX;
                vals.forEach((v, cIdx) => {
                    doc.fillColor('#000000')
                        .font(isBold && (cIdx === 0 || cIdx === 2) ? 'Helvetica-Bold' : 'Helvetica')
                        .fontSize(8.3)
                        .text(v, colX + 6, ry + 5, {
                        width: cWidths[cIdx] - 12,
                        align: cIdx === 0 ? 'left' : 'center',
                        lineBreak: false,
                    });
                    colX += cWidths[cIdx];
                });
            });
            const matY = tblY + tRowH * 4;
            doc.moveTo(tblX, matY).lineTo(tblX + tblW, matY).strokeColor('#4b5563').lineWidth(0.6).stroke();
            doc.moveTo(tblX + cWidths[0], matY).lineTo(tblX + cWidths[0], matY + tRowH).strokeColor('#4b5563').lineWidth(0.6).stroke();
            doc.rect(tblX + cWidths[0], matY, tblW - cWidths[0], tRowH).fill('#f3f4f6');
            doc.rect(tblX, matY, tblW, tRowH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
                .text('New Maturity Date', tblX + 6, matY + 5, { width: cWidths[0] - 12, align: 'left', lineBreak: false });
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.8)
                .text(formatDate(loan.maturityDate), tblX + cWidths[0] + 6, matY + 5, {
                width: tblW - cWidths[0] - 12,
                align: 'center',
                lineBreak: false,
            });
            const sigBoxH = 64;
            const sigY = y0 + ih - sigBoxH;
            doc.roundedRect(x0, sigY, iw, sigBoxH, 4).strokeColor('#000000').lineWidth(0.6).stroke();
            const halfW = iw / 2;
            doc.moveTo(x0 + halfW, sigY + 6).lineTo(x0 + halfW, sigY + sigBoxH - 6)
                .strokeColor('#4b5563').lineWidth(0.6).stroke();
            this.drawDataUriImage(doc, signatureUrl, x0 + halfW / 2 - 65, sigY + 4, 130, 32);
            doc.moveTo(x0 + 36, sigY + 40).lineTo(x0 + halfW - 36, sigY + 40)
                .strokeColor('#000000').lineWidth(0.6).stroke();
            doc.fillColor('#000000').font('Helvetica').fontSize(8.5)
                .text('Borrower Signature / Thumb Impression', x0, sigY + 45, {
                width: halfW,
                align: 'center',
                lineBreak: false,
            });
            doc.moveTo(x0 + halfW + 36, sigY + 40).lineTo(x0 + iw - 36, sigY + 40)
                .strokeColor('#000000').lineWidth(0.6).stroke();
            doc.fillColor('#000000').font('Helvetica').fontSize(8.5)
                .text('Authorized Signatory', x0 + halfW, sigY + 45, {
                width: halfW,
                align: 'center',
                lineBreak: false,
            });
            doc.end();
            return bufferPromise;
        }
        if (!isRenew) {
            const doc = new PDFDocument({
                size: [595.28, 419.53],
                margin: 0,
            });
            const bufferPromise = this.streamToBuffer(doc);
            const pageW = 595.28;
            const pageH = 419.53;
            const margin = 14;
            const x0 = margin;
            const y0 = margin;
            const iw = pageW - margin * 2;
            const ih = pageH - margin * 2;
            doc.rect(x0, y0, iw, ih).strokeColor('#000000').lineWidth(0.9).stroke();
            let y = y0 + 6;
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(17)
                .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
            y += 20;
            const pillW = 260;
            const pillX = x0 + (iw - pillW) / 2;
            doc.roundedRect(pillX, y, pillW, 18, 4).strokeColor('#000000').lineWidth(0.9).stroke();
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(11)
                .text('ADDITIONAL MONEY RECEIPT', pillX, y + 3.5, {
                width: pillW,
                align: 'center',
                lineBreak: false,
            });
            y += 23;
            const metaX = x0 + 8;
            const metaW = iw - 16;
            const metaH = 19;
            const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
            const receiptNo = `AM-${loan.loanCode}`;
            const metaCols = [
                ['Receipt No. :', receiptNo, metaW * 0.28],
                ['Loan No. :', loan.loanCode, metaW * 0.30],
                ['Date :', formatDate(txDate), metaW * 0.24],
                ['Box No. :', boxLabel, metaW * 0.18],
            ];
            doc.rect(metaX, y, metaW, metaH).strokeColor('#000000').lineWidth(0.6).stroke();
            let mx = metaX;
            metaCols.forEach(([lbl, val, w], i) => {
                if (i > 0) {
                    doc.moveTo(mx, y).lineTo(mx, y + metaH).strokeColor('#000000').lineWidth(0.5).stroke();
                }
                doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
                    .text(`${lbl} `, mx + 6, y + 5.5, { continued: true, lineBreak: false })
                    .font('Helvetica')
                    .text(val, { lineBreak: false });
                mx += w;
            });
            y += metaH + 5;
            const gap = 8;
            const photoW = 148;
            const leftW = metaW - gap - photoW;
            const bHeaderH = 15;
            const bRowH = 17;
            const bRows = [
                ['Name', cust?.fullName || '—'],
                ['Village', cust?.city || '—'],
                ['Phone No.', cust?.mobile || '—'],
            ];
            const borrowerH = bHeaderH + bRows.length * bRowH;
            doc.rect(metaX, y, leftW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.rect(metaX, y, leftW, bHeaderH).fillAndStroke('#e5e7eb', '#000000');
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('BORROWER DETAILS', metaX + 7, y + 3.5, { lineBreak: false });
            bRows.forEach(([label, val], idx) => {
                const ry = y + bHeaderH + idx * bRowH;
                if (idx > 0) {
                    doc.moveTo(metaX, ry).lineTo(metaX + leftW, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
                }
                doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
                    .text(label, metaX + 8, ry + 4.5, { width: 78, lineBreak: false });
                doc.text(':', metaX + 88, ry + 4.5, { lineBreak: false });
                doc.font('Helvetica-Bold').fontSize(8.3).fillColor('#000000')
                    .text(val, metaX + 98, ry + 4.5, { width: leftW - 106, ellipsis: true, lineBreak: false });
            });
            const photoX = metaX + leftW + gap;
            doc.rect(photoX, y, photoW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('CUSTOMER PHOTO', photoX, y + 3.5, { width: photoW, align: 'center', lineBreak: false });
            const innerPhotoX = photoX + 26;
            const innerPhotoY = y + 16;
            const innerPhotoW = photoW - 52;
            const innerPhotoH = borrowerH - 20;
            doc.rect(innerPhotoX, innerPhotoY, innerPhotoW, innerPhotoH).strokeColor('#000000').lineWidth(0.5).stroke();
            const photoDrawn = this.drawDataUriImage(doc, photoUrl, innerPhotoX + 2, innerPhotoY + 2, innerPhotoW - 4, innerPhotoH - 4);
            if (!photoDrawn) {
                doc.font('Helvetica').fontSize(7).fillColor('#4b5563')
                    .text('Photo', innerPhotoX, innerPhotoY + innerPhotoH / 2 - 4, { width: innerPhotoW, align: 'center' });
            }
            y += borrowerH + 5;
            const dHeaderH = 15;
            const subNoteH = 14;
            doc.rect(metaX, y, metaW, dHeaderH).fillAndStroke('#e5e7eb', '#000000');
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('ADDITIONAL MONEY DETAILS', metaX, y + 3.5, { width: metaW, align: 'center', lineBreak: false });
            y += dHeaderH;
            doc.rect(metaX, y, metaW, subNoteH).strokeColor('#000000').lineWidth(0.5).stroke();
            doc.fillColor('#000000').font('Helvetica-Oblique').fontSize(7.4)
                .text('Additional amount issued against existing loan. Interest not paid in this transaction. Existing due date / maturity date remains unchanged.', metaX + 6, y + 3.5, { width: metaW - 12, align: 'center', lineBreak: false });
            y += subNoteH + 4;
            const tRowH = 16;
            const tblH = tRowH * 6;
            const cWidths = [metaW * 0.28, metaW * 0.23, metaW * 0.25, metaW * 0.24];
            doc.rect(metaX, y, metaW, tblH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.rect(metaX, y, metaW, tRowH).fillAndStroke('#e5e7eb', '#000000');
            const tHeaders = ['Particulars', 'Previous', 'This Transaction', 'After Transaction'];
            let cx = metaX;
            tHeaders.forEach((h, i) => {
                if (i > 0) {
                    doc.moveTo(cx, y).lineTo(cx, y + tblH).strokeColor('#4b5563').lineWidth(0.5).stroke();
                }
                doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.2)
                    .text(h, cx + 6, y + 4, {
                    width: cWidths[i] - 12,
                    align: i === 0 ? 'left' : 'center',
                    lineBreak: false,
                });
                cx += cWidths[i];
            });
            const matStr = formatDate(loan.maturityDate);
            const tRows = [
                ['Principal Amount', `Rs. ${prevPrincipal.toLocaleString('en-IN')}`, '—', `Rs. ${newPrincipal.toLocaleString('en-IN')}`, true],
                ['Additional Money Given', '—', `Rs. ${topupAmt.toLocaleString('en-IN')}`, '—', false],
                ['Interest Paid', '—', 'Rs. 0 / Nil', '—', false],
                ['Total Cash Disbursed', '—', `Rs. ${netDisbursed.toLocaleString('en-IN')}`, '—', true],
                ['Maturity / Due Date', matStr, '—', matStr, true],
            ];
            tRows.forEach(([col0, col1, col2, col3, boldLastOrMid], rIdx) => {
                const ry = y + tRowH * (rIdx + 1);
                doc.moveTo(metaX, ry).lineTo(metaX + metaW, ry).strokeColor('#9ca3af').lineWidth(0.45).stroke();
                const vals = [col0, col1, col2, col3];
                let colX = metaX;
                vals.forEach((v, cIdx) => {
                    const useBold = cIdx === 0 ||
                        (boldLastOrMid && ((rIdx === 0 && cIdx === 3) || (rIdx === 3 && cIdx === 2) || (rIdx === 4 && cIdx === 3)));
                    doc.fillColor('#000000').font(useBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.1)
                        .text(v, colX + 6, ry + 4, {
                        width: cWidths[cIdx] - 12,
                        align: cIdx === 0 ? 'left' : 'center',
                        lineBreak: false,
                    });
                    colX += cWidths[cIdx];
                });
            });
            y += tblH + 4;
            const noteBarH = 16;
            doc.rect(metaX, y, metaW, noteBarH).strokeColor('#000000').lineWidth(0.6).stroke();
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
                .text(`Additional amount issued against Loan No. ${loan.loanCode}.`, metaX + 6, y + 4, {
                width: metaW - 12,
                align: 'center',
                lineBreak: false,
            });
            const sigBoxH = 56;
            const sigY = y0 + ih - 8 - sigBoxH;
            doc.rect(metaX, sigY, metaW, sigBoxH).strokeColor('#000000').lineWidth(0.6).stroke();
            const halfW = metaW / 2;
            doc.moveTo(metaX + halfW, sigY).lineTo(metaX + halfW, sigY + sigBoxH)
                .strokeColor('#000000').lineWidth(0.5).stroke();
            this.drawDataUriImage(doc, signatureUrl, metaX + halfW / 2 - 65, sigY + 4, 130, 32);
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('Borrower Signature / Thumb Impression', metaX, sigY + 40, {
                width: halfW,
                align: 'center',
                lineBreak: false,
            });
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
                .text('Authorized Signatory', metaX + halfW, sigY + 40, {
                width: halfW,
                align: 'center',
                lineBreak: false,
            });
            doc.end();
            return bufferPromise;
        }
        const doc = new PDFDocument({ size: [595.28, 419.53], margin: 0 });
        const bufferPromise = this.streamToBuffer(doc);
        doc.end();
        return bufferPromise;
    }
    async generateRenewalReleaseBill(loan, renewalData) {
        const doc = new PDFDocument({ size: [595.28, 419.53], margin: 0 });
        const bufferPromise = this.streamToBuffer(doc);
        const pageW = 595.28;
        const pageH = 419.53;
        const margin = 14;
        const x0 = margin;
        const y0 = margin;
        const iw = pageW - margin * 2;
        const ih = pageH - margin * 2;
        const topupAmt = renewalData?.topupAmount ?? 0;
        const principalPaid = renewalData?.principalPaid ?? 0;
        const intDeducted = renewalData?.interestDeducted ?? 0;
        const newPrincipal = renewalData?.afterPrincipal ?? loan.principalAmount ?? 0;
        const prevPrincipal = renewalData?.previousPrincipal ?? (newPrincipal - topupAmt + principalPaid);
        const txDate = renewalData?.transactionDate ?? new Date();
        const prevDate = renewalData?.previousSanctionedDate ?? loan.sanctionedDate ?? txDate;
        const biometricVerified = renewalData?.biometricVerified === true;
        const cust = loan.customer;
        const photoUrl = renewalData?.customerPhotoUrl ?? cust?.photoUrl;
        const signatureUrl = renewalData?.customerSignatureUrl ?? cust?.signatureUrl;
        const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || '—';
        doc.rect(x0, y0, iw, ih).strokeColor('#000000').lineWidth(0.9).stroke();
        const badgeW = 86;
        const badgeH = 18;
        doc.roundedRect(x0 + 10, y0 + 8, badgeW, badgeH, 3).fill('#111827');
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9.5)
            .text('RENEW', x0 + 10, y0 + 12, { width: badgeW, align: 'center', lineBreak: false });
        doc.roundedRect(x0 + iw - 128, y0 + 8, 118, badgeH, 3).strokeColor('#000000').lineWidth(0.7).stroke();
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text(biometricVerified ? 'BIOMETRIC VERIFIED' : 'NO SCAN RECORDED', x0 + iw - 128, y0 + 12.5, {
            width: 118,
            align: 'center',
            lineBreak: false,
        });
        let y = y0 + 7;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(16)
            .text('RADHIKA JEWELLERS', x0, y, { width: iw, align: 'center', lineBreak: false });
        y += 19;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
            .text('GOLD RELEASE & RENEWAL BILL (SAME-DAY RE-PLEDGE)', x0, y, {
            width: iw,
            align: 'center',
            lineBreak: false,
        });
        y += 16;
        const metaX = x0 + 8;
        const metaW = iw - 16;
        doc.rect(metaX, y, metaW, 19).strokeColor('#000000').lineWidth(0.6).stroke();
        const metaText = `Release Ref: REL-${loan.loanCode}   |   Loan No.: ${loan.loanCode}   |   Release / Renew Date: ${formatDate(txDate)}   |   Box No.: ${boxLabel}`;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8)
            .text(metaText, metaX + 6, y + 5.5, { width: metaW - 12, align: 'center', lineBreak: false });
        y += 24;
        const gap = 8;
        const photoW = 132;
        const leftW = metaW - gap - photoW;
        const bHeaderH = 15;
        const bRowH = 17;
        const bRows = [
            ['Borrower Name', cust?.fullName || '—'],
            ['Village / Mobile', `${cust?.city || '—'}  |  ${cust?.mobile || '—'}`],
            ['Prior Pledge Date', `${formatDate(prevDate)}   ->   Released & Re-Pledged: ${formatDate(txDate)}`],
        ];
        const borrowerH = bHeaderH + bRows.length * bRowH;
        doc.rect(metaX, y, leftW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(metaX, y, leftW, bHeaderH).fillAndStroke('#e5e7eb', '#000000');
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.3)
            .text('BORROWER & RENEWAL VERIFICATION', metaX + 7, y + 3.5, { lineBreak: false });
        bRows.forEach(([label, val], idx) => {
            const ry = y + bHeaderH + idx * bRowH;
            if (idx > 0) {
                doc.moveTo(metaX, ry).lineTo(metaX + leftW, ry).strokeColor('#d1d5db').lineWidth(0.4).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.2)
                .text(label, metaX + 8, ry + 4.5, { width: 88, lineBreak: false });
            doc.text(':', metaX + 98, ry + 4.5, { lineBreak: false });
            doc.font('Helvetica').fontSize(8.2).fillColor('#000000')
                .text(val, metaX + 106, ry + 4.5, { width: leftW - 114, ellipsis: true, lineBreak: false });
        });
        const photoX = metaX + leftW + gap;
        doc.rect(photoX, y, photoW, borrowerH).strokeColor('#000000').lineWidth(0.6).stroke();
        const photoDrawn = this.drawDataUriImage(doc, photoUrl, photoX + 4, y + 4, photoW - 8, borrowerH - 8);
        if (!photoDrawn) {
            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#4b5563')
                .text('CUSTOMER\nPHOTO', photoX, y + borrowerH / 2 - 9, { width: photoW, align: 'center' });
        }
        y += borrowerH + 6;
        const tRowH = 16;
        const tblH = tRowH * 5;
        const cWidths = [metaW * 0.34, metaW * 0.22, metaW * 0.22, metaW * 0.22];
        doc.rect(metaX, y, metaW, tblH).strokeColor('#000000').lineWidth(0.6).stroke();
        doc.rect(metaX, y, metaW, tRowH).fillAndStroke('#e5e7eb', '#000000');
        const headers = ['Settlement Particulars', 'Previous Pledge', 'Paid Today', 'Re-Pledged Today'];
        let cx = metaX;
        headers.forEach((h, i) => {
            if (i > 0) {
                doc.moveTo(cx, y).lineTo(cx, y + tblH).strokeColor('#4b5563').lineWidth(0.5).stroke();
            }
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.1)
                .text(h, cx + 6, y + 4, { width: cWidths[i] - 12, align: i === 0 ? 'left' : 'center', lineBreak: false });
            cx += cWidths[i];
        });
        const totalPaid = principalPaid + intDeducted;
        const tblRows = [
            ['Principal Amount', `Rs. ${prevPrincipal.toLocaleString('en-IN')}`, principalPaid > 0 ? `Rs. ${principalPaid.toLocaleString('en-IN')}` : 'Rs. 0', `Rs. ${newPrincipal.toLocaleString('en-IN')}`, true],
            ['Interest Settled', '—', `Rs. ${intDeducted.toLocaleString('en-IN')}`, 'Cleared', false],
            ['Total Paid for Release', '—', `Rs. ${totalPaid.toLocaleString('en-IN')}`, '—', true],
            ['Effective Date & Maturity', formatDate(prevDate), formatDate(txDate), `${formatDate(txDate)} -> ${formatDate(loan.maturityDate)}`, false],
        ];
        tblRows.forEach(([c0, c1, c2, c3, bold], rIdx) => {
            const ry = y + tRowH * (rIdx + 1);
            doc.moveTo(metaX, ry).lineTo(metaX + metaW, ry).strokeColor('#9ca3af').lineWidth(0.45).stroke();
            const vals = [c0, c1, c2, c3];
            let colX = metaX;
            vals.forEach((v, cIdx) => {
                doc.fillColor('#000000')
                    .font(bold && (cIdx === 0 || cIdx === 2 || cIdx === 3) ? 'Helvetica-Bold' : 'Helvetica')
                    .fontSize(8)
                    .text(v, colX + 6, ry + 4, { width: cWidths[cIdx] - 12, align: cIdx === 0 ? 'left' : 'center', lineBreak: false });
                colX += cWidths[cIdx];
            });
        });
        y += tblH + 6;
        doc.rect(metaX, y, metaW, 24).fillAndStroke('#f3f4f6', '#000000');
        doc.fillColor('#000000').font('Helvetica').fontSize(7.5)
            .text(`Constructive Gold Release & Same-Day Re-Pledge: Prior pledge (${formatDate(prevDate)}) is settled and released today (${formatDate(txDate)}). Pledged ornaments in ${boxLabel} are re-pledged today under the updated principal of Rs. ${newPrincipal.toLocaleString('en-IN')}.`, metaX + 8, y + 4, { width: metaW - 16, align: 'center', lineGap: 1.5 });
        const sigBoxH = 56;
        const sigY = y0 + ih - 8 - sigBoxH;
        doc.rect(metaX, sigY, metaW, sigBoxH).strokeColor('#000000').lineWidth(0.6).stroke();
        const halfW = metaW / 2;
        doc.moveTo(metaX + halfW, sigY).lineTo(metaX + halfW, sigY + sigBoxH)
            .strokeColor('#000000').lineWidth(0.5).stroke();
        this.drawDataUriImage(doc, signatureUrl, metaX + halfW / 2 - 65, sigY + 4, 130, 32);
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
            .text('Borrower Signature / Thumb Impression', metaX, sigY + 40, {
            width: halfW,
            align: 'center',
            lineBreak: false,
        });
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5)
            .text('Authorized Signatory', metaX + halfW, sigY + 40, {
            width: halfW,
            align: 'center',
            lineBreak: false,
        });
        doc.end();
        return bufferPromise;
    }
};
PdfGeneratorService = __decorate([
    Injectable()
], PdfGeneratorService);
export { PdfGeneratorService };
//# sourceMappingURL=pdf-generator.service.js.map