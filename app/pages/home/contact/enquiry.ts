import { validate } from "@elements/app";
import * as workClients from "@elements/work-clients";
import { isMailbox } from "#app/shared/mailbox";

/** What a visitor types into the contact form of the home page. */
export interface Enquiry {
  name: string;
  email: string;

  /** The visitor's company, or "" for a person who gave none. */
  company: string;

  /** The building and what the visitor plans to do. */
  note: string;
}

/**
 * Takes the contact form of the home page. The clients package adds the
 * company as a client with the Lead status, the person as its contact and
 * the note as the client's note, so the request is on the Clients page
 * under Leads. Every form is a new lead with its own contact, so a visitor's
 * form never changes a stored client, a customer or a lead: a person who
 * names one, or whose email a stored contact has, is a lead of their own,
 * named with their email after the company. A form sent twice is two leads.
 *
 * Anyone may call it, signed in or not: app/shared/guard.ts allows the
 * CreateLead action without a sign in. It returns nothing, so a caller
 * learns nothing about the clients. A missing name or an email that is not
 * the address of one mailbox throws a ValidationError that names the field.
 * The email is checked here, before the package stores it, with the words
 * the package uses for a wrong one: an address list such as
 * "a@x.test, b@evil.test" would have the firm write to both.
 *
 * @rpc
 */
export function sendEnquiry(enquiry: Enquiry): void {
  const sent = {
    name: typed(enquiry?.name),
    email: typed(enquiry?.email).trim(),
    company: typed(enquiry?.company),
    note: typed(enquiry?.note),
  };

  validate(sent, (sent, errors) => {
    if (sent.note.trim() === "") {
      errors.add("note", "Enter the address of the building and what you plan to do.");
    }

    if (!isMailbox(sent.email)) {
      errors.add("email", "Enter an email address, such as ana@example.com.");
    }
  });

  workClients.createLead(sent);
}

/* What a field of the form holds when it is text, and "" for anything else. */
function typed(value: unknown): string {
  return typeof value === "string" ? value : "";
}
