import { test, equal } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import * as workTasks from "@elements/work-tasks";
import { clientAmounts, clientSections } from "./clients";
import { signInAs, signInFinance, testClient, testWork } from "./fixtures";
import { createInvoiceFromUnbilled } from "./invoicing";

test("what a client's pages show from the other packages", () => {
  test("finance sees what a client has unbilled and, once invoiced, what it owes", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    equal(clientAmounts(client.id), [{ clientId: client.id, owedCents: 0, unbilledCents: 76000 }]);

    const draft = createInvoiceFromUnbilled(client.id, workTasks.unbilledLines(client.id), "2026-12-01");

    accountingInvoices.issueInvoice(draft.id, "2026-12-01");

    equal(clientAmounts(client.id), [{ clientId: client.id, owedCents: 76000, unbilledCents: 0 }]);
  });

  test("finance gets a row for every client, also one that owes nothing", () => {
    signInFinance();

    const client = testClient("Quay Street Holdings");
    const row = clientAmounts().find((each) => each.clientId === client.id);

    equal(row, { clientId: client.id, owedCents: 0, unbilledCents: 0 });
  });

  test("a person without the finance role gets no amounts", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);
    signInAs("engineer@example.com", ["staff"]);

    equal(clientAmounts(), []);
    equal(clientAmounts(client.id), []);
  });

  test("everyone on staff sees a client's projects and open tasks, and only finance its money", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");

    testWork(client, userId);

    equal(clientSections(client).map((section) => section.title), ["Projects", "Open tasks", "Unbilled work", "Invoices"]);

    signInAs("engineer@example.com", ["staff"]);

    equal(clientSections(client).map((section) => section.title), ["Projects", "Open tasks"]);
  });

  test("the sections link to the pages of the other packages", () => {
    const userId = signInFinance();
    const client = testClient("Quay Street Holdings");
    const work = testWork(client, userId);
    const sections = clientSections(client);
    const tasks = sections[1].rows.map((row) => row.href);

    equal(sections[0].href, `/b/work/projects?client=${client.id}`);
    equal(tasks.includes(`/b/work/tasks/${work.siteVisit.id}`), true);
    equal(sections[2].rows.length, 2);
    equal(sections[3].empty, "No invoices yet.");
  });
});
