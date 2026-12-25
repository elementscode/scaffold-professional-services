import { test, equal, db } from "@elements/app";
import { CODES } from "#app/shared/books/chart";

/*
 * What must be true of the demo migration's rows on whatever day the
 * database was made, read from the test database, which gets the same
 * migration. The migration works its days out from the day it is applied
 * and leaves out a row whose day has not come, so these checks are of rows
 * that depend on that day. Each compares the rows with each other or with
 * today, never with a fixed day or count, so they pass on any day. On a
 * deploy machine the migration is not applied, and each check is of no rows.
 */

function count(found: { rows: number } | undefined): number {
  return found?.rows ?? 0;
}

test("the demo's rows", () => {
  test("the ledger's receivables are what the sent invoices are still owed", () => {
    const ledger = db.query<{ cents: number }>`
      select coalesce(sum(e.debitCents - e.creditCents), 0)::float8 as cents
      from accountingLedger.entries e
      join accountingLedger.transactions t on t.id = e.transactionId
      join accountingLedger.accounts a on a.id = e.accountId
      where
        a.code = ${CODES.receivables}
        and t.status = 'posted'
    `.firstOrThrow();

    const invoices = db.query<{ cents: number }>`
      select (
        (
          select coalesce(sum(l.amountCents), 0)
          from accountingInvoices.lines l
          join accountingInvoices.invoices i on i.id = l.invoiceId
          where i.status = 'sent'
        ) - (
          select coalesce(sum(p.amountCents), 0)
          from accountingInvoices.payments p
        )
      )::float8 as cents
    `.firstOrThrow();

    equal(ledger.cents, invoices.cents);
  });

  test("every billed time entry names an invoice line that exists, and the line bills exactly its entries", () => {
    const orphans = db.query<{ rows: number }>`
      select count(*)::int as rows
      from workTasks.timeEntries e
      where
        e.invoiceLineId is not null
        and not exists (
          select 1
          from accountingInvoices.lines l
          where l.id = e.invoiceLineId
        )
    `.first();

    const uneven = db.query<{ rows: number }>`
      select count(*)::int as rows
      from (
        select l.id
        from accountingInvoices.lines l
        join workTasks.timeEntries e on e.invoiceLineId = l.id
        group by
          l.id,
          l.quantity
        having sum(e.minutes) <> round(l.quantity * 60)
      ) lines
    `.first();

    equal(count(orphans), 0);
    equal(count(uneven), 0);
  });

  test("no time, invoice, payment, journal entry or bank transaction is dated after today", () => {
    const later = db.query<{ rows: number }>`
      select (
        (select count(*) from workTasks.timeEntries where workedOn > current_date)
        + (select count(*) from accountingInvoices.invoices where issuedOn > current_date)
        + (select count(*) from accountingInvoices.payments where paidOn > current_date)
        + (select count(*) from accountingLedger.transactions where postedOn > current_date)
        + (select count(*) from bankFeeds.transactions where postedOn > current_date)
        + (select count(*) from workTasks.tasks where completedAt > now())
      )::int as rows
    `.first();

    equal(count(later), 0);
  });

  test("time is logged and money moves on working days only", () => {
    const weekend = db.query<{ rows: number }>`
      select (
        (select count(*) from workTasks.timeEntries where extract(isodow from workedOn) > 5)
        + (select count(*) from accountingInvoices.invoices where extract(isodow from issuedOn) > 5)
        + (select count(*) from accountingInvoices.payments where extract(isodow from paidOn) > 5)
      )::int as rows
    `.first();

    equal(count(weekend), 0);
  });
});
