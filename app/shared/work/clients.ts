import config from "#config";
import * as accountingInvoices from "@elements/accounting-invoices";
import { invoiceNumber, invoiceState } from "@elements/accounting-invoices/models";
import * as workTasks from "@elements/work-tasks";
import { formatHours } from "@elements/work-tasks/models";
import * as workClients from "@elements/work-clients";
import type { Client, ClientAmounts, ClientSection } from "@elements/work-clients/models";
import { isFinance } from "#app/shared/guard";
import { today } from "./invoicing";

/*
 * What the clients package shows about a client that it does not hold
 * itself: what the client owes comes from the invoices package, and its
 * projects, tasks and unbilled time come from the tasks package.
 */

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function money(cents: number): string {
  return dollars.format(cents / 100);
}

/* "Dec 14, 2026" for "2026-12-14", and a dash for no day. */
function dayLabel(day: string | null): string {
  if (day === null) {
    return "–";
  }

  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/* A status label as a person reads it: "On hold" for "onHold". */
function words(label: string): string {
  const spaced = label.replace(/([A-Z])/g, " $1").toLowerCase();

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * What each client owes on invoices and has in unbilled time, for the
 * clients list and a client's page. Only a person with the finance role
 * sees amounts: for anyone else no client has a row, and the pages show a
 * dash.
 *
 * @server
 */
export function clientAmounts(clientId?: string): ClientAmounts[] {
  if (!isFinance()) {
    return [];
  }

  const amounts = new Map<string, ClientAmounts>();

  const of = (id: string): ClientAmounts => {
    const found = amounts.get(id) ?? { clientId: id, owedCents: 0, unbilledCents: 0 };

    amounts.set(id, found);

    return found;
  };

  // Every client has a row, so a client that owes nothing shows $0.00.
  for (const client of workClients.listClients()) {
    of(client.id);
  }

  for (const owed of accountingInvoices.owedByClient(today())) {
    of(owed.clientId).owedCents = owed.owedCents;
  }

  for (const unbilled of workTasks.unbilledByClient()) {
    of(unbilled.clientId).unbilledCents = unbilled.amountCents;
  }

  if (clientId !== undefined) {
    return [of(clientId)];
  }

  return [...amounts.values()];
}

/**
 * The sections of a client's page: its projects and open tasks for everyone
 * on staff, and its unbilled work and invoices for a person with the
 * finance role. Each link is a route of index.ts.
 *
 * @server
 */
export function clientSections(client: Client): ClientSection[] {
  const day = today();

  const sections: ClientSection[] = [
    {
      title: "Projects",
      href: `/b/work/projects?client=${client.id}`,
      hrefLabel: "All projects",
      columns: [{ label: "Project" }, { label: "Status" }, { label: "Open tasks", align: "end" }, { label: "Hours", align: "end" }],
      rows: workTasks.listProjects({ clientId: client.id }).map((project) => {
        return {
          href: `/b/work/projects/${project.id}`,
          cells: [project.name, words(project.status), String(project.openTaskCount), formatHours(project.minutes)],
        };
      }),
      empty: "No projects. Work for this client is tracked as tasks without a project.",
    },
    {
      title: "Open tasks",
      href: `/b/work/tasks?client=${client.id}`,
      hrefLabel: "Task board",
      columns: [{ label: "Task" }, { label: "Project" }, { label: "Status" }, { label: "Due" }],
      rows: workTasks.listTasks({ clientId: client.id, open: true }).map((task) => {
        return {
          href: `/b/work/tasks/${task.id}`,
          cells: [task.title, task.projectName ?? "–", words(task.status), dayLabel(task.dueOn)],
        };
      }),
      empty: "No open tasks.",
    },
  ];

  if (!isFinance()) {
    return sections;
  }

  sections.push({
    title: "Unbilled work",
    href: "/b/work/unbilled",
    hrefLabel: "Create an invoice",
    columns: [{ label: "Task" }, { label: "Hours", align: "end" }, { label: "Rate", align: "end" }, { label: "Amount", align: "end" }],
    rows: workTasks.unbilledLines(client.id).map((line) => {
      return {
        href: `/b/work/tasks/${line.taskId}`,
        cells: [
          line.projectName ? `${line.projectName}: ${line.taskTitle}` : line.taskTitle,
          formatHours(line.minutes),
          money(line.rateCents),
          money(line.amountCents),
        ],
      };
    }),
    empty: "Nothing is waiting to be billed.",
  });

  sections.push({
    title: "Invoices",
    href: `/b/invoices?client=${client.id}`,
    hrefLabel: "All invoices",
    columns: [{ label: "Invoice" }, { label: "Issued" }, { label: "Due" }, { label: "State" }, { label: "Total", align: "end" }, { label: "Balance", align: "end" }],
    rows: accountingInvoices.listInvoices({ clientId: client.id, today: day }).slice(0, 12).map((invoice) => {
      return {
        href: `/b/invoices/${invoice.id}`,
        cells: [
          invoiceNumber(invoice.number, config.accountingInvoices.numberPrefix),
          dayLabel(invoice.issuedOn),
          dayLabel(invoice.dueOn),
          words(invoiceState(invoice, day)),
          money(invoice.totalCents),
          money(invoice.balanceCents),
        ],
      };
    }),
    empty: "No invoices yet.",
  });

  return sections;
}
