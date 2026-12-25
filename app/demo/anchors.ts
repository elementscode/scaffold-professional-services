import { REFERENCE_DAY, SLOT_DAYS, isWeekend, monthEnd, monthStart, workdaysBetween } from "./plan";
import type { Day } from "./plan";

/*
 * How a day of the plan becomes a day of the database the demo migration is
 * applied to. The migration holds no date. It starts by working out three
 * anchors from the clock, in SQL, and every day and time in it is an
 * expression over them:
 *
 *   today       date_trunc('day', now())
 *   this_week   date_trunc('week', today), a Monday
 *   this_month  date_trunc('month', today)
 *
 * A fixed shift of every day would log time on a Sunday or date a monthly
 * invoice in the wrong month, so nothing is shifted. Each row is written
 * with the calendar unit it belongs to:
 *
 *   A month and a working day in it. An invoice, a payment, a bank row, a
 *   ledger entry, a task and a time entry are each "the 4th working day of
 *   the month two months back". demo_seed.workday(months back, position)
 *   gives the day. The month the migration is applied in is month 0.
 *
 *   A month and a day of the month. A statement's period, a project's first
 *   and last day and the day a client came are "the 7th of the month ten
 *   months back", and a day the month does not have is its last day.
 *   demo_seed.month_day(months back, day of the month) gives the day.
 *
 *   A week. A task nobody has started is due "Thursday of next week":
 *   demo_seed.week_day(weeks after this week, day of the week).
 *
 *   A day. A support request was filed "3 days ago at 08:21", and a bank
 *   row waits for review since "the last working day on or before 4 days
 *   ago": demo_seed.ago(days, time) and demo_seed.review_day(days).
 *
 * Nothing is dated in the future. Each insert keeps only the rows whose day
 * is on or before today, and a row that depends on another is kept or left
 * out with it: a payment, its ledger entry and its bank deposit are written
 * with the same working day, lines and entries are inserted only for the
 * invoices and transactions that exist, and a time entry names its invoice
 * line only when the line exists.
 *
 * A month has 20 to 23 working days. Each month before month 0 has its time,
 * and with it the hours its invoice bills, on exactly 20 of them: positions
 * 1 to 20 of the plan. When the month has more, SQL picks the extra ones
 * from the middle of the month, Fridays first, and those have no time, as
 * days the office was closed. Position 20 is always the month's last
 * working day, where the second payroll and the bank fee are. Month 0 is
 * not invoiced, so its time is on every working day up to today.
 *
 * To see the demo as of another day, set demo.today before the migration's
 * statements run, in a transaction that is rolled back or in a scratch
 * database:
 *
 *   begin;
 *   select set_config('demo.today', '2028-02-29', true);
 *   \i app/migrations/<time>-demo-company.migration.sql
 *   ...
 *   rollback;
 *
 * The setting is never set when the build applies the migration, and the
 * anchors then come from now().
 */

/** The schema that holds the anchors while the migration runs. Its last statement drops it. */
export const ANCHOR_SCHEMA = "demo_seed";

/**
 * The statements that open the demo migration: the anchors, the working
 * days of each month, and the functions the rows are written with.
 */
export const ANCHOR_SQL: string[] = [
  "create schema demo_seed;",

  // The apply day. demo.today is set only by a person who wants to see the
  // demo as of another day, and a time on that day is then 18:00 at most.
  [
    "create table demo_seed.anchors as",
    "select",
    "  picked.today,",
    "  date_trunc('week', picked.today)::date as this_week,",
    "  date_trunc('month', picked.today)::date as this_month,",
    "  picked.now_at",
    "from (",
    "  select",
    "    coalesce(setting.day, date_trunc('day', now())::date) as today,",
    "    case",
    "      when setting.day is null then now()",
    "      else (setting.day + time '18:00')::timestamptz",
    "    end as now_at",
    "  from (",
    "    select nullif(current_setting('demo.today', true), '')::date as day",
    "  ) setting",
    ") picked;",
  ].join("\n"),

  // Every working day of the months from three ahead of this one to
  // thirty-three back. idx counts the month's working days from 1. slot is
  // the position a row of the plan names: idx itself in this month and the
  // ones ahead, and in an earlier month 1 to 20 over the days the office
  // was open.
  [
    "create table demo_seed.workdays as",
    "with months as (",
    "  select",
    "    back.k,",
    "    (a.this_month - make_interval(months => back.k))::date as first_day",
    "  from demo_seed.anchors a",
    "  cross join generate_series(-3, 33) as back (k)",
    "),",
    "weekdays as (",
    "  select",
    "    m.k,",
    "    d.day::date as day,",
    "    row_number() over (partition by m.k order by d.day)::int as idx,",
    "    count(*) over (partition by m.k)::int as total",
    "  from months m",
    "  cross join lateral generate_series(",
    "    m.first_day::timestamp,",
    "    m.first_day + interval '1 month - 1 day',",
    "    interval '1 day'",
    "  ) as d (day)",
    "  where extract(isodow from d.day) < 6",
    "),",
    "ranked as (",
    "  select",
    "    w.k,",
    "    w.day,",
    "    w.idx,",
    "    w.total,",
    "    row_number() over (",
    "      partition by w.k",
    "      order by",
    "        (w.idx between 4 and w.total - 5) desc,",
    "        (extract(isodow from w.day) = 5) desc,",
    "        w.idx",
    "    )::int as closed_rank",
    "  from weekdays w",
    "),",
    "marked as (",
    "  select",
    "    r.k,",
    "    r.day,",
    "    r.idx,",
    "    r.total,",
    `    (r.k >= 1 and r.closed_rank <= r.total - ${SLOT_DAYS}) as closed`,
    "  from ranked r",
    ")",
    "select",
    "  m.k,",
    "  m.day,",
    "  m.idx,",
    "  m.total,",
    "  m.closed,",
    "  case",
    "    when m.closed then null",
    "    when m.k >= 1 then (row_number() over (partition by m.k, m.closed order by m.idx))::int",
    "    else m.idx",
    "  end as slot",
    "from marked m;",
  ].join("\n"),

  "create index workdays_slot on demo_seed.workdays (k, slot);",
  "analyze demo_seed.workdays;",

  [
    "create function demo_seed.today() returns date",
    "language sql stable",
    "as $$",
    "  select a.today from demo_seed.anchors a",
    "$$;",
  ].join("\n"),

  // The working day at a position of a month. A position past the month's
  // last is its last working day, so a row of the plan's 23rd working day
  // is on the last working day of a shorter month.
  [
    "create function demo_seed.workday(k int, pos int) returns date",
    "language sql stable",
    "as $$",
    "  select w.day",
    "  from demo_seed.workdays w",
    "  where",
    "    w.k = workday.k",
    `    and w.slot = least(workday.pos, case when workday.k >= 1 then ${SLOT_DAYS} else w.total end)`,
    "$$;",
  ].join("\n"),

  // The same, for time. A position the month does not have is no day, and
  // the time entry is left out: a day's time is never moved onto another
  // day that has its own.
  [
    "create function demo_seed.slot(k int, pos int) returns date",
    "language sql stable",
    "as $$",
    "  select w.day",
    "  from demo_seed.workdays w",
    "  where",
    "    w.k = slot.k",
    "    and w.slot = slot.pos",
    "$$;",
  ].join("\n"),

  [
    "create function demo_seed.month_day(k int, day_of_month int) returns date",
    "language sql stable",
    "as $$",
    "  select least(",
    "    m.first_day + (month_day.day_of_month - 1),",
    "    (m.first_day + interval '1 month - 1 day')::date",
    "  )",
    "  from (",
    "    select (a.this_month - make_interval(months => month_day.k))::date as first_day",
    "    from demo_seed.anchors a",
    "  ) m",
    "$$;",
  ].join("\n"),

  // "March 2026" for a month, for an invoice line that names the month it bills.
  [
    "create function demo_seed.month_name(k int) returns text",
    "language sql stable",
    "as $$",
    "  select to_char(demo_seed.month_day(month_name.k, 1), 'FMMonth YYYY')",
    "$$;",
  ].join("\n"),

  [
    "create function demo_seed.week_day(weeks int, day_of_week int) returns date",
    "language sql stable",
    "as $$",
    "  select a.this_week + 7 * week_day.weeks + (week_day.day_of_week - 1)",
    "  from demo_seed.anchors a",
    "$$;",
  ].join("\n"),

  // The last working day on or before a number of days ago.
  [
    "create function demo_seed.days_ago(days int) returns date",
    "language sql stable",
    "as $$",
    "  select back.day - case extract(isodow from back.day) when 6 then 1 when 7 then 2 else 0 end",
    "  from (",
    "    select a.today - days_ago.days as day",
    "    from demo_seed.anchors a",
    "  ) back",
    "$$;",
  ].join("\n"),

  // The day a bank row that waits for review was posted. It stays in this
  // month, because last month's statement is already written, so early in a
  // month it is the month's first working day.
  [
    "create function demo_seed.review_day(days int) returns date",
    "language sql stable",
    "as $$",
    "  select greatest(demo_seed.days_ago(review_day.days), demo_seed.workday(0, 1))",
    "$$;",
  ].join("\n"),

  // A time on a day, and never a time that has not come yet.
  [
    "create function demo_seed.stamp(day date, clock time) returns timestamptz",
    "language sql stable",
    "as $$",
    "  select case",
    "    when stamp.day is null then null",
    "    else least((stamp.day + stamp.clock)::timestamptz, a.now_at)",
    "  end",
    "  from demo_seed.anchors a",
    "$$;",
  ].join("\n"),

  [
    "create function demo_seed.ago(days int, clock time) returns timestamptz",
    "language sql stable",
    "as $$",
    "  select least(((a.today - ago.days) + ago.clock)::timestamptz, a.now_at - interval '1 minute')",
    "  from demo_seed.anchors a",
    "$$;",
  ].join("\n"),
];

/** The last statement of the demo migration's anchors: nothing of them stays in the database. */
export const ANCHOR_DROP = "drop schema demo_seed cascade;";

/** How many months before the reference month a day's month is. Negative for a later month. */
export function monthsBack(day: Day): number {
  const index = (value: Day): number => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));

  return index(REFERENCE_DAY) - index(day);
}

/** The position of a working day among the working days of its month, from 1. */
export function workdayPosition(day: Day): number {
  if (isWeekend(day)) {
    throw new Error(`${day} is not a working day.`);
  }

  return workdaysBetween(monthStart(day), day).length;
}

/**
 * SQL for a day of a month by its number: the same day of the month as
 * many months back, and the month's last day for a last day.
 */
export function calendarDay(day: Day): string {
  const dayOfMonth = day === monthEnd(day) ? 31 : Number(day.slice(8, 10));

  return `demo_seed.month_day(${monthsBack(day)}, ${dayOfMonth})`;
}

/**
 * SQL for a day of the plan. A working day keeps its position among the
 * working days of its month, and in a month before the reference month
 * every position from SLOT_DAYS on is the month's last working day. The few
 * days of the plan that fall on a weekend keep their day of the month.
 */
export function planDay(day: Day): string {
  if (isWeekend(day)) {
    return calendarDay(day);
  }

  const back = monthsBack(day);
  const position = workdayPosition(day);

  return `demo_seed.workday(${back}, ${back >= 1 ? Math.min(position, SLOT_DAYS) : position})`;
}

/** SQL for the day of a time entry: its position in its month, or no day when the apply month is shorter. */
export function timeDay(day: Day): string {
  const back = monthsBack(day);
  const position = workdayPosition(day);

  if (back >= 1 && position > SLOT_DAYS) {
    throw new Error(`The plan has time on ${day}, past working day ${SLOT_DAYS} of an invoiced month.`);
  }

  return `demo_seed.slot(${back}, ${position})`;
}

/** SQL for a time of day on a day, such as noon on an invoice's issue day. */
export function stamp(daySql: string, clock: string): string {
  return `demo_seed.stamp(${daySql}, '${clock}')`;
}

/** SQL for the name of a month of the plan, given any day in it: "March 2026" in the plan. */
export function monthName(day: Day): string {
  return `demo_seed.month_name(${monthsBack(day)})`;
}
