/*
 * The demo's history as plain data: two and a half years of a
 * fictional structural engineering firm. Nothing here reads the clock, calls
 * Math.random() or touches the database, so the plan is always the same, and
 * plan.test.ts checks it. app/demo/data.ts writes the plan through the
 * packages, and app/demo/generate.ts turns the rows into the development
 * migration.
 *
 * The plan is written on a reference calendar that ends on REFERENCE_DAY,
 * the last day of the reference month. It holds that whole month: every
 * working day's time, every invoice, payment and bank row. The migration
 * holds no day of this calendar. Each day is written there as a month and a
 * position in it (app/demo/anchors.ts), SQL turns that into a day of the
 * month the migration is applied in, or of a month before it, and a row
 * whose day is after the apply day is left out. So a database made on the
 * 9th has the month through the 9th.
 *
 * The plan has two parts. The months before the detail window are monthly
 * totals: one invoice for each client and month, with a line for each
 * project. The detail window, the last months, has every task and every
 * time entry, and its invoices are made from that time the way a person
 * makes them on the Unbilled page.
 *
 * A month has 20 to 23 working days, and which it has is known only when
 * the migration is applied. An invoiced month's hours are fixed by its
 * invoice, so each month before the reference month has time on exactly
 * SLOT_DAYS working days, and SQL leaves the month's other working days
 * without time, as days the office was closed. The reference month is not
 * invoiced, so it has time on every one of its 23 working days and SQL keeps
 * the ones the apply month has.
 *
 * Every name, email and amount is invented.
 */
import { CLIENTS, INTERNAL_CLIENT_KEY, PROJECT_KINDS, PROSPECTS, STAFF, VENDORS, REVIEW_ROWS } from "./roster";
import type { ProjectKind, RosterClient, RosterProspect, RosterStaff } from "./roster";
import { buildRequests } from "./requests";
import type { PlanRequest } from "./requests";

/** A calendar day as text, such as "2026-12-14". */
export type Day = string;

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many months of history the plan holds before the month of the last day. */
export const HISTORY_MONTHS = 30;

/** How many months before the month of the last day have every task and time entry. */
export const DETAIL_MONTHS = 3;

/**
 * The last day of the plan's calendar. Its month has 23 working days, the
 * most a month can have, so the plan has time for every working day of any
 * month the migration is applied in.
 */
export const REFERENCE_DAY: Day = "2026-12-31";

/** How many working days of a month before the reference month have time: the fewest a month can have. */
export const SLOT_DAYS = 20;

/*
 * The seed of the invoices' hours and of the days they are paid. Another
 * seed gives a firm with the same clients whose invoices are paid on other
 * days. With this one, through the reference month three to six invoices
 * are overdue and $225k to $440k is owed, lowest at the end of the month
 * and highest after the month's invoices go out. app/demo/stats.ts prints
 * those figures for each day.
 */
const INVOICE_SEED = "invoices:f";

function timeOf(day: Day): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function dayAt(time: number): Day {
  return new Date(time).toISOString().slice(0, 10);
}

/** The day a number of days after a day, or before it for a negative number. */
export function addDays(day: Day, days: number): Day {
  return dayAt(timeOf(day) + days * DAY_MS);
}

/* The day of the week of a day: 0 is Sunday and 6 is Saturday. */
function weekday(day: Day): number {
  return new Date(timeOf(day)).getUTCDay();
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad(value: number, width: number = 2): string {
  return String(value).padStart(width, "0");
}

/** The day a number of months after a day. A day the later month does not have becomes its last day. */
export function addMonths(day: Day, months: number): Day {
  const index = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const dayOfMonth = Math.min(Number(day.slice(8, 10)), daysInMonth(year, month));

  return `${year}-${pad(month)}-${pad(dayOfMonth)}`;
}

/** The first day of a day's month. */
export function monthStart(day: Day): Day {
  return `${day.slice(0, 8)}01`;
}

/** The last day of a day's month. */
export function monthEnd(day: Day): Day {
  return addDays(addMonths(monthStart(day), 1), -1);
}

/** True for a Saturday or a Sunday. */
export function isWeekend(day: Day): boolean {
  return weekday(day) === 0 || weekday(day) === 6;
}

/* The first working day on or after a day. */
function onOrAfterWeekend(day: Day): Day {
  let moved = day;

  while (isWeekend(moved)) {
    moved = addDays(moved, 1);
  }

  return moved;
}

/* The last working day on or before a day. */
function onOrBeforeWeekend(day: Day): Day {
  let moved = day;

  while (isWeekend(moved)) {
    moved = addDays(moved, -1);
  }

  return moved;
}

/* The working day a number of working days after a day. */
function addWorkdays(day: Day, count: number): Day {
  let moved = day;

  for (let step = 0; step < count; step += 1) {
    moved = onOrAfterWeekend(addDays(moved, 1));
  }

  return moved;
}

/* The working day a number of working days before a day, or after it for a negative number. */
function backWorkdays(day: Day, count: number): Day {
  let moved = onOrBeforeWeekend(day);

  for (let step = 0; step < Math.abs(count); step += 1) {
    moved = count > 0 ? onOrBeforeWeekend(addDays(moved, -1)) : onOrAfterWeekend(addDays(moved, 1));
  }

  return moved;
}

/** Every working day from a day through another, oldest first. */
export function workdaysBetween(from: Day, to: Day): Day[] {
  const days: Day[] = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (!isWeekend(day)) {
      days.push(day);
    }
  }

  return days;
}

/** The Monday of a day's week. */
export function weekStartOf(day: Day): Day {
  return addDays(day, -((weekday(day) + 6) % 7));
}

/* "March 2026" for a day in that month. */
function monthLabel(day: Day): string {
  return new Date(timeOf(day)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/* A day as a bank writes it inside a description: "250615" for 2025-06-15. */
function compactDay(day: Day): string {
  return `${day.slice(2, 4)}${day.slice(5, 7)}${day.slice(8, 10)}`;
}

/** A source of numbers that looks random and is the same for the same seed. */
export interface Random {
  /** A number from 0 up to, and not including, 1. */
  next(): number;

  /** A whole number from min through max. */
  int(min: number, max: number): number;

  /** True with the given probability, from 0 to 1. */
  chance(probability: number): boolean;

  /** One item of a list. */
  pick<T>(list: readonly T[]): T;
}

/**
 * A small seeded generator (the mulberry32 algorithm). The demo never calls
 * Math.random(), so a fresh database on the same day always gets the same
 * clients, hours and dates.
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;

    let mixed = state;

    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  function int(min: number, max: number): number {
    return min + Math.floor(next() * (max - min + 1));
  }

  return {
    next,
    int,
    chance: (probability) => next() < probability,
    pick: (list) => list[int(0, list.length - 1)],
  };
}

/* A seed from text, so each client and each person has their own sequence. */
function seedOf(text: string): number {
  let hash = 2166136261;

  for (const letter of text) {
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  }

  return hash >>> 0;
}

/** A person on staff, with the day they were hired. */
export interface PlanStaff extends RosterStaff {
  hiredOn: Day;
}

/** A client, with the days its work started and, for a past client, ended. */
export interface PlanClient extends RosterClient {
  startsOn: Day;

  /** The last day of work for a client the firm no longer works for, or null. */
  endsOn: Day | null;
  defaultRateCents: number;
}

/** A lead or a prospect, with the day it was added. */
export interface PlanProspect extends RosterProspect {
  addedOn: Day;
}

export interface PlanProject {
  key: string;
  clientKey: string;
  name: string;
  kind: ProjectKind;
  startsOn: Day;

  /** The day the project finished, or null for one still running on the last day. */
  endsOn: Day | null;
  onHold: boolean;
  budgetCents: number | null;

  /** An hourly rate that overrides the client's, or null. */
  rateCents: number | null;
}

/** "todo", "doing" or "done", the labels of the tasks package's status. */
export type PlanTaskStatus = "todo" | "doing" | "done";

/**
 * The days of a task nobody has started. They are counted from the day the
 * migration is applied and not from the reference calendar: the task was
 * made a few days before that day, and is due on a working day of that
 * day's week or of one of the two weeks after it.
 */
export interface PlanWaiting {
  createdDaysAgo: number;

  /** How many weeks after the apply day's week the task is due: 0, 1 or 2. */
  dueWeeks: number;

  /** The day of that week it is due: 1 is Monday and 5 is Friday. */
  dueWeekday: number;
}

export interface PlanTask {
  key: string;
  clientKey: string;
  projectKey: string | null;
  title: string;

  /**
   * Where the task stands on the reference day. The migration works the
   * status out again for the day it is applied: a task whose work ends
   * after that day is still being done.
   */
  status: PlanTaskStatus;

  /** The key of the person it is assigned to, or null. */
  staffKey: string | null;
  createdOn: Day;
  dueOn: Day | null;
  completedOn: Day | null;
  billable: boolean;

  /** The last working day time is logged to it, or null for the firm's own tasks and for one not started. */
  endsOn: Day | null;

  /** Set for a task nobody has started, or null. */
  waiting: PlanWaiting | null;
}

export interface PlanTimeEntry {
  taskKey: string;
  staffKey: string;
  workedOn: Day;
  minutes: number;
  note: string | null;
  billable: boolean;

  /** The hourly rate the entry is expected to capture: the project's, or else the client's. */
  rateCents: number;
}

/** One line of an invoice written from monthly totals. */
export interface PlanLine {
  description: string;

  /** Hours, in quarter hours. */
  quantity: number;
  unitPriceCents: number;
}

export interface PlanPayment {
  paidOn: Day;
  amountCents: number;

  /** "bankTransfer" or "check", the labels of the invoices package's method. */
  method: "bankTransfer" | "check";
}

export interface PlanInvoice {
  /** The number the invoice gets: invoices are written in this order from an empty sequence. */
  number: number;
  clientKey: string;
  issuedOn: Day;
  dueOn: Day;

  /** The lines of an invoice written from monthly totals, or null for one made from time. */
  lines: PlanLine[] | null;

  /** For an invoice made from time: it bills the client's unbilled time through this day. */
  throughOn: Day | null;
  totalCents: number;

  /** The payments received on or before the last day. */
  payments: PlanPayment[];
}

export type PlanAccountName = "checking" | "savings" | "card";

export interface PlanBankRow {
  /** A stable name for the row, which the bank feed keeps as its fingerprint. */
  key: string;
  postedOn: Day;
  description: string;

  /** Signed, in the bank's sign: negative is money leaving the account. */
  amountCents: number;

  /**
   * Set for a row that waits on the Review page: how many days before the
   * day the migration is applied the bank posted it. Its postedOn is that
   * many days before the reference day.
   */
  reviewDaysAgo?: number;
}

export interface PlanBankAccount {
  ledgerAccountCode: string;
  openingBalanceCents: number;
  rows: PlanBankRow[];
}

export interface PlanStatement {
  account: PlanAccountName;
  periodStart: Day;
  periodEnd: Day;
  endingBalanceCents: number;
  reconciled: boolean;
}

/** A rule the demo adds to the starter rules: a vendor's description and its account. */
export interface PlanRule {
  pattern: string;
  code: string;
}

export interface DemoPlan {
  /** The last day of the plan's calendar: REFERENCE_DAY. */
  today: Day;

  /** The first day of the history. */
  startDay: Day;

  /** The first day of the detail window. */
  detailStart: Day;
  staff: PlanStaff[];
  clients: PlanClient[];

  /** The leads and prospects: companies with no project, no time and no invoice. */
  prospects: PlanProspect[];
  projects: PlanProject[];
  tasks: PlanTask[];
  timeEntries: PlanTimeEntry[];
  invoices: PlanInvoice[];
  accounts: Record<PlanAccountName, PlanBankAccount>;
  statements: PlanStatement[];
  rules: PlanRule[];

  /** The support requests the clients filed. */
  requests: PlanRequest[];

  /** What the members paid in on the first day: the opening balance of checking and savings. */
  opening: { checkingCents: number; savingsCents: number; capitalCents: number };
}

/* A number of minutes rounded to a quarter hour. */
function quarter(minutes: number): number {
  return Math.round(minutes / 15) * 15;
}

/* The share of a person's day that is billable in a month: a new hire spends their first two months learning the firm. */
function utilizationIn(person: PlanStaff, month: Day): number {
  const first = monthStart(person.hiredOn);

  if (month === first) {
    return person.utilization * 0.55;
  }

  if (month === addMonths(first, 1)) {
    return person.utilization * 0.85;
  }

  return person.utilization;
}

function staffOn(staff: PlanStaff[], day: Day): PlanStaff[] {
  return staff.filter((person) => person.hiredOn <= day);
}

function activeIn(client: PlanClient, from: Day, to: Day): boolean {
  return client.startsOn <= to && (client.endsOn === null || client.endsOn >= from);
}

function buildStaff(startDay: Day): PlanStaff[] {
  return STAFF.map((person) => {
    const hiredOn = person.hiredMonth === 0 ? startDay : onOrAfterWeekend(addMonths(startDay, person.hiredMonth));

    return { ...person, hiredOn };
  });
}

function buildClients(startDay: Day): PlanClient[] {
  return CLIENTS.map((client) => {
    const startsOn = addDays(addMonths(startDay, client.startMonth), client.key === INTERNAL_CLIENT_KEY ? 0 : 2);

    return {
      ...client,
      startsOn,
      endsOn: client.endMonth === null ? null : monthEnd(addMonths(startDay, client.endMonth)),
      defaultRateCents: client.rateCents,
    };
  });
}

/* The leads and prospects, each on its day of a month before the one the plan ends in. */
function buildProspects(today: Day): PlanProspect[] {
  return PROSPECTS.map((prospect) => {
    return {
      ...prospect,
      addedOn: addDays(addMonths(monthStart(today), -prospect.monthsAgo), prospect.day - 1),
    };
  });
}

/*
 * Each client's projects, with their days. A project's months count from
 * the client's first month. A project that would start in the reference
 * month is left out, and one that ends in it is still running, so no
 * project starts or ends after the day the migration is applied.
 */
function buildProjects(clients: PlanClient[], startDay: Day, today: Day): PlanProject[] {
  const projects: PlanProject[] = [];
  const thisMonth = monthStart(today);

  for (const client of clients) {
    client.projects.forEach((project, index) => {
      const startsOn = addDays(addMonths(startDay, client.startMonth + project.startMonth), 6);
      const planned = project.months === null ? null : monthEnd(addMonths(startsOn, project.months - 1));
      const endsOn = planned !== null && planned < thisMonth ? planned : null;

      if (startsOn >= thisMonth) {
        return;
      }

      projects.push({
        key: `${client.key}-p${index + 1}`,
        clientKey: client.key,
        name: project.name,
        kind: project.kind,
        startsOn,
        endsOn: client.endsOn !== null && (endsOn === null || endsOn > client.endsOn) ? client.endsOn : endsOn,
        onHold: project.onHold === true,
        budgetCents: null,
        rateCents: project.rateCents ?? null,
      });
    });
  }

  return projects;
}

function projectActive(project: PlanProject, from: Day, to: Day): boolean {
  return !project.onHold && project.startsOn <= to && (project.endsOn === null || project.endsOn >= from);
}

/* How late a client pays, in days after the due day. A negative number is early. */
function paymentDelay(client: PlanClient, random: Random): number {
  const roll = random.next();
  const slow = client.lateness;

  if (roll < [0.9, 0.62, 0.3][slow]) {
    return random.int(-12, 2);
  }

  if (roll < [0.99, 0.9, 0.7][slow]) {
    return random.int(3, 18);
  }

  return random.int(19, 48);
}

/* The payments of an invoice that arrive on or before the last day. One invoice in twelve is paid in two parts. */
function paymentsFor(
  client: PlanClient,
  issuedOn: Day,
  dueOn: Day,
  totalCents: number,
  today: Day,
  random: Random,
): PlanPayment[] {
  const paidOn = onOrAfterWeekend(addDays(dueOn, paymentDelay(client, random)));
  const first = paidOn <= issuedOn ? addWorkdays(issuedOn, 3) : paidOn;
  const method = random.chance(0.18) ? "check" : "bankTransfer";
  const planned: PlanPayment[] = [];

  if (random.chance(0.08)) {
    const part = Math.round(totalCents / 200) * 100;

    planned.push({ paidOn: first, amountCents: part, method });
    planned.push({ paidOn: addWorkdays(first, random.int(6, 16)), amountCents: totalCents - part, method });
  } else {
    planned.push({ paidOn: first, amountCents: totalCents, method });
  }

  return planned.filter((payment) => payment.paidOn <= today);
}

/* The day a client's invoice for a month goes out: one of the first working days of the next month. */
function issueDay(client: PlanClient, month: Day): Day {
  return addWorkdays(onOrAfterWeekend(addMonths(month, 1)), seedOf(client.key) % 4);
}

/* A month's hours for each client: the firm's billable hours shared by the clients' weights. */
function monthlyHours(staff: PlanStaff[], clients: PlanClient[], month: Day, random: Random): Map<string, number> {
  const end = monthEnd(month);
  const days = workdaysBetween(month, end).length;

  const firmHours = staffOn(staff, end).reduce((sum, person) => {
    return sum + days * 8 * utilizationIn(person, month) * (0.93 + random.next() * 0.12);
  }, 0);

  const active = clients.filter((client) => client.key !== INTERNAL_CLIENT_KEY && activeIn(client, month, end));

  const weights = active.map((client) => {
    const ramp = monthStart(client.startsOn) === month ? 0.45 : 1;

    return client.weight * ramp * (0.75 + random.next() * 0.5);
  });

  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const hours = new Map<string, number>();

  active.forEach((client, index) => {
    hours.set(client.key, Math.max(1, Math.round((firmHours * weights[index] / total) * 4) / 4));
  });

  return hours;
}

/* The lines of a client's invoice for a month of totals: one for each running project, and one for work outside a project. */
function totalLines(client: PlanClient, projects: PlanProject[], month: Day, hours: number, random: Random): PlanLine[] {
  const running = projects.filter((project) => {
    return project.clientKey === client.key && projectActive(project, month, monthEnd(month));
  });

  const lines: PlanLine[] = [];
  let left = hours;

  for (const project of running) {
    const share = Math.round(hours * (0.8 / running.length) * (0.7 + random.next() * 0.6) * 4) / 4;
    const taken = Math.min(left, share);

    if (taken > 0) {
      lines.push({
        description: `${project.name}: ${PROJECT_KINDS[project.kind].service}, ${monthLabel(month)}`,
        quantity: taken,
        unitPriceCents: project.rateCents ?? client.defaultRateCents,
      });

      left -= taken;
    }
  }

  if (left > 0) {
    lines.push({
      description: `On-call engineering support, ${monthLabel(month)}`,
      quantity: left,
      unitPriceCents: client.defaultRateCents,
    });
  }

  return lines;
}

function lineCents(line: PlanLine): number {
  return Math.round(line.quantity * line.unitPriceCents);
}

/**
 * The days of the detail window that have time, oldest first: the first
 * SLOT_DAYS working days of each month before the last day's month, and
 * every working day of that month. The plan has no holiday, because a
 * holiday is a day of a year and the migration is applied in any year.
 */
export function timeDays(detailStart: Day, today: Day): Day[] {
  const days: Day[] = [];

  for (let month = detailStart; month <= today; month = addMonths(month, 1)) {
    const workdays = workdaysBetween(month, monthEnd(month));

    days.push(...(month === monthStart(today) ? workdays : workdays.slice(0, SLOT_DAYS)));
  }

  return days.filter((day) => day <= today);
}

const INTERNAL_TASKS = [
  "Office and admin",
  "Business development and proposals",
  "Training and licensure",
  "Standards and internal review",
];

const ENTRY_NOTES = [
  "Calculations",
  "Drawing markups",
  "Call with the architect",
  "Coordination with the contractor",
  "Checked the model against the drawings",
  "Wrote up field observations",
  "Reviewed submittal",
  "Responded to comments",
  "Detailing",
  "Site visit",
];

/* One piece of work a person has open in the detail window. */
interface Slot {
  task: PlanTask;
  startsOn: Day;
  endsOn: Day;
  rateCents: number;
}

interface DetailWork {
  tasks: PlanTask[];
  timeEntries: PlanTimeEntry[];
}

/* A client for a person's next task, picked by the clients' weights. */
function pickClient(clients: PlanClient[], random: Random): PlanClient {
  const total = clients.reduce((sum, client) => sum + client.weight, 0);
  let roll = random.next() * total;

  for (const client of clients) {
    roll -= client.weight;

    if (roll <= 0) {
      return client;
    }
  }

  return clients[clients.length - 1];
}

/*
 * The tasks and time of the detail window. Each person who bills keeps
 * three pieces of work open at a time. A piece lasts two to five weeks, and
 * the next one starts when it ends. Each working day a person logs about
 * eight hours: the billable share on one to three of their open tasks, and
 * the rest on the firm's own tasks.
 */
function detailWork(
  staff: PlanStaff[],
  clients: PlanClient[],
  projects: PlanProject[],
  detailStart: Day,
  today: Day,
): DetailWork {
  const tasks: PlanTask[] = [];
  const timeEntries: PlanTimeEntry[] = [];
  const titleCount = new Map<string, number>();
  const firstDay = onOrAfterWeekend(detailStart);
  const windowDays = timeDays(detailStart, today);

  INTERNAL_TASKS.forEach((title, index) => {
    tasks.push({
      key: `internal-${index + 1}`,
      clientKey: INTERNAL_CLIENT_KEY,
      projectKey: null,
      title,
      status: "doing",
      staffKey: null,
      createdOn: firstDay,
      dueOn: null,
      completedOn: null,
      billable: false,
      endsOn: null,
      waiting: null,
    });
  });

  /* A new task for a person, starting on a day. */
  function nextSlot(person: PlanStaff, startsOn: Day, random: Random): Slot {
    const lasts = random.int(9, 24);
    const endsOn = addWorkdays(startsOn, lasts);
    const open = clients.filter((client) => client.key !== INTERNAL_CLIENT_KEY && activeIn(client, startsOn, startsOn));
    const client = pickClient(open, random);
    const running = projects.filter((project) => project.clientKey === client.key && projectActive(project, startsOn, startsOn));
    const project = running.length > 0 && random.chance(0.78) ? random.pick(running) : null;
    const pool = project ? PROJECT_KINDS[project.kind].tasks : PROJECT_KINDS.onCall.tasks;
    const base = random.pick(pool);
    const seen = (titleCount.get(`${client.key}:${base}`) ?? 0) + 1;

    titleCount.set(`${client.key}:${base}`, seen);

    const done = endsOn < today;

    const task: PlanTask = {
      key: `task-${tasks.length + 1}`,
      clientKey: client.key,
      projectKey: project?.key ?? null,
      title: seen > 1 ? `${base}, part ${seen}` : base,
      status: done ? "done" : "doing",
      staffKey: person.key,
      createdOn: backWorkdays(startsOn, random.int(0, 4)),
      dueOn: backWorkdays(endsOn, random.int(-4, 3)),
      completedOn: done ? endsOn : null,
      billable: true,
      endsOn,
      waiting: null,
    };

    tasks.push(task);

    return { task, startsOn, endsOn, rateCents: project?.rateCents ?? client.defaultRateCents };
  }

  for (const person of staff) {
    const random = createRandom(seedOf(`work:${person.key}`));
    const days = windowDays.filter((day) => day >= person.hiredOn);
    const slots: Slot[] = [];

    if (person.utilization > 0.1) {
      for (let index = 0; index < 3; index += 1) {
        const begins = person.hiredOn > detailStart ? person.hiredOn : addDays(detailStart, -random.int(0, 12));
        const first = nextSlot(person, begins, random);

        first.task.createdOn = person.hiredOn > detailStart ? person.hiredOn : firstDay;
        slots.push(first);
      }
    }

    for (const day of days) {
      // One day in forty a person is out.
      if (random.chance(0.025)) {
        continue;
      }

      slots.forEach((slot, index) => {
        if (slot.endsOn < day) {
          slots[index] = nextSlot(person, day, random);
        }
      });

      // The month before the last one is a push to get permit sets out, with longer days.
      const push = monthStart(day) === addMonths(monthStart(today), -1) ? 1.05 : 1;

      // An invoiced month's work is on 20 days of a month that has 21 or 22
      // on average, so those days are that much longer.
      const longer = monthStart(day) < monthStart(today) ? 1.07 : 1;
      const total = quarter(random.int(450, 525) * push * longer);
      const share = utilizationIn(person, monthStart(day)) * (0.82 + random.next() * 0.36);
      const billable = Math.min(total, quarter(total * share));
      const worked = slots.filter((slot) => slot.startsOn <= day);
      const chosen = worked.filter(() => random.chance(0.7));
      const onTasks = chosen.length > 0 ? chosen : worked.slice(0, 1);
      let left = onTasks.length > 0 ? billable : 0;

      onTasks.forEach((slot, index) => {
        const last = index === onTasks.length - 1;
        const minutes = last ? left : Math.min(left, Math.max(30, quarter((billable / onTasks.length) * (0.6 + random.next() * 0.8))));

        if (minutes > 0) {
          timeEntries.push({
            taskKey: slot.task.key,
            staffKey: person.key,
            workedOn: day,
            minutes,
            note: random.chance(0.6) ? random.pick(ENTRY_NOTES) : null,
            billable: true,
            rateCents: slot.rateCents,
          });

          left -= minutes;
        }
      });

      const internal = total - (onTasks.length > 0 ? billable : 0);

      if (internal > 0) {
        timeEntries.push({
          taskKey: `internal-${random.int(1, INTERNAL_TASKS.length)}`,
          staffKey: person.key,
          workedOn: day,
          minutes: internal,
          note: null,
          billable: false,
          rateCents: 0,
        });
      }
    }

    // Work that has not started: one or two tasks waiting for each person who bills.
    if (person.utilization > 0.1) {
      const count = random.int(1, 2);

      for (let index = 0; index < count; index += 1) {
        const slot = nextSlot(person, addDays(today, random.int(1, 6)), random);

        const waiting: PlanWaiting = {
          createdDaysAgo: random.int(1, 9),
          dueWeeks: random.int(0, 2),
          dueWeekday: random.int(1, 5),
        };

        slot.task.status = "todo";
        slot.task.completedOn = null;
        slot.task.endsOn = null;
        slot.task.waiting = waiting;
        slot.task.createdOn = onOrBeforeWeekend(addDays(today, -waiting.createdDaysAgo));
        slot.task.dueOn = addDays(weekStartOf(today), 7 * waiting.dueWeeks + waiting.dueWeekday - 1);
      }
    }
  }

  return { tasks, timeEntries };
}

function entryCents(entry: PlanTimeEntry): number {
  return Math.round((entry.minutes * entry.rateCents) / 60);
}

/* The keys of the clients whose time for some months was never invoiced, and the first month left unbilled. */
function unbilledFrom(detailStart: Day): Map<string, Day> {
  const skipped = CLIENTS.filter((client) => client.skipBillingMonths !== undefined);

  return new Map(skipped.map((client) => [client.key, addMonths(detailStart, DETAIL_MONTHS - (client.skipBillingMonths ?? 0))]));
}

/*
 * Every invoice, oldest first: a month of totals for each client and month
 * before the detail window, then an invoice made from time for each client
 * and each full month of the window. A few clients' last months are left
 * unbilled, so the Unbilled page has work older than thirty days.
 */
function buildInvoices(
  staff: PlanStaff[],
  clients: PlanClient[],
  projects: PlanProject[],
  tasks: PlanTask[],
  timeEntries: PlanTimeEntry[],
  startDay: Day,
  detailStart: Day,
  today: Day,
): PlanInvoice[] {
  const drafts: Omit<PlanInvoice, "number">[] = [];
  const random = createRandom(seedOf(INVOICE_SEED));
  const byKey = new Map(clients.map((client) => [client.key, client]));

  for (let month = startDay; month < detailStart; month = addMonths(month, 1)) {
    const hours = monthlyHours(staff, clients, month, random);

    for (const [clientKey, clientHours] of hours) {
      const client = byKey.get(clientKey) as PlanClient;
      const lines = totalLines(client, projects, month, clientHours, random);
      const totalCents = lines.reduce((sum, line) => sum + lineCents(line), 0);
      const issuedOn = issueDay(client, month);
      const dueOn = addDays(issuedOn, client.paymentTermsDays);

      drafts.push({
        clientKey,
        issuedOn,
        dueOn,
        lines,
        throughOn: null,
        totalCents,
        payments: paymentsFor(client, issuedOn, dueOn, totalCents, today, random),
      });
    }
  }

  const clientOfTask = new Map(tasks.map((task) => [task.key, task.clientKey]));
  const skipFrom = unbilledFrom(detailStart);

  for (let month = detailStart; monthEnd(month) < today; month = addMonths(month, 1)) {
    const through = monthEnd(month);

    for (const client of clients) {
      const skipped = skipFrom.get(client.key);

      if (skipped !== undefined && month >= skipped) {
        continue;
      }

      const totalCents = timeEntries
        .filter((entry) => {
          return entry.billable
            && clientOfTask.get(entry.taskKey) === client.key
            && entry.workedOn >= month
            && entry.workedOn <= through;
        })
        .reduce((sum, entry) => sum + entryCents(entry), 0);

      const issuedOn = issueDay(client, month);

      if (totalCents === 0 || issuedOn > today) {
        continue;
      }

      const dueOn = addDays(issuedOn, client.paymentTermsDays);

      drafts.push({
        clientKey: client.key,
        issuedOn,
        dueOn,
        lines: null,
        throughOn: through,
        totalCents,
        payments: paymentsFor(client, issuedOn, dueOn, totalCents, today, random),
      });
    }
  }

  // The larger clients who often pay late have not paid the invoice of two
  // months ago at all. It is past due through the whole reference month,
  // so whatever day the migration is applied, a few invoices are overdue.
  const unpaidMonth = addMonths(monthStart(today), -2);

  for (const draft of drafts) {
    const client = byKey.get(draft.clientKey) as PlanClient;

    if (client.lateness === 2 && client.weight >= 5 && monthStart(draft.issuedOn) === unpaidMonth) {
      draft.payments = [];
    }
  }

  return drafts
    .map((draft, index) => ({ draft, index }))
    .sort((a, b) => a.draft.issuedOn.localeCompare(b.draft.issuedOn) || a.index - b.index)
    .map((each, index) => ({ ...each.draft, number: index + 1 }));
}

/** An invoice's number as it is printed: "INV-0412". */
export function invoiceLabel(number: number): string {
  return `INV-${pad(number, 4)}`;
}

/* A client's name as a bank prints it: capitals, no punctuation, at most 22 letters. */
function bankName(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 22).trim();
}

/* Gives each project that started in or near the detail window a budget its billed time is partway through. */
function setBudgets(projects: PlanProject[], tasks: PlanTask[], timeEntries: PlanTimeEntry[], detailStart: Day): void {
  const projectOfTask = new Map(tasks.map((task) => [task.key, task.projectKey]));
  const used = new Map<string, number>();

  for (const entry of timeEntries) {
    const projectKey = projectOfTask.get(entry.taskKey);

    if (projectKey && entry.billable) {
      used.set(projectKey, (used.get(projectKey) ?? 0) + entryCents(entry));
    }
  }

  for (const project of projects) {
    const random = createRandom(seedOf(`budget:${project.key}`));
    const usedCents = used.get(project.key) ?? 0;

    if (usedCents > 0 && project.startsOn >= addMonths(detailStart, -2) && random.chance(0.85)) {
      project.budgetCents = Math.ceil((usedCents * (1.08 + random.next() * 1.1)) / 500000) * 500000;
    }
  }
}

/*
 * The rows of the three bank accounts. Checking receives each client
 * payment a working day after it is recorded, and pays the rent, payroll
 * twice a month, insurance, the subconsultants and the card. The card
 * carries software, travel, meals and supplies. Each quarter, cash above
 * what two months of costs need is paid out to the members and moved to
 * savings.
 */
function buildBank(
  staff: PlanStaff[],
  clients: PlanClient[],
  invoices: PlanInvoice[],
  startDay: Day,
  today: Day,
  opening: DemoPlan["opening"],
): Record<PlanAccountName, PlanBankAccount> {
  const checking: PlanBankRow[] = [];
  const savings: PlanBankRow[] = [];
  const card: PlanBankRow[] = [];
  const random = createRandom(seedOf(`bank:${today}`));
  const byKey = new Map(clients.map((client) => [client.key, client]));

  function add(rows: PlanBankRow[], prefix: string, postedOn: Day, description: string, amountCents: number): void {
    if (postedOn <= today && postedOn >= startDay && amountCents !== 0) {
      rows.push({ key: `${prefix}-${rows.length + 1}`, postedOn, description, amountCents });
    }
  }

  for (const invoice of invoices) {
    const client = byKey.get(invoice.clientKey) as PlanClient;

    invoice.payments.forEach((payment) => {
      const kind = payment.method === "check" ? "REMOTE DEPOSIT CHECK" : "ACH CREDIT";

      add(
        checking,
        "chk",
        addWorkdays(payment.paidOn, 1),
        `${kind} ${bankName(client.name)} ${invoiceLabel(invoice.number)}`,
        payment.amountCents,
      );
    });
  }

  const invoicedIn = new Map<string, number>();

  for (const invoice of invoices) {
    const month = monthStart(invoice.issuedOn);

    invoicedIn.set(month, (invoicedIn.get(month) ?? 0) + invoice.totalCents);
  }

  for (let month = startDay; month <= today; month = addMonths(month, 1)) {
    const end = monthEnd(month);
    const people = staffOn(staff, end);
    const engineers = people.filter((person) => person.utilization > 0.1).length;
    const grossCents = people.reduce((sum, person) => sum + Math.round(person.salaryCents / 24 / 100) * 100, 0);

    // Payroll is about two thirds of what the firm spends in a month.
    const monthlyCostCents = Math.round(grossCents * 2 * 1.08 * 1.5);

    add(checking, "chk", onOrAfterWeekend(month), VENDORS.rent, -(420000 + 82000 * people.length));
    add(checking, "chk", onOrAfterWeekend(addDays(month, 2)), VENDORS.health, -78000 * people.length);
    add(checking, "chk", onOrAfterWeekend(addDays(month, 9)), VENDORS.insurance, -(240000 + 26000 * people.length));
    add(checking, "chk", onOrBeforeWeekend(end), VENDORS.bankFee, -3500);

    for (const payDay of [onOrBeforeWeekend(addDays(month, 14)), onOrBeforeWeekend(end)]) {
      add(checking, "chk", payDay, `GUSTO NET ${compactDay(payDay)}`, -Math.round(grossCents * 0.71));
      add(checking, "chk", payDay, `GUSTO TAX ${compactDay(payDay)}`, -Math.round(grossCents * 0.37));
    }

    // Subconsultants and lab fees follow the work: a share of what was invoiced this month.
    const invoiced = invoicedIn.get(month) ?? 0;

    add(checking, "chk", onOrAfterWeekend(addDays(month, 17)), VENDORS.geotech, -Math.round((invoiced * (0.03 + random.next() * 0.03)) / 100) * 100);
    add(checking, "chk", onOrAfterWeekend(addDays(month, 21)), VENDORS.lab, -Math.round((invoiced * (0.01 + random.next() * 0.015)) / 100) * 100);

    add(card, "card", onOrAfterWeekend(addDays(month, 11)), VENDORS.analysis, -31000 * engineers);
    add(card, "card", onOrAfterWeekend(addDays(month, 11)), VENDORS.cad, -19500 * people.length);
    add(card, "card", onOrAfterWeekend(addDays(month, 5)), VENDORS.supplies, -random.int(9000, 42000));

    for (let trip = 0; trip < Math.ceil(engineers / 3); trip += 1) {
      add(card, "card", onOrBeforeWeekend(addDays(month, random.int(3, 26))), random.pick(VENDORS.travel), -random.int(1800, 38000));
      add(card, "card", onOrBeforeWeekend(addDays(month, random.int(3, 26))), random.pick(VENDORS.meals), -random.int(1400, 9600));
    }

    // The reference month is a December, so every third month counted back
    // from the month the migration is applied in is the end of a quarter,
    // and every sixth is a month the licenses are renewed.
    const monthNumber = Number(month.slice(5, 7));

    if (monthNumber % 3 === 1) {
      add(checking, "chk", onOrAfterWeekend(addDays(month, 19)), VENDORS.accountant, -(185000 + 9000 * people.length));
      add(card, "card", onOrAfterWeekend(addDays(month, 13)), VENDORS.marketing, -random.int(60000, 180000));
    }

    if (monthNumber === 6 || monthNumber === 12) {
      add(card, "card", onOrAfterWeekend(addDays(month, 7)), VENDORS.licenses, -19000 * engineers);
    }

    // Last month's card purchases are paid from checking on the fifth.
    const lastMonth = addMonths(month, -1);

    const owed = card
      .filter((row) => row.amountCents < 0 && row.postedOn >= lastMonth && row.postedOn < month)
      .reduce((sum, row) => sum - row.amountCents, 0);

    const payDay = onOrAfterWeekend(addDays(month, 4));

    add(checking, "chk", payDay, "CASCADE CARD AUTOMATIC PAYMENT - THANK YOU", -owed);
    add(card, "card", payDay, "AUTOMATIC PAYMENT - THANK YOU", owed);

    // At the end of each quarter after the first half year, cash above what
    // the next months of costs need leaves checking.
    if (monthNumber % 3 === 0 && end <= today && month >= addMonths(startDay, 6)) {
      const balance = opening.checkingCents
        + checking.filter((row) => row.postedOn <= end).reduce((sum, row) => sum + row.amountCents, 0);

      const spare = Math.floor((balance - monthlyCostCents * 2) / 100000) * 100000;

      if (spare > 0) {
        const saved = Math.round((spare * 0.25) / 100000) * 100000;
        const day = onOrBeforeWeekend(end);

        add(checking, "chk", day, "MEMBER DISTRIBUTION N LINDQVIST", -(spare - saved));
        add(checking, "chk", day, "ONLINE TRANSFER TO SAVINGS 6038", -saved);
        add(savings, "sav", day, "ONLINE TRANSFER FROM CHECKING 2291", saved);
      }
    }

    const held = opening.savingsCents + savings.reduce((sum, row) => sum + row.amountCents, 0);

    add(savings, "sav", onOrBeforeWeekend(end), "INTEREST PAYMENT", Math.round((held * 0.031) / 12));
  }

  // A few rows no rule matches, which wait on the Review page for an account.
  // Their days are counted back from the day the migration is applied.
  REVIEW_ROWS.forEach((row, index) => {
    const rows = row.account === "card" ? card : checking;

    rows.push({
      key: `review-${index + 1}`,
      postedOn: onOrBeforeWeekend(addDays(today, -row.daysAgo)),
      description: row.description,
      amountCents: row.amountCents,
      reviewDaysAgo: row.daysAgo,
    });
  });

  const sorted = (rows: PlanBankRow[]) => rows.sort((a, b) => a.postedOn.localeCompare(b.postedOn));

  return {
    checking: { ledgerAccountCode: "1010", openingBalanceCents: opening.checkingCents, rows: sorted(checking) },
    savings: { ledgerAccountCode: "1020", openingBalanceCents: opening.savingsCents, rows: sorted(savings) },
    card: { ledgerAccountCode: "2010", openingBalanceCents: 0, rows: sorted(card) },
  };
}

/** A bank account's balance at the end of a day, in the bank's sign. */
export function balanceOn(account: PlanBankAccount, day: Day): number {
  return account.rows
    .filter((row) => row.postedOn <= day)
    .reduce((sum, row) => sum + row.amountCents, account.openingBalanceCents);
}

/* The checking statements of the last three full months. The two oldest are reconciled. */
function checkingStatements(checking: PlanBankAccount, today: Day): PlanStatement[] {
  return [3, 2, 1].map((back) => {
    const periodStart = addMonths(monthStart(today), -back);

    return {
      account: "checking" as const,
      periodStart,
      periodEnd: monthEnd(periodStart),
      endingBalanceCents: balanceOn(checking, monthEnd(periodStart)),
      reconciled: back > 1,
    };
  });
}

/**
 * The whole history on the reference calendar. The first day is the first
 * of the month thirty months before the reference month, and the detail
 * window starts three months before it. A client whose work would start in
 * the reference month is left out, so no client starts after the day the
 * migration is applied.
 */
export function buildDemoPlan(): DemoPlan {
  const today = REFERENCE_DAY;
  const startDay = addMonths(monthStart(today), -HISTORY_MONTHS);
  const detailStart = addMonths(monthStart(today), -DETAIL_MONTHS);
  const opening = { checkingCents: 26000000, savingsCents: 4000000, capitalCents: 30000000 };
  const staff = buildStaff(startDay);
  const clients = buildClients(startDay).filter((client) => client.startsOn < monthStart(today));

  if (today !== monthEnd(today) || workdaysBetween(monthStart(today), today).length !== 23) {
    throw new Error(`REFERENCE_DAY is the last day of a month with 23 working days, and ${today} is not.`);
  }
  const projects = buildProjects(clients, startDay, today);
  const work = detailWork(staff, clients, projects, detailStart, today);
  const invoices = buildInvoices(staff, clients, projects, work.tasks, work.timeEntries, startDay, detailStart, today);

  setBudgets(projects, work.tasks, work.timeEntries, detailStart);

  const accounts = buildBank(staff, clients, invoices, startDay, today, opening);

  return {
    today,
    startDay,
    detailStart,
    staff,
    clients,
    prospects: buildProspects(today),
    projects,
    tasks: work.tasks,
    timeEntries: work.timeEntries,
    invoices,
    accounts,
    statements: checkingStatements(accounts.checking, today),
    rules: VENDORS.rules,
    requests: buildRequests(clients),
    opening,
  };
}

/** One month of the plan's invoices, in cents. */
export interface PlanMonth {
  /** "2026-11". */
  month: string;
  invoicedCents: number;
  invoices: number;
}

/** What was invoiced in each month of the plan, oldest first, by issue day. */
export function invoicedByMonth(plan: DemoPlan): PlanMonth[] {
  const months = new Map<string, PlanMonth>();

  for (const invoice of plan.invoices) {
    const month = invoice.issuedOn.slice(0, 7);
    const found = months.get(month) ?? { month, invoicedCents: 0, invoices: 0 };

    found.invoicedCents += invoice.totalCents;
    found.invoices += 1;
    months.set(month, found);
  }

  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** The share of logged time that is billable, from a day through the reference day. */
export function utilization(plan: DemoPlan, from: Day): number {
  const entries = plan.timeEntries.filter((entry) => entry.workedOn >= from);
  const billable = entries.filter((entry) => entry.billable).reduce((sum, entry) => sum + entry.minutes, 0);
  const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);

  return total === 0 ? 0 : billable / total;
}
