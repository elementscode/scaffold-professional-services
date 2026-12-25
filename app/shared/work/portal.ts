import { ForbiddenError, NotFoundError } from "@elements/app";
import type { Request, Response } from "@elements/app";
import config from "#config";
import * as accountingInvoices from "@elements/accounting-invoices";
import { InvoiceState, invoiceState, printedInvoice } from "@elements/accounting-invoices/models";
import type { Business, Invoice, InvoiceStatus, PrintedInvoice } from "@elements/accounting-invoices/models";
import * as auth from "@elements/auth";
import loadRequests from "@elements/community-issues/pages/my-issues";
import type { MyIssuesData } from "@elements/community-issues/pages/my-issues";
import loadNewRequest from "@elements/community-issues/pages/new-issue";
import type { NewIssueData } from "@elements/community-issues/pages/new-issue";
import * as workClients from "@elements/work-clients";
import type { Client } from "@elements/work-clients/models";
import * as workTasks from "@elements/work-tasks";

/*
 * What a client sees in the portal. Every function here starts from the
 * signed-in user's own client, so a client can never be shown another
 * client's invoice or work. The portal shows the titles and status of work
 * and nothing internal: no notes, no hours, no rates. Each function copies
 * the fields its page draws by name, so a field added to a stored row later
 * does not reach a client's browser.
 */

/** An invoice as a row of the portal's lists draws it. */
export interface PortalInvoice {
  /** For the link to the invoice's page. */
  id: string;
  number: number;
  issuedOn: string | null;
  dueOn: string | null;
  status: InvoiceStatus;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  paidOn: string | null;
}

/** A task as the portal shows it. */
export interface PortalTask {
  title: string;

  /** "todo", "doing" or "done". */
  status: string;
}

/** A group of the client's work: one project, or the work outside a project. */
export interface PortalWork {
  name: string;

  /** The project's status, or null for work outside a project. */
  status: string | null;
  tasks: PortalTask[];
}

/** What the portal's home page shows. */
export interface PortalData {
  clientName: string;
  contactName: string;
  today: string;
  owedCents: number;
  open: PortalInvoice[];
  paid: PortalInvoice[];
  work: PortalWork[];
}

/**
 * The client the signed-in user belongs to. A user with no client, such as
 * a person on staff, is refused with 403.
 *
 * @server
 */
export function portalClient(): Client {
  const user = auth.requireUser();
  const client = workClients.findClientByUserId(user.id);

  if (!client) {
    throw new ForbiddenError();
  }

  return client;
}

/* The invoices a client is shown: the ones that were sent. A draft is the firm's, and a void one is gone. */
function sentTo(clientId: string, today: string): Invoice[] {
  return accountingInvoices.listInvoices({ clientId, today }).filter((invoice) => {
    const state = invoiceState(invoice, today);

    return state !== InvoiceState.Draft && state !== InvoiceState.Void;
  });
}

/* The fields of an invoice that a row of the portal's lists draws. */
function portalInvoiceRow(invoice: Invoice): PortalInvoice {
  return {
    id: invoice.id,
    number: invoice.number,
    issuedOn: invoice.issuedOn,
    dueOn: invoice.dueOn,
    status: invoice.status,
    totalCents: invoice.totalCents,
    paidCents: invoice.paidCents,
    balanceCents: invoice.balanceCents,
    paidOn: invoice.paidOn,
  };
}

/* How many finished tasks of a group the portal lists. */
const DONE_SHOWN = 5;

/**
 * The portal's home page for the signed-in client: what they owe, their
 * open and paid invoices, and the status of their projects and tasks.
 *
 * @server
 */
export function portalData(today: string): PortalData {
  const client = portalClient();
  const user = auth.requireUser();
  const invoices = sentTo(client.id, today);
  const open = invoices.filter((invoice) => invoice.balanceCents > 0);
  const tasks = workTasks.listTasks({ clientId: client.id });

  const groupOf = (projectId: string | null): PortalTask[] => {
    const group = tasks.filter((task) => task.projectId === projectId && task.billable);
    const running = group.filter((task) => task.status !== "done");
    const done = group.filter((task) => task.status === "done").slice(0, DONE_SHOWN);

    return [...running, ...done].map((task) => ({ title: task.title, status: task.status }));
  };

  const work: PortalWork[] = workTasks
    .listProjects({ clientId: client.id })
    .map((project) => ({ name: project.name, status: project.status as string, tasks: groupOf(project.id) }))
    .filter((group) => group.tasks.length > 0 || group.status !== "done");

  const other = groupOf(null);

  if (other.length > 0) {
    work.push({ name: "Other work", status: null, tasks: other });
  }

  return {
    clientName: client.name,
    contactName: user.name || user.email,
    today,
    owedCents: open.reduce((sum, invoice) => sum + invoice.balanceCents, 0),
    open: open.map(portalInvoiceRow),
    paid: invoices.filter((invoice) => invoice.balanceCents === 0).slice(0, 12).map(portalInvoiceRow),
    work,
  };
}

/**
 * One of the signed-in client's invoices, as its sheet prints it: no row
 * id, no line's task and no payment's note. An invoice of another client, a
 * draft and an id that does not exist are all the same 404, so the portal
 * does not say which invoices exist.
 *
 * @server
 */
export function portalInvoice(invoiceId: string, today: string): PrintedInvoice {
  const client = portalClient();
  const found = sentTo(client.id, today).find((invoice) => invoice.id === invoiceId);

  if (!found) {
    throw new NotFoundError("No invoice has that id.");
  }

  return printedInvoice(accountingInvoices.findInvoice(found.id));
}

/**
 * The firm as the top of an invoice's sheet prints it.
 *
 * @server
 */
export function portalBusiness(): Business {
  const business = config.accountingInvoices.business as Business;

  return {
    name: business.name,
    lines: business.lines,
    email: business.email,
    phone: business.phone,
  };
}

/**
 * The support requests the signed-in client filed, with the portal's title
 * for the page.
 *
 * @server
 */
export function portalRequests(req: Request, res: Response): MyIssuesData {
  portalClient();

  const data = loadRequests(req, res);

  return {
    title: "My Requests",
    signedIn: data.signedIn,
    open: data.open,
    closed: data.closed,
    canCreate: data.canCreate,
  };
}

/**
 * What the form a client files a support request with starts from, with the
 * portal's title for the page.
 *
 * @server
 */
export function portalNewRequest(req: Request, res: Response): NewIssueData {
  portalClient();

  const data = loadNewRequest(req, res);

  return {
    title: "New Request",
    signedIn: data.signedIn,
    visibility: data.visibility,
  };
}
