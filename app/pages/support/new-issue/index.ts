import { Request, Response } from "@elements/app";
import load from "@elements/community-issues/pages/new-issue";
import { requireStaff } from "#app/shared/guard";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  requireStaff();

  return new html({
    shell: shellFor(req),
    data: load(req, res),
  });
}
