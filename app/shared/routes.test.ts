import { test, equal } from "@elements/app";
import { isBusiness, isPublic, isStaff, landingFor } from "./routes";

test("the map of the app", () => {
  test("the public site, an invoice's link and the sign-in pages are open to anyone", () => {
    equal(isPublic("/"), true);
    equal(isPublic("/pay/abc.def"), true);
    equal(isPublic("/signin"), true);
    equal(isPublic("/password/reset/abc123"), true);
    equal(isPublic("/signin/verify"), true);
  });

  test("the portal, two-factor setup and the business application need a sign in", () => {
    equal(isPublic("/portal"), false);
    equal(isPublic("/portal/invoices/1"), false);
    equal(isPublic("/account/twofactor"), false);
    equal(isPublic("/b"), false);
    equal(isPublic("/b/books/journal"), false);
  });

  test("only /b and the pages under it are the business application", () => {
    equal(isBusiness("/b"), true);
    equal(isBusiness("/b/invoices"), true);
    equal(isBusiness("/blog"), false);
    equal(isBusiness("/portal"), false);
  });

  test("staff hold the staff role, and a client does not", () => {
    equal(isStaff(["staff", "finance"]), true);
    equal(isStaff(["finance"]), false);
    equal(isStaff(["client"]), false);
  });

  test("after sign in staff land on the business application and a client on the portal", () => {
    equal(landingFor(["staff"]), "/b");
    equal(landingFor(["staff", "finance", "owner"]), "/b");
    equal(landingFor(["client"]), "/portal");
  });
});
