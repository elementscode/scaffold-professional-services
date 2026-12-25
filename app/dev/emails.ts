import { Request } from "@elements/app";
import { IssueStatus } from "@elements/community-issues/models";
import * as email from "@elements/email";
import InvoiceEmail from "#app/emails/invoice";
import IssueReceivedEmail from "#app/emails/issue-received";
import IssueStatusChangedEmail from "#app/emails/issue-status-changed";
import ResetEmail from "#app/emails/reset";
import { requireStaff } from "#app/shared/guard";

/*
 * A preview of each email the app sends, with sample values, so an email
 * is looked at in a browser before any is sent. index.ts routes them at
 * /dev/emails/<name> on a local machine only, and each asks for the staff
 * role.
 */

export function invoice(req: Request) {
  requireStaff();

  return new InvoiceEmail({
    layout: email.layoutData(),
    data: {
      to: "accounts@example.com",
      name: "Ada Example",
      subject: "Invoice INV-0042 from Professional Services",
      summary: "Invoice INV-0042 from Professional Services is for $4,250.00, due Jan 22, 2027.",
      token: "sample",
      invoiceId: "0195f3a0-0000-7000-8000-000000000001",
      idempotencyKey: "invoice:sample",
    },
    url: "/pay/sample",
  });
}

export function reset(req: Request) {
  requireStaff();

  return new ResetEmail({
    layout: email.layoutData(),
    data: {
      to: "ada@example.com",
      name: "Ada Example",
      subject: "Reset your password",
      token: "sample",
      minutes: 60,
      userId: "0195f3a0-0000-7000-8000-000000000002",
      resetId: "0195f3a0-0000-7000-8000-000000000003",
    },
    url: "/password/reset/sample",
  });
}

export function issueReceived(req: Request) {
  requireStaff();

  return new IssueReceivedEmail({
    layout: email.layoutData(),
    data: {
      to: null,
      submitterUserId: "0195f3a0-0000-7000-8000-000000000002",
      name: "Ada Example",
      subject: "We received your issue #12",
      number: 12,
      title: "Stamped drawings for the permit set",
      url: "/portal/requests/12",
    },
  });
}

export function issueStatusChanged(req: Request) {
  requireStaff();

  return new IssueStatusChangedEmail({
    layout: email.layoutData(),
    data: {
      to: null,
      submitterUserId: "0195f3a0-0000-7000-8000-000000000002",
      name: "Ada Example",
      subject: "Issue #12 is now in progress",
      number: 12,
      title: "Stamped drawings for the permit set",
      url: "/portal/requests/12",
      status: IssueStatus.InProgress,
      statusName: "In progress",
      fromStatusName: "Open",
      closeReasonName: null,
    },
  });
}
