import { test, equal, throws } from "@elements/app";
import * as auth from "@elements/auth";
import * as communityIssues from "@elements/community-issues";
import type { Request, Response } from "@elements/app";
import type { IssuesRequest } from "@elements/community-issues";
import { CommunityIssuesAction, IssueVisibility } from "@elements/community-issues/models";
import type { Issue } from "@elements/community-issues/models";
import portalRequest from "#app/pages/portal/issue";
import { authorizeCommunityIssues } from "#app/shared/guard";
import { signInAs, testClient } from "#app/shared/work/fixtures";
import { supportAssignees, supportPerson } from "./requests";

function statusOf(call: () => unknown): number | undefined {
  return (throws(call) as Error & { statusCode?: number }).statusCode;
}

/* A user with some roles. The email is the name with the test's own domain. */
function person(name: string, roles: string[]): string {
  return auth.createUser({ email: `${name}@support-test.example`, name, roles }).id;
}

/* A user who is a client's own: finance saves the client with the user's id. */
function clientUser(name: string): string {
  const userId = person(name, ["client"]);

  signInAs("finance@support-test.example", ["staff", "finance"]);
  testClient(`${name} and Sons`, userId);

  return userId;
}

/* What the package tells the hook of a stored request: its number and the row's own values. */
function aboutOf(issue: Issue): Partial<IssuesRequest> {
  return {
    issueNumber: issue.number,
    issue: {
      number: issue.number,
      submitterUserId: issue.submitterUserId,
      source: issue.source,
      visibility: issue.visibility,
    },
  };
}

/* The request the portal's page of a request is opened with. */
function pageRequest(number: number): Request {
  const address = `/portal/requests/${number}`;
  const params = { number: String(number) };

  return {
    method: "GET",
    url: address,
    originalUrl: address,
    parsedUrl: new URL(address, "http://localhost"),
    headers: {},
    query: {},
    path: params,
    params,
  } as unknown as Request;
}

/* The error a call throws, as a caller can tell one from another. */
function answerOf(call: () => unknown): { name: string; status: number | undefined; message: string } {
  const error = throws(call) as Error & { statusCode?: number };

  return { name: error.constructor.name, status: error.statusCode, message: error.message };
}

/* What the portal's page of a request answers: "answered", or the status of the error it threw. */
function statusOfPage(number: number): string {
  try {
    portalRequest(pageRequest(number), {} as Response);
  } catch (error) {
    return String((error as { statusCode?: number }).statusCode ?? error);
  }

  return "answered";
}

test("client support", () => {
  test("a client files, reads and replies, and is refused triage", () => {
    auth.signIn(clientUser("client"));

    equal(authorizeCommunityIssues(CommunityIssuesAction.Create), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Read), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Comment), true);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Triage)), 403);
  });

  test("a signed-in user who is no client's own and not staff is refused every action with 403", () => {
    auth.signIn(person("nobody", ["client"]));

    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Create)), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read)), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Comment)), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Triage)), 403);

    auth.signIn(person("norole", []));

    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read)), 403);
  });

  test("the hook compares the stored request with the signed-in client: another client's is refused, public or private", () => {
    const mine = clientUser("mine");
    const other = clientUser("other");

    const issue = communityIssues.openIssue({ title: "Stamped copies of the permit set", submitterUserId: mine });

    const open = communityIssues.openIssue({
      title: "A request anyone may read",
      submitterUserId: mine,
      visibility: IssueVisibility.Public,
    });

    auth.signIn(mine);

    equal(authorizeCommunityIssues(CommunityIssuesAction.Read, aboutOf(issue)), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Comment, aboutOf(issue)), true);

    auth.signIn(other);

    // The hook's refusal is a 403. The package turns it into the 404 of a
    // number no request has, which the tests of the portal's page check.
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read, aboutOf(issue))), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Comment, aboutOf(issue))), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read, aboutOf(open))), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Comment, aboutOf(open))), 403);

    // A number with no stored request beside it, and a reply with none, are
    // not the client's own either.
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read, { issueNumber: issue.number })), 403);
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Comment, { comment: { id: "1", authorUserId: other } })), 403);

    auth.signIn(person("engineer", ["staff"]));

    equal(authorizeCommunityIssues(CommunityIssuesAction.Read, aboutOf(issue)), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Triage, aboutOf(issue)), true);
  });

  test("the portal's page of a request opens for the client who filed it and is a 404 for another client", () => {
    const mine = clientUser("mine");
    const other = clientUser("other");

    const issue = communityIssues.openIssue({ title: "Stamped copies of the permit set", submitterUserId: mine });

    const open = communityIssues.openIssue({
      title: "A request anyone may read",
      submitterUserId: mine,
      visibility: IssueVisibility.Public,
    });

    auth.signIn(mine);

    equal(statusOfPage(issue.number), "answered");

    auth.signIn(other);

    equal(statusOfPage(issue.number), "404");
    equal(statusOfPage(open.number), "404");
    equal(statusOfPage(999999), "404");
  });

  test("another client's request answers exactly as a number no request has: the same error, the same words", () => {
    const mine = clientUser("mine");
    const other = clientUser("other");

    const issue = communityIssues.openIssue({ title: "Stamped copies of the permit set", submitterUserId: mine });

    auth.signIn(other);

    const stored = answerOf(() => portalRequest(pageRequest(issue.number), {} as Response));
    const missing = answerOf(() => portalRequest(pageRequest(999999), {} as Response));

    equal(stored, missing);
    equal(stored.name, "NotFoundError");
    equal(stored.status, 404);

    // The package asks the hook again with no stored request when the hook
    // refuses a stored one. The hook's answer with none is the same whoever
    // filed the request the first call was about.
    equal(authorizeCommunityIssues(CommunityIssuesAction.Read, {}), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Comment, {}), true);

    auth.signIn(mine);

    equal(authorizeCommunityIssues(CommunityIssuesAction.Read, {}), true);
    equal(authorizeCommunityIssues(CommunityIssuesAction.Comment, {}), true);
  });

  test("filing a request for another person is refused for everyone, staff and the owner too", () => {
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.SubmitForOthers)), 403);

    auth.signIn(clientUser("client"));

    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.SubmitForOthers)), 403);

    auth.signIn(person("everything", ["staff", "finance", "owner"]));

    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.SubmitForOthers)), 403);
  });

  test("nobody signed in is refused every action with 401", () => {
    for (const action of [
      CommunityIssuesAction.Read,
      CommunityIssuesAction.Create,
      CommunityIssuesAction.Comment,
      CommunityIssuesAction.Triage,
    ]) {
      equal(statusOf(() => authorizeCommunityIssues(action)), 401);
      equal(statusOf(() => authorizeCommunityIssues(action, { issueNumber: 1 })), 401);
    }
  });

  test("staff triage, and nobody signed in is refused with 401", () => {
    equal(statusOf(() => authorizeCommunityIssues(CommunityIssuesAction.Read)), 401);

    auth.signIn(person("engineer", ["staff"]));

    equal(authorizeCommunityIssues(CommunityIssuesAction.Triage), true);
  });

  test("a request is private: its client and staff read it, and another client cannot", () => {
    const mine = person("mine", ["client"]);
    const other = person("other", ["client"]);
    const staff = person("staff", ["staff"]);

    const issue = communityIssues.openIssue({
      title: "Stamped copies of the permit set",
      submitterUserId: mine,
    });

    equal(issue.visibility, IssueVisibility.Private);
    equal(communityIssues.findIssue(issue.number, { userId: mine, staff: false }).id, issue.id);
    equal(communityIssues.findIssue(issue.number, { userId: staff, staff: true }).id, issue.id);
    equal(statusOf(() => communityIssues.findIssue(issue.number, { userId: other, staff: false })), 404);
    equal(communityIssues.listIssues({}, { userId: other, staff: false }).some((each) => each.id === issue.id), false);
  });

  test("the firm's people carry the staff badge and can be assigned, and a client neither", () => {
    const staff = person("lena", ["staff"]);
    const client = person("daniel", ["client"]);

    equal(supportPerson(staff), { name: "lena", badge: "Staff" });
    equal(supportPerson(client), { name: "daniel", badge: null });
    equal(supportAssignees().some((each) => each.id === staff), true);
    equal(supportAssignees().some((each) => each.id === client), false);
  });
});
