import * as accountingInvoices from "@elements/accounting-invoices";
import type { Aging } from "@elements/accounting-invoices/models";
import * as auth from "@elements/auth";
import * as ledger from "@elements/accounting-ledger";
import type { EquationAmounts } from "@elements/accounting-ledger";
import * as metricsCash from "@elements/metrics-cash";
import { RunwayState } from "@elements/metrics-cash/models";
import type { Runway } from "@elements/metrics-cash/models";
import * as workClients from "@elements/work-clients";
import * as workTasks from "@elements/work-tasks";
import { weekStart } from "@elements/work-tasks/models";
import type { WeekHours } from "@elements/work-tasks/models";
import { dayAfter } from "#app/shared/work/invoicing";

/** One month of the revenue chart, in whole cents. */
export interface MonthRevenue {
  /** "2026-12". */
  month: string;
  totalCents: number;
}

/** A client with unbilled work, for the chart that opens the client's page. */
export interface ClientUnbilled {
  clientId: string;
  name: string;
  amountCents: number;
}

/** One line of the list of things waiting for a person. */
export interface Waiting {
  text: string;
  detail: string;
  href: string;
}

/** A task on the list of what is due. */
export interface DueTask {
  id: string;
  title: string;
  clientName: string;
  dueOn: string;
  overdue: boolean;
}

/** The hours of a week, for one person or for the firm. */
export interface Hours {
  billableMinutes: number;
  totalMinutes: number;
}

/** What the Today page shows a person with the finance role. */
export interface FirmFigures {
  week: Hours;
  lastWeek: Hours;
  unbilledCents: number;
  unbilledClients: number;
  outstandingCents: number;
  overdueCents: number;
  overdueInvoices: number;
  revenueCents: number;
  revenueLastMonthCents: number;
  months: MonthRevenue[];
  weeks: WeekHours[];
  aging: Aging;
  unbilledByClient: ClientUnbilled[];

  /** The cash the ledger's balance sheet shows: the bank accounts and payments on their way to one. */
  cashCents: number;

  /** How long the cash lasts at the average burn, or null before the first complete month. */
  runway: Runway | null;

  /** The accounting equation at the end of today: the ledger's assets, liabilities and equity. */
  equation: EquationAmounts;
}

/** Everything the Today page shows. */
export interface TodayData {
  today: string;

  /** The signed-in person's own week and tasks. */
  mine: Hours;
  myOpenTasks: number;
  due: DueTask[];

  /** The firm's figures, or null for a person without the finance role. */
  firm: FirmFigures | null;
  waiting: Waiting[];
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function money(cents: number): string {
  return dollars.format(cents / 100);
}

/* How many tasks the Due list shows. The Needs You list beside it counts all of them. */
const DUE_SHOWN = 6;

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

/* "Dec 30" for "2026-12-30", the way the Due list prints a day. */
function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function hoursOf(minutes: { billableMinutes: number; nonBillableMinutes: number }): Hours {
  return {
    billableMinutes: minutes.billableMinutes,
    totalMinutes: minutes.billableMinutes + minutes.nonBillableMinutes,
  };
}

/** The billable share of logged time, as a whole percent, or null when no time is logged. */
export function utilizationPercent(hours: Hours): number | null {
  if (hours.totalMinutes === 0) {
    return null;
  }

  return Math.round((hours.billableMinutes / hours.totalMinutes) * 100);
}

/**
 * The line under the cash figure: how many months the cash lasts at the
 * average burn, or that cash is not going down.
 */
export function runwayNote(runway: Runway | null): string {
  if (runway === null) {
    return "";
  }

  if (runway.state === RunwayState.NotBurning) {
    return "Cash is not going down";
  }

  return `${runway.months} months of runway`;
}

/* The first day of the month a number of months before a day's month. */
function monthsBefore(day: string, months: number): string {
  const [year, month] = day.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1 - months, 1)).toISOString().slice(0, 10);
}

/* The firm's figures: hours, unbilled work, receivables, revenue and cash. */
function firmFigures(today: string, monday: string): FirmFigures {
  const clientNames = new Map(workClients.listClients().map((client) => [client.id, client.name]));
  const unbilled = workTasks.unbilledByClient();
  const receivables = accountingInvoices.receivables(today);
  const months = accountingInvoices.invoicedByMonth(monthsBefore(today, 11), today);
  const cash = metricsCash.cashSummary(today);

  return {
    week: hoursOf(workTasks.minutesBetween(monday, today)),
    lastWeek: hoursOf(workTasks.minutesBetween(dayAfter(monday, -7), dayAfter(monday, -1))),
    unbilledCents: unbilled.reduce((sum, client) => sum + client.amountCents, 0),
    unbilledClients: unbilled.length,
    outstandingCents: receivables.outstandingCents,
    overdueCents: receivables.overdueCents,
    overdueInvoices: receivables.overdueInvoices,
    revenueCents: months[months.length - 1]?.totalCents ?? 0,
    revenueLastMonthCents: months[months.length - 2]?.totalCents ?? 0,
    months: months.map((month) => ({ month: month.month, totalCents: month.totalCents })),
    weeks: workTasks.hoursByWeek(dayAfter(monday, -7 * 11), today),
    aging: accountingInvoices.aging(today),
    unbilledByClient: unbilled
      .map((client) => {
        return {
          clientId: client.clientId,
          name: clientNames.get(client.clientId) ?? "A client",
          amountCents: client.amountCents,
        };
      })
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, 8),
    cashCents: cash.cashCents,
    runway: cash.runway,
    equation: ledger.equationTotals(today),
  };
}

/* What is waiting for a person with the finance role. */
function waitingFor(firm: FirmFigures, today: string): Waiting[] {
  const waiting: Waiting[] = [];
  const old = workTasks.unbilledTotals(dayAfter(today, -30));
  const review = ledger.listPendingImports().length;

  if (firm.overdueInvoices > 0) {
    waiting.push({
      text: `${plural(firm.overdueInvoices, "invoice is", "invoices are")} overdue`,
      detail: money(firm.overdueCents),
      href: "/b/invoices?state=overdue",
    });
  }

  if (old.amountCents > 0) {
    waiting.push({
      text: `Unbilled work older than 30 days for ${plural(old.clients, "client", "clients")}`,
      detail: money(old.amountCents),
      href: "/b/work/unbilled",
    });
  }

  if (review > 0) {
    waiting.push({
      text: `${plural(review, "bank transaction needs", "bank transactions need")} an account`,
      detail: "Pending Transactions",
      href: "/b/books/review",
    });
  }

  return waiting;
}

/**
 * The figures of the Today page for the signed-in person. Everyone on staff
 * sees their own week and the tasks that are due. A person with the finance
 * role also sees the firm's hours, unbilled work, receivables, revenue and
 * cash.
 *
 * @server
 */
export function todayData(today: string, finance: boolean): TodayData {
  const user = auth.requireUser();
  const monday = weekStart(today);
  const clientNames = new Map(workClients.listClients().map((client) => [client.id, client.name]));
  const firm = finance ? firmFigures(today, monday) : null;

  // Finance sees every task that is due in the next week. Everyone else sees their own.
  const open = workTasks.listTasks({
    open: true,
    dueBy: dayAfter(today, 7),
    assigneeUserId: finance ? undefined : user.id,
  });

  const due = open
    .filter((task) => task.dueOn !== null)
    .sort((a, b) => String(a.dueOn).localeCompare(String(b.dueOn)))
    .map((task) => {
      return {
        id: task.id,
        title: task.title,
        clientName: clientNames.get(task.clientId) ?? "",
        dueOn: String(task.dueOn),
        overdue: String(task.dueOn) < today,
      };
    });

  const waiting = firm ? waitingFor(firm, today) : [];

  if (due.length > 0) {
    const late = due.filter((task) => task.overdue).length;

    waiting.push({
      text: `${plural(due.length, "task is", "tasks are")} due by ${shortDay(dayAfter(today, 7))}`,
      detail: late > 0 ? `${late} past due` : "On time",
      href: finance ? "/b/work/tasks" : "/b/work/tasks?assignee=me",
    });
  }

  return {
    today,
    mine: hoursOf(workTasks.minutesBetween(monday, today, user.id)),
    myOpenTasks: workTasks.listTasks({ open: true, assigneeUserId: user.id }).length,
    due: due.slice(0, DUE_SHOWN),
    firm,
    waiting,
  };
}
