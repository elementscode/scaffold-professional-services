import { BankAccountKind } from "@elements/bank-feeds/models";
import { AccountKind } from "@elements/accounting-ledger/models";
import type { NewAccount } from "@elements/accounting-ledger/models";

/**
 * The account codes the app posts to from its hooks. Every other account is
 * chosen by a rule or by the person on the review page.
 */
export const CODES = {
  checking: "1010",
  paymentsInTransit: "1090",
  transfers: "1095",
  receivables: "1100",
  fees: "4000",
} as const;

/**
 * The chart of accounts of a professional services firm that bills its
 * clients for time, banks at Cascade Commercial Bank and pays its people
 * through a payroll provider. The reference migration adds it to every
 * environment. Accounts are renamed and added on the Accounts page.
 */
export const SERVICES_FIRM_CHART: NewAccount[] = [
  { code: "1010", name: "Cascade Checking 2291", kind: AccountKind.Asset },
  { code: "1020", name: "Cascade Savings 6038", kind: AccountKind.Asset },
  { code: "1090", name: "Client Payments in Transit", kind: AccountKind.Asset },
  { code: "1095", name: "Transfers Between Accounts", kind: AccountKind.Asset },
  { code: "1100", name: "Accounts Receivable", kind: AccountKind.Asset },
  { code: "1200", name: "Prepaid Expenses", kind: AccountKind.Asset },
  { code: "1500", name: "Equipment", kind: AccountKind.Asset },
  { code: "2000", name: "Accounts Payable", kind: AccountKind.Liability },
  { code: "2010", name: "Cascade Business Card 7754", kind: AccountKind.Liability },
  { code: "2100", name: "Payroll Liabilities", kind: AccountKind.Liability },
  { code: "3000", name: "Members' Capital", kind: AccountKind.Equity },
  { code: "3300", name: "Member Distributions", kind: AccountKind.Equity },
  { code: "3900", name: "Retained Earnings", kind: AccountKind.Equity },
  { code: "4000", name: "Professional Fees", kind: AccountKind.Income },
  { code: "4100", name: "Reimbursed Expenses", kind: AccountKind.Income },
  { code: "4900", name: "Interest Income", kind: AccountKind.Income },
  { code: "5000", name: "Subconsultants", kind: AccountKind.Cogs },
  { code: "5100", name: "Testing and Lab Fees", kind: AccountKind.Cogs },
  { code: "6000", name: "Salaries and Wages", kind: AccountKind.Expense },
  { code: "6010", name: "Payroll Taxes", kind: AccountKind.Expense },
  { code: "6020", name: "Employee Benefits", kind: AccountKind.Expense },
  { code: "6100", name: "Engineering Software", kind: AccountKind.Expense },
  { code: "6200", name: "Professional Liability Insurance", kind: AccountKind.Expense },
  { code: "6300", name: "Legal and Accounting", kind: AccountKind.Expense },
  { code: "6400", name: "Marketing", kind: AccountKind.Expense },
  { code: "6500", name: "Office Expenses", kind: AccountKind.Expense },
  { code: "6510", name: "Rent", kind: AccountKind.Expense },
  { code: "6600", name: "Travel", kind: AccountKind.Expense },
  { code: "6610", name: "Meals", kind: AccountKind.Expense },
  { code: "6700", name: "Licenses and Continuing Education", kind: AccountKind.Expense },
  { code: "6800", name: "Bank Fees", kind: AccountKind.Expense },
  { code: "6900", name: "Taxes", kind: AccountKind.Expense },
  { code: "6990", name: "Uncategorized Expense", kind: AccountKind.Expense },
];

/** A rule the reference migration saves with the chart: a description and its account. */
export interface StarterRule {
  pattern: string;
  code: string;
}

/**
 * Rules for bank descriptions the hooks have already half posted. A client's
 * payment is recorded against its invoice first, which moves the amount from
 * Accounts Receivable to Client Payments in Transit. The bank's deposit names
 * the invoice, and its rule moves the amount from there into checking, so
 * the money is counted once. A transfer between two of the firm's own
 * accounts is imported once from each account, and both sides post to
 * Transfers Between Accounts, which then nets to zero. The same holds for a
 * card payment. The payroll provider's two debits are wages and taxes.
 */
export const STARTER_RULES: StarterRule[] = [
  { pattern: "INV-", code: CODES.paymentsInTransit },
  { pattern: "ONLINE TRANSFER", code: CODES.transfers },
  { pattern: "AUTOMATIC PAYMENT - THANK YOU", code: CODES.transfers },
  { pattern: "GUSTO NET", code: "6000" },
  { pattern: "GUSTO TAX", code: "6010" },
  { pattern: "INTEREST PAYMENT", code: "4900" },
];

/** A bank account the books start with, and the ledger account it posts to. */
export interface StarterBankAccount {
  name: string;
  institution: string;
  mask: string;
  kind: BankAccountKind;
  ledgerAccountCode: string;
}

/**
 * The firm's bank accounts. Each one exists from the first start, so a
 * statement's CSV file can be dropped on its page at once.
 */
export const STARTER_BANK_ACCOUNTS: StarterBankAccount[] = [
  {
    name: "Business Checking",
    institution: "Cascade Commercial Bank",
    mask: "2291",
    kind: BankAccountKind.Checking,
    ledgerAccountCode: "1010",
  },
  {
    name: "Business Savings",
    institution: "Cascade Commercial Bank",
    mask: "6038",
    kind: BankAccountKind.Savings,
    ledgerAccountCode: "1020",
  },
  {
    name: "Business Card",
    institution: "Cascade Commercial Bank",
    mask: "7754",
    kind: BankAccountKind.Card,
    ledgerAccountCode: "2010",
  },
];
