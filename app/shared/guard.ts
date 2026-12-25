import { ForbiddenError } from "@elements/app";
import { AccountingInvoicesAction } from "@elements/accounting-invoices/models";
import { BankFeedsAction } from "@elements/bank-feeds/models";
import { AccountingLedgerAction } from "@elements/accounting-ledger/models";
import * as auth from "@elements/auth";
import { AuthAction, hasEveryRole } from "@elements/auth/models";
import type { IssuesRequest } from "@elements/community-issues";
import { CommunityIssuesAction } from "@elements/community-issues/models";
import { EmailAction } from "@elements/email/models";
import { MetricsCashAction } from "@elements/metrics-cash/models";
import * as workClients from "@elements/work-clients";
import { WorkClientsAction } from "@elements/work-clients/models";
import { WorkTasksAction } from "@elements/work-tasks/models";
import { FINANCE, OWNER, SIGNED_IN, STAFF } from "./access";

/*
 * Who may do what, for every package the app installs. Each package tells
 * its authorize hook the action a person is taking, and the table for that
 * package gives the roles the action requires. A user needs every role in
 * the list. auth.requireRoles throws AuthError (401) when nobody is
 * signed in and ForbiddenError (403) when a role is missing.
 *
 * To change who may do something, change its row. A new action in a package
 * is a type error here until it has a row.
 */

const LEDGER: Record<AccountingLedgerAction, string[]> = {
  [AccountingLedgerAction.Read]: FINANCE,
  [AccountingLedgerAction.Post]: FINANCE,
  [AccountingLedgerAction.ManageAccounts]: FINANCE,
  [AccountingLedgerAction.Approve]: FINANCE,
  [AccountingLedgerAction.ManageRules]: FINANCE,
  [AccountingLedgerAction.Verify]: FINANCE,
  [AccountingLedgerAction.Close]: FINANCE,
};

const BANK_FEEDS: Record<BankFeedsAction, string[]> = {
  [BankFeedsAction.Read]: FINANCE,
  [BankFeedsAction.Import]: FINANCE,
  [BankFeedsAction.ManageAccounts]: FINANCE,
  [BankFeedsAction.Reconcile]: FINANCE,
};

const AUTH: Record<AuthAction, string[]> = {
  [AuthAction.ReadUsers]: OWNER,
  [AuthAction.ManageRoles]: OWNER,
};

/* Support requests. Anyone who is signed in files a request, reads the
   requests they may read and replies: a client's requests are private, so a
   client reads only their own. Triage, which reads every request and
   changes its status, labels and assignee, is for staff. SubmitForOthers
   has no row: the hook refuses it for everyone, because a request is filed
   by the signed-in person and for nobody else. */
const COMMUNITY_ISSUES: Record<Exclude<CommunityIssuesAction, CommunityIssuesAction.SubmitForOthers>, string[]> = {
  [CommunityIssuesAction.Read]: SIGNED_IN,
  [CommunityIssuesAction.Create]: SIGNED_IN,
  [CommunityIssuesAction.Comment]: SIGNED_IN,
  [CommunityIssuesAction.Triage]: STAFF,
};

/* Everyone on staff sees the clients and their contacts. Adding and changing
   one, seeing hourly rates, amounts owed and unbilled amounts, and exporting
   or importing a CSV file of them is for finance. */
const WORK_CLIENTS: Record<Exclude<WorkClientsAction, WorkClientsAction.CreateLead>, string[]> = {
  [WorkClientsAction.Read]: STAFF,
  [WorkClientsAction.Manage]: FINANCE,
  [WorkClientsAction.ReadAmounts]: FINANCE,
  [WorkClientsAction.Export]: FINANCE,
  [WorkClientsAction.Import]: FINANCE,
};

/* Everyone on staff works the tasks and logs their own time. Projects, other
   people's time, rates and billing are for finance. */
const WORK_TASKS: Record<WorkTasksAction, string[]> = {
  [WorkTasksAction.Read]: STAFF,
  [WorkTasksAction.ManageTasks]: STAFF,
  [WorkTasksAction.LogTime]: STAFF,
  [WorkTasksAction.ManageProjects]: FINANCE,
  [WorkTasksAction.ManageTime]: FINANCE,
  [WorkTasksAction.Bill]: FINANCE,
};

const ACCOUNTING_INVOICES: Record<AccountingInvoicesAction, string[]> = {
  [AccountingInvoicesAction.Read]: FINANCE,
  [AccountingInvoicesAction.Manage]: FINANCE,
  [AccountingInvoicesAction.Send]: FINANCE,
  [AccountingInvoicesAction.RecordPayment]: FINANCE,
  [AccountingInvoicesAction.Void]: FINANCE,
};

/* Cash, burn and runway are for finance. */
const METRICS_CASH: Record<MetricsCashAction, string[]> = {
  [MetricsCashAction.Read]: FINANCE,
};

/* The log of every email the app sent and the addresses no mail goes to are for the owner. */
const EMAIL: Record<EmailAction, string[]> = {
  [EmailAction.ReadLog]: OWNER,
  [EmailAction.ManageSuppressions]: OWNER,
};

/*
 * A package allows an action only when its authorize hook returns true.
 * Each function below returns true after the role check passes, and the
 * role check throws when it does not.
 */

/** @server */
export function authorizeMetricsCash(action: MetricsCashAction): boolean {
  auth.requireRoles(METRICS_CASH[action]);

  return true;
}

/** @server */
export function authorizeEmail(action: EmailAction): boolean {
  auth.requireRoles(EMAIL[action]);

  return true;
}

/** @server */
export function authorizeWorkClients(action: WorkClientsAction): boolean {
  // The enquiry form of the home page adds a lead, and anyone sends it:
  // this one action has no row of roles and asks for no sign in.
  if (action === WorkClientsAction.CreateLead) {
    return true;
  }

  auth.requireRoles(WORK_CLIENTS[action]);

  return true;
}

/** @server */
export function authorizeWorkTasks(action: WorkTasksAction): boolean {
  auth.requireRoles(WORK_TASKS[action]);

  return true;
}

/** @server */
export function authorizeAccountingInvoices(action: AccountingInvoicesAction): boolean {
  auth.requireRoles(ACCOUNTING_INVOICES[action]);

  return true;
}

/** @server */
export function authorizeAccountingLedger(action: AccountingLedgerAction): boolean {
  auth.requireRoles(LEDGER[action]);

  return true;
}

/** @server */
export function authorizeBankFeeds(action: BankFeedsAction): boolean {
  auth.requireRoles(BANK_FEEDS[action]);

  return true;
}

/** @server */
export function authorizeAuth(action: AuthAction): boolean {
  auth.requireRoles(AUTH[action]);

  return true;
}

/**
 * The support requests' hook. Staff read and answer every request. Anyone
 * else has to be a client's own user, found by the user id stored on the
 * client, and acts on a request or one of its replies only when the stored
 * request was filed by them. The package reads the stored request and
 * passes it as about.issue. The hook refuses another person's request,
 * whatever its visibility, and the package answers that refusal exactly as
 * it answers a number no request has: a 404 with the same words.
 *
 * @server
 */
export function authorizeCommunityIssues(action: CommunityIssuesAction, about?: Partial<IssuesRequest>): boolean {
  if (action === CommunityIssuesAction.SubmitForOthers) {
    throw new ForbiddenError();
  }

  const user = auth.requireRoles(COMMUNITY_ISSUES[action]);

  if (hasEveryRole(user.roles, STAFF)) {
    return true;
  }

  if (!workClients.findClientByUserId(user.id)) {
    throw new ForbiddenError();
  }

  const onOne = about?.issueNumber !== undefined || about?.issue !== undefined || about?.comment !== undefined;

  // The package then asks again with no stored request, is told yes, and
  // answers with the NotFoundError and the words of a number no request has.
  if (onOne && about?.issue?.submitterUserId !== user.id) {
    throw new ForbiddenError();
  }

  return true;
}

/*
 * The checks a route calls as its first line. Each throws AuthError (401)
 * when nobody is signed in and ForbiddenError (403) when a role is missing.
 * The middleware sends a visitor to the right page, and these are the check.
 * A page of the portal calls portalClient() of app/shared/work/portal.ts.
 */

/**
 * For a page any signed-in person opens, such as two-factor setup.
 *
 * @server
 */
export function requireSignedIn(): void {
  auth.requireUser();
}

/** @server */
export function requireStaff(): void {
  auth.requireRoles(STAFF);
}

/** @server */
export function requireFinance(): void {
  auth.requireRoles(FINANCE);
}

/**
 * True when the signed-in person has every role the ledger's table lists
 * for an action. It never throws, so a page of another package asks it
 * whether to show what a record did to the books.
 *
 * @server
 */
export function mayLedger(action: AccountingLedgerAction): boolean {
  const user = auth.currentUser();

  return user !== undefined && hasEveryRole(user.roles, LEDGER[action]);
}

/** True when the signed-in person holds the finance role with the staff role. @server */
export function isFinance(): boolean {
  const user = auth.currentUser();

  return user !== undefined && FINANCE.every((role) => user.roles.includes(role));
}
