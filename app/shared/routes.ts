import { STAFF } from "./access";

/*
 * The map of the app. The root of the domain is the site clients see: the
 * firm's home page, the invoice a client opens from a link, and the client
 * portal. The business application, which the firm's own people use, is
 * everything under /b.
 */

/** Where the business application is mounted. */
export const BUSINESS = "/b";

/** Where a signed-in client lands. */
export const PORTAL = "/portal";

/**
 * The pages a person can open before signing in. A path that ends with "/"
 * also opens every page under it. An invoice's public page and the
 * unsubscribe page check the signed token in their link instead of a
 * session, and the email webhook checks Amazon's signature. /account and
 * /signin/continue send a visitor to /signin themselves. /signout has no
 * page: signing out is the rpc of app/shared/sign-out.ts. It is listed so
 * the address answers 404 for everyone.
 */
const PUBLIC = [
  "/",
  "/pay/",
  "/email/hooks/sns",
  "/email/unsubscribe/",
  "/account",
  "/signin",
  "/signin/continue",
  "/signout",
  "/signup",
  "/password/forgot",
  "/password/reset/",
  "/signin/verify",
];

/** True for a page that needs no signed-in user. */
export function isPublic(path: string): boolean {
  return PUBLIC.some((open) => {
    if (open !== "/" && open.endsWith("/")) {
      return path.startsWith(open);
    }

    return path === open;
  });
}

/** True for a page of the business application. */
export function isBusiness(path: string): boolean {
  return path === BUSINESS || path.startsWith(`${BUSINESS}/`);
}

/** True for a user who works at the firm, as opposed to a client. */
export function isStaff(roles: string[]): boolean {
  return STAFF.every((role) => roles.includes(role));
}

/** True for a page of the client portal. */
export function isPortal(path: string): boolean {
  return path === PORTAL || path.startsWith(`${PORTAL}/`) || path.startsWith(`${PORTAL}?`);
}

/**
 * Where a person lands after signing in: the business application for
 * staff and the portal for a client.
 */
export function landingFor(roles: string[]): string {
  return isStaff(roles) ? BUSINESS : PORTAL;
}
