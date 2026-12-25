import * as bankFeeds from "@elements/bank-feeds";
import * as ledger from "@elements/accounting-ledger";
import type { BankAccount, BankTransaction } from "@elements/bank-feeds";
import { BankAccountKind } from "@elements/bank-feeds/models";
import { AccountKind } from "@elements/accounting-ledger/models";

/* The first unused code from a start, such as 1011 after 1010 is taken. */
function nextCode(start: number, taken: Set<string>): string {
  let code = start;

  while (taken.has(String(code))) {
    code += 1;
  }

  return String(code);
}

/**
 * The id of the ledger account a bank account posts to. A bank account
 * added on the bank page arrives with none. It takes the ledger account whose
 * name has the bank account's last four digits, such as "Cascade Checking
 * 2291". When no name has them, a ledger account is added for it:
 * an asset for a checking or savings account, a liability for a card. The
 * choice is saved on the bank account, and the bank account's page can
 * change it.
 *
 * @server
 */
export function ledgerAccountIdFor(account: BankAccount): string {
  // The account passed with a transaction was read before an earlier
  // transaction of the same import saved a choice, so it is read again.
  const saved = bankFeeds.findAccount(account.id).ledgerAccountId;

  if (saved !== null) {
    return saved;
  }

  const accounts = ledger.listAccounts();
  const kind = account.kind === BankAccountKind.Card ? AccountKind.Liability : AccountKind.Asset;
  const mask = account.mask;
  const named = accounts.find((each) => {
    return each.kind === kind && mask !== null && each.name.includes(mask);
  });

  let id = named?.id ?? null;

  if (id === null) {
    const code = nextCode(kind === AccountKind.Asset ? 1011 : 2011, new Set(accounts.map((each) => each.code)));

    ledger.addAccounts([
      {
        code,
        name: [account.institution, account.name, account.mask].filter((part) => part !== null).join(" "),
        kind,
      },
    ]);

    id = ledger.findAccount(code).id;
  }

  bankFeeds.upsertAccount({
    id: account.id,
    name: account.name,
    kind: account.kind,
    ledgerAccountId: id,
  });

  return id;
}

/**
 * A posted bank transaction arrived from a CSV file. It is stored in the
 * ledger as an import: a saved rule posts its journal entry at once, and one
 * no rule matches waits on the review page for an account. A throw here
 * rolls back the bank transaction, so it is offered again on the next
 * import.
 *
 * @server
 */
export function importBankTransaction(transaction: BankTransaction, account: BankAccount): void {
  const cashAccountId = ledgerAccountIdFor(account);

  ledger.importTransactions(
    [
      {
        source: "bank",
        sourceId: transaction.id,
        postedOn: transaction.postedOn,
        description: transaction.description,
        amountCents: transaction.amountCents,
        cashAccountId,
      },
    ],
    { classify: false },
  );
}

/**
 * A later file reports a transaction the books already have with another
 * date, description or amount. The ledger corrects its import: one that
 * waits for review takes the new values, and one that was posted is
 * reversed and posted again with the new amount, so the first entry stays
 * in the journal.
 *
 * @server
 */
export function correctBankTransaction(transaction: BankTransaction): void {
  ledger.correctImport("bank", transaction.id, {
    postedOn: transaction.postedOn,
    description: transaction.description,
    amountCents: transaction.amountCents,
  });
}

/**
 * The bank took back a transaction it reported before. The ledger withdraws
 * its import, and reverses the journal entry when the import was posted.
 *
 * @server
 */
export function withdrawBankTransaction(transaction: BankTransaction): void {
  ledger.withdrawImport("bank", transaction.id);
}

/**
 * The ledger's balance for a bank account's ledger account at the end of a
 * day, in the bank's sign. The ledger reports a card as a positive amount
 * owed, and the bank reports the same card as a negative balance.
 *
 * @server
 */
export function bankSignedBalance(ledgerAccountId: string, asOf: string): number {
  const account = ledger.findAccountById(ledgerAccountId);
  const cents = ledger.ledgerBalance(account.code, asOf);

  if (account.kind === AccountKind.Liability) {
    return -cents;
  }

  return cents;
}

/**
 * The ledger accounts a bank account can be set to, for the select on the
 * bank account's page: each account's id with its code and name.
 *
 * @server
 */
export function ledgerAccountOptions(): { id: string; label: string }[] {
  return ledger.listAccounts().map((account) => {
    return { id: account.id, label: `${account.code} ${account.name}` };
  });
}
