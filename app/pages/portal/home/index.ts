import { Request, Response } from "@elements/app";
import config from "#config";
import { currentViewer } from "#app/shared/viewer";
import { today } from "#app/shared/work/invoicing";
import { portalData } from "#app/shared/work/portal";
import html from "./template";

/* The client portal: the signed-in client's invoices and the status of their work. */
export default function route(req: Request, res: Response) {
  return new html({
    viewer: currentViewer(),
    data: portalData(today()),
    numberPrefix: config.accountingInvoices.numberPrefix,
  });
}
