/*
 * Generates the migrations that put the demo in a fresh database:
 *
 *   app/migrations/<time>-books-reference-rows.migration.sql
 *     The chart of accounts, the starter rules and the three bank accounts.
 *     It has no env option, so every environment gets these rows.
 *
 *   app/migrations/<time>-demo-company.migration.sql
 *     The firm's people with the four demo users' passwords, two and a
 *     half years of a fictional structural engineering firm, and the
 *     support requests its clients filed. It is tagged env=development,
 *     so a deploy machine skips it.
 *
 * The demo migration holds no date. Every day and time in it is SQL that is
 * worked out when the migration is applied, from three anchors: today, the
 * Monday of this week and the first of this month. A database made from it
 * on any day has a firm whose history ends that day: time logged through
 * today, last month's invoices out, a few invoices overdue. Nothing is
 * regenerated to keep the demo current. app/demo/anchors.ts says how a day
 * of the plan becomes a day of the apply month, and how to see the demo as
 * of another day by setting demo.today.
 *
 * The demo company is written through the packages' own functions
 * (app/demo/data.ts), so every hook posts to the ledger as live data does:
 * an invoice through onIssued, a payment through onPaid, a bank row through
 * the import rules. It is written on the plan's reference calendar, inside
 * one database transaction. This program reads the rows back in that
 * transaction, writes them as insert statements with their days as SQL, and
 * rolls the transaction back, so the database is left as it was.
 *
 * The same run always writes the same file, apart from the four password
 * hashes, which are salted anew each run: the plan reads no clock, and the
 * ids are numbered in the order the rows were written.
 *
 * Run it after a change to the plan, the roster or a package's tables. The
 * development database must hold no demo rows, which is so in two cases,
 * and in both the program writes over the demo migration that is there,
 * keeping its name:
 *
 *   - A package changed its tables and the demo migration no longer applies.
 *     The build reports the migration's error and the database has no demo
 *     rows. Run: elements run app/demo/generate.ts
 *   - The demo migration applies. Save it with its build tag line and no
 *     statement, let the build rebuild the database without the demo rows,
 *     and run the same command.
 *
 * The build then applies the new migration. Every row added to the
 * development database by hand since the demo migration first applied is
 * lost, and everyone is signed out.
 *
 * To write the file somewhere else and leave the migration as it is, name
 * the file: DEMO_OUT=/tmp/demo.sql elements run app/demo/generate.ts
 *
 * The migrations of the installed packages apply first, and the app's own
 * apply after them in file name order, so the demo migration can insert
 * into every table a package creates. A new file is named with the time
 * this program runs, or with a time just after the newest package
 * migration when that one is later. After a package changes its tables,
 * regenerate the demo migration.
 *
 * The demo migration inserts the four role names with their ids, so it
 * must sort before app/migrations/<time>-role-names.migration.sql, which
 * adds the names a database does not have yet. This program keeps the demo
 * migration's file name when it writes over it, which keeps that order.
 * After both generated files are deleted and written with new times, give
 * the role names migration a later time as well.
 *
 * The reference migration is written only when the database has no chart of
 * accounts, which is when its file is deleted. To change the chart, delete
 * both files and run this program, which then resets the development
 * database. A deploy machine that has applied the reference migration
 * refuses a changed copy, so once it is deployed leave it as it is and add
 * accounts in a new migration.
 */
import "../../setup";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { db, sql } from "@elements/app";
import * as auth from "@elements/auth";
import * as ledger from "@elements/accounting-ledger";
import * as communityIssues from "@elements/community-issues";
import type { IssuesOptions } from "@elements/community-issues";
import config from "#config";
import { ensureBooks } from "#app/shared/books/seed";
import { authorizeCommunityIssues } from "#app/shared/guard";
import { supportAssignees, supportPerson } from "#app/shared/support/requests";
import { ANCHOR_DROP, ANCHOR_SQL, calendarDay, monthName, planDay, stamp, timeDay } from "./anchors";
import { writeDemoCompany } from "./data";
import type { DemoIds } from "./data";
import { REFERENCE_DAY, buildDemoPlan, isWeekend } from "./plan";
import type { Day, DemoPlan, PlanBankRow, PlanTask } from "./plan";
import { DEMO_USERS, ensureDemoUsers } from "./users";

const MIGRATIONS = "app/migrations";
const REFERENCE_NAME = "books-reference-rows.migration.sql";
const DEMO_NAME = "demo-company.migration.sql";

/* The tables of the reference migration. The demo migration leaves them out. */
const REFERENCE_TABLES = ["accounting_ledger.accounts", "accounting_ledger.rules", "bank_feeds.accounts"];

/* The schemas the demo fills. */
const DEMO_SCHEMAS = [
  "auth",
  "auth_password",
  "accounting_ledger",
  "bank_feeds",
  "work_clients",
  "work_tasks",
  "accounting_invoices",
  "community_issues",
];

/*
 * Tables of those schemas the demo migration does not write: what a person
 * did at the sign-in page, the one row of the books, which the ledger's own
 * migration inserts and the demo never closes, and bank rows held back as
 * possible duplicates, of which the demo has none.
 */
const LEFT_OUT = [
  "auth_password.attempts",
  "auth_password.resets",
  "accounting_ledger.books",
  "accounting_ledger.accounts",
  "bank_feeds.accounts",
  "bank_feeds.possible_duplicates",
];

/* The sequences the demo's rows take numbers from. Each starts again at 1 before the plan is written. */
const SEQUENCES = [
  "accounting_invoices.invoice_numbers",
  "accounting_ledger.transaction_numbers",
  "community_issues.issues_number_seq",
];

/*
 * The last statements of the demo migration. After two and a half years of
 * rows arrive at once, Postgres still plans queries for empty tables until
 * the tables are analyzed, and the ledger's daily check of the books is
 * slow until then.
 */
const ANALYZE = [
  "analyze accounting_ledger.transactions;",
  "analyze accounting_ledger.entries;",
  "analyze accounting_ledger.imports;",
  "analyze accounting_invoices.invoices;",
  "analyze accounting_invoices.lines;",
  "analyze accounting_invoices.payments;",
  "analyze work_tasks.tasks;",
  "analyze work_tasks.time_entries;",
  "analyze bank_feeds.transactions;",
];

/* How many rows one insert statement carries. */
const ROWS_PER_INSERT = 200;

const NOON = "12:00";

/* The time at the start of a migration's file name as 14 digits, or "" for a name with none. */
function stampOf(fileName: string): string {
  const digits = (/^[0-9-]+/.exec(fileName)?.[0] ?? "").replaceAll("-", "");

  return digits.length === 14 ? digits : "";
}

/* The migration files in a folder, or none when the folder does not exist. */
function migrationsIn(folder: string): string[] {
  if (!existsSync(folder)) {
    return [];
  }

  return readdirSync(folder).filter((name) => name.endsWith(".migration.sql"));
}

/* The newest time on a migration of an installed package. */
function newestPackageStamp(): string {
  const packages = "node_modules/@elements";
  let newest = "";

  for (const name of readdirSync(packages)) {
    const files = [
      ...migrationsIn(`${packages}/${name}/src/migrations`),
      ...migrationsIn(`${packages}/${name}/migrations`),
    ];

    for (const file of files) {
      if (stampOf(file) > newest) {
        newest = stampOf(file);
      }
    }
  }

  return newest;
}

/* A time as the 14 digits of a migration's file name, on this machine's clock. */
function stampAt(time: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  const day = `${time.getFullYear()}${two(time.getMonth() + 1)}${two(time.getDate())}`;

  return `${day}${two(time.getHours())}${two(time.getMinutes())}${two(time.getSeconds())}`;
}

/* The time of a 14 digit stamp. */
function timeOfStamp(stamp14: string): Date {
  const part = (from: number, to: number): number => Number(stamp14.slice(from, to));

  return new Date(part(0, 4), part(4, 6) - 1, part(6, 8), part(8, 10), part(10, 12), part(12, 14));
}

/*
 * The times for two new migration files, one second apart: now, or one
 * minute after the newest package migration when that is not in the past.
 */
function newStamps(): string[] {
  const afterPackages = new Date(timeOfStamp(newestPackageStamp() || "20000101000000").getTime() + 60000);
  const first = new Date(Math.max(Date.now(), afterPackages.getTime()));

  return [stampAt(first), stampAt(new Date(first.getTime() + 1000))];
}

/* The app's migration file whose name ends with a suffix, or "" when there is none. */
function appMigration(suffix: string): string {
  const name = migrationsIn(MIGRATIONS).find((each) => each.endsWith(suffix));

  return name ? `${MIGRATIONS}/${name}` : "";
}

/* Runs `elements` in the project and returns what it printed. */
function elements(args: string[]): string {
  return execFileSync("elements", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/*
 * The rows of the reference tables as insert statements, from pg_dump. Only
 * the insert statements are kept. pg_dump's comments and its session
 * settings are dropped, because a setting such as an empty search path
 * would stay in force for the migrations that run after this one.
 */
function referenceRows(): string[] {
  const tables = REFERENCE_TABLES.flatMap((table) => ["-t", table]);
  const dumped = elements(["db", "dump", "--", "--data-only", "--column-inserts", ...tables]);

  return dumped.split("\n").filter((line) => {
    const isSetting = line.startsWith("SET ") || line.startsWith("SELECT pg_catalog.set_config");
    const isComment = line.startsWith("--") || line.startsWith("\\");

    return line.trim() !== "" && !isSetting && !isComment;
  });
}

/* One stored row, by the names Postgres stores its columns under. */
type Row = Record<string, unknown>;

interface Column {
  name: string;

  /** The column's type as SQL writes it, such as "uuid" or "bigint". */
  type: string;
}

/* The columns of a table that take a value, in the table's order. A generated column takes none. */
function columnsOf(table: string): Column[] {
  const [schema, name] = table.split(".");

  return db.query<Column>`
    select
      a.attname as name,
      format_type(a.atttypid, a.atttypmod) as type
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where
      n.nspname = ${schema}
      and c.relname = ${name}
      and a.attnum > 0
      and not a.attisdropped
      and a.attgenerated = ''
    order by a.attnum
  `.all();
}

/* Every table of the schemas the demo fills, as "schema.table". */
function demoTables(): string[] {
  return db.query<{ name: string }>`
    select n.nspname || '.' || c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where
      n.nspname = any(${DEMO_SCHEMAS}::text[])
      and c.relkind = 'r'
    order by 1
  `.all().map((table) => table.name);
}

/*
 * The rows of a table, in the order they were written. Every id is a
 * version 7 uuid, which sorts by the time it was made. A table with no id
 * is ordered by the columns named.
 */
function rowsOf(table: string, orderBy: string[] = ["id"]): Row[] {
  const stored = db.query<{ stored: Row }>(sql`
    select to_jsonb(t) as stored
    from ${sql.ident(table)} t
  `).all();

  const key = (row: Row): string => orderBy.map((column) => String(row[column])).join(" ");

  return stored.map((each) => each.stored).sort((a, b) => key(a).localeCompare(key(b)));
}

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

/* A stored value as SQL. */
function literal(value: unknown): string {
  if (value === null || value === undefined) {
    return "NULL";
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (typeof value === "object") {
    return quote(JSON.stringify(value));
  }

  return quote(String(value));
}

/* The day of a stored time, which Postgres prints as "2026-11-06T08:00:00+00:00". */
function dayOf(time: unknown): Day {
  const text = String(time);

  if (text.length > 10 && !text.endsWith("+00:00")) {
    throw new Error(`The demo expects the database to print times in UTC, and read ${text}.`);
  }

  return text.slice(0, 10);
}

/* The time of day of a stored time, as "08:00:00". */
function clockOf(time: unknown): string {
  return String(time).slice(11, 19);
}

/* A day as a bank writes it inside a description: "250615" for 2025-06-15. */
function compactDay(day: Day): string {
  return `${day.slice(2, 4)}${day.slice(5, 7)}${day.slice(8, 10)}`;
}

/*
 * A description that ends with its row's day the way a bank writes it,
 * such as "GUSTO NET 261215", as SQL that ends with the day the row gets.
 * Any other text is written as it is.
 */
function textWithDay(text: unknown, day: Day, daySql: string): string {
  const written = String(text);

  if (!written.endsWith(` ${compactDay(day)}`)) {
    return literal(text);
  }

  return `${quote(written.slice(0, -6))} || to_char(${daySql}, 'YYMMDD')`;
}

const MONTH_AT_END = /^(.*, )((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})$/;

/* A line's description that ends with the month it bills, such as ", June 2024", as SQL that names the month the line gets. */
function textWithMonth(text: unknown): string {
  const found = MONTH_AT_END.exec(String(text));

  if (!found) {
    return literal(text);
  }

  const month = new Date(`1 ${found[2]} UTC`).toISOString().slice(0, 10);

  return `${quote(found[1])} || ${monthName(month)}`;
}

/* How many days before the reference day a stored time is, with its time of day, as SQL. */
function agoOf(time: unknown, addMinutes: number = 0): string {
  const at = new Date(Date.parse(String(time)) + addMinutes * 60000).toISOString();
  const days = Math.round((Date.parse(`${REFERENCE_DAY}T00:00:00Z`) - Date.parse(`${at.slice(0, 10)}T00:00:00Z`)) / 86400000);

  if (days < 0) {
    throw new Error(`The time ${String(time)} is after the reference day.`);
  }

  return `demo_seed.ago(${days}, '${at.slice(11, 19)}')`;
}

/* One table's rows as insert statements. */
interface Insert {
  table: string;
  rows: Row[];

  /**
   * The SQL of the row's day: the day it was made, posted, paid or worked.
   * It is written once in the row, as _day, and the row's createdAt and
   * updatedAt are a time on it.
   */
  day?: (row: Row) => string;

  /** The time of day of createdAt and updatedAt for a table with a day. Noon when it is left out. */
  clock?: string;

  /** The SQL of each value the migration computes in the row itself, by column. Every other value is written as stored. */
  computed?: (row: Row) => Record<string, string>;

  /** More SQL values a row carries for the select or the keep condition, by a name that starts with "_". */
  hidden?: (row: Row) => Record<string, string>;

  /** A column whose inserted value is an expression over the row, which is named v. */
  select?: Record<string, string>;

  /** The condition a row, named v, meets to be inserted. Without one every row is. */
  keep?: string;

  /** True for a table whose identity column takes the number given. */
  overriding?: boolean;
}

/* Names that SQL reads as something else unless they are quoted. */
const QUOTED = new Set(["position"]);

function columnName(name: string): string {
  return QUOTED.has(name) ? `"${name}"` : name;
}

/*
 * The insert statements for a table. Each is an insert from a list of
 * values, so the days can be computed and compared: a row whose day has not
 * come yet is not inserted. Every date and time must be computed, and a
 * column of those types that is not is an error here.
 */
function insertStatements(insert: Insert): string[] {
  const columns = columnsOf(insert.table);
  const statements: string[] = [];

  if (columns.length === 0) {
    throw new Error(`The table ${insert.table} does not exist.`);
  }

  const made = stamp("v._day", insert.clock ?? NOON);
  const select: Record<string, string> = { ...(insert.day ? madeAt(made) : {}), ...insert.select };

  // A column the select computes from other values is not written in the rows.
  const written = columns.filter((column) => {
    return select[column.name] === undefined || select[column.name].includes(`v.${column.name}`);
  });

  const hiddenOf = (row: Row): Record<string, string> => {
    return { ...(insert.day ? { _day: insert.day(row) } : {}), ...(insert.hidden ? insert.hidden(row) : {}) };
  };

  const lines = insert.rows.map((row) => {
    const computed = insert.computed ? insert.computed(row) : {};

    const values = written.map((column) => {
      const isTime = column.type === "date" || column.type.startsWith("timestamp");

      if (isTime && computed[column.name] === undefined && row[column.name] !== null) {
        throw new Error(`${insert.table}.${column.name} holds a day or a time the migration does not compute.`);
      }

      return computed[column.name] ?? literal(row[column.name]);
    });

    return `  (${[...values, ...Object.values(hiddenOf(row))].join(", ")})`;
  });

  const hiddenNames = insert.rows.length > 0 ? Object.keys(hiddenOf(insert.rows[0])) : [];
  const names = columns.map((column) => columnName(column.name));
  const writtenNames = written.map((column) => columnName(column.name));

  const selected = columns.map((column) => {
    return `  ${select[column.name] ?? `v.${columnName(column.name)}::${column.type}`}`;
  });

  for (let from = 0; from < lines.length; from += ROWS_PER_INSERT) {
    statements.push(
      [
        `insert into ${insert.table} (${names.join(", ")})${insert.overriding ? " overriding system value" : ""}`,
        "select",
        selected.join(",\n"),
        "from (values",
        lines.slice(from, from + ROWS_PER_INSERT).join(",\n"),
        `) as v (${[...writtenNames, ...hiddenNames].join(", ")})${insert.keep ? "" : ";"}`,
        ...(insert.keep ? [`where ${insert.keep};`] : []),
      ].join("\n"),
    );
  }

  return statements;
}

/* The values of a row for a time it was made and last changed. */
function madeAt(sqlTime: string): Record<string, string> {
  return { created_at: sqlTime, updated_at: sqlTime };
}

/* The condition that keeps the rows whose day has come. */
const DAY_HAS_COME = "v._day <= demo_seed.today()";

/* A map from a row's id to the row. */
function byId(rows: Row[]): Map<string, Row> {
  return new Map(rows.map((row) => [String(row.id), row]));
}

function found<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`The demo's rows name ${what}, which the plan does not have.`);
  }

  return value;
}

/* The people: roles, users with their roles, and the four passwords. Each is dated the day the person came. */
function peopleStatements(plan: DemoPlan): string[] {
  const users = rowsOf("auth.users");
  const userOf = byId(users);

  const cameOn = (userId: unknown): string => {
    const email = String(found(userOf.get(String(userId)), `user ${String(userId)}`).email);
    const person = plan.staff.find((each) => each.email === email);
    const client = plan.clients.find((each) => each.contacts.some((contact) => contact.email === email));

    if (person) {
      return planDay(person.hiredOn);
    }

    return calendarDay(found(client, `the user ${email}`).startsOn);
  };

  return [
    ...insertStatements({
      table: "auth.roles",
      rows: rowsOf("auth.roles"),
      day: () => calendarDay(plan.startDay),
    }),
    ...insertStatements({
      table: "auth.users",
      rows: users,
      day: (row) => cameOn(row.id),
    }),
    ...insertStatements({
      table: "auth.user_roles",
      rows: rowsOf("auth.user_roles", ["user_id", "role_id"]),
      day: (row) => cameOn(row.user_id),
    }),
    ...insertStatements({
      table: "auth_password.passwords",
      rows: rowsOf("auth_password.passwords", ["user_id"]),
      day: (row) => cameOn(row.user_id),
    }),
  ];
}

/* The clients, their contacts and the projects, each on its day of its month. */
function clientStatements(): string[] {
  const onItsDay = (row: Row): string => calendarDay(dayOf(row.created_at));

  return [
    ...insertStatements({ table: "work_clients.clients", rows: rowsOf("work_clients.clients"), day: onItsDay }),
    ...insertStatements({ table: "work_clients.contacts", rows: rowsOf("work_clients.contacts"), day: onItsDay }),
    ...insertStatements({
      table: "work_tasks.projects",
      rows: rowsOf("work_tasks.projects"),
      day: onItsDay,
      computed: (row) => {
        return {
          starts_on: row.starts_on === null ? "NULL" : calendarDay(String(row.starts_on)),
          ends_on: row.ends_on === null ? "NULL" : calendarDay(String(row.ends_on)),
        };
      },
    }),
  ];
}

/*
 * The days and the status of a task. A task nobody has started is dated
 * from the apply day and its week. Any other task is done once the last
 * working day of its work is before the apply day, and is being done until
 * then.
 */
function taskDays(task: PlanTask): { made: string; due: string; ends: string } {
  if (task.waiting !== null) {
    return {
      made: `demo_seed.days_ago(${task.waiting.createdDaysAgo})`,
      due: `demo_seed.week_day(${task.waiting.dueWeeks}, ${task.waiting.dueWeekday})`,
      ends: "NULL",
    };
  }

  return {
    made: planDay(task.createdOn),
    due: task.dueOn === null ? "NULL" : planDay(task.dueOn),
    ends: task.endsOn === null ? "NULL" : planDay(task.endsOn),
  };
}

/* The tasks that were made on or before the apply day. */
function taskStatements(plan: DemoPlan, ids: DemoIds): string[] {
  const taskOf = new Map<string, PlanTask>();

  for (const task of plan.tasks) {
    taskOf.set(found(ids.tasks.get(task.key), `the task ${task.key}`), task);
  }

  const daysOf = (row: Row) => taskDays(found(taskOf.get(String(row.id)), `task ${String(row.id)}`));
  const done = "v._ends::date < demo_seed.today()";

  return insertStatements({
    table: "work_tasks.tasks",
    rows: rowsOf("work_tasks.tasks"),
    day: (row) => daysOf(row).made,
    computed: (row) => ({ due_on: daysOf(row).due }),
    hidden: (row) => ({ _ends: daysOf(row).ends }),
    select: {
      status: [
        "(case",
        `    when ${done} then 'done'`,
        "    when v._ends is not null then 'doing'",
        "    else v.status",
        "  end)",
      ].join("\n"),
      completed_at: `case when ${done} then ${stamp("v._ends::date", "17:00")} end`,
    },
    keep: DAY_HAS_COME,
  });
}

/*
 * The invoices, their lines and the time. The database lets an invoice
 * begin only as a draft and takes lines only on a draft, so each invoice
 * whose issue day has come is inserted as a draft, then its lines. The time
 * comes last: an entry names its invoice line only when the line was
 * inserted, so the time of an invoice that has not gone out yet is
 * unbilled.
 */
function draftStatements(invoices: Row[]): string[] {
  const invoiceOf = byId(invoices);
  const issuedOf = (invoiceId: unknown): string => planDay(String(found(invoiceOf.get(String(invoiceId)), "an invoice").issued_on));

  for (const invoice of invoices) {
    if (invoice.status !== "sent" || invoice.voided_at !== null) {
      throw new Error(`The demo expects every invoice to be sent, and invoice ${String(invoice.number)} is not.`);
    }
  }

  return [
    ...insertStatements({
      table: "accounting_invoices.invoices",
      rows: invoices,
      day: (row) => issuedOf(row.id),
      hidden: (row) => {
        const termDays = Math.round((Date.parse(String(row.due_on)) - Date.parse(String(row.issued_on))) / 86400000);

        return { _term_days: String(termDays) };
      },
      select: {
        status: "'draft'",
        issued_on: "null::date",
        sent_at: "null::timestamptz",
        due_on: "v._day + v._term_days",
      },
      keep: DAY_HAS_COME,
    }),
    ...insertStatements({
      table: "accounting_invoices.lines",
      rows: rowsOf("accounting_invoices.lines"),
      day: (row) => issuedOf(row.invoice_id),
      computed: (row) => ({ description: textWithMonth(row.description) }),
      keep: "exists (select 1 from accounting_invoices.invoices i where i.id = v.invoice_id::uuid)",
    }),
    ...insertStatements({
      table: "work_tasks.time_entries",
      rows: rowsOf("work_tasks.time_entries"),
      day: (row) => timeDay(String(row.worked_on)),
      clock: "17:30",
      select: {
        worked_on: "v._day",
        invoice_line_id: "(select l.id from accounting_invoices.lines l where l.id = v.invoice_line_id::uuid)",
      },
      keep: [
        DAY_HAS_COME,
        "  and exists (select 1 from work_tasks.tasks t where t.id = v.task_id::uuid)",
      ].join("\n"),
    }),
  ];
}

/* A list of values as the rows of an update, 200 at a time. */
function updateStatements(head: string[], rows: string[], tail: string[]): string[] {
  const statements: string[] = [];

  for (let from = 0; from < rows.length; from += ROWS_PER_INSERT) {
    statements.push([...head, rows.slice(from, from + ROWS_PER_INSERT).join(",\n"), ...tail].join("\n"));
  }

  return statements;
}

/*
 * The invoices issued and paid. Each draft that was inserted is sent on its
 * issue day, and then takes the payments whose day has come: the database
 * takes a payment only on a sent invoice.
 */
function issueStatements(invoices: Row[]): string[] {
  const issued = updateStatements(
    [
      "update accounting_invoices.invoices i",
      "set",
      "  status = 'sent',",
      "  issued_on = v.issued_on,",
      `  sent_at = ${stamp("v.issued_on", NOON)}`,
      "from (values",
    ],
    invoices.map((row) => `  (${literal(row.id)}, ${planDay(String(row.issued_on))})`),
    [") as v (id, issued_on)", "where i.id = v.id::uuid;"],
  );

  const payments = insertStatements({
    table: "accounting_invoices.payments",
    rows: rowsOf("accounting_invoices.payments"),
    day: (row) => planDay(String(row.paid_on)),
    select: { paid_on: "v._day" },
    keep: [
      DAY_HAS_COME,
      "  and exists (select 1 from accounting_invoices.invoices i where i.id = v.invoice_id::uuid)",
    ].join("\n"),
  });

  return [...issued, ...payments];
}

/*
 * The ledger. The database lets a transaction begin only as a draft and
 * takes entries only on a draft, so each transaction whose day has come is
 * inserted as a draft, then its entries, and then every draft is posted.
 * The balance of each is checked when the migration commits. A transaction
 * has the day of the invoice, payment or bank row it posts, written with
 * the same SQL, so it is there exactly when its source is.
 */
function ledgerStatements(): string[] {
  const transactions = rowsOf("accounting_ledger.transactions");
  const transactionOf = byId(transactions);
  let weekendDays = 0;

  const postedOf = (transactionId: unknown): string => {
    return planDay(String(found(transactionOf.get(String(transactionId)), "a transaction").posted_on));
  };

  for (const transaction of transactions) {
    if (transaction.status !== "posted" || transaction.reverses_id !== null) {
      throw new Error(`The demo expects every transaction to be posted and to reverse none, and ${String(transaction.reference)} is not.`);
    }

    weekendDays += isWeekend(String(transaction.posted_on)) ? 1 : 0;
  }

  // Only the opening balances, on the first day of the history, are posted on a day that can be a weekend.
  if (weekendDays > 1) {
    throw new Error(`${weekendDays} transactions of the plan are posted on a weekend.`);
  }

  return [
    ...insertStatements({
      table: "accounting_ledger.transactions",
      rows: transactions,
      day: (row) => postedOf(row.id),
      computed: (row) => ({ memo: textWithDay(row.memo, String(row.posted_on), postedOf(row.id)) }),
      select: {
        posted_on: "v._day",
        status: "'draft'",
      },
      keep: DAY_HAS_COME,
    }),
    ...insertStatements({
      table: "accounting_ledger.entries",
      rows: rowsOf("accounting_ledger.entries"),
      day: (row) => postedOf(row.transaction_id),
      keep: "exists (select 1 from accounting_ledger.transactions t where t.id = v.transaction_id::uuid)",
    }),
    "update accounting_ledger.transactions set status = 'posted' where status = 'draft';",
  ];
}

/*
 * The bank: its transactions, the ledger's import of each, and the
 * statements. An import is inserted after the transactions are posted,
 * because the database takes a posted import only with its posted
 * transaction. A bank row and its import have the same day.
 */
function bankStatements(plan: DemoPlan): string[] {
  const planned = new Map<string, PlanBankRow>();

  for (const account of Object.values(plan.accounts)) {
    for (const row of account.rows) {
      planned.set(row.key, row);
    }
  }

  const rows = rowsOf("bank_feeds.transactions");
  const rowOf = byId(rows);

  const postedOf = (bankRowId: unknown): string => {
    const row = found(rowOf.get(String(bankRowId)), `bank transaction ${String(bankRowId)}`);
    const review = found(planned.get(String(row.fingerprint)), `the bank row ${String(row.fingerprint)}`).reviewDaysAgo;

    return review === undefined ? planDay(String(row.posted_on)) : `demo_seed.review_day(${review})`;
  };

  return [
    ...insertStatements({
      table: "bank_feeds.transactions",
      rows,
      day: (row) => postedOf(row.id),
      computed: (row) => ({ description: textWithDay(row.description, String(row.posted_on), postedOf(row.id)) }),
      select: {
        posted_on: "v._day",
        reported_at: stamp("v._day", NOON),
      },
      keep: DAY_HAS_COME,
    }),
    ...insertStatements({
      table: "bank_feeds.statements",
      rows: rowsOf("bank_feeds.statements"),
      computed: (row) => {
        const ends = calendarDay(String(row.period_ends_on));

        return {
          ...madeAt(stamp(`${ends} + 3`, "09:00")),
          period_starts_on: calendarDay(String(row.period_starts_on)),
          period_ends_on: ends,
          reconciled_at: row.reconciled_at === null ? "NULL" : stamp(`${ends} + 5`, "10:00"),
        };
      },
    }),
    ...insertStatements({
      table: "accounting_ledger.imports",
      rows: rowsOf("accounting_ledger.imports"),
      day: (row) => postedOf(row.source_id),
      computed: (row) => ({ description: textWithDay(row.description, String(row.posted_on), postedOf(row.source_id)) }),
      select: { posted_on: "v._day" },
      keep: DAY_HAS_COME,
    }),
  ];
}

/*
 * The support requests, with their labels, replies and timelines. Each time
 * is a number of days before the apply day at a time of day, so the newest
 * request was filed today.
 */
function requestStatements(): string[] {
  const issues = rowsOf("community_issues.issues");
  const issueOf = byId(issues);

  const noneRemoved = (row: Row): void => {
    if (row.edited_at !== null || row.removed_at !== null) {
      throw new Error("The demo expects no request or reply to be edited or removed.");
    }
  };

  return [
    ...insertStatements({
      table: "community_issues.labels",
      rows: rowsOf("community_issues.labels"),
      computed: () => madeAt("demo_seed.ago(90, '09:00:00')"),
    }),
    ...insertStatements({
      table: "community_issues.issues",
      rows: issues,
      overriding: true,
      computed: (row) => {
        noneRemoved(row);

        return {
          created_at: agoOf(row.created_at),
          updated_at: agoOf(row.last_activity_at),
          closed_at: row.closed_at === null ? "NULL" : agoOf(row.closed_at),
          last_activity_at: agoOf(row.last_activity_at),
        };
      },
    }),
    ...insertStatements({
      table: "community_issues.issue_labels",
      rows: rowsOf("community_issues.issue_labels", ["issue_id", "label_id"]),
      computed: (row) => madeAt(agoOf(found(issueOf.get(String(row.issue_id)), "a request").created_at, 10)),
    }),
    ...insertStatements({
      table: "community_issues.comments",
      rows: rowsOf("community_issues.comments"),
      computed: (row) => {
        noneRemoved(row);

        return madeAt(agoOf(row.created_at));
      },
    }),
    ...insertStatements({
      table: "community_issues.events",
      rows: rowsOf("community_issues.events"),
      computed: (row) => madeAt(agoOf(row.created_at)),
    }),
  ];
}

/*
 * The calls that move each sequence past the numbers the demo's rows took.
 * Invoices are numbered in the order they are issued, so the invoices left
 * out are the highest numbers, and the next invoice takes the number after
 * the last one inserted.
 */
function sequenceStatements(): string[] {
  const references = rowsOf("accounting_ledger.transactions").map((row) => Number(String(row.reference).replace(/\D/g, "")));
  const numbers = rowsOf("community_issues.issues").map((row) => Number(row.number));

  return [
    "select setval('accounting_invoices.invoice_numbers', (select max(number) from accounting_invoices.invoices));",
    `select setval('accounting_ledger.transaction_numbers', ${Math.max(...references)});`,
    `select setval('community_issues.issues_number_seq', ${Math.max(...numbers)});`,
  ];
}

/* The ids of the rows the reference migration inserts. The demo's rows point at them, so they stay as they are. */
function referenceIds(): Set<string> {
  return new Set(REFERENCE_TABLES.flatMap((table) => rowsOf(table).map((row) => String(row.id))));
}

/*
 * Every id of the demo's rows is a uuid that holds the time the generator
 * made it. Each is replaced with a number in the same order, so the same
 * plan always writes the same file and the rows still sort the way they
 * were written. The ids of the reference rows are kept.
 */
function numberIds(statements: string, kept: Set<string>): string {
  const pattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
  const made = [...new Set(statements.match(pattern) ?? [])].filter((id) => !kept.has(id)).sort();
  const numbered = new Map(made.map((id, index) => [id, `00000000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`]));

  return statements.replace(pattern, (id) => numbered.get(id) ?? id);
}

/*
 * The demo's statements: the anchors, every row of the demo's schemas
 * outside the reference tables with its days as SQL, the rules the demo
 * added, and each bank account's opening balance as an update of the row
 * the reference migration inserted.
 */
function demoStatements(plan: DemoPlan, ids: DemoIds, kept: Set<string>): string[] {
  const openings = rowsOf("bank_feeds.accounts").map((account) => {
    return [
      "update bank_feeds.accounts",
      "set",
      `  opening_balance_cents = ${literal(account.opening_balance_cents)},`,
      `  opening_balance_on = ${calendarDay(String(account.opening_balance_on))}`,
      `where id = ${literal(account.id)};`,
    ].join("\n");
  });

  const rules = insertStatements({
    table: "accounting_ledger.rules",
    rows: rowsOf("accounting_ledger.rules").filter((rule) => !kept.has(String(rule.id))),
    day: () => calendarDay(plan.startDay),
  });

  const invoices = rowsOf("accounting_invoices.invoices");

  const statements = [
    ...ANCHOR_SQL,
    ...openings,
    ...rules,
    ...peopleStatements(plan),
    ...clientStatements(),
    ...taskStatements(plan, ids),
    ...draftStatements(invoices),
    ...ledgerStatements(),
    ...bankStatements(plan),
    ...issueStatements(invoices),
    ...requestStatements(),
    ...sequenceStatements(),
    ...ANALYZE,
    ANCHOR_DROP,
  ];

  const written = new Set(statements.map((statement) => /^insert into (\S+)/.exec(statement)?.[1] ?? ""));

  for (const table of demoTables()) {
    if (!written.has(table) && !LEFT_OUT.includes(table)) {
      throw new Error(`The demo migration does not write ${table}. Write it, or list it in LEFT_OUT.`);
    }
  }

  return statements;
}

function referenceMigration(rows: string[]): string {
  const header = [
    "-- The rows the books start with in every environment: the chart of",
    "-- accounts, the starter rules and the firm's bank accounts.",
    "-- Generated by app/demo/generate.ts from app/shared/books/chart.ts.",
  ];

  return `${[...header, "", ...rows].join("\n")}\n`;
}

function demoMigration(statements: string[], kept: Set<string>): string {
  const header = [
    "-- The demo: the people, clients, work, invoices, books and support requests of a fictional engineering firm.",
    "-- Every name, email and amount is invented.",
    "--",
    "-- No date is written here. Each day and time is worked out when the migration is applied, from today,",
    "-- the Monday of this week and the first of this month, so the firm's history always ends on the day the",
    "-- database was made. A row whose day has not come yet is not inserted.",
    "--",
    "-- Generated by app/demo/generate.ts. Do not edit it by hand: the top of that file says how to regenerate",
    "-- it, and app/demo/anchors.ts says how the days are worked out and how to see another day with demo.today.",
    "/** @migration env=development */",
  ];

  const text = numberIds(`${[header.join("\n"), ...statements].join("\n\n")}\n`, kept);
  const dated = /\d{4}-\d{2}-\d{2}/.exec(text);

  if (dated) {
    throw new Error(`The demo migration holds the date ${dated[0]}: ${text.slice(dated.index - 200, dated.index + 40)}`);
  }

  return text;
}

/*
 * True: the history is written with no email. The demo's requests go
 * through the issues package's own functions, and nobody is emailed about a
 * request that was never filed. The switch is this program's own. The app
 * has none: it emails about every request.
 */
const WITHOUT_EMAIL = true;

/*
 * Gives the issues package the hooks of setup/packages.ts without the two
 * that schedule an email, onOpened and onStatusChanged, for the rest of
 * this program's run. The program exits when the migration is written.
 */
function withoutSupportEmail(): void {
  communityIssues.configure(config.communityIssues as IssuesOptions, {
    authorize: authorizeCommunityIssues,
    currentUserId: () => auth.currentUser()?.id ?? null,
    user: supportPerson,
    assignees: supportAssignees,
  });
}

/* Thrown to roll back the transaction the demo was written in, once its rows are read. */
class RolledBack extends Error {}

/* True when the development database holds a row of the demo, or a row a person added where the demo's rows go. */
function hasDemoRows(): boolean {
  const counted = db.query<{ rows: number }>`
    select (
      (select count(*) from accountingInvoices.invoices)
      + (select count(*) from accountingLedger.transactions)
      + (select count(*) from communityIssues.issues)
      + (select count(*) from workClients.clients)
    )::int as rows
  `.firstOrThrow();

  return counted.rows > 0 || DEMO_USERS.some((demo) => auth.findUserByEmail(demo.email));
}

/*
 * Writes the plan to the database in one transaction, reads the rows back
 * as the demo migration's text, and rolls the transaction back. A sequence
 * keeps the numbers it gave out when a transaction rolls back, so each
 * starts again at 1 first, and the invoices of every run are numbered from
 * 1.
 */
function writeAndRead(plan: DemoPlan): string {
  let text = "";

  if (WITHOUT_EMAIL) {
    withoutSupportEmail();
  }

  try {
    db.tx(() => {
      for (const sequence of SEQUENCES) {
        db.query`select setval(${sequence}::regclass, 1, false)`;
      }

      const kept = referenceIds();

      ensureDemoUsers();

      const ids = writeDemoCompany(plan);

      text = demoMigration(demoStatements(plan, ids, kept), kept);

      throw new RolledBack();
    });
  } catch (error) {
    if (!(error instanceof RolledBack)) {
      throw error;
    }
  }

  return text;
}

function main(): void {
  const hadChart = ledger.listAccounts().length > 0;
  const out = process.env.DEMO_OUT ?? "";
  let reference: string[] = [];

  if (hasDemoRows()) {
    throw new Error(
      `The database already has demo rows. Save ${MIGRATIONS}/*-${DEMO_NAME} with its build tag line and no statement, let the build finish, and run this again.`,
    );
  }

  if (!hadChart) {
    ensureBooks();
    reference = referenceRows();
  }

  const plan = buildDemoPlan();
  const demo = writeAndRead(plan);
  const [referenceStamp, demoStamp] = newStamps();

  if (out !== "") {
    writeFileSync(out, demo);
    console.log(`wrote ${out}`);
    process.exit(0);
  }

  if (!hadChart) {
    // The chart's rows are in the database now, and a migration that
    // inserts them again would fail. The database is emptied first, and the
    // build applies the files below to it.
    elements(["db", "reset", "-force", "-json"]);

    const referenceFile = `${MIGRATIONS}/${referenceStamp}-${REFERENCE_NAME}`;

    writeFileSync(referenceFile, referenceMigration(reference));
    console.log(`wrote ${referenceFile}`);
  }

  // A demo migration that is there keeps its name, so the build sees a
  // changed migration and not a deleted one and a new one.
  const demoFile = appMigration(DEMO_NAME) || `${MIGRATIONS}/${demoStamp}-${DEMO_NAME}`;

  writeFileSync(demoFile, demo);
  console.log(`wrote ${demoFile}`);
  console.log(
    `${plan.clients.length} clients, ${plan.invoices.length} invoices, `
      + `${plan.timeEntries.length} time entries, ${plan.requests.length} requests`,
  );
  process.exit(0);
}

main();
