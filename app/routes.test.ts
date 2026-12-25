import { randomUUID } from "node:crypto";
import { Request, Response, Router, isDeployMachine, test, assert, equal } from "@elements/app";
import * as auth from "@elements/auth";
import { gate, hasRoute } from "#app/shared/gate";
import { isPublic } from "#app/shared/routes";
import { signInAs, testClient } from "#app/shared/work/fixtures";
import { DEV_ROUTES, ROUTES } from "./routes";

/*
 * Every route of the app is called here without the middleware, with nobody
 * signed in, as a client and as a person on staff. A route is refused
 * unless it is in one of the lists below, so a route added to app/routes.ts
 * with no check of its own fails this file.
 */

/* The pages anyone opens. Each is also a public path of the middleware. */
const PUBLIC_ROUTES = [
  "/",
  "/pay/:token",
  "/email/unsubscribe/:token",
  "/account",
  "/signin",
  "/signup",
  "/signin/continue",
  "/signin/verify",
  "/password/forgot",
  "/password/reset/:token",
];

/* The email package's router. Its one route is the webhook Amazon SNS
   posts to, which checks Amazon's signature and no session. */
const PACKAGE_ROUTERS = [
  "/email/hooks/*",
];

/* The pages any signed-in person opens, with no role. */
const SIGNED_IN_ROUTES = [
  "/account/twofactor",
];

/* The client portal: for a signed-in user who is a client's own, found by
   the user id stored on the client. */
const PORTAL_ROUTES = [
  "/portal",
  "/portal/invoices/:id",
  "/portal/requests",
  "/portal/requests/new",
  "/portal/requests/:number",
];

const ALL = [...ROUTES, ...DEV_ROUTES];

/* The text of a row id that no row has. */
const SAMPLE_ID = "00000000-0000-7000-8000-000000000001";

/* A sample value for a route's parameter: the text of an id for ":id", and
   "1" for every other. A package's page answers 404 for an ":id" that is
   not the text of an id before it asks who is signed in, so a route is
   asked with an id its page reads. */
function sampleValue(name: string): string {
  return name === ":id" ? SAMPLE_ID : "1";
}

/* A route's address with a sample value for each parameter: "/b/support/1". */
function sampleOf(path: string): string {
  return path.replace(/:[a-zA-Z]+/g, sampleValue);
}

/* A request for a route, as its handler receives it. */
function requestFor(path: string): Request {
  const params: Record<string, string> = {};

  for (const name of path.match(/:[a-zA-Z]+/g) ?? []) {
    params[name.slice(1)] = sampleValue(name);
  }

  const address = sampleOf(path);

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

/* What a route answered when called directly: the status of the error it
   threw, or "answered" when it returned a page or sent the visitor on. */
async function answerOf(path: string): Promise<string> {
  const route = ALL.find((each) => each.path === path);

  if (!route || route.handler instanceof Router || typeof route.handler !== "function") {
    return "no page";
  }

  const response = {
    status(): unknown {
      return response;
    },
    setHeader(): void {},
    redirect(): void {},
  } as unknown as Response;

  try {
    await route.handler(requestFor(path), response);
  } catch (error) {
    return String((error as { statusCode?: number }).statusCode ?? error);
  }

  return "answered";
}

/* What the middleware did with an address: "next" when it let the request
   on to the router, or the redirect it sent. Slashes at the start are read
   as one, as the runtime reads them. */
function throughGate(address: string): string {
  let result = "nothing";

  const request = {
    url: address,
    originalUrl: address,
    parsedUrl: new URL(address.replace(/^\/+/, "/"), "http://localhost"),
    headers: {},
  } as unknown as Request;

  const response = {
    redirect(to: string, status: number = 302): void {
      result = `${status} ${to}`;
    },
  } as unknown as Response;

  gate(request, response, () => {
    result = "next";
  });

  return result;
}

/* An email no other test has: each call adds a new uuid. */
function testEmail(name: string): string {
  return `${name}-${randomUUID()}@routes.example.com`;
}

function signInWith(roles: string[]): string {
  const user = auth.createUser({ email: testEmail(roles.join("-") || "none"), name: "Test", roles });

  auth.signIn(user.id);

  return user.id;
}

/* Signs in as a user who is a client's own: finance saves the client with
   the user's id, and then the user signs in. The client's name has a new
   uuid, so no other test saves a client with the same name. */
function signInAsClient(): void {
  const user = auth.createUser({ email: testEmail("own"), name: "Client", roles: ["client"] });

  signInAs(testEmail("finance"), ["staff", "finance"]);
  testClient(`Client ${randomUUID()}`, user.id);
  auth.signIn(user.id);
}

const OPEN = [...PUBLIC_ROUTES, ...PACKAGE_ROUTERS];

/* The routes that are not open to anyone: each has to refuse. */
const GUARDED = ALL.map((route) => route.path).filter((path) => !OPEN.includes(path));

/* The pages of the business application and the email previews: for staff. */
const STAFF_ONLY = GUARDED.filter((path) => !SIGNED_IN_ROUTES.includes(path) && !PORTAL_ROUTES.includes(path));

test("the routes of the app", () => {
  test("every route is listed once, and every listed route exists", () => {
    const paths = ALL.map((route) => route.path);

    equal(new Set(paths).size, paths.length);

    for (const listed of [...OPEN, ...SIGNED_IN_ROUTES, ...PORTAL_ROUTES]) {
      assert(paths.includes(listed), `${listed} is listed and is not a route`);
    }
  });

  test("a page is public in the middleware exactly when it is in the list of public pages", () => {
    for (const route of ALL) {
      if (!(route.handler instanceof Router)) {
        equal(isPublic(sampleOf(route.path)), PUBLIC_ROUTES.includes(route.path), route.path);
      }
    }
  });

  test("a package's router is a router, and every other route is a page", () => {
    for (const route of ALL) {
      equal(route.handler instanceof Router, PACKAGE_ROUTERS.includes(route.path), route.path);
    }
  });

  test("every page under /b and every email preview is for staff", () => {
    for (const path of STAFF_ONLY) {
      assert(path === "/b" || path.startsWith("/b/") || path.startsWith("/dev/"), path);
    }
  });

  test("with nobody signed in, every route that is not public refuses with 401", async () => {
    assert(GUARDED.length > 0);

    for (const path of GUARDED) {
      equal(await answerOf(path), "401", path);
    }
  });

  test("with nobody signed in, the middleware sends every route that is not public to sign in, and an address no route has on to the router's 404", () => {
    // index.ts registers the email previews on a local machine only. On a
    // deploy machine no route has their addresses, so the middleware sends
    // them on to the router's 404 like any other address no route has.
    const previews = DEV_ROUTES.map((route) => route.path);

    for (const path of GUARDED) {
      const registered = !isDeployMachine() || !previews.includes(path);
      const expected = registered ? "302 /signin" : "next";

      equal(hasRoute(sampleOf(path)), registered, path);
      equal(throughGate(sampleOf(path)), expected, path);
      equal(throughGate(`/${sampleOf(path)}`), expected, path);
    }

    for (const unknown of ["/nothing", "/b/nothing", "/portal/nothing/at/all", "/signin/nothing", "/.env"]) {
      equal(hasRoute(unknown), false, unknown);
      equal(throughGate(unknown), "next", unknown);
    }
  });

  test("a client's own user is refused with 403 by every page of the business application, and opens the portal", async () => {
    signInAsClient();

    for (const path of STAFF_ONLY) {
      equal(await answerOf(path), "403", path);
    }

    equal(await answerOf("/portal"), "answered");
    equal(await answerOf("/portal/requests"), "answered");
    equal(await answerOf("/portal/requests/new"), "answered");
  });

  test("a signed-in person with no role and no client is refused with 403 by the business application and the portal", async () => {
    signInWith([]);

    for (const path of [...STAFF_ONLY, ...PORTAL_ROUTES]) {
      equal(await answerOf(path), "403", path);
    }
  });

  test("the client role alone does not open the portal: the user has to be a client's own", async () => {
    signInWith(["client"]);

    for (const path of PORTAL_ROUTES) {
      equal(await answerOf(path), "403", path);
    }
  });

  test("a person on staff is refused with 403 by the portal", async () => {
    signInWith(["staff", "finance", "owner"]);

    for (const path of PORTAL_ROUTES) {
      equal(await answerOf(path), "403", path);
    }
  });
});
