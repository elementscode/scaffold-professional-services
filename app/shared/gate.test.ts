import { Request, Response, isDeployMachine, test, equal } from "@elements/app";
import * as auth from "@elements/auth";
import { DEV_ROUTES } from "#app/routes";
import { gate, pathOf } from "./gate";

/*
 * A request as the app's middleware receives it. The runtime reads a
 * request's address into `parsedUrl` this way before any middleware runs:
 * slashes at the start are read as one, and the URL parser resolves "." and
 * "..", and reads "\" as "/".
 */
function request(address: string): Request {
  const url = address.startsWith("//") ? address.replace(/^\/+/, "/") : address;

  return { url: address, originalUrl: address, parsedUrl: new URL(url, "http://localhost"), headers: {} } as unknown as Request;
}

/* What the middleware did with a request: let it through, sent the visitor
   somewhere, or refused it with a status. */
function answer(address: string): string {
  let result = "nothing";

  const response = {
    redirect(to: string, status: number = 302): void {
      result = `${status} ${to}`;
    },
  } as unknown as Response;

  try {
    gate(request(address), response, () => {
      result = "next";
    });
  } catch (error) {
    result = String((error as { statusCode?: number }).statusCode);
  }

  return result;
}

function signInWith(roles: string[]): void {
  const user = auth.createUser({ email: `${roles.join("-") || "none"}@gate.example.com`, name: "Test", roles });

  auth.signIn(user.id);
}

/* Every way of writing an address under /b that we know of. */
const BUSINESS_FORMS = [
  "/b",
  "/b/",
  "/b//",
  "//b",
  "///b",
  "/./b",
  "/x/../b",
  "/pay/../b",
  "/pay/x/../../b/clients",
  "/email/unsubscribe/../../b/users",
  "/%2e/b",
  "/x/%2e%2e/b",
  "/x/%2E%2E/b",
  "/B",
  "/B/Clients",
  "/%2Fb",
  "/%2fb/clients",
  "/b%2Fclients",
  "/b%2fusers",
  "/%62",
  "/%62/clients",
  "\\b",
  "/b\\clients",
  "/b//clients",
  "//b/clients",
  "//b//clients//",
  "/b/clients",
  "/b/clients/",
  "/b/clients?next=/",
  "/b?/pay/x",
  "/b#/pay/x",
  "/b/./clients",
  "/b/x/../users",
  "/b/invoices",
  "//b/invoices/1",
];

test("the app's middleware", () => {
  test("it reads the path the router matches", () => {
    equal(pathOf(request("//b/clients")), "/b/clients");
    equal(pathOf(request("/x/../b")), "/b");
    equal(pathOf(request("/b/")), "/b");
    equal(pathOf(request("/")), "/");
    equal(pathOf(request("//")), "/");
  });

  test("an address that starts with /\\ names a host, and the router and the middleware both read the path after it", () => {
    // The URL parser reads "/\b" as "//b": the host b and the path "/". The
    // router matches the home page for it, and never a page under /b.
    equal(pathOf(request("/\\b")), "/");
    equal(pathOf(request("/\\b/b/users")), "/b/users");
    equal(answer("/\\b/b/users"), "302 /signin");
    equal(answer("/\\b/portal"), "302 /signin");
  });

  test("nobody signed in is sent to sign in from every way of writing an address under /b", () => {
    for (const address of BUSINESS_FORMS) {
      equal(answer(address), "302 /signin", address);
    }
  });

  test("a client is refused with 403 at every way of writing an address under /b", () => {
    signInWith(["client"]);

    for (const address of BUSINESS_FORMS) {
      equal(answer(address), "403", address);
    }
  });

  test("a signed-in person with no role is refused with 403 at every way of writing an address under /b", () => {
    signInWith([]);

    for (const address of BUSINESS_FORMS) {
      equal(answer(address), "403", address);
    }
  });

  test("a person on staff is let through to the business application", () => {
    signInWith(["staff"]);

    equal(answer("/b"), "next");
    equal(answer("/b/clients"), "next");
    equal(answer("//b/clients"), "next");
  });

  test("the public pages are let through with nobody signed in, and the pages that need a sign in are not", () => {
    equal(answer("/"), "next");
    equal(answer("//"), "next");
    equal(answer("/pay/abc"), "next");
    equal(answer("/signin"), "next");
    equal(answer("/signin/"), "next");
    equal(answer("/email/unsubscribe/abc"), "next");
    equal(answer("/portal"), "302 /signin");
    equal(answer("//portal"), "302 /signin");
    equal(answer("/portal/"), "302 /signin");
    equal(answer("/portal/invoices/1"), "302 /signin");
    equal(answer("//portal/requests"), "302 /signin");
    equal(answer("/account/twofactor"), "302 /signin");
  });

  test("an email preview needs a sign in on a local machine, and on a deploy machine no route has its address", () => {
    // index.ts registers the email previews on a local machine only, and
    // the middleware reads the same list of routes. On a deploy machine the
    // address goes on to the router, which answers 404.
    const expected = isDeployMachine() ? "next" : "302 /signin";

    for (const route of DEV_ROUTES) {
      equal(answer(route.path), expected, route.path);
    }
  });

  test("an address no route has goes on to the router's 404 with nobody signed in", () => {
    equal(answer("/nothing"), "next");
    equal(answer("/nothing/here"), "next");
    equal(answer("/wp-login.php"), "next");
    equal(answer("/signout"), "next");
    equal(answer("/b/nothing"), "next");
    equal(answer("/portal/nothing"), "next");
    equal(answer("/dev/emails/nothing"), "next");
    equal(answer("/account/nothing"), "next");
  });

  test("an address no route has still needs the staff role under /b for a person who is signed in", () => {
    signInWith(["client"]);

    equal(answer("/b/nothing"), "403");
    equal(answer("/nothing"), "next");
  });

  test("a path longer than any page's is never public and needs the staff role", () => {
    const long = `/pay/${"a".repeat(3000)}`;
    const slashes = `/pay/${"/".repeat(3000)}x`;

    equal(answer(long), "302 /signin");
    equal(answer(slashes), "302 /signin");

    signInWith(["client"]);

    equal(answer(long), "403");
    equal(answer(slashes), "403");
  });

  test("a client opens the portal", () => {
    signInWith(["client"]);

    equal(answer("/portal"), "next");
    equal(answer("/portal/requests/new"), "next");
  });
});
