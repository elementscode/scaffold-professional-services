import { test, assert, equal } from "@elements/app";
import { STARTER_RULES, SERVICES_FIRM_CHART } from "#app/shared/books/chart";
import { calendarDay, planDay, timeDay } from "./anchors";
import { DEMO_CLIENT_EMAIL, DEMO_USERS } from "./users";
import { CLIENTS, INTERNAL_CLIENT_KEY, STAFF } from "./roster";
import {
  REFERENCE_DAY,
  SLOT_DAYS,
  balanceOn,
  buildDemoPlan,
  invoiceLabel,
  invoicedByMonth,
  isWeekend,
  monthStart,
  timeDays,
  utilization,
  workdaysBetween,
} from "./plan";
import type { Day, DemoPlan, PlanInvoice } from "./plan";

/*
 * The plan is written on a reference calendar and reads no clock, so these
 * tests give the same result whatever day they run. The migration keeps the
 * rows of the reference month whose day has come, so what must hold on the
 * day a database is made is checked here for every working day of the
 * reference month.
 */
const plan: DemoPlan = buildDemoPlan();
const referenceMonth = monthStart(REFERENCE_DAY);
const referenceDays = workdaysBetween(referenceMonth, REFERENCE_DAY);

/* What an invoice had been paid by the end of a day. */
function paidBy(invoice: PlanInvoice, day: Day): number {
  return invoice.payments
    .filter((payment) => payment.paidOn <= day)
    .reduce((sum, payment) => sum + payment.amountCents, 0);
}

/* The invoices that are out and not fully paid at the end of a day. */
function openOn(day: Day): PlanInvoice[] {
  return plan.invoices.filter((invoice) => invoice.issuedOn <= day && paidBy(invoice, day) < invoice.totalCents);
}

test("the demo plan", () => {
  test("the plan is the same every time it is built", () => {
    equal(JSON.stringify(buildDemoPlan()), JSON.stringify(plan));
  });

  test("the reference month has 23 working days, the most a month can have", () => {
    equal(referenceDays.length, 23);
    equal(plan.today, REFERENCE_DAY);
  });

  test("the firm has twelve people and about forty clients, all there before the reference month", () => {
    equal(plan.staff.length, 12);
    equal(plan.clients.length, CLIENTS.length);
    assert(plan.clients.length >= 40, `${plan.clients.length} clients`);
    assert(plan.staff.every((person) => person.hiredOn < referenceMonth));
    assert(plan.clients.every((client) => client.startsOn < referenceMonth));
    assert(plan.projects.every((project) => project.startsOn < referenceMonth));
    assert(plan.projects.every((project) => project.endsOn === null || project.endsOn < referenceMonth));
  });

  test("every demo user who works at the firm is on its staff with the same roles", () => {
    for (const demo of DEMO_USERS.filter((each) => each.roles.includes("staff"))) {
      const person = STAFF.find((each) => each.email === demo.email);

      assert(person !== undefined, `${demo.email} is not on staff`);
      equal(person.roles, demo.roles);
    }
  });

  test("the demo client's email is a contact of one client", () => {
    const matching = CLIENTS.filter((client) => client.contacts.some((contact) => contact.email === DEMO_CLIENT_EMAIL));

    equal(matching.length, 1);
  });

  test("revenue grows: each half year invoices more than the one before, and each of the last four months is $250k to $350k", () => {
    const months = invoicedByMonth(plan).map((month) => month.invoicedCents);
    const halves: number[] = [];

    for (let from = months.length - 30; from < months.length; from += 6) {
      halves.push(months.slice(from, from + 6).reduce((sum, cents) => sum + cents, 0));
    }

    for (let index = 1; index < halves.length; index += 1) {
      assert(halves[index] > halves[index - 1], `half year ${index} did not grow`);
    }

    for (const cents of months.slice(-4)) {
      assert(cents >= 25000000 && cents <= 35000000, `a month invoiced ${cents / 100}`);
    }
  });

  test("an invoice of monthly totals is the sum of its lines, and no invoice is empty", () => {
    for (const invoice of plan.invoices) {
      assert(invoice.totalCents > 0, `${invoiceLabel(invoice.number)} is empty`);

      if (invoice.lines !== null) {
        const lines = invoice.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPriceCents), 0);

        equal(lines, invoice.totalCents);
        assert(invoice.lines.every((line) => line.quantity > 0 && (line.quantity * 4) % 1 === 0));
      }
    }
  });

  test("invoices are numbered in the order they are issued, so the ones not out yet are the highest numbers", () => {
    plan.invoices.forEach((invoice, index) => {
      equal(invoice.number, index + 1);

      if (index > 0) {
        assert(invoice.issuedOn >= plan.invoices[index - 1].issuedOn);
      }
    });
  });

  test("the reference month's invoices go out in its first four working days", () => {
    const issued = plan.invoices.filter((invoice) => invoice.issuedOn >= referenceMonth);

    assert(issued.length >= 25, `${issued.length} invoices in the reference month`);
    assert(issued.every((invoice) => invoice.issuedOn <= referenceDays[3]));
  });

  test("no invoice is paid more than its total, before it is issued, or after the reference day", () => {
    for (const invoice of plan.invoices) {
      assert(paidBy(invoice, REFERENCE_DAY) <= invoice.totalCents);
      assert(invoice.payments.every((payment) => payment.paidOn > invoice.issuedOn && payment.paidOn <= REFERENCE_DAY));
      assert(invoice.payments.every((payment) => payment.amountCents > 0));
    }
  });

  test("money moves on working days: an invoice, a payment and a bank row are never dated a weekend", () => {
    for (const invoice of plan.invoices) {
      assert(!isWeekend(invoice.issuedOn));
      assert(invoice.payments.every((payment) => !isWeekend(payment.paidOn)));
    }

    for (const account of Object.values(plan.accounts)) {
      assert(account.rows.every((row) => !isWeekend(row.postedOn)));
    }
  });

  test("on every working day of the reference month a few invoices are overdue, and most of what is owed is not", () => {
    for (const day of referenceDays) {
      const open = openOn(day);
      const overdue = open.filter((invoice) => invoice.dueOn < day);
      const owed = open.reduce((sum, invoice) => sum + invoice.totalCents - paidBy(invoice, day), 0);
      const late = overdue.reduce((sum, invoice) => sum + invoice.totalCents - paidBy(invoice, day), 0);

      assert(overdue.length >= 2 && overdue.length <= 14, `${overdue.length} overdue on ${day}`);
      assert(late < owed / 2, `more than half of what is owed is overdue on ${day}`);
      assert(owed >= 10000000 && owed <= 50000000, `${owed / 100} is owed on ${day}`);
    }
  });

  test("time is logged in quarter hours, to a task of the plan", () => {
    const tasks = new Set(plan.tasks.map((task) => task.key));

    for (const entry of plan.timeEntries) {
      assert(tasks.has(entry.taskKey));
      assert(entry.minutes > 0 && entry.minutes % 15 === 0);
    }
  });

  test("an invoiced month has time on its first 20 working days, and the reference month on all 23", () => {
    const days = new Set(plan.timeEntries.map((entry) => entry.workedOn));
    const expected = timeDays(plan.detailStart, REFERENCE_DAY);

    equal([...days].sort(), expected);
    equal(expected.filter((day) => day >= referenceMonth).length, 23);
    equal(expected.filter((day) => day < referenceMonth).length, 3 * SLOT_DAYS);
    assert(expected.every((day) => !isWeekend(day)));
  });

  test("nobody logs more than eleven hours in a day", () => {
    const days = new Map<string, number>();

    for (const entry of plan.timeEntries) {
      const key = `${entry.staffKey}:${entry.workedOn}`;

      days.set(key, (days.get(key) ?? 0) + entry.minutes);
    }

    assert([...days.values()].every((minutes) => minutes <= 660));
  });

  test("billable time is on client work, and the firm's own tasks are never billable", () => {
    const clientOf = new Map(plan.tasks.map((task) => [task.key, task.clientKey]));

    for (const entry of plan.timeEntries) {
      equal(entry.billable, clientOf.get(entry.taskKey) !== INTERNAL_CLIENT_KEY);
    }
  });

  test("a task's project belongs to the task's client", () => {
    const clientOfProject = new Map(plan.projects.map((project) => [project.key, project.clientKey]));

    for (const task of plan.tasks) {
      if (task.projectKey !== null) {
        equal(clientOfProject.get(task.projectKey), task.clientKey);
      }
    }
  });

  test("a done task has the day it was completed, and no other task does", () => {
    for (const task of plan.tasks) {
      equal(task.completedOn !== null, task.status === "done");
    }
  });

  test("a task is made on or before the first day it has time, and its work ends on or after the last", () => {
    const first = new Map<string, Day>();
    const last = new Map<string, Day>();

    for (const entry of plan.timeEntries) {
      first.set(entry.taskKey, first.get(entry.taskKey) ?? entry.workedOn);
      last.set(entry.taskKey, entry.workedOn);
    }

    for (const task of plan.tasks) {
      assert(task.createdOn <= (first.get(task.key) ?? REFERENCE_DAY), `${task.key} has time before it was made`);

      if (task.endsOn !== null) {
        assert(task.endsOn >= (last.get(task.key) ?? task.endsOn), `${task.key} has time after its work ended`);
      }
    }
  });

  test("on every working day of the reference month, each person who bills has work under way and a task waiting", () => {
    const billing = plan.staff.filter((person) => person.utilization > 0.1);

    for (const day of referenceDays) {
      for (const person of billing) {
        const mine = plan.tasks.filter((task) => task.staffKey === person.key);

        assert(mine.some((task) => task.waiting !== null), `${person.key} has no task waiting`);

        assert(
          mine.some((task) => task.endsOn !== null && task.createdOn <= day && task.endsOn >= day),
          `${person.key} has no work under way on ${day}`,
        );
      }
    }
  });

  test("a task nobody has started is due on a working day of this week or one of the next two", () => {
    for (const task of plan.tasks) {
      if (task.waiting !== null) {
        equal(task.status, "todo");
        assert(task.waiting.dueWeeks >= 0 && task.waiting.dueWeeks <= 2);
        assert(task.waiting.dueWeekday >= 1 && task.waiting.dueWeekday <= 5);
        assert(task.waiting.createdDaysAgo >= 1);
      }
    }
  });

  test("utilization is between 70 and 80 percent over the detail window, and in every week of the reference month", () => {
    const share = utilization(plan, plan.detailStart);

    assert(share >= 0.7 && share <= 0.8, `utilization is ${share}`);

    for (let index = 0; index < referenceDays.length; index += 5) {
      const week = new Set(referenceDays.slice(index, index + 5));
      const entries = plan.timeEntries.filter((entry) => week.has(entry.workedOn));
      const billable = entries.filter((entry) => entry.billable).reduce((sum, entry) => sum + entry.minutes, 0);
      const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);

      assert(billable / total >= 0.68 && billable / total <= 0.82, `five days from ${referenceDays[index]}: ${billable / total}`);
    }
  });

  test("on every working day of the reference month work is waiting to be billed, and part of it is older than thirty days", () => {
    const clientOf = new Map(plan.tasks.map((task) => [task.key, task.clientKey]));
    const behind = new Set(CLIENTS.filter((client) => client.skipBillingMonths !== undefined).map((client) => client.key));

    for (const day of referenceDays) {
      const cutoff = new Date(Date.parse(`${day}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);

      const billedThrough = new Map<string, Day>();

      for (const invoice of plan.invoices) {
        if (invoice.throughOn !== null && invoice.issuedOn <= day && invoice.throughOn > (billedThrough.get(invoice.clientKey) ?? "")) {
          billedThrough.set(invoice.clientKey, invoice.throughOn);
        }
      }

      const unbilled = plan.timeEntries.filter((entry) => {
        const clientKey = clientOf.get(entry.taskKey) ?? "";

        return entry.billable && entry.workedOn <= day && entry.workedOn > (billedThrough.get(clientKey) ?? "");
      });

      const cents = unbilled.reduce((sum, entry) => sum + Math.round((entry.minutes * entry.rateCents) / 60), 0);

      assert(cents > 5000000, `${cents / 100} is unbilled on ${day}`);
      assert(unbilled.some((entry) => entry.workedOn < cutoff && behind.has(clientOf.get(entry.taskKey) ?? "")));
    }
  });

  test("checking and savings never go below zero", () => {
    for (const name of ["checking", "savings"] as const) {
      const account = plan.accounts[name];
      const days = [...new Set(account.rows.map((row) => row.postedOn))];

      assert(days.every((day) => balanceOn(account, day) >= 0), `${name} goes below zero`);
    }
  });

  test("every payment reaches the bank as a deposit that names its invoice, unless the bank has not posted it yet", () => {
    const deposits = plan.accounts.checking.rows.filter((row) => row.description.includes("INV-"));
    const payments = plan.invoices.flatMap((invoice) => invoice.payments);
    const received = deposits.reduce((sum, row) => sum + row.amountCents, 0);
    const recorded = payments.reduce((sum, payment) => sum + payment.amountCents, 0);

    assert(deposits.length <= payments.length && deposits.length >= payments.length - 10);
    assert(received <= recorded);
  });

  test("every bank row has its own key and falls inside the history", () => {
    const keys = Object.values(plan.accounts).flatMap((account) => account.rows.map((row) => row.key));

    equal(new Set(keys).size, keys.length);

    for (const account of Object.values(plan.accounts)) {
      assert(account.rows.every((row) => row.postedOn >= plan.startDay && row.postedOn <= REFERENCE_DAY));
    }
  });

  test("the rows that wait for review are counted back from the apply day, and no statement covers them", () => {
    const review = Object.values(plan.accounts).flatMap((account) => account.rows.filter((row) => row.reviewDaysAgo !== undefined));

    assert(review.length >= 3);
    assert(review.every((row) => row.postedOn >= referenceMonth));
  });

  test("the statements are of the three complete months before the reference month, and each ends on the account's balance", () => {
    equal(plan.statements.length, 3);

    for (const statement of plan.statements) {
      assert(statement.periodEnd < referenceMonth);
      equal(statement.endingBalanceCents, balanceOn(plan.accounts[statement.account], statement.periodEnd));
    }
  });

  test("every rule names an account of the chart, and no pattern is listed twice", () => {
    const codes = new Set(SERVICES_FIRM_CHART.map((account) => account.code));
    const rules = [...STARTER_RULES, ...plan.rules];

    assert(rules.every((rule) => codes.has(rule.code)));
    equal(new Set(rules.map((rule) => rule.pattern.toLowerCase())).size, rules.length);
  });
});

test("a day of the plan as SQL", () => {
  test("a working day is its month and its position among the month's working days", () => {
    equal(planDay("2026-12-01"), "demo_seed.workday(0, 1)");
    equal(planDay("2026-12-31"), "demo_seed.workday(0, 23)");
    equal(planDay("2026-11-04"), "demo_seed.workday(1, 3)");
    equal(planDay("2027-01-04"), "demo_seed.workday(-1, 2)");
  });

  test("in a month before the reference month, every position from 20 on is the last working day", () => {
    equal(planDay("2026-10-28"), "demo_seed.workday(2, 20)");
    equal(planDay("2026-10-30"), "demo_seed.workday(2, 20)");
    equal(planDay("2026-10-27"), "demo_seed.workday(2, 19)");
  });

  test("a day of the month keeps its number, and a last day stays a last day", () => {
    equal(calendarDay("2024-06-01"), "demo_seed.month_day(30, 1)");
    equal(calendarDay("2026-09-30"), "demo_seed.month_day(3, 31)");
    equal(planDay("2024-06-01"), "demo_seed.month_day(30, 1)");
  });

  test("every time entry of the plan has a position the migration can place", () => {
    const written = new Set(plan.timeEntries.map((entry) => timeDay(entry.workedOn)));

    equal(written.size, 3 * SLOT_DAYS + 23);
  });
});
