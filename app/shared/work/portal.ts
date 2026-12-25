import { ForbiddenError, NotFoundError } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import { InvoiceState, invoiceState } from "@elements/accounting-invoices/models";
import type { Invoice, InvoiceWithLines } from "@elements/accounting-invoices/models";
import * as auth from "@elements/auth";
import * as workClients from "@elements/work-clients";
import type { Client } from "@elements/work-clients/models";
import * as workTasks from "@elements/work-tasks";

/*
 * What a client sees in the portal. Every function here starts from the
 * signed-in user's own client, so a client can never be shown another
 * client's invoice or work. The portal shows the titles and status of work
 * and nothing internal: no notes, no hours, no rates.
 */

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
  open: Invoice[];
  paid: Invoice[];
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
    open,
    paid: invoices.filter((invoice) => invoice.balanceCents === 0).slice(0, 12),
    work,
  };
}

/**
 * One of the signed-in client's invoices. An invoice of another client, a
 * draft and an id that does not exist are all the same 404, so the portal
 * does not say which invoices exist.
 *
 * @server
 */
export function portalInvoice(invoiceId: string, today: string): InvoiceWithLines {
  const client = portalClient();
  const found = sentTo(client.id, today).find((invoice) => invoice.id === invoiceId);

  if (!found) {
    throw new NotFoundError("No invoice has that id.");
  }

  return accountingInvoices.findInvoice(found.id);
}
