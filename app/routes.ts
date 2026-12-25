import type { Router } from "@elements/app";
import { router as emailRouter } from "@elements/email/router";
import * as emails from "#app/dev/emails";
import home from "#app/pages/home";
import journal from "#app/pages/books/journal";
import equation from "#app/pages/books/equation";
import transaction from "#app/pages/books/transaction";
import accounts from "#app/pages/books/accounts";
import account from "#app/pages/books/account";
import statements from "#app/pages/books/statements";
import compare from "#app/pages/books/compare";
import review from "#app/pages/books/review";
import rules from "#app/pages/books/rules";
import booksCheck from "#app/pages/books/books-check";
import supportIssues from "#app/pages/support/issues";
import supportIssue from "#app/pages/support/issue";
import supportNewIssue from "#app/pages/support/new-issue";
import supportMyIssues from "#app/pages/support/my-issues";
import supportLabels from "#app/pages/support/labels";
import portalRequests from "#app/pages/portal/my-issues";
import portalRequest from "#app/pages/portal/issue";
import portalNewRequest from "#app/pages/portal/new-issue";
import users from "#app/pages/users";
import emailMessages from "#app/pages/email/messages";
import emailSuppressions from "#app/pages/email/suppressions";
import emailUnsubscribe from "#app/pages/email/unsubscribe";
import metricsRunway from "#app/pages/metrics/runway";
import today from "#app/pages/today";
import clients from "#app/pages/clients/list";
import client from "#app/pages/clients/client";
import clientsImport from "#app/pages/clients/import";
import contacts from "#app/pages/clients/contacts";
import contact from "#app/pages/clients/contact";
import tasks from "#app/pages/work/tasks";
import task from "#app/pages/work/task";
import projects from "#app/pages/work/projects";
import project from "#app/pages/work/project";
import time from "#app/pages/work/time";
import unbilled from "#app/pages/work/unbilled";
import invoices from "#app/pages/invoices/list";
import invoice from "#app/pages/invoices/invoice";
import pay from "#app/pages/pay";
import portal from "#app/pages/portal/home";
import portalInvoice from "#app/pages/portal/invoice";
import continueSignIn from "#app/pages/sign-in/continue";
import signIn from "#app/pages/sign-in";
import signUp from "#app/pages/sign-up";
import forgot from "#app/pages/forgot-password";
import reset from "#app/pages/reset-password";
import twoFactorCode from "#app/pages/two-factor";
import twoFactorSetup from "#app/pages/account/two-factor-setup";
import bankAccounts from "#app/pages/bank/accounts";
import bankAccount from "#app/pages/bank/account";
import bankReconcile from "#app/pages/bank/reconcile";
import bankStatement from "#app/pages/bank/statement";

/**
 * One route of the app, as `app.route()` takes it: an address and the page
 * or the package's router that answers it.
 */
export type AppRoute = Extract<Parameters<Router["route"]>[0], { path: string }>;

/**
 * Every route of the app, in the order the router matches them. index.ts
 * registers each one, and app/routes.test.ts calls each one with nobody
 * signed in and as a client, without the middleware, so a route added here
 * with no check of its own fails that test until it has one or is listed
 * there as a public page.
 *
 * @server
 */
export const ROUTES: AppRoute[] = [
  // The public site.
  { path: "/", handler: home },
  { path: "/pay/:token", handler: pay },
  { path: "/portal", handler: portal },
  { path: "/portal/invoices/:id", handler: portalInvoice },
  { path: "/portal/requests", handler: portalRequests },
  { path: "/portal/requests/new", handler: portalNewRequest },
  { path: "/portal/requests/:number", handler: portalRequest },

  // A reader of an email opens its unsubscribe link, and a mail program
  // posts to the same address. Amazon SNS posts delivery, bounce and
  // complaint notifications to the webhook.
  { path: "/email/unsubscribe/:token", handler: emailUnsubscribe },
  { path: "/email/hooks/*", handler: emailRouter },

  // Signing in.
  { path: "/account", handler: continueSignIn },
  { path: "/signin", handler: signIn },
  { path: "/signup", handler: signUp },
  { path: "/signin/continue", handler: continueSignIn },
  { path: "/password/forgot", handler: forgot },
  { path: "/password/reset/:token", handler: reset },
  { path: "/signin/verify", handler: twoFactorCode },
  { path: "/account/twofactor", handler: twoFactorSetup },

  // The business application.
  { path: "/b", handler: today },
  { path: "/b/work/tasks", handler: tasks },
  { path: "/b/work/tasks/:id", handler: task },
  { path: "/b/work/projects", handler: projects },
  { path: "/b/work/projects/:id", handler: project },
  { path: "/b/work/time", handler: time },
  { path: "/b/work/unbilled", handler: unbilled },
  { path: "/b/clients", handler: clients },
  { path: "/b/clients/import", handler: clientsImport },
  { path: "/b/clients/:id", handler: client },
  { path: "/b/contacts", handler: contacts },
  { path: "/b/contacts/:id", handler: contact },
  { path: "/b/invoices", handler: invoices },
  { path: "/b/invoices/:id", handler: invoice },
  { path: "/b/support", handler: supportIssues },
  { path: "/b/support/new", handler: supportNewIssue },
  { path: "/b/support/mine", handler: supportMyIssues },
  { path: "/b/support/labels", handler: supportLabels },
  { path: "/b/support/:number", handler: supportIssue },
  { path: "/b/users", handler: users },
  { path: "/b/email/messages", handler: emailMessages },
  { path: "/b/email/suppressions", handler: emailSuppressions },
  { path: "/b/metrics/runway", handler: metricsRunway },
  { path: "/b/bank", handler: bankAccounts },
  { path: "/b/bank/accounts/:id", handler: bankAccount },
  { path: "/b/bank/reconcile", handler: bankReconcile },
  { path: "/b/bank/reconcile/:statementId", handler: bankStatement },
  { path: "/b/books/journal", handler: journal },
  { path: "/b/books/equation", handler: equation },
  { path: "/b/books/transactions/:reference", handler: transaction },
  { path: "/b/books/accounts", handler: accounts },
  { path: "/b/books/accounts/:code", handler: account },
  { path: "/b/books/statements", handler: statements },
  { path: "/b/books/statements/compare", handler: compare },
  { path: "/b/books/review", handler: review },
  { path: "/b/books/rules", handler: rules },
  { path: "/b/books/check", handler: booksCheck },];

/**
 * A preview of each email, with sample values. index.ts registers these on
 * a local machine only, and each asks for the staff role.
 *
 * @server
 */
export const DEV_ROUTES: AppRoute[] = [
  { path: "/dev/emails/invoice", handler: emails.invoice },
  { path: "/dev/emails/reset", handler: emails.reset },
  { path: "/dev/emails/issue/received", handler: emails.issueReceived },
  { path: "/dev/emails/issue/status", handler: emails.issueStatusChanged },
];
