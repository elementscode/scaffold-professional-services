import * as accountingInvoices from "@elements/accounting-invoices";
import type { BillTo, InvoiceWithLines, NewLine } from "@elements/accounting-invoices/models";
import * as workClients from "@elements/work-clients";
import type { Client } from "@elements/work-clients/models";
import * as workTasks from "@elements/work-tasks";
import type { UnbilledLine } from "@elements/work-tasks/models";

/*
 * Where the three packages of the work meet. The tasks package knows time
 * and not invoices, the invoices package knows invoices and not time, and
 * neither knows a client's address. These functions connect them, and
 * setup/packages.ts passes them as hooks.
 */

/** The name and address an invoice to a client is sent to. */
export function billToOf(client: Client): BillTo {
  return {
    name: client.name,
    email: client.billingEmail,
    line1: client.addressLine1,
    line2: client.addressLine2,
    city: client.city,
    region: client.region,
    postalCode: client.postalCode,
    country: client.country,
  };
}

/** What an invoice line says for a group of time: the project and the task, or the task alone. */
export function lineDescription(line: Pick<UnbilledLine, "projectName" | "taskTitle">): string {
  return line.projectName ? `${line.projectName}: ${line.taskTitle}` : line.taskTitle;
}

/** An invoice line for a group of unbilled time: its hours at its rate, pointing at the task. */
export function invoiceLineFor(line: UnbilledLine): NewLine {
  return {
    description: lineDescription(line),
    quantity: line.minutes / 60,
    unitPriceCents: line.rateCents,
    source: "task",
    sourceId: line.taskId,
  };
}

/** The day a number of days after a day, as "2026-12-14". */
export function dayAfter(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

/** Today's date on the server's clock, as "2026-12-14". @server */
export function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Makes a draft invoice for a client from groups of its unbilled time: one
 * line for each task and rate, with the task's hours. Each time entry is
 * then marked with the line that bills it, so it cannot be billed again.
 * The draft is due the client's payment terms after the day it is made.
 * The caller runs it inside a database transaction, so an entry that was
 * billed in the meantime leaves no invoice behind.
 *
 * @server
 */
export function createInvoiceFromUnbilled(clientId: string, lines: UnbilledLine[], madeOn: string = today()): InvoiceWithLines {
  const client = workClients.findClient(clientId);

  const invoice = accountingInvoices.createInvoice({
    clientId,
    billTo: billToOf(client),
    lines: lines.map(invoiceLineFor),
    dueOn: dayAfter(madeOn, client.paymentTermsDays),
  });

  for (let index = 0; index < lines.length; index += 1) {
    workTasks.markBilled(lines[index].entryIds, invoice.lines[index].id);
  }

  return invoice;
}
