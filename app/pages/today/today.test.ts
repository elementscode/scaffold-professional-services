import { test, equal } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import * as workTasks from "@elements/work-tasks";
import { signInAs, signInFinance, testClient, testWork } from "#app/shared/work/fixtures";
import { createInvoiceFromUnbilled } from "#app/shared/work/invoicing";
import { RunwayState } from "@elements/metrics-cash/models";
import { runwayNote, todayData, utilizationPercent } from "./today";

test("the Today page", () => {
  test("utilization is the billable share of logged time", () => {
    equal(utilizationPercent({ billableMinutes: 1800, totalMinutes: 2400 }), 75);
    equal(utilizationPercent({ billableMinutes: 0, totalMinutes: 0 }), null);
  });

  test("the line under cash is the months of runway, or that cash is not going down", () => {
    equal(runwayNote(null), "");
    equal(runwayNote({ state: RunwayState.NotBurning, averageBurnCents: -3381200 }), "Cash is not going down");
    equal(
      runwayNote({
        state: RunwayState.Burning,
        averageBurnCents: 5000000,
        months: 14.2,
        runsOutOn: "2028-02-28",
        isShort: false,
      }),
      "14.2 months of runway",
    );
  });

  test("issuing an invoice moves unbilled work into receivables and revenue", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    const before = todayData("2026-12-01", true).firm;
    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    accountingInvoices.issueInvoice(draft.id, "2026-12-01");

    const after = todayData("2026-12-01", true).firm;

    equal((before?.unbilledCents ?? 0) - (after?.unbilledCents ?? 0), 76000);
    equal((after?.outstandingCents ?? 0) - (before?.outstandingCents ?? 0), 76000);
    equal((after?.revenueCents ?? 0) - (before?.revenueCents ?? 0), 76000);

    // The issue is posted to the ledger, so the equation's assets go up by the same amount.
    equal((after?.equation.assetsCents ?? 0) - (before?.equation.assetsCents ?? 0), 76000);
    equal((after?.equation.revenueCents ?? 0) - (before?.equation.revenueCents ?? 0), 76000);
  });

  test("a person without the finance role sees their own week and no figure of the firm", () => {
    const financeId = signInFinance();
    const client = testClient("Quay Street Holdings");
    const work = testWork(client, financeId);
    const engineerId = signInAs("engineer@example.com", ["staff"]);

    workTasks.recordTime({ taskId: work.siteVisit.id, userId: engineerId, workedOn: "2026-12-01", minutes: 240 });

    const data = todayData("2026-12-02", false);

    equal(data.firm, null);
    equal(data.mine.totalMinutes, 240);
    equal(data.waiting.every((item) => !item.href.includes("invoices")), true);
  });
});
