import { Request, Response } from "@elements/app";
import load from "@elements/community-issues/pages/issue";
import { currentViewer } from "#app/shared/viewer";
import { portalClient } from "#app/shared/work/portal";
import html from "./template";

/* One support request of the signed-in client, shown in the portal. The
   template gives the package's page the portal's links. Another client's
   request is a 404. The page is for a client's own user, found by the user
   id stored on the client. */
export default function route(req: Request, res: Response) {
  portalClient();

  return new html({
    viewer: currentViewer(),
    data: load(req, res),
  });
}
