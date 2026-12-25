import { Request, Response } from "@elements/app";
import load from "@elements/community-issues/pages/new-issue";
import { currentViewer } from "#app/shared/viewer";
import { portalClient } from "#app/shared/work/portal";
import html from "./template";

/* The form a client files a support request with, shown in the portal. The
   template gives the package's page the portal's links, so the new request
   opens in the portal. The page is for a client's own user, found by the
   user id stored on the client. */
export default function route(req: Request, res: Response) {
  portalClient();

  return new html({
    viewer: currentViewer(),
    data: { ...load(req, res), title: "New Request" },
  });
}
