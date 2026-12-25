import { Request, Response } from "@elements/app";
import load from "@elements/work-tasks/pages/project";
import { requireStaff } from "#app/shared/guard";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  // The package reads the project before it asks who may read it, so a
  // person who is not on staff is refused here, whether or not a project
  // has the id.
  requireStaff();

  return new html({
    shell: shellFor(req),
    data: load(req, res),
  });
}
