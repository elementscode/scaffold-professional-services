import { db } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import { PaymentMethod } from "@elements/accounting-invoices/models";
import * as bankFeeds from "@elements/bank-feeds";
import * as auth from "@elements/auth";
import * as ledger from "@elements/accounting-ledger";
import * as communityIssues from "@elements/community-issues";
import { CloseReason, IssueSource, IssueStatus, LabelColor } from "@elements/community-issues/models";
import type { Viewer } from "@elements/community-issues/models";
import * as workTasks from "@elements/work-tasks";
import { billToOf, createInvoiceFromUnbilled } from "#app/shared/work/invoicing";
import * as workClients from "@elements/work-clients";
import { addDays, invoiceLabel } from "./plan";
import type { Day, DemoPlan, PlanAccountName, PlanInvoice } from "./plan";
import { REQUEST_LABELS } from "./requests";
import type { PlanRequest } from "./requests";
import { DEMO_CLIENT_EMAIL } from "./users";

/*
 * Writes the demo's history, two and a half years of a fictional
 * engineering firm, to the database, on the plan's reference calendar.
 * app/demo/generate.ts reads the rows back and writes each day as SQL that
 * works it out from the day the migration is applied.
 * app/demo/plan.ts decides every row. This file
 * writes the rows that move money through the packages' own functions, so
 * every hook in setup/packages.ts runs and the ledger is posted the way live
 * data posts it: an invoice through onIssued, a payment through onPaid, a
 * bank row through the import rules. Time goes through the tasks package,
 * which captures each entry's rate, and the invoices of the last months are
 * made from that time with the same function the Unbilled page calls. The
 * support requests go through the issues package, which records each
 * change of status on the request's timeline.
 *
 * Clients, contacts, projects and tasks are inserted directly. The packages
 * save them only for a signed-in person, and this program has no session.
 * The inserts name every column the packages' forms set, and the database's
 * constraints check them.
 *
 * app/demo/generate.ts calls it once, reads the rows, and rolls them back.
 */

/* The person the reconciled statements say reconciled them: the demo's finance user. */
const RECONCILED_BY_EMAIL = "samir@services.test";

/* Noon UTC of a day, for a row's timestamp. */
function noonOf(day: Day): Date {
  return new Date(`${day}T12:00:00Z`);
}

/* The id a key was stored under. */
function idOf(ids: Map<string, string>, key: string): string {
  const id = ids.get(key);

  if (id === undefined) {
    throw new Error(`The demo plan names "${key}", which was not written.`);
  }

  return id;
}

/*
 * The opening entry: what the members paid in, held in checking and
 * savings. Each bank account gets the same opening balance and day, so the
 * bank pages, reconcile and the ledger agree.
 */
function writeOpening(plan: DemoPlan): Record<PlanAccountName, string> {
  ledger.addRules(plan.rules);

  ledger.post({
    postedOn: plan.startDay,
    memo: "Opening balances: members' capital paid in",
    source: "demo",
    sourceId: "opening",
    lines: [
      { code: "1010", debitCents: plan.opening.checkingCents, creditCents: 0 },
      { code: "1020", debitCents: plan.opening.savingsCents, creditCents: 0 },
      { code: "3000", debitCents: 0, creditCents: plan.opening.capitalCents },
    ],
  });

  const stored = bankFeeds.listAccounts();
  const ids = { checking: "", savings: "", card: "" };

  for (const name of ["checking", "savings", "card"] as const) {
    const planned = plan.accounts[name];
    const ledgerAccountId = ledger.findAccount(planned.ledgerAccountCode).id;
    const account = stored.find((each) => each.ledgerAccountId === ledgerAccountId);

    if (!account) {
      throw new Error(`No bank account posts to ledger account ${planned.ledgerAccountCode}.`);
    }

    bankFeeds.upsertAccount({
      id: account.id,
      name: account.name,
      kind: account.kind,
      openingBalanceCents: planned.openingBalanceCents,
      openingBalanceOn: plan.startDay,
    });

    ids[name] = account.id;
  }

  return ids;
}

/* The firm's people as users. The demo users exist already. The others get no password, so nobody signs in as them. */
function writeStaff(plan: DemoPlan): Map<string, string> {
  const ids = new Map<string, string>();

  for (const person of plan.staff) {
    const user = auth.findUserByEmail(person.email)
      ?? auth.createUser({ email: person.email, name: person.name, roles: person.roles });

    ids.set(person.key, user.id);
  }

  return ids;
}

/* The clients and their contacts. A client the firm no longer works for has the Former status, and the roster says
   which of those is archived. The demo client user is linked to his firm. */
function writeClients(plan: DemoPlan): Map<string, string> {
  const ids = new Map<string, string>();
  const demoClient = auth.findUserByEmail(DEMO_CLIENT_EMAIL);

  if (!demoClient) {
    throw new Error(`The demo user ${DEMO_CLIENT_EMAIL} does not exist. Call ensureDemoUsers() first.`);
  }

  for (const client of plan.clients) {
    const isDemoClient = client.contacts.some((contact) => contact.email === DEMO_CLIENT_EMAIL);

    const stored = db.query<{ id: string }>`
      insert into workClients.clients (
        createdAt,
        name,
        billingEmail,
        addressLine1,
        city,
        region,
        postalCode,
        country,
        defaultRateCents,
        paymentTermsDays,
        status,
        lifecycle,
        userId
      ) values (
        ${noonOf(client.startsOn)},
        ${client.name},
        ${client.billingEmail},
        ${client.line1},
        ${client.city},
        ${client.region},
        ${client.postalCode},
        ${client.city === null ? null : "United States"},
        ${client.defaultRateCents},
        ${client.paymentTermsDays},
        ${client.archived === true ? "archived" : "active"},
        ${client.endsOn === null ? "customer" : "former"},
        ${isDemoClient ? demoClient.id : null}
      )
      returning id
    `.firstOrThrow();

    ids.set(client.key, stored.id);

    for (const contact of client.contacts) {
      db.query`
        insert into workClients.contacts (
          createdAt,
          clientId,
          name,
          title,
          email,
          phone,
          isPrimary
        ) values (
          ${noonOf(client.startsOn)},
          ${stored.id},
          ${contact.name},
          ${contact.title},
          ${contact.email},
          ${contact.phone},
          ${contact === client.contacts[0]}
        )
      `;
    }
  }

  return ids;
}

/* A project's status: done once it has ended, on hold when the plan says so, or else active. */
function projectStatus(project: DemoPlan["projects"][number]): string {
  if (project.endsOn !== null) {
    return "done";
  }

  return project.onHold ? "onHold" : "active";
}

function writeProjects(plan: DemoPlan, clientIds: Map<string, string>): Map<string, string> {
  const ids = new Map<string, string>();

  for (const project of plan.projects) {
    const stored = db.query<{ id: string }>`
      insert into workTasks.projects (
        createdAt,
        clientId,
        name,
        status,
        budgetCents,
        rateCents,
        startsOn,
        endsOn
      ) values (
        ${noonOf(project.startsOn)},
        ${idOf(clientIds, project.clientKey)},
        ${project.name},
        ${projectStatus(project)},
        ${project.budgetCents},
        ${project.rateCents},
        ${project.startsOn},
        ${project.endsOn}
      )
      returning id
    `.firstOrThrow();

    ids.set(project.key, stored.id);
  }

  return ids;
}

function writeTasks(
  plan: DemoPlan,
  clientIds: Map<string, string>,
  projectIds: Map<string, string>,
  staffIds: Map<string, string>,
): Map<string, string> {
  const ids = new Map<string, string>();

  for (const task of plan.tasks) {
    const stored = db.query<{ id: string }>`
      insert into workTasks.tasks (
        createdAt,
        clientId,
        projectId,
        title,
        status,
        assigneeUserId,
        dueOn,
        billable,
        completedAt
      ) values (
        ${noonOf(task.createdOn)},
        ${idOf(clientIds, task.clientKey)},
        ${task.projectKey === null ? null : idOf(projectIds, task.projectKey)},
        ${task.title},
        ${task.status},
        ${task.staffKey === null ? null : idOf(staffIds, task.staffKey)},
        ${task.dueOn},
        ${task.billable},
        ${task.completedOn === null ? null : noonOf(task.completedOn)}
      )
      returning id
    `.firstOrThrow();

    ids.set(task.key, stored.id);
  }

  return ids;
}

/* Every time entry, through the tasks package, which captures the rate: the project's, or else the client's. */
function writeTime(plan: DemoPlan, taskIds: Map<string, string>, staffIds: Map<string, string>): void {
  for (const entry of plan.timeEntries) {
    const stored = workTasks.recordTime({
      taskId: idOf(taskIds, entry.taskKey),
      userId: idOf(staffIds, entry.staffKey),
      workedOn: entry.workedOn,
      minutes: entry.minutes,
      note: entry.note ?? undefined,
      billable: entry.billable,
    });

    if (entry.billable && stored.rateCents !== entry.rateCents) {
      throw new Error(`Time on ${entry.workedOn} captured the rate ${stored.rateCents}, and the plan has ${entry.rateCents}.`);
    }
  }
}

/*
 * One invoice: made as a draft, issued on its day and paid. An invoice of
 * monthly totals carries the plan's lines. An invoice made from time bills
 * the client's unbilled time through its last day, the way "Create invoice"
 * on the Unbilled page does, which marks each entry billed.
 */
function writeInvoice(plan: DemoPlan, invoice: PlanInvoice, clientId: string): void {
  let draftId = "";

  if (invoice.lines !== null) {
    draftId = accountingInvoices.createInvoice({
      clientId,
      billTo: billToOf(workClients.findClient(clientId)),
      lines: invoice.lines,
      dueOn: invoice.dueOn,
    }).id;
  } else {
    const lines = workTasks.unbilledLines(clientId, invoice.throughOn ?? plan.today);

    draftId = createInvoiceFromUnbilled(clientId, lines, invoice.issuedOn).id;
  }

  const issued = accountingInvoices.issueInvoice(draftId, invoice.issuedOn);

  if (issued.number !== invoice.number || issued.totalCents !== invoice.totalCents || issued.dueOn !== invoice.dueOn) {
    throw new Error(
      `${invoiceLabel(invoice.number)} was written as number ${issued.number}, due ${issued.dueOn}, for ${issued.totalCents} cents. `
        + `The plan has it due ${invoice.dueOn} for ${invoice.totalCents} cents.`,
    );
  }

  // The invoice went out on its issue day, not on the day the demo was generated.
  db.query`
    update accountingInvoices.invoices
    set
      createdAt = ${noonOf(invoice.issuedOn)},
      sentAt = ${noonOf(invoice.issuedOn)}
    where id = ${issued.id}
  `;

  for (const payment of invoice.payments) {
    accountingInvoices.recordPayment({
      invoiceId: issued.id,
      paidOn: payment.paidOn,
      amountCents: payment.amountCents,
      method: payment.method === "check" ? PaymentMethod.Check : PaymentMethod.BankTransfer,
    });
  }
}

/*
 * The bank rows of each account, oldest first. Each row goes to the ledger
 * as an import: a rule posts it, or it waits on the Review page. A deposit
 * names its invoice, and the rule for "INV-" moves it out of Client Payments
 * in Transit, where the payment put it.
 */
function writeBank(plan: DemoPlan, ids: Record<PlanAccountName, string>): void {
  const reconciledBy = auth.findUserByEmail(RECONCILED_BY_EMAIL);

  if (!reconciledBy) {
    throw new Error(`The user ${RECONCILED_BY_EMAIL} does not exist.`);
  }

  for (const name of ["checking", "savings", "card"] as const) {
    const rows = plan.accounts[name].rows.map((row) => {
      return {
        postedOn: row.postedOn,
        description: row.description,
        amountCents: row.amountCents,
        fingerprint: row.key,
      };
    });

    bankFeeds.recordTransactions(ids[name], rows);
  }

  for (const statement of plan.statements) {
    const stored = bankFeeds.addStatement({
      accountId: ids[statement.account],
      periodStartsOn: statement.periodStart,
      periodEndsOn: statement.periodEnd,
      endingBalanceCents: statement.endingBalanceCents,
    });

    if (statement.reconciled) {
      bankFeeds.markReconciled(stored.id, reconciledBy.id);
    }
  }
}

/* The person who triages a request nobody is assigned to: the firm's principal. */
const TRIAGE_KEY = "nora";

/*
 * A time on a day of a request's history: eight in the morning UTC plus a
 * number of minutes. The migration writes it as that many days before the
 * day it is applied, at this time of day, and as a minute before it is
 * applied when that time has not come yet.
 */
function requestTime(day: Day, minutes: number): Date {
  return new Date(Date.parse(`${day}T08:00:00Z`) + minutes * 60000);
}

/*
 * Gives the events a step just wrote the time the step happened. Every row
 * written in this transaction has the transaction's start as its createdAt,
 * and the rows of earlier steps were already given their own time.
 */
function stampEvents(issueId: string, at: Date): void {
  db.query`
    update communityIssues.events
    set createdAt = ${at}
    where
      issueId = ${issueId}
      and createdAt = now()
  `;
}

/*
 * One request: filed by the client's contact, labelled and assigned by
 * staff a few minutes later, answered, and moved to the state the plan
 * gives it. Each step goes through the issues package, so the request's
 * timeline has an event for each, and each row is then given the time the
 * step happened in place of the time the demo was generated.
 */
function writeRequest(
  plan: DemoPlan,
  request: PlanRequest,
  index: number,
  submitterUserId: string | null,
  staffIds: Map<string, string>,
  labelIds: Map<string, string>,
): void {
  const openedOn = addDays(plan.today, -request.openedDaysAgo);
  const updatedOn = addDays(plan.today, -request.updatedDaysAgo);
  const openedAt = requestTime(openedOn, index * 7);
  const startedAt = requestTime(openedOn, index * 7 + 45);
  const updatedAt = new Date(Math.max(requestTime(updatedOn, index * 7 + 180).getTime(), startedAt.getTime() + 60000));
  const staff: Viewer = { userId: idOf(staffIds, request.staffKey ?? TRIAGE_KEY), staff: true };

  const issue = communityIssues.openIssue({
    title: request.title,
    body: request.body,
    submitterUserId,
    submitterName: request.contactName,
    submitterEmail: submitterUserId === null ? request.contactEmail : null,
    source: submitterUserId === null ? IssueSource.Email : IssueSource.Web,
  });

  communityIssues.setLabels(issue.number, request.labels.map((name) => idOf(labelIds, name)), staff);

  if (request.staffKey !== null) {
    communityIssues.assign(issue.number, staff.userId, staff);
  }

  stampEvents(issue.id, new Date(openedAt.getTime() + 10 * 60000));

  if (request.state !== "open") {
    communityIssues.setStatus(issue.number, IssueStatus.InProgress, staff);
    stampEvents(issue.id, startedAt);
  }

  if (request.reply !== null) {
    const reply = communityIssues.commentOn(issue.number, request.reply, staff);

    db.query`
      update communityIssues.comments
      set createdAt = ${updatedAt}
      where id = ${reply.id}
    `;
  }

  switch (request.state) {
    case "waitingOnCustomer":
      communityIssues.setStatus(issue.number, IssueStatus.WaitingOnCustomer, staff);
      break;

    case "resolved":
      communityIssues.setStatus(issue.number, IssueStatus.Resolved, staff);
      break;

    case "completed":
      communityIssues.closeIssue(issue.number, CloseReason.Completed, staff);
      break;

    case "notPlanned":
      communityIssues.closeIssue(issue.number, CloseReason.NotPlanned, staff);
      break;

    case "duplicate":
      communityIssues.closeIssue(issue.number, CloseReason.Duplicate, staff);
      break;
  }

  stampEvents(issue.id, updatedAt);

  const lastAt = request.state === "open" && request.reply === null ? openedAt : updatedAt;

  db.query`
    update communityIssues.issues
    set
      createdAt = ${openedAt},
      lastActivityAt = ${lastAt},
      closedAt = case when closedAt is null then null else ${updatedAt}::timestamptz end
    where id = ${issue.id}
  `;
}

/*
 * The support requests, oldest first, so the newest has the highest number.
 * The demo client's requests are filed by his user, and the portal shows
 * them to him. Every other request names the contact who wrote in, who has
 * no account. No email is sent about a request that was never filed:
 * app/demo/generate.ts takes the hooks that email away before it calls this.
 */
function writeRequests(plan: DemoPlan, staffIds: Map<string, string>): void {
  const demoClient = auth.findUserByEmail(DEMO_CLIENT_EMAIL);

  if (!demoClient) {
    throw new Error(`The demo user ${DEMO_CLIENT_EMAIL} does not exist. Call ensureDemoUsers() first.`);
  }

  const labelIds = new Map<string, string>();

  for (const label of REQUEST_LABELS) {
    const stored = communityIssues.saveLabel({
      name: label.name,
      color: label.color as LabelColor,
      description: label.description,
    });

    labelIds.set(label.name, stored.id);
  }

  const oldestFirst = [...plan.requests].sort((a, b) => b.openedDaysAgo - a.openedDaysAgo);

  for (let index = 0; index < oldestFirst.length; index++) {
    const request = oldestFirst[index];
    const submitterUserId = request.contactEmail === DEMO_CLIENT_EMAIL ? demoClient.id : null;

    writeRequest(plan, request, index, submitterUserId, staffIds, labelIds);
  }
}

/* The leads and prospects, each with its one contact. They are written after every other row, so adding one to the
   roster changes no other row's id. */
function writeProspects(plan: DemoPlan): void {
  for (const prospect of plan.prospects) {
    const stored = db.query<{ id: string }>`
      insert into workClients.clients (
        createdAt,
        name,
        addressLine1,
        city,
        region,
        postalCode,
        country,
        defaultRateCents,
        paymentTermsDays,
        lifecycle,
        note
      ) values (
        ${noonOf(prospect.addedOn)},
        ${prospect.name},
        ${prospect.line1},
        ${prospect.city},
        ${prospect.region},
        ${prospect.postalCode},
        ${prospect.city === null ? null : "United States"},
        ${prospect.rateCents},
        ${prospect.paymentTermsDays},
        ${prospect.lifecycle},
        ${prospect.note}
      )
      returning id
    `.firstOrThrow();

    db.query`
      insert into workClients.contacts (
        createdAt,
        clientId,
        name,
        title,
        email,
        phone,
        isPrimary
      ) values (
        ${noonOf(prospect.addedOn)},
        ${stored.id},
        ${prospect.contact.name},
        ${prospect.contact.title},
        ${prospect.contact.email},
        ${prospect.contact.phone},
        true
      )
    `;
  }
}

/** The ids the plan's rows were stored under, by the keys the plan gives them. */
export interface DemoIds {
  tasks: Map<string, string>;
}

/**
 * Writes a plan to the database: the opening balances, the people, the
 * clients, the work, the invoices with their payments, the bank rows and
 * the support requests. Every day it writes is a day of the plan's
 * reference calendar.
 * It expects the chart of accounts and the bank accounts of ensureBooks(),
 * the demo users of ensureDemoUsers(), books with no journal entry, and an
 * invoice sequence that has given out no number.
 *
 * The caller runs it inside a database transaction, so a failure part of
 * the way leaves no row behind.
 *
 * @server
 */
export function writeDemoCompany(plan: DemoPlan): DemoIds {
  const bankIds = writeOpening(plan);
  const staffIds = writeStaff(plan);
  const clientIds = writeClients(plan);
  const projectIds = writeProjects(plan, clientIds);
  const taskIds = writeTasks(plan, clientIds, projectIds, staffIds);

  writeTime(plan, taskIds, staffIds);

  for (const invoice of plan.invoices) {
    writeInvoice(plan, invoice, idOf(clientIds, invoice.clientKey));
  }

  writeBank(plan, bankIds);
  writeRequests(plan, staffIds);
  writeProspects(plan);

  return { tasks: taskIds };
}
