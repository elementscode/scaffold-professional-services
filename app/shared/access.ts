/* Who may open each part of the app. Roles are intersecting sets: a check
   names the roles it requires, and the signed-in user needs every one. */

/** The roles every page of the business application requires. */
export const STAFF = ["staff"];

/** The roles the invoices, unbilled work, banking and books pages require. */
export const FINANCE = ["staff", "finance"];

/** The roles the users page requires. */
export const OWNER = ["staff", "owner"];

/** No role: a check with this list passes for anyone who is signed in. */
export const SIGNED_IN: string[] = [];

/** The role of a client who signs in to the portal. */
export const CLIENT = ["client"];
