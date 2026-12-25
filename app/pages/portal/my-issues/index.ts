import { Request, Response } from "@elements/app";
import load from "@elements/community-issues/pages/my-issues";
import { currentViewer } from "#app/shared/viewer";
import { portalClient } from "#app/shared/work/portal";
import html from "./template";

/* The support requests the signed-in client filed, with the status of each.
   The page is for a client's own user, found by the user id stored on the
   client. */
export default function route(req: Request, res: Response) {
  portalClient();

  return new html({
    viewer: currentViewer(),
    data: { ...load(req, res), title: "My Requests" },
  });
}
