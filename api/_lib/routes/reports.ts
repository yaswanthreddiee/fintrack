import { Hono } from 'hono';
import { query } from '../db.js';
import { requireAuth, requireRoles } from '../auth.js';
import { buildTextReportPdf } from '../helpers.js';

function formatDate(d: unknown): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function trunc(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}.`;
}

export const reportRoutes = new Hono();
reportRoutes.use('*', requireAuth);
reportRoutes.use('*', requireRoles('Super Admin', 'Admin', 'Accounts Staff', 'Auditor'));

reportRoutes.get('/export/csv', async (c) => {
  const type = (c.req.query('type') || 'transactions').toLowerCase();
  const dateFrom = c.req.query('dateFrom');
  const dateTo = c.req.query('dateTo');
  const lines: string[] = [];

  if (type === 'customers') {
    lines.push('CustomerCode,FullName,MobileNumber,City,AadhaarStatus,PanStatus,Status,CreatedAt');
    const { rows } = await query(`SELECT * FROM customers ORDER BY "CustomerCode" ASC`);
    for (const r of rows) {
      lines.push(
        `${r.CustomerCode},"${r.FullName}",${r.MobileNumber},"${r.City}",${r.AadhaarStatus},${r.PanStatus},${r.Status},${formatDate(r.CreatedAt)}`
      );
    }
  } else if (type === 'cards') {
    lines.push('CardCode,CustomerCode,CardType,BankName,MaskedCardNumber,ChargePercentage,EffectiveDate,Status');
    const { rows } = await query(
      `SELECT cd.*, cu."CustomerCode" FROM cards cd JOIN customers cu ON cu."Id" = cd."CustomerId" ORDER BY cd."CardCode" ASC`
    );
    for (const r of rows) {
      lines.push(
        `${r.CardCode},${r.CustomerCode},${r.CardType},"${r.BankName}","${r.MaskedCardNumber}",${Number(r.ChargePercentage).toFixed(2)},${formatDate(r.EffectiveDate)},${r.Status}`
      );
    }
  } else if (type === 'dues') {
    lines.push('DueCode,CustomerCode,Description,TotalPayable,PaidAmount,OutstandingBalance,DueDate,Status');
    const { rows } = await query(
      `SELECT d.*, cu."CustomerCode" FROM customer_dues d JOIN customers cu ON cu."Id" = d."CustomerId" ORDER BY d."DueDate" ASC`
    );
    for (const r of rows) {
      lines.push(
        `${r.DueCode},${r.CustomerCode},"${r.ChargeDescription}",${Number(r.TotalPayable).toFixed(2)},${Number(r.PaidAmount).toFixed(2)},${Number(r.OutstandingBalance).toFixed(2)},${formatDate(r.DueDate)},${r.Status}`
      );
    }
  } else {
    lines.push('TransactionCode,Date,Time,CustomerCode,CardType,OriginalAmount,AppliedPercentage,CalculatedCharges,ActualTransferredAmount,ExternalReference,Status');
    const where: string[] = [];
    const params: unknown[] = [];
    if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      params.push(dateFrom);
      where.push(`t."TransactionDate" >= $${params.length}::date`);
    }
    if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      params.push(dateTo);
      where.push(`t."TransactionDate" <= $${params.length}::date`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT t.*, cu."CustomerCode", cd."CardType"
       FROM transactions t
       JOIN customers cu ON cu."Id" = t."CustomerId"
       JOIN cards cd ON cd."Id" = t."CardId"
       ${whereSql}
       ORDER BY t."TransactionDate" DESC`,
      params
    );
    for (const t of rows) {
      lines.push(
        `${t.TransactionCode},${formatDate(t.TransactionDate)},${String(t.TransactionTime).slice(0, 5)},${t.CustomerCode},${t.CardType},${Number(t.OriginalAmount).toFixed(2)},${Number(t.AppliedPercentage).toFixed(2)},${Number(t.CalculatedCharges).toFixed(2)},${Number(t.ActualTransferredAmount).toFixed(2)},${t.ExternalReference},${t.Status}`
      );
    }
  }

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="fintrack_${type}_${stamp}.csv"`,
    },
  });
});

reportRoutes.get('/export/pdf', async (c) => {
  const type = (c.req.query('type') || 'transactions').toLowerCase();
  const dateFrom = c.req.query('dateFrom');
  const dateTo = c.req.query('dateTo');
  const lines: string[] = [];

  if (type === 'customers') {
    lines.push('CODE     | NAME                 | MOBILE     | CITY         | STATUS');
    lines.push('-'.repeat(76));
    const { rows } = await query(`SELECT * FROM customers ORDER BY "CustomerCode" ASC LIMIT 200`);
    for (const r of rows) {
      lines.push(
        `${String(r.CustomerCode).padEnd(8)} | ${trunc(String(r.FullName), 20).padEnd(20)} | ${String(r.MobileNumber).padEnd(10)} | ${trunc(String(r.City), 12).padEnd(12)} | ${r.Status}`
      );
    }
  } else if (type === 'cards') {
    lines.push('CARD     | CUST     | TYPE   | BANK            | MASKED              | RATE');
    lines.push('-'.repeat(78));
    const { rows } = await query(
      `SELECT cd.*, cu."CustomerCode" FROM cards cd JOIN customers cu ON cu."Id" = cd."CustomerId" ORDER BY cd."CardCode" ASC LIMIT 200`
    );
    for (const r of rows) {
      lines.push(
        `${String(r.CardCode).padEnd(8)} | ${String(r.CustomerCode).padEnd(8)} | ${String(r.CardType).padEnd(6)} | ${trunc(String(r.BankName), 15).padEnd(15)} | ${String(r.MaskedCardNumber).padEnd(19)} | ${Number(r.ChargePercentage).toFixed(2)}%`
      );
    }
  } else if (type === 'dues') {
    lines.push('DUE      | CUST     | PAYABLE    | PAID       | BALANCE    | DUE DATE   | STATUS');
    lines.push('-'.repeat(82));
    const { rows } = await query(
      `SELECT d.*, cu."CustomerCode" FROM customer_dues d JOIN customers cu ON cu."Id" = d."CustomerId" ORDER BY d."DueDate" ASC LIMIT 200`
    );
    for (const d of rows) {
      lines.push(
        `${String(d.DueCode).padEnd(8)} | ${String(d.CustomerCode).padEnd(8)} | ${Number(d.TotalPayable).toFixed(2).padStart(10)} | ${Number(d.PaidAmount).toFixed(2).padStart(10)} | ${Number(d.OutstandingBalance).toFixed(2).padStart(10)} | ${formatDate(d.DueDate)} | ${d.Status}`
      );
    }
  } else {
    lines.push('TXN ID        | DATE       | CUST     | AMOUNT     | RATE  | CHARGE   | ACTUAL');
    lines.push('-'.repeat(82));
    const where: string[] = [];
    const params: unknown[] = [];
    if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      params.push(dateFrom);
      where.push(`t."TransactionDate" >= $${params.length}::date`);
    }
    if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      params.push(dateTo);
      where.push(`t."TransactionDate" <= $${params.length}::date`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT t.*, cu."CustomerCode" FROM transactions t JOIN customers cu ON cu."Id" = t."CustomerId" ${whereSql} ORDER BY t."TransactionDate" DESC LIMIT 200`,
      params
    );
    for (const t of rows) {
      lines.push(
        `${String(t.TransactionCode).padEnd(13)} | ${formatDate(t.TransactionDate)} | ${String(t.CustomerCode).padEnd(8)} | ${Number(t.OriginalAmount).toFixed(2).padStart(10)} | ${Number(t.AppliedPercentage).toFixed(2).padStart(4)}% | ${Number(t.CalculatedCharges).toFixed(2).padStart(8)} | ${Number(t.ActualTransferredAmount).toFixed(2).padStart(10)}`
      );
    }
  }

  const pdfBytes = buildTextReportPdf(
    `FinTrack Operational Report - ${type.toUpperCase()}`,
    `Generated UTC: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    lines
  );
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="fintrack_${type}_${stamp}.pdf"`,
    },
  });
});
