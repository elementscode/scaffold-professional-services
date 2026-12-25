import { Job } from "@elements/app";
import type { IssueReceivedData, IssueStatusChangedData } from "@elements/community-issues/models";
import * as email from "@elements/email";
import { MessageKind } from "@elements/email/models";
import IssueReceivedEmail from "#app/emails/issue-received";
import IssueStatusChangedEmail from "#app/emails/issue-status-changed";

/** One email about a support request. */
export interface SendSupportEmailJobFields {
  /** The address of the person who filed the request. */
  to: string;

  /** That person's user id, or null for a person with no account. */
  userId: string | null;

  /** The key of this one email. A second run of the job sends nothing. */
  key: string;

  /** The data of the email that says the request was received. */
  received?: IssueReceivedData;

  /** The data of the email that says the request's status changed. */
  statusChanged?: IssueStatusChangedData;
}

/**
 * Sends the person who filed a support request one email: that the request
 * was received, or that its status changed. The hooks of the issues package
 * run inside the transaction that writes the request, and they schedule this
 * job there, so the email goes out only after the request is saved.
 */
export class SendSupportEmailJob extends Job<SendSupportEmailJobFields> {
  static maxAttempts = 5;

  run() {
    const { to, userId, key, received, statusChanged } = this.fields;
    const layout = email.layoutData();

    if (received) {
      email.send({
        to,
        subject: received.subject,
        body: new IssueReceivedEmail({ layout, data: received }),
        kind: MessageKind.Transactional,
        userId: userId ?? undefined,
        idempotencyKey: key,
      });
    }

    if (statusChanged) {
      email.send({
        to,
        subject: statusChanged.subject,
        body: new IssueStatusChangedEmail({ layout, data: statusChanged }),
        kind: MessageKind.Transactional,
        userId: userId ?? undefined,
        idempotencyKey: key,
      });
    }
  }
}
