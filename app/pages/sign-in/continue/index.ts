import { Request, Response, redirect } from "@elements/app";
import * as auth from "@elements/auth";
import { landingFor } from "#app/shared/routes";

/*
 * Where every sign in ends. The sign-in, reset and two-factor pages are
 * given this route as the page that follows a sign in, and this route sends
 * the person on to their home page: staff to the business application and
 * a client to the portal.
 */
export default function route(req: Request, res: Response) {
  const user = auth.currentUser();

  if (!user) {
    redirect("/signin");

    return;
  }

  redirect(landingFor(user.roles));
}
