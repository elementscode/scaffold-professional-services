import { test, equal } from "@elements/app";
import * as ledger from "@elements/accounting-ledger";
import { CODES } from "#app/shared/books/chart";
import { TransactionStatus } from "@elements/accounting-ledger/models";
import type { JournalLine } from "@elements/accounting-ledger/models";
import { cashByMonthOf } from "@elements/metrics-cash";
import { cashAccountIds, cashByMonth, journalCash } from "./cash";

/* The cash accounts of the tests: checking, savings and the transfers account. The card is not one. */
const CASH = new Set(["checking", "savings", "transfers"]);

/* One account of the chart in app/shared/books/chart.ts: Members' Capital. */
const MEMBERS_CAPITAL = "3000";

/* The equity accounts of the tests. */
const EQUITY = new Set(["members' capital"]);

let nextLine = 0;

/* One journal line. A test names the transaction, the day, the account and the two amounts. */
function line(transactionId: string, postedOn: string, accountId: string, debitCents: number, creditCents: number): JournalLine {
  nextLine += 1;

  return {
    id: `line-${nextLine}`,
    transactionId,
    reference: transactionId,
    postedOn,
    memo: "",
    accountId,
    debitCents,
    creditCents,
    status: TransactionStatus.Posted,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  };
}

test("a deposit is cash in and a payment is cash out, each counted once", () => {
  const history = journalCash(
    [
      line("t1", "2026-01-05", "checking", 50000, 0),
      line("t1", "2026-01-05", "revenue", 0, 50000),
      line("t2", "2026-01-09", "rent", 20000, 0),
      line("t2", "2026-01-09", "checking", 0, 20000),
    ],
    CASH,
    EQUITY,
  );

  equal(history.openings, []);
  equal(history.movements, [
    { day: "2026-01-05", cents: 50000 },
    { day: "2026-01-09", cents: -20000 },
  ]);
});

test("a card purchase is cash out when the card is paid, and a transfer to savings moves no cash", () => {
  const history = journalCash(
    [
      // A $90 purchase on the card: the card owes more, and no cash has left.
      line("t1", "2026-02-03", "software", 9000, 0),
      line("t1", "2026-02-03", "card", 0, 9000),

      // The card is paid from checking. The bank reports each side once,
      // and each side posts against the transfers account. The checking
      // side nets to zero, and the card side is the cash that left.
      line("t2", "2026-02-20", "transfers", 9000, 0),
      line("t2", "2026-02-20", "checking", 0, 9000),
      line("t3", "2026-02-20", "card", 9000, 0),
      line("t3", "2026-02-20", "transfers", 0, 9000),

      // $500 moved from checking to savings.
      line("t4", "2026-02-21", "transfers", 50000, 0),
      line("t4", "2026-02-21", "checking", 0, 50000),
      line("t5", "2026-02-21", "savings", 50000, 0),
      line("t5", "2026-02-21", "transfers", 0, 50000),
    ],
    CASH,
    EQUITY,
  );

  equal(history.movements, [{ day: "2026-02-20", cents: -9000 }]);
});

test("the cash accounts are the ledger's: the bank accounts, payments in transit and transfers", () => {
  const codes = ledger
    .listAccounts()
    .filter((account) => cashAccountIds().has(account.id))
    .map((account) => account.code);

  equal(codes, [CODES.checking, "1020", CODES.paymentsInTransit, CODES.transfers]);
});

test("money the members paid in is an opening, not cash in", () => {
  const history = journalCash(
    [
      // What the members paid in when the books began.
      line("t1", "2026-01-02", "checking", 600000, 0),
      line("t1", "2026-01-02", "members' capital", 0, 600000),

      // A member pays in more.
      line("t2", "2026-02-10", "checking", 900000, 0),
      line("t2", "2026-02-10", "members' capital", 0, 900000),

      // A client's payment.
      line("t3", "2026-02-12", "checking", 50000, 0),
      line("t3", "2026-02-12", "revenue", 0, 50000),
    ],
    CASH,
    EQUITY,
  );

  equal(history.openings, [
    { day: "2026-01-02", cents: 600000 },
    { day: "2026-02-10", cents: 900000 },
  ]);
  equal(history.movements, [{ day: "2026-02-12", cents: 50000 }]);

  // The months the cash metrics build: February's cash in is the payment alone.
  equal(cashByMonthOf(history, "2026-02"), [
    { month: "2026-01", endingCents: 600000, inCents: 0, outCents: 0 },
    { month: "2026-02", endingCents: 1550000, inCents: 50000, outCents: 0 },
  ]);
});

test("the books' own opening balance is in the first month's cash and not in its cash in", () => {
  // Books that begin on March 10, 2019, years before any other entry, with
  // $5,000 the members paid into checking. Two days later a client pays $200.
  ledger.post({
    postedOn: "2019-03-10",
    memo: "Opening balance",
    lines: [
      { code: CODES.checking, debitCents: 500000, creditCents: 0 },
      { code: MEMBERS_CAPITAL, debitCents: 0, creditCents: 500000 },
    ],
  });

  ledger.post({
    postedOn: "2019-03-12",
    memo: "A payment",
    lines: [
      { code: CODES.checking, debitCents: 20000, creditCents: 0 },
      { code: CODES.fees, debitCents: 0, creditCents: 20000 },
    ],
  });

  equal(cashByMonth("2019-04-30"), [
    { month: "2019-03", endingCents: 520000, inCents: 20000, outCents: 0 },
    { month: "2019-04", endingCents: 520000, inCents: 0, outCents: 0 },
  ]);
});
