import { db, test, equal, throws } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import * as ledger from "@elements/accounting-ledger";
import { invoiceNumber } from "@elements/accounting-invoices/models";
import { effectsOfSources } from "@elements/accounting-ledger";
import { InvoiceState, PaymentMethod, invoiceState } from "@elements/accounting-invoices/models";
import * as workTasks from "@elements/work-tasks";
import { balances, changeIn, signInFinance, testClient, testWork } from "./fixtures";
import { createInvoiceFromUnbilled, dayAfter, invoiceLineFor, lineDescription } from "./invoicing";

test("invoicing unbilled time", () => {
  test("a line says the project and the task, or the task alone", () => {
    equal(lineDescription({ projectName: "Mill Street retrofit", taskTitle: "Calculations" }), "Mill Street retrofit: Calculations");
    equal(lineDescription({ projectName: null, taskTitle: "Site visit" }), "Site visit");
  });

  test("a line bills the group's hours at its rate and points at its task", () => {
    const line = invoiceLineFor({
      taskId: "task-1",
      taskTitle: "Site visit",
      projectId: null,
      projectName: null,
      rateCents: 18000,
      minutes: 135,
      amountCents: 40500,
      entryIds: ["a", "b"],
      fromOn: "2026-11-03",
      toOn: "2026-11-04",
    });

    equal(line.quantity, 2.25);
    equal(line.unitPriceCents, 18000);
    equal(line.source, "task");
    equal(line.sourceId, "task-1");
  });

  test("the day after a number of days crosses a month", () => {
    equal(dayAfter("2026-12-20", 15), "2027-01-04");
    equal(dayAfter("2026-12-01", -1), "2026-11-30");
  });

  test("an invoice from unbilled time has a line for each task, and the time becomes billed", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const invoice = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    equal(invoice.lines.map((line) => line.description).sort(), ["Mill Street retrofit: Calculations", "Site visit"]);
    equal(invoice.lines.map((line) => Number(line.quantity)), [2, 2]);
    equal(invoice.totalCents, 2 * 18000 + 2 * 20000);
    equal(invoice.dueOn, "2026-12-16");
    equal(invoice.billToName, "Quay Street Holdings");
    equal(workTasks.unbilledLines(client.id), []);

    const billed = workTasks.listTimeEntries({ clientId: client.id }).filter((entry) => entry.invoiceLineId !== null);
    const lineIds = new Set(invoice.lines.map((line) => line.id));

    equal(billed.length, 3);
    equal(billed.every((entry) => lineIds.has(String(entry.invoiceLineId))), true);
  });

  test("time that is not billable is never put on an invoice", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);
    createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    const left = workTasks.listTimeEntries({ clientId: client.id }).filter((entry) => entry.invoiceLineId === null);

    equal(left.length, 1);
    equal(left[0].billable, false);
  });

  test("the Unbilled page's action makes the draft and answers with its id", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const invoice = accountingInvoices.findInvoice(workTasks.createInvoiceFor(client.id));

    equal(invoice.clientId, client.id);
    equal(invoice.totalCents, 76000);
    equal(invoiceState(invoice, "2026-12-01"), InvoiceState.Draft);
  });

  test("a client with nothing unbilled gets no invoice", () => {
    signInFinance();

    const client = testClient("Quay Street Holdings");

    throws(() => workTasks.createInvoiceFor(client.id));
    equal(accountingInvoices.listInvoices({ clientId: client.id }), []);
  });

  test("issuing posts receivables and fees, and a draft posts nothing", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const before = balances();
    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    equal(changeIn("1100", before), 0);

    accountingInvoices.issueInvoice(draft.id, "2026-12-01");

    equal(changeIn("1100", before), 76000);
    equal(changeIn("4000", before), 76000);
  });

  test("a payment takes its amount from receivables and puts it in transit", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    accountingInvoices.issueInvoice(draft.id, "2026-12-01");

    const before = balances();

    const paid = accountingInvoices.recordPayment({
      invoiceId: draft.id,
      paidOn: "2026-12-10",
      amountCents: 30000,
      method: PaymentMethod.BankTransfer,
    });

    equal(changeIn("1100", before), -30000);
    equal(changeIn("1090", before), 30000);
    equal(paid.balanceCents, 46000);
    equal(invoiceState(paid, "2026-12-10"), InvoiceState.PartlyPaid);
  });

  test("each entry is dated and named for its invoice, and is found by its source", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");
    const issued = accountingInvoices.issueInvoice(draft.id, "2026-12-01");

    const paid = accountingInvoices.recordPayment({
      invoiceId: draft.id,
      paidOn: "2026-12-10",
      amountCents: 30000,
      method: PaymentMethod.BankTransfer,
    });

    const number = invoiceNumber(issued.number, "INV-");

    const books = effectsOfSources([
      { source: "invoice", sourceId: draft.id },
      { source: "invoice.payment", sourceId: paid.payments[0].id },
    ]);

    equal(books.map((effect) => effect.memo), [
      `${number}, Quay Street Holdings`,
      `Payment on ${number}, Quay Street Holdings`,
    ]);
    equal(books.map((effect) => effect.postedOn.slice(0, 10)), ["2026-12-01", "2026-12-10"]);
    equal(books.map((effect) => effect.entries.length), [2, 2]);
  });

  test("a void reverses the issue entry and the time is unbilled again", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const before = balances();
    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    accountingInvoices.issueInvoice(draft.id, "2026-12-01");
    accountingInvoices.voidInvoice(draft.id);

    equal(changeIn("1100", before), 0);
    equal(changeIn("4000", before), 0);
    equal(workTasks.unbilledLines(client.id).length, 2);
  });

  test("a voided invoice has its issue entry and one reversal in the books, and a second void adds none", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const before = balances();
    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");
    const issued = accountingInvoices.issueInvoice(draft.id, "2026-12-01");
    const posted = ledger.findPosting("invoice", issued.id);

    equal(posted !== undefined, true);
    equal(changeIn("1100", before), issued.totalCents);

    // What the books hold for the invoice: its entry, and each reversal of it.
    const held = (): { memo: string; reverses: string | null }[] => {
      return db.query<{ memo: string; reverses: string | null }>`
        select
          t.memo,
          t.reversesId as reverses
        from accountingLedger.transactions t
        where
          t.id = ${posted!.id}
          or t.reversesId = ${posted!.id}
        order by t.id
      `.all();
    };

    equal(held().length, 1);

    accountingInvoices.voidInvoice(draft.id);

    equal(held().map((each) => each.reverses), [null, posted!.id]);
    equal(held()[1].memo.startsWith("Void "), true);
    equal(ledger.findPosting("invoice", issued.id), undefined);
    equal(changeIn("1100", before), 0);
    equal(changeIn("4000", before), 0);

    // A second void is refused, and the books are as the first left them.
    throws(() => accountingInvoices.voidInvoice(draft.id));

    equal(held().length, 2);
    equal(changeIn("1100", before), 0);
    equal(changeIn("4000", before), 0);
  });

  test("a line removed from a draft releases the time it billed", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");
    const siteVisit = draft.lines.find((line) => line.description === "Site visit");

    accountingInvoices.removeLine(siteVisit?.id ?? "");

    const unbilled = workTasks.unbilledLines(client.id);

    equal(unbilled.length, 1);
    equal(unbilled[0].taskTitle, "Site visit");
    equal(unbilled[0].minutes, 120);
  });

  test("time billed on one invoice cannot be billed on another", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const lines = workTasks.unbilledLines(client.id);

    createInvoiceFromUnbilled(client.id, lines, "2026-12-01");

    throws(() => createInvoiceFromUnbilled(client.id, lines, "2026-12-02"));
  });
});
