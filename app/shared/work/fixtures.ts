import * as auth from "@elements/auth";
import * as ledger from "@elements/accounting-ledger";
import * as workClients from "@elements/work-clients";
import type { Client } from "@elements/work-clients/models";
import * as workTasks from "@elements/work-tasks";
import type { Task } from "@elements/work-tasks/models";
import { SERVICES_FIRM_CHART } from "#app/shared/books/chart";

/* Rows the tests of the work share. Each test runs in a database transaction that is rolled back. */

/** Creates a user with some roles and signs in as them. @server */
export function signInAs(email: string, roles: string[]): string {
  const user = auth.findUserByEmail(email) ?? auth.createUser({ email, name: email.split("@")[0], roles });

  auth.signIn(user.id);

  return user.id;
}

/** Signs in as a person with the finance role, who may do everything these tests do. @server */
export function signInFinance(): string {
  ledger.addAccounts(SERVICES_FIRM_CHART);

  return signInAs("finance-test@example.com", ["staff", "finance"]);
}

/** A client billed at $180 an hour on 15 day terms. @server */
export function testClient(name: string, userId?: string): Client {
  const client = workClients.saveClient({
    name,
    billingEmail: "ap@example.com",
    addressLine1: "12 Quay Street",
    city: "Portland",
    region: "OR",
    postalCode: "97205",
    defaultRateCents: 18000,
    paymentTermsDays: 15,
  });

  return userId === undefined ? client : workClients.linkUser(client.id, userId);
}

/** Two tasks of a client with time on them: 2 hours outside a project at $180, and 2 hours on a project at $200. @server */
export function testWork(client: Client, userId: string): { siteVisit: Task; calculations: Task } {
  const project = workTasks.saveProject({ clientId: client.id, name: "Mill Street retrofit", rateCents: 20000 });
  const siteVisit = workTasks.saveTask({ clientId: client.id, title: "Site visit" });
  const calculations = workTasks.saveTask({ clientId: client.id, projectId: project.id, title: "Calculations" });

  workTasks.recordTime({ taskId: siteVisit.id, userId, workedOn: "2026-11-03", minutes: 90 });
  workTasks.recordTime({ taskId: siteVisit.id, userId, workedOn: "2026-11-04", minutes: 30 });
  workTasks.recordTime({ taskId: calculations.id, userId, workedOn: "2026-11-05", minutes: 120 });
  workTasks.recordTime({ taskId: calculations.id, userId, workedOn: "2026-11-06", minutes: 60, billable: false });

  return { siteVisit, calculations };
}

/** What every account's balance is, by code. @server */
export function balances(): Map<string, number> {
  return new Map(ledger.accountBalances().map((balance) => [balance.account.code, balance.cents]));
}

/** How much an account's balance changed since an earlier reading. @server */
export function changeIn(code: string, before: Map<string, number>): number {
  return (balances().get(code) ?? 0) - (before.get(code) ?? 0);
}
