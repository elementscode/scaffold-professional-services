import { getAppUrl } from "@elements/app";
import * as auth from "@elements/auth";
import * as communityIssues from "@elements/community-issues";
import type { Assignee, Issue, IssueStatus, Person } from "@elements/community-issues/models";
import { SendSupportEmailJob } from "#app/jobs/send-support-email";
import { isStaff } from "#app/shared/routes";

/*
 * Client support. The issues package holds the requests, and it knows no
 * users and sends no email. These functions give it the firm's people and
 * clients, and email the person who filed a request when the request is
 * received and when its status changes. setup/packages.ts passes them as
 * hooks.
 */

/** The badge beside the name of one of the firm's own people on a request. */
const STAFF_BADGE = "Staff";

/**
 * The name of a user for the request pages, with a badge for the firm's
 * own people.
 *
 * @server
 */
export function supportPerson(userId: string): Person | null {
  const user = auth.findUser(userId);

  if (!user) {
    return null;
  }

  return {
    name: user.name || user.email,
    badge: isStaff(user.roles) ? STAFF_BADGE : null,
  };
}

/**
 * The people a request can be assigned to: every user with the staff role.
 *
 * @server
 */
export function supportAssignees(): Assignee[] {
  return auth
    .listUsers()
    .filter((user) => isStaff(user.roles))
    .map((user) => ({ id: user.id, name: user.name || user.email }));
}

/* Who an email about a request goes to, and the page its link opens. */
interface Recipient {
  to: string;
  userId: string | null;
  url: string;
}

/*
 * The person who filed a request. A client follows the request in the
 * portal and cannot open the business application, so the link in a
 * client's email opens the portal's page of the request. Null for a
 * submitter who has no address.
 */
function recipientOf(issue: Issue): Recipient | null {
  // The two pages of a request that index.ts routes.
  const staffUrl = `${getAppUrl()}/b/support/${issue.number}`;
  const portalUrl = `${getAppUrl()}/portal/requests/${issue.number}`;

  if (issue.submitterUserId === null) {
    const to = issue.submitterEmail;

    return to === null ? null : { to, userId: null, url: staffUrl };
  }

  const user = auth.findUser(issue.submitterUserId);

  if (!user) {
    return null;
  }

  return {
    to: user.email,
    userId: user.id,
    url: isStaff(user.roles) ? staffUrl : portalUrl,
  };
}

/**
 * A request was filed. The person who filed it is emailed its number and
 * the link to its page. The email is a job, scheduled in the transaction
 * that saves the request.
 *
 * @server
 */
export function onRequestOpened(issue: Issue): void {
  const recipient = recipientOf(issue);

  if (recipient === null) {
    return;
  }

  new SendSupportEmailJob({
    to: recipient.to,
    userId: recipient.userId,
    key: `support-received:${issue.id}`,
    received: communityIssues.issueReceivedData(issue, recipient.url),
  }).schedule();
}

/**
 * The status of a request changed. The person who filed it is emailed the
 * new status, unless they made the change themselves.
 *
 * @server
 */
export function onRequestStatusChanged(issue: Issue, from: IssueStatus, byUserId: string | null): void {
  if (byUserId !== null && byUserId === issue.submitterUserId) {
    return;
  }

  const recipient = recipientOf(issue);

  if (recipient === null) {
    return;
  }

  new SendSupportEmailJob({
    to: recipient.to,
    userId: recipient.userId,
    key: `support-status:${issue.id}:${Date.now()}`,
    statusChanged: communityIssues.issueStatusChangedData(issue, from, recipient.url),
  }).schedule();
}
