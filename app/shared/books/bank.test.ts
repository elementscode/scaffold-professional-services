import { test, equal } from "@elements/app";
import * as bankFeeds from "@elements/bank-feeds";
import * as ledger from "@elements/accounting-ledger";
import { BankAccountKind } from "@elements/bank-feeds/models";
import { AccountKind, ImportStatus } from "@elements/accounting-ledger/models";
import { bankSignedBalance, ledgerAccountIdFor } from "./bank";

test("bank accounts and the ledger", () => {
  test("a bank account takes the ledger account whose name has its last four digits", () => {
    ledger.addAccounts([{ code: "1010", name: "Cascade Checking 4418", kind: AccountKind.Asset }]);

    const account = bankFeeds.upsertAccount({ name: "Business Checking", kind: BankAccountKind.Checking, mask: "4418" });

    const id = ledger.findAccount("1010").id;

    equal(ledgerAccountIdFor(account), id);
    equal(bankFeeds.findAccount(account.id).ledgerAccountId, id);
  });

  test("a bank account no ledger account names gets its own, and keeps it", () => {
    ledger.addAccounts([{ code: "1010", name: "Cascade Checking 4418", kind: AccountKind.Asset }]);

    const account = bankFeeds.upsertAccount({
      name: "Money Market",
      institution: "First Bank",
      kind: BankAccountKind.Savings,
      mask: "4444",
    });

    const id = ledgerAccountIdFor(account);
    const added = ledger.findAccountById(id);

    equal(ledgerAccountIdFor(account), id);
    equal(added.code, "1011");
    equal(added.name, "First Bank Money Market 4444");
  });

  // The test database holds the chart of accounts from the reference
  // migration, so these tests use masks and codes that chart does not have.
  test("a card gets a liability account", () => {
    const card = bankFeeds.upsertAccount({ name: "Travel Card", kind: BankAccountKind.Card, mask: "7777" });
    const added = ledger.findAccountById(ledgerAccountIdFor(card));

    equal(added.code, "2011");
    equal(added.kind, AccountKind.Liability);
  });

  test("the ledger balance of a card is given in the bank's sign", () => {
    ledger.addAccounts([
      { code: "2990", name: "Travel Card 7777", kind: AccountKind.Liability },
      { code: "6991", name: "Software", kind: AccountKind.Expense },
    ]);

    ledger.post({
      postedOn: "2026-12-01",
      memo: "Software purchase on the card",
      lines: [
        { code: "6991", debitCents: 2500, creditCents: 0 },
        { code: "2990", debitCents: 0, creditCents: 2500 },
      ],
    });

    equal(bankSignedBalance(ledger.findAccount("2990").id, "2026-12-31"), -2500);
  });

  test("a bank transaction that changes its amount is reversed in the books and posted again", () => {
    ledger.addAccounts([
      { code: "1012", name: "Test Checking 5599", kind: AccountKind.Asset },
      { code: "6992", name: "Test Supplies", kind: AccountKind.Expense },
    ]);
    ledger.addRules([{ pattern: "PASSCHECK SUPPLY", code: "6992" }]);

    const account = bankFeeds.upsertAccount({ name: "Test Checking", kind: BankAccountKind.Checking, mask: "5599" });
    const row = { postedOn: "2026-12-02", description: "PASSCHECK SUPPLY", vendor: "test", vendorId: "row-1" };

    bankFeeds.recordTransactions(account.id, [{ ...row, amountCents: -5000 }]);

    const stored = bankFeeds.listTransactions({ accountId: account.id })[0];
    const first = ledger.findImport("bank", stored.id);

    equal(first?.status, ImportStatus.Posted);
    equal(ledger.ledgerBalance("6992", "2026-12-31"), 5000);

    bankFeeds.recordTransactions(account.id, [{ ...row, amountCents: -7500 }]);

    const corrected = ledger.findImport("bank", stored.id);

    equal(corrected?.amountCents, -7500);
    equal(corrected?.transactionId !== first?.transactionId, true);
    equal(ledger.ledgerBalance("6992", "2026-12-31"), 7500);
    equal(ledger.ledgerBalance("1012", "2026-12-31"), -7500);
  });

  test("a bank transaction the bank takes back is withdrawn from the books", () => {
    ledger.addAccounts([
      { code: "1012", name: "Test Checking 5599", kind: AccountKind.Asset },
      { code: "6992", name: "Test Supplies", kind: AccountKind.Expense },
    ]);
    ledger.addRules([{ pattern: "PASSCHECK SUPPLY", code: "6992" }]);

    const account = bankFeeds.upsertAccount({ name: "Test Checking", kind: BankAccountKind.Checking, mask: "5599" });

    bankFeeds.recordTransactions(account.id, [
      { postedOn: "2026-12-03", description: "PASSCHECK SUPPLY", amountCents: -1200, vendor: "test", vendorId: "row-2" },
    ]);

    const stored = bankFeeds.listTransactions({ accountId: account.id })[0];

    equal(ledger.ledgerBalance("6992", "2026-12-31"), 1200);
    equal(bankFeeds.removeTransaction("test", "row-2"), 1);
    equal(ledger.findImport("bank", stored.id)?.status, ImportStatus.Withdrawn);
    equal(ledger.ledgerBalance("6992", "2026-12-31"), 0);
  });
});
