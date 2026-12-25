import { randomUUID } from "node:crypto";
import { test, equal, throws } from "@elements/app";
import * as auth from "@elements/auth";
import { AuthAction } from "@elements/auth/models";
import { AccountingLedgerAction } from "@elements/accounting-ledger/models";
import { AccountingInvoicesAction } from "@elements/accounting-invoices/models";
import { BankFeedsAction } from "@elements/bank-feeds/models";
import { EmailAction } from "@elements/email/models";
import { MetricsCashAction } from "@elements/metrics-cash/models";
import { WorkClientsAction } from "@elements/work-clients/models";
import { WorkTasksAction } from "@elements/work-tasks/models";
import {
  authorizeAccountingInvoices,
  authorizeBankFeeds,
  authorizeEmail,
  authorizeAuth,
  authorizeAccountingLedger,
  authorizeMetricsCash,
  authorizeWorkClients,
  authorizeWorkTasks,
  isFinance,
  mayLedger,
  requireStaff,
} from "./guard";

/* Signs in a new user with some roles. The email has a new uuid, so no other test creates a user with it. */
function signInWith(roles: string[]): void {
  const email = `${roles.join("-") || "none"}-${randomUUID()}@example.com`;
  const user = auth.createUser({ email, name: "Test", roles });

  auth.signIn(user.id);
}

function statusOf(call: () => unknown): number | undefined {
  return (throws(call) as Error & { statusCode?: number }).statusCode;
}

test("who may do what", () => {
  test("nobody signed in is refused with 401", () => {
    equal(statusOf(() => authorizeAccountingLedger(AccountingLedgerAction.Read)), 401);
  });

  test("staff without the finance role are refused the books with 403", () => {
    signInWith(["staff"]);

    requireStaff();
    equal(isFinance(), false);
    equal(mayLedger(AccountingLedgerAction.Read), false);
    equal(statusOf(() => authorizeAccountingLedger(AccountingLedgerAction.Read)), 403);
  });

  test("staff work the tasks and log their own time, and are refused billing, invoices and the bank", () => {
    signInWith(["staff"]);

    authorizeWorkTasks(WorkTasksAction.Read);
    authorizeWorkTasks(WorkTasksAction.ManageTasks);
    authorizeWorkTasks(WorkTasksAction.LogTime);
    authorizeWorkClients(WorkClientsAction.Read);

    equal(statusOf(() => authorizeWorkTasks(WorkTasksAction.Bill)), 403);
    equal(statusOf(() => authorizeWorkTasks(WorkTasksAction.ManageTime)), 403);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.Manage)), 403);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.ReadAmounts)), 403);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.Export)), 403);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.Import)), 403);
    equal(statusOf(() => authorizeAccountingInvoices(AccountingInvoicesAction.Read)), 403);
    equal(statusOf(() => authorizeBankFeeds(BankFeedsAction.Read)), 403);
  });

  test("finance may bill, invoice and record payments", () => {
    signInWith(["staff", "finance"]);

    authorizeWorkTasks(WorkTasksAction.Bill);
    authorizeAccountingInvoices(AccountingInvoicesAction.Send);
    authorizeAccountingInvoices(AccountingInvoicesAction.RecordPayment);
    authorizeAccountingInvoices(AccountingInvoicesAction.Void);
  });

  test("finance exports and imports the clients", () => {
    signInWith(["staff", "finance"]);

    authorizeWorkClients(WorkClientsAction.Export);
    authorizeWorkClients(WorkClientsAction.Import);
  });

  test("a visitor who is not signed in may send the enquiry form and read no client", () => {
    equal(authorizeWorkClients(WorkClientsAction.CreateLead), true);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.Read)), 401);
  });

  test("finance reads the cash metrics and not the email log, and staff read neither", () => {
    signInWith(["staff", "finance"]);

    authorizeMetricsCash(MetricsCashAction.Read);
    equal(statusOf(() => authorizeEmail(EmailAction.ReadLog)), 403);
    equal(statusOf(() => authorizeEmail(EmailAction.ManageSuppressions)), 403);

    signInWith(["staff"]);

    equal(statusOf(() => authorizeMetricsCash(MetricsCashAction.Read)), 403);
    equal(statusOf(() => authorizeEmail(EmailAction.ReadLog)), 403);
  });

  test("the owner reads the email log and manages the suppressed addresses", () => {
    signInWith(["staff", "finance", "owner"]);

    authorizeEmail(EmailAction.ReadLog);
    authorizeEmail(EmailAction.ManageSuppressions);
  });

  test("staff with the finance role may use the books and not the users page", () => {
    signInWith(["staff", "finance"]);

    authorizeAccountingLedger(AccountingLedgerAction.Read);
    authorizeAccountingLedger(AccountingLedgerAction.Approve);
    equal(isFinance(), true);
    equal(mayLedger(AccountingLedgerAction.Read), true);
    equal(statusOf(() => authorizeAuth(AuthAction.ManageRoles)), 403);
  });

  test("the finance role alone is not enough: roles are intersecting sets", () => {
    signInWith(["finance"]);

    throws(() => authorizeAccountingLedger(AccountingLedgerAction.Read));
  });

  test("the owner may manage users", () => {
    signInWith(["staff", "owner"]);

    authorizeAuth(AuthAction.ManageRoles);
  });

  test("a client is refused every page of the business application with 403", () => {
    signInWith(["client"]);

    equal(statusOf(() => requireStaff()), 403);
    equal(statusOf(() => authorizeAccountingLedger(AccountingLedgerAction.Read)), 403);
    equal(statusOf(() => authorizeWorkTasks(WorkTasksAction.Read)), 403);
    equal(statusOf(() => authorizeWorkClients(WorkClientsAction.Read)), 403);
    equal(statusOf(() => authorizeAccountingInvoices(AccountingInvoicesAction.Read)), 403);
  });
});
