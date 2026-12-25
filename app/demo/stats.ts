/*
 * Prints the figures of the demo plan, for a person who changes the roster
 * or the plan and wants to see what the firm looks like before the
 * migration is regenerated: what was invoiced in each of the last months,
 * the hours and utilization of each month of the detail window, and, for
 * every working day of the reference month, what is owed and what is
 * overdue at the end of that day. A database made on the 9th working day of
 * a month has the figures of the 9th line.
 *
 *   elements run app/demo/stats.ts
 *
 * It reads no database and writes nothing.
 */
import { DETAIL_MONTHS, REFERENCE_DAY, addMonths, buildDemoPlan, invoicedByMonth, monthStart, workdaysBetween } from "./plan";
import type { Day, PlanInvoice } from "./plan";

const plan = buildDemoPlan();
const referenceMonth = monthStart(REFERENCE_DAY);

function dollars(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

/* What an invoice is still owed at the end of a day. */
function owedOn(invoice: PlanInvoice, day: Day): number {
  const paid = invoice.payments
    .filter((payment) => payment.paidOn <= day)
    .reduce((sum, payment) => sum + payment.amountCents, 0);

  return invoice.totalCents - paid;
}

console.log("Invoiced by month");

for (const month of invoicedByMonth(plan).slice(-8)) {
  console.log(`  ${month.month}  ${dollars(month.invoicedCents)}  ${month.invoices} invoices`);
}

console.log("Time by month");

for (let back = DETAIL_MONTHS; back >= 0; back -= 1) {
  const month = addMonths(referenceMonth, -back).slice(0, 7);
  const entries = plan.timeEntries.filter((entry) => entry.workedOn.startsWith(month));
  const billable = entries.filter((entry) => entry.billable).reduce((sum, entry) => sum + entry.minutes, 0);
  const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);
  const cents = entries.reduce((sum, entry) => sum + Math.round((entry.minutes * entry.rateCents) / 60), 0);

  console.log(`  ${month}  ${Math.round(total / 60)} hours  ${Math.round((billable / total) * 100)}% billable  ${dollars(cents)} of work`);
}

console.log("Owed at the end of each working day of the reference month");

for (const day of workdaysBetween(referenceMonth, REFERENCE_DAY)) {
  const open = plan.invoices.filter((invoice) => invoice.issuedOn <= day && owedOn(invoice, day) > 0);
  const overdue = open.filter((invoice) => invoice.dueOn < day);
  const owed = open.reduce((sum, invoice) => sum + owedOn(invoice, day), 0);
  const late = overdue.reduce((sum, invoice) => sum + owedOn(invoice, day), 0);

  console.log(`  ${day}  ${dollars(owed)} on ${open.length} invoices  ${dollars(late)} overdue on ${overdue.length}`);
}

console.log(`${plan.tasks.length} tasks, ${plan.timeEntries.length} time entries, ${plan.invoices.length} invoices`);
