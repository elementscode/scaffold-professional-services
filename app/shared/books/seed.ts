import * as bankFeeds from "@elements/bank-feeds";
import * as ledger from "@elements/accounting-ledger";
import { SERVICES_FIRM_CHART, STARTER_BANK_ACCOUNTS, STARTER_RULES } from "./chart";

/**
 * Adds the chart of accounts, the starter rules and the firm's bank
 * accounts when the ledger has no account yet, and does nothing otherwise.
 * No request calls it. app/demo/generate.ts calls it on an empty database
 * and saves the rows as the reference migration, which is how every
 * environment gets them.
 *
 * @server
 */
export function ensureBooks(): void {
  if (ledger.listAccounts().length > 0) {
    return;
  }

  ledger.addAccounts(SERVICES_FIRM_CHART);
  ledger.addRules(STARTER_RULES);

  for (const account of STARTER_BANK_ACCOUNTS) {
    bankFeeds.upsertAccount({
      name: account.name,
      institution: account.institution,
      mask: account.mask,
      kind: account.kind,
      ledgerAccountId: ledger.findAccount(account.ledgerAccountCode).id,
    });
  }
}
