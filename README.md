![The Professional Services scaffold's home page, for an engineering firm in Portland: the headline, a Start a project button, a frame drawing and the practice areas.](.github/professional-services.png)

# Professional Services

Professional Services is a scaffold for agencies, consultancies, design and
accounting firms: tasks and projects for each client, a weekly timesheet,
unbilled time turned into invoices, a client portal, and a business side
with the books and the bank accounts.

Install Elements and run this scaffold from its page:
https://elements.dev/scaffolds/professional-services

With Elements installed,
`elements create <name> -from=elementscode/scaffold-professional-services`
creates a project from this scaffold.

## Sign-Ins

The app runs at `http://localhost:4000` with no keys, and its database starts
with the demo data of an engineering firm: its clients, projects, tasks,
logged time, invoices, payments and bank transactions, ending on the day the
database is created. Clients use the site at `/` and their portal at
`/portal`. The firm's own people work at `/b`.

Sign in with one click as a demo user: the sign-in page, `/signin`, lists
four on a card. Every demo user's password is `demo-password`.

- Nora Lindqvist, Owner. Roles `staff`, `finance` and `owner`: every page
  under `/b`, with Users and the email pages.
- Samir Haddad, Finance. Roles `staff` and `finance`: the work pages, the
  clients, the invoices, support, the bank accounts, the books and the
  runway.
- Lena Brandt, Engineer. Role `staff`: tasks, projects, the timesheet,
  clients and support.
- Daniel Hollis, Client. Role `client`: the portal, with his company's
  invoices and support requests.

The role names `client`, `finance`, `owner` and `staff` are declared in
`app/migrations/20261225044400-role-names.migration.sql`, which every
environment applies.

## Tour

1. Sign in as Nora Lindqvist. Today, `/b`, shows the billable hours of the
   week, unbilled work, receivables, revenue this month and cash.
2. Time, `/b/work/time`, is the weekly timesheet: pick a task, enter the
   hours, and the page totals the week's billable hours and their amount.
3. Unbilled Work, `/b/work/unbilled`, lists each client's unbilled time.
   "Create invoice" makes a draft invoice from one client's entries.
4. Invoices, `/b/invoices`, lists what clients owe by age. An invoice's page
   sends the invoice, records a payment or voids the invoice, and shows the
   journal entry the invoice posted.
5. Clients, `/b/clients`, lists each client with its hourly rate, payment
   terms, unbilled amount and balance, and filters by status from lead to
   former.
6. Pending Transactions, `/b/books/review`, lists the bank transactions that
   wait for an account. Pick an account for one and approve it to post its
   entry.
7. Statements, `/b/books/statements`, is the income statement and the
   balance sheet for the year to date, by quarter or by month.
8. Sign in as Daniel Hollis. The portal, `/portal`, shows his company's
   open invoices, the status of each project's tasks and his requests.

## Features

- Time into invoices. People log hours on tasks in a weekly timesheet, at
  each client's hourly rate. One button makes a draft invoice from a
  client's unbilled time, and each billed entry is marked as billed.
- Invoices. A numbered invoice with the client's billing address and payment
  terms, emailed with a link the client opens to read it, and a page of
  what each client owes by age.
- Client portal. A client signs in to see the open and paid invoices, the
  status of each project's tasks and the support requests.
- Clients. Each client's status from lead to former, contacts, hourly rate
  and terms, with a CSV import and export. The contact form of the public
  site adds a lead.
- Books. Each invoice, payment, void and bank transaction posts its journal
  entry in the same database transaction as the record, so the invoices
  and the financial statements show the same money. The Books Check page,
  `/b/books/check`, checks every posted transaction.
- Bank accounts. Transactions imported from CSV files, rules that give each
  its account, and reconcile against a statement.
- Runway. Cash, burn, runway and run rate, computed from the books.
- Sign-in. Email and password, a reset link, and a code from an
  authenticator app as a second step.

## Packages

- `@elements/auth`: the users, their roles and the role checks a route calls.
- `@elements/auth-password`: sign in with an email and a password, and the
  reset link.
- `@elements/auth-two-factor`: a code from an authenticator app as a second
  step at sign in.
- `@elements/email`: every email the scaffold sends, with a layout, a log and
  a suppression list.
- `@elements/work-clients`: the clients, with each client's status (lead,
  prospect, customer or former), billing address, hourly rate, payment terms
  and contacts, and an import and an export of both as CSV files. The contact
  form of the home page adds a lead.
- `@elements/work-tasks`: tasks, projects, the weekly timesheet and each
  client's unbilled time.
- `@elements/accounting-invoices`: invoices, the payments received and what
  each client owes.
- `@elements/accounting-ledger`: the double-entry books and the financial
  statements.
- `@elements/bank-feeds`: bank accounts, their transactions, CSV import and
  reconcile.
- `@elements/metrics-cash`: cash, burn, runway and run rate.
- `@elements/community-issues`: client support requests, filed in the portal
  and answered under `/b/support`.
- `@elements/ui`: the templates and styles every page is made of.

## Connections

`setup/packages.ts` has one `configure` call for each package. A package
reports an event by calling a hook, a function passed to its `configure`
call, and the hook calls another package.

- Unbilled time becomes a draft invoice: `createInvoice` of
  `workTasks.configure` calls `createInvoiceFromUnbilled` in
  `app/shared/work/invoicing.ts`.
- An issued invoice posts a journal entry: `onIssued` of
  `accountingInvoices.configure` calls `ledger.postInvoice`.
- A payment posts a receipt: `onPaid` calls `ledger.postReceipt`.
- A void reverses the invoice's entry and makes its time unbilled again:
  `onVoided` calls `ledger.reverse` and `workTasks.releaseBilled`.
- A line removed from a draft makes its time unbilled again: `onLineRemoved`
  calls `workTasks.releaseBilled`.
- Sending an invoice emails the client a link to the invoice's page, the
  route `/pay/:token`: `sendInvoice` calls `email.send`.
- A client's page shows what the client owes, its projects and its unbilled
  time: `amounts` and `sections` of `workClients.configure`.
- A task reads its client's name and hourly rate from the clients: `clients`
  of `workTasks.configure` calls `workClients.listClients`.
- A bank transaction goes to the ledger as an import: `onTransaction` of
  `bankFeeds.configure` is `importBankTransaction` in
  `app/shared/books/bank.ts`.
- The cash metrics read the ledger: `cashByMonth` and `incomeByMonth` of
  `metricsCash.configure`, in `app/shared/metrics/cash.ts`.
- A support request sends its emails: `onOpened` and `onStatusChanged` of
  `communityIssues.configure`, in `app/shared/support/requests.ts`.

## Layout

- `app/routes.ts` lists every route. `index.ts` registers each one and
  schedules the daily check of the books.
- Each page that is not public checks its own roles in its route, with a
  function of `app/shared/guard.ts`, `portalClient()` for a page of the
  portal, or the load function of a package. The test `app/routes.test.ts`
  calls every route with nobody signed in and as a client.
- `app/pages` has one page for each route. A page's template passes the
  package's page the `links` that page leads to, so every address is
  written in the app.
- `setup/packages.ts` has every `configure` call and every hook.
- `app/shared` has the functions the hooks call. `app/shared/guard.ts`
  decides who may do what, with one table of roles for each package, and
  `app/shared/routes.ts` lists the pages a person opens before signing in.
- `app/shared/templates/site-layout/index.ehtml` is the menu of the pages
  under `/b`.
- A full URL is built from `getAppUrl()` and a route of `app/routes.ts` in three
  files: `setup/packages.ts` for the invoice and reset emails,
  `app/shared/support/requests.ts` for the support emails, and
  `app/pages/invoices/invoice/index.ts` for the link a person copies from an
  invoice.
- `app/emails` and `app/jobs` have the emails and the job that sends the
  support emails.
- `app/migrations` has the reference rows and the demo data, and `app/demo`
  has the programs that write the demo data.
- `config.jsoc` has the packages, their settings and the name of each key.

## Keys

The scaffold runs with no keys, and `config.jsoc` reads each key by name.
`config/env/development.env` is tracked by git and holds the development
values of the three signing secrets. A key of a real service, such as
`SMTP_PASSWORD`, goes in `config/env/development.env` for development and in `config/env/production.env`, a file git ignores, for a
deploy.

- Signing secrets. `EMAIL_SIGNING_SECRET` signs unsubscribe links, and
  `INVOICE_TOKEN_SECRET` signs the link a client opens to read an invoice.
  `OWNER_SETUP_SECRET` is the value after `#setup=` in the address that
  creates the owner's account. `config.jsoc` reads each with `env!()`. A deploy must set each to a long
  random value in `config/env/production.env`: the build stops with an
  error that names the variable until it is set.
- Email. In development Elements writes each email to its log, and the Sent
  Email page at `/b/email/messages` lists each message. `EMAIL_LIVE=true`
  with `SMTP_HOST`, `SMTP_USER` and `SMTP_PASSWORD` sends the emails.
- Amazon SES. With `SES_CONFIGURATION_SET` and `SES_SNS_TOPIC_ARN` the
  webhook at `/email/hooks/sns` records each delivery, bounce and complaint
  that Amazon SES reports.
- `DEMO=false` removes the demo users' card from the sign-in page. The card
  is drawn on a local machine, and a deployed app's sign-in page has the
  form alone.
- `PORT` changes the port: `server.port` in `config.jsoc` reads it, and a
  `PORT` line in `config/env/development.env` sets it.

## Sample Data

The demo data is a migration, the file of `app/migrations` whose name ends
`demo-company.migration.sql`, applied in development only. It computes every
date when it is applied, so the firm's history ends on the day the database
is created. The chart of accounts is a second migration, which every
environment applies.

To start again from the demo data, delete the development database and apply
the migrations again:

```bash
elements db reset -force
elements db migrate
```

`app/demo/generate.ts` writes the demo migration, and `app/demo/users.ts`
lists the demo users. The top of `app/demo/generate.ts` says how to
regenerate the migration after a change to either.

## Tests

The build runs the tests on every save, and `elements test` prints the
results. The test files are the `*.test.ts` files of `app/shared`,
`app/demo` and `app/pages`. They cover the invoice made from unbilled time,
the journal entry of each invoice, payment, void and bank transaction, the
rows a client sees in the portal, the lead the home page's form adds, the
support emails, the role tables, the cash metrics and the demo data. See
`elements man tests`.

## Deploy

```bash
elements deploy
```

`elements deploy` copies the app to an Ubuntu machine over SSH, runs the
tests, applies the migrations and serves the app. For the first machine,
follow `elements man deploy/aws`. `elements man deploy` has the rest.

Run `elements deploy domain` in the project, after the machine exists and
before the first deploy. The command gives the app a generated name under
elements.online, so the app is served over HTTPS from its first deploy. For a
domain of your own, see `elements man deploy/domain`.

A deploy reads `config/env/production.env`, a file git ignores. Before the
first deploy, run these three lines from the project folder. Each writes one
signing secret, a long random value, to that file:

```bash Terminal
printf '\nEMAIL_SIGNING_SECRET=%s\n' "$(openssl rand -hex 32)" >> config/env/production.env
printf '\nINVOICE_TOKEN_SECRET=%s\n' "$(openssl rand -hex 32)" >> config/env/production.env
printf '\nOWNER_SETUP_SECRET=%s\n' "$(openssl rand -hex 32)" >> config/env/production.env
```

On Windows, in PowerShell:

```bash Terminal
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Add-Content config/env/production.env ("`nEMAIL_SIGNING_SECRET=" + (($b | ForEach-Object { $_.ToString("x2") }) -join ""))
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Add-Content config/env/production.env ("`nINVOICE_TOKEN_SECRET=" + (($b | ForEach-Object { $_.ToString("x2") }) -join ""))
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Add-Content config/env/production.env ("`nOWNER_SETUP_SECRET=" + (($b | ForEach-Object { $_.ToString("x2") }) -join ""))
```

Email is optional. `EMAIL_LIVE=true` with `SMTP_HOST`, `SMTP_USER` and
`SMTP_PASSWORD` in the same file sends the emails, and `elements man
deploy/email` writes those lines for Amazon SES. `SES_CONFIGURATION_SET` and
`SES_SNS_TOPIC_ARN` record each delivery, bounce and complaint.

The demo migration applies in development only, so a deploy starts with the
chart of accounts and the role names. After the deploy, open
`/signup#setup=<the value of OWNER_SETUP_SECRET>` once and create your
account. That account is the owner.

## Changes

The code is yours to change, with an agent or by hand.

- `elements package search payroll` finds the packages for a feature before
  you write the feature, and `elements package show @elements/payroll`
  prints a package's README.
- `elements install @elements/payroll` adds a package. Then add its
  `configure` call to `setup/packages.ts` and its pages to `app/routes.ts`.
- `elements man` lists the manual's pages, and `elements man start/packages`
  says how to connect two packages.

## Support

Questions go to support@elements.dev. The other scaffolds are at
[elements.dev/scaffolds](https://elements.dev/scaffolds).

## License

MIT. See `LICENSE`.
