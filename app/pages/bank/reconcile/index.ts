import { Request, Response } from "@elements/app";
import load from "@elements/bank-feeds/pages/reconcile";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    shell: shellFor(req),
    data: load(req, res),
  });
}
