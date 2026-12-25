import { test, equal, throws } from "@elements/app";
import type { Request, Response } from "@elements/app";
import * as accountingInvoices from "@elements/accounting-invoices";
import { PaymentMethod } from "@elements/accounting-invoices/models";
import * as auth from "@elements/auth";
import * as communityIssues from "@elements/community-issues";
import { IssueVisibility } from "@elements/community-issues/models";
import requestPage from "@elements/community-issues/pages/issue";
import myRequests from "@elements/community-issues/pages/my-issues";
import * as workTasks from "@elements/work-tasks";
import { signInAs, signInFinance, testClient, testWork } from "./fixtures";
import { createInvoiceFromUnbilled } from "./invoicing";
import { portalBusiness, portalData, portalInvoice, portalNewRequest, portalRequests } from "./portal";

const TODAY = "2026-12-20";

/* Two clients, each with a user and one sent invoice. Returns the two invoice ids. */
function twoClients(): { mine: string; theirs: string; myDraft: string } {
  const financeId = signInFinance();
  const me = auth.createUser({ email: "me@client-one.example", name: "Me", roles: ["client"] });
  const them = auth.createUser({ email: "them@client-two.example", name: "Them", roles: ["client"] });
  const one = testClient("Client One", me.id);
  const two = testClient("Client Two", them.id);

  testWork(one, financeId);
  testWork(two, financeId);

  const mine = createInvoiceFromUnbilled(one.id, workTasks.unbilledLines(one.id), "2026-12-01");
  const theirs = createInvoiceFromUnbilled(two.id, workTasks.unbilledLines(two.id), "2026-12-01");

  accountingInvoices.issueInvoice(mine.id, "2026-12-01");
  accountingInvoices.issueInvoice(theirs.id, "2026-12-01");

  const task = workTasks.listTasks({ clientId: one.id })[0];

  workTasks.recordTime({ taskId: task.id, userId: financeId, workedOn: "2026-12-10", minutes: 60 });

  const myDraft = createInvoiceFromUnbilled(one.id, workTasks.unbilledLines(one.id), "2026-12-15");

  auth.signIn(me.id);

  return { mine: mine.id, theirs: theirs.id, myDraft: myDraft.id };
}

/* A request for a page of the portal, as its load function receives it. */
function pageRequest(address: string, params: Record<string, string>): Request {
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

/* The names of an object's fields, in order: "id,number". */
function keysOf(value: object): string {
  return Object.keys(value).sort().join();
}

/* What an invoice of the portal's two lists holds: what a row draws. */
const INVOICE_ROW_KEYS = "balanceCents,dueOn,id,issuedOn,number,paidCents,paidOn,status,totalCents";

/* What the portal's page of one invoice holds: what its sheet prints. */
const INVOICE_KEYS = [
  "balanceCents",
  "billToCity",
  "billToCountry",
  "billToEmail",
  "billToLine1",
  "billToLine2",
  "billToName",
  "billToPostalCode",
  "billToRegion",
  "currency",
  "dueOn",
  "issuedOn",
  "lines",
  "notes",
  "number",
  "paidCents",
  "paidOn",
  "payments",
  "status",
  "totalCents",
].join();

const LINE_KEYS = "amountCents,description,position,quantity,unitPriceCents";

/* What a row of the portal's list of requests holds. */
const REQUEST_ROW_KEYS = "commentCount,isPrivate,isRemoved,labels,number,openedAgo,statusName,statusTone,submitterName,title,updatedAgo";

/* What the portal's page of one request holds about the request. */
const REQUEST_KEYS = [
  "assignee",
  "assigneeUserId",
  "body",
  "canClose",
  "canComment",
  "canEdit",
  "canTriage",
  "closeReason",
  "commentCount",
  "isEdited",
  "isRemoved",
  "labels",
  "number",
  "openedAgo",
  "removedReason",
  "sourceName",
  "status",
  "statusName",
  "statusTone",
  "steps",
  "submitter",
  "timeline",
  "title",
  "updatedAgo",
  "visibility",
].join();

function statusOf(call: () => unknown): number | undefined {
  return (throws(call) as Error & { statusCode?: number }).statusCode;
}

test("the client portal", () => {
  test("a client sees their own sent invoices and what they owe", () => {
    const ids = twoClients();
    const data = portalData(TODAY);

    equal(data.clientName, "Client One");
    equal(data.open.map((invoice) => invoice.id), [ids.mine]);
    equal(data.owedCents, 76000);
    equal(data.paid, []);
  });

  test("a client's own invoice opens", () => {
    const ids = twoClients();

    equal(portalInvoice(ids.mine, TODAY).number, accountingInvoices.findInvoice(ids.mine).number);
  });

  test("another client's invoice is a 404", () => {
    const ids = twoClients();

    equal(statusOf(() => portalInvoice(ids.theirs, TODAY)), 404);
  });

  test("a client's own draft is a 404: it has not been sent", () => {
    const ids = twoClients();

    equal(statusOf(() => portalInvoice(ids.myDraft, TODAY)), 404);
  });

  test("the portal shows the titles and status of work, and nothing else about it", () => {
    twoClients();

    const data = portalData(TODAY);
    const tasks = data.work.flatMap((group) => group.tasks);

    equal(data.work.map((group) => group.name).sort(), ["Mill Street retrofit", "Other work"]);
    equal(tasks.map((task) => Object.keys(task).sort().join()), ["status,title", "status,title"]);
  });

  test("no page of the portal holds a second client's project, task, time, invoice or request", () => {
    const financeId = signInFinance();
    const me = auth.createUser({ email: "me@client-one.example", name: "Me", roles: ["client"] });
    const them = auth.createUser({ email: "them@client-two.example", name: "Them", roles: ["client"] });
    const one = testClient("Client One", me.id);
    const two = testClient("Zebra Wharf Partners", them.id);

    testWork(one, financeId);

    // The second client's work, each row with a word no row of the first has.
    const project = workTasks.saveProject({ clientId: two.id, name: "Zebra pier survey", rateCents: 20000 });
    const inProject = workTasks.saveTask({ clientId: two.id, projectId: project.id, title: "Zebra load test" });
    const outside = workTasks.saveTask({ clientId: two.id, title: "Zebra site walk" });

    workTasks.recordTime({ taskId: inProject.id, userId: financeId, workedOn: "2026-11-03", minutes: 77, note: "Zebra hours" });
    workTasks.recordTime({ taskId: outside.id, userId: financeId, workedOn: "2026-11-04", minutes: 33, note: "Zebra walk" });

    const theirs = createInvoiceFromUnbilled(two.id, workTasks.unbilledLines(two.id), "2026-12-01");

    accountingInvoices.issueInvoice(theirs.id, "2026-12-01");

    const request = communityIssues.openIssue({ title: "Zebra drawings, please", submitterUserId: them.id });

    const publicRequest = communityIssues.openIssue({
      title: "Zebra question anyone may read",
      submitterUserId: them.id,
      visibility: IssueVisibility.Public,
    });

    auth.signIn(me.id);

    const home = JSON.stringify(portalData(TODAY));
    const requests = JSON.stringify(myRequests(pageRequest("/portal/requests", {}), {} as Response));

    // Each id of the second client, and each word only its rows have.
    const absent = [
      "zebra",
      two.id,
      project.id,
      inProject.id,
      outside.id,
      theirs.id,
      ...theirs.lines.map((line) => line.id),
      request.id,
      publicRequest.id,
      them.id,
      "them@client-two.example",
    ];

    for (const text of absent) {
      equal(home.toLowerCase().includes(text.toLowerCase()), false, `the portal's home page holds ${text}`);
      equal(requests.toLowerCase().includes(text.toLowerCase()), false, `the portal's requests page holds ${text}`);
    }

    equal(home.includes("Mill Street retrofit"), true);
    equal(statusOf(() => portalInvoice(theirs.id, TODAY)), 404);

    for (const number of [request.number, publicRequest.number]) {
      const page = pageRequest(`/portal/requests/${number}`, { number: String(number) });

      equal(statusOf(() => requestPage(page, {} as Response)), 404);
    }

    // The second client sees their own, so the rows were there to be found.
    auth.signIn(them.id);

    equal(JSON.stringify(portalData(TODAY)).includes("Zebra load test"), true);
    equal(JSON.stringify(myRequests(pageRequest("/portal/requests", {}), {} as Response)).includes("Zebra drawings, please"), true);
    equal(JSON.stringify(portalData(TODAY)).includes("Mill Street retrofit"), false);
  });

  test("each page of the portal holds the fields it draws and no other", () => {
    const ids = twoClients();
    const me = auth.findUserByEmail("me@client-one.example")!;

    // A payment with a note the firm wrote for itself, which leaves a balance.
    signInAs("finance-test@example.com", ["staff", "finance"]);

    accountingInvoices.recordPayment({
      invoiceId: ids.mine,
      amountCents: 10000,
      method: PaymentMethod.Check,
      paidOn: "2026-12-05",
      note: "Check 4410, chased twice",
    });

    auth.signIn(me.id);

    const home = portalData(TODAY);

    equal(keysOf(home), "clientName,contactName,open,owedCents,paid,today,work");
    equal(home.open.map(keysOf), [INVOICE_ROW_KEYS]);
    equal(home.work.map(keysOf), ["name,status,tasks", "name,status,tasks"]);
    equal(home.work.flatMap((group) => group.tasks).map(keysOf), ["status,title", "status,title"]);

    const invoice = portalInvoice(ids.mine, TODAY);

    equal(keysOf(invoice), INVOICE_KEYS);
    equal(invoice.lines.map(keysOf), [LINE_KEYS, LINE_KEYS]);
    equal(invoice.payments.map(keysOf), ["amountCents,method,paidOn"]);
    equal(JSON.stringify(invoice).includes("chased twice"), false);
    equal(keysOf(portalBusiness()), "email,lines,name,phone");

    // The request pages: the portal's own fields around the rows the issues package draws.
    const request = communityIssues.openIssue({ title: "Drawings, please", submitterUserId: me.id });
    const list = portalRequests(pageRequest("/portal/requests", {}), {} as Response);

    equal(keysOf(list), "canCreate,closed,open,signedIn,title");
    equal(keysOf(list.open), "page,pageCount,rows,total");
    equal(keysOf(list.closed), "page,pageCount,rows,total");
    equal(list.open.rows.map(keysOf), [REQUEST_ROW_KEYS]);
    equal(keysOf(portalNewRequest(pageRequest("/portal/requests/new", {}), {} as Response)), "signedIn,title,visibility");

    const address = `/portal/requests/${request.number}`;
    const one = requestPage(pageRequest(address, { number: String(request.number) }), {} as Response);

    equal(keysOf(one), "assignees,key,labels,signedIn,title,view");
    equal(keysOf(one.view), REQUEST_KEYS);
    equal([one.assignees, one.labels, one.view.assigneeUserId], [[], [], ""]);

    // The rest is paid, so the invoice moves to the paid list.
    signInAs("finance-test@example.com", ["staff", "finance"]);
    accountingInvoices.recordPayment({ invoiceId: ids.mine, amountCents: 66000, method: PaymentMethod.Check, paidOn: "2026-12-06" });
    auth.signIn(me.id);

    equal(portalData(TODAY).paid.map(keysOf), [INVOICE_ROW_KEYS]);
  });

  test("a person on staff has no client and is refused with 403", () => {
    twoClients();
    signInAs("engineer@example.com", ["staff"]);

    equal(statusOf(() => portalData(TODAY)), 403);
  });
});
