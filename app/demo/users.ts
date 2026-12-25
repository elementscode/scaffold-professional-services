import * as auth from "@elements/auth";
import * as authPassword from "@elements/auth-password";

/*
 * The demo users. The sign-in page lists them on a card, and one click
 * signs in as one. Their rows come from the development migration that
 * app/demo/generate.ts writes. To change who the demo users are, edit this
 * list and regenerate that migration.
 *
 * Roles are sets a user must hold in full: every page of the business
 * application needs "staff", the invoices, unbilled work, banking and books
 * pages also need "finance", and the users page also needs "owner". The
 * last demo user holds only "client": he signs in to the portal, and
 * app/demo/data.ts links him to one of the firm's clients.
 */

/** One demo user and what the card says about them. */
export interface DemoUser {
  name: string;
  email: string;
  roles: string[];

  /** The word on the card's badge, such as "Owner". */
  label: string;
}

/** The email of the demo user who is a client. */
export const DEMO_CLIENT_EMAIL = "daniel@hollis.test";

/** Every demo user signs in with this password. */
export const DEMO_PASSWORD = "demo-password";

export const DEMO_USERS: DemoUser[] = [
  {
    name: "Nora Lindqvist",
    email: "nora@services.test",
    roles: ["staff", "finance", "owner"],
    label: "Owner",
  },
  {
    name: "Samir Haddad",
    email: "samir@services.test",
    roles: ["staff", "finance"],
    label: "Finance",
  },
  {
    name: "Lena Brandt",
    email: "lena@services.test",
    roles: ["staff"],
    label: "Engineer",
  },
  {
    name: "Daniel Hollis",
    email: DEMO_CLIENT_EMAIL,
    roles: ["client"],
    label: "Client",
  },
];

/** What the sign-in page draws of the demo: the users of its card and their password. */
export interface DemoCard {
  users: DemoUser[];

  /** "" when the card is not drawn. */
  password: string;
}

/**
 * The demo card of the sign-in page. It has the demo users and their
 * password only when the app runs as a demo (`demo.enabled` of config.jsoc)
 * on a machine that is not a deploy machine (`isDeployMachine()`). Anywhere
 * else it has no user and no password, so the page a deployed app sends
 * holds no demo name, email or password.
 */
export function demoCard(enabled: boolean, deployMachine: boolean): DemoCard {
  if (!enabled || deployMachine) {
    return { users: [], password: "" };
  }

  return { users: DEMO_USERS, password: DEMO_PASSWORD };
}

/**
 * Creates each demo user that does not exist yet, with the demo password.
 * app/demo/generate.ts calls it before it saves the rows as a migration.
 *
 * @server
 */
export function ensureDemoUsers(): void {
  for (const demo of DEMO_USERS) {
    if (!auth.findUserByEmail(demo.email)) {
      const user = auth.createUser({ email: demo.email, name: demo.name, roles: demo.roles });

      authPassword.setPassword(user.id, DEMO_PASSWORD);
    }
  }
}
