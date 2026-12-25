import { Request, Response } from "@elements/app";
import load from "@elements/community-issues/pages/issues";
import { requireStaff } from "#app/shared/guard";
import { shellFor } from "#app/shared/shell";
import html from "./template";

/* Every request, for staff. The package's load is open to anyone who is
   signed in, so this page asks for the staff role itself. */
export default function route(req: Request, res: Response) {
  requireStaff();

  return new html({
    shell: shellFor(req),
    data: load(req, res),
  });
}
