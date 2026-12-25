import type { PlanClient } from "./plan";
import { DEMO_CLIENT_EMAIL } from "./users";
import { INTERNAL_CLIENT_KEY } from "./roster";

/*
 * The demo's support requests: about thirty requests the firm's clients
 * filed over the last two months, in every state a request can be in. The
 * list below is fixed, and each request's days are counted back from the
 * day the demo migration is applied, so the newest request was always filed
 * today. app/demo/data.ts writes them through the issues package.
 */

/** Where a demo request stands on the day the migration is applied. */
export type PlanRequestState =
  | "open"
  | "inProgress"
  | "waitingOnCustomer"
  | "resolved"
  | "completed"
  | "notPlanned"
  | "duplicate";

/** The labels staff put on requests. The color is the name of a badge variant. */
export const REQUEST_LABELS = [
  { name: "Question", color: "info", description: "A question about the work or a document" },
  { name: "Drawings", color: "accent", description: "A drawing, a stamp or a revision is asked for" },
  { name: "Billing", color: "warning", description: "An invoice, a payment or a rate" },
  { name: "Site visit", color: "success", description: "Someone is asked to come to the site" },
  { name: "Urgent", color: "danger", description: "Work on site is waiting for the answer" },
] as const;

export type RequestLabelName = (typeof REQUEST_LABELS)[number]["name"];

/** One request as the list below writes it. */
interface RequestText {
  title: string;
  body: string;
  labels: RequestLabelName[];
  state: PlanRequestState;

  /** How many days before the apply day it was filed. */
  openedDaysAgo: number;

  /** How many days before the apply day it last changed. */
  updatedDaysAgo: number;

  /** The key of the person on staff it is assigned to, or null. */
  staffKey: string | null;

  /** What that person replied, or null for a request nobody has answered. */
  reply: string | null;

  /** True for a request of the demo client, who signs in to the portal. */
  demoClient?: boolean;
}

/** A request with the client and the contact who filed it. */
export interface PlanRequest extends RequestText {
  clientKey: string;
  contactName: string;
  contactEmail: string;
}

const REQUESTS: RequestText[] = [
  {
    title: "Stamped copies of the permit set",
    body: "The city asked for two wet-stamped sets of the structural sheets. Can you send them to our office this week?",
    labels: ["Drawings"],
    state: "inProgress",
    openedDaysAgo: 3,
    updatedDaysAgo: 1,
    staffKey: "lena",
    reply: "Two sets are being printed and stamped. They go out by courier on Thursday.",
    demoClient: true,
  },
  {
    title: "Question about the anchor bolt layout at grid C",
    body: "The foundation crew reads the spacing at grid C as 24 inches and the detail shows 18. Which one is right?",
    labels: ["Question", "Urgent"],
    state: "waitingOnCustomer",
    openedDaysAgo: 2,
    updatedDaysAgo: 1,
    staffKey: "mateo",
    reply: "The detail governs: 18 inches. Can you send a photo of the formwork at grid C so we can confirm nothing else is off?",
    demoClient: true,
  },
  {
    title: "Add the mezzanine to the scope",
    body: "The owner now wants a storage mezzanine over the loading bay. What would the structural design add to the fee?",
    labels: ["Question"],
    state: "open",
    openedDaysAgo: 0,
    updatedDaysAgo: 0,
    staffKey: null,
    reply: null,
    demoClient: true,
  },
  {
    title: "Copy of last month's invoice",
    body: "Our accounts team cannot find last month's invoice. Could you send it again?",
    labels: ["Billing"],
    state: "resolved",
    openedDaysAgo: 12,
    updatedDaysAgo: 11,
    staffKey: "samir",
    reply: "The invoice is in the portal under Paid invoices, and I sent the link to your billing address again.",
    demoClient: true,
  },
  {
    title: "Site visit before the slab pour",
    body: "The slab on grade is scheduled for the 14th. We need the rebar inspected the day before.",
    labels: ["Site visit"],
    state: "completed",
    openedDaysAgo: 24,
    updatedDaysAgo: 16,
    staffKey: "grace",
    reply: "I was on site at 8 am and the rebar matches the drawings. The observation report is attached to the project.",
    demoClient: true,
  },
  {
    title: "Revised beam schedule after the mechanical change",
    body: "The rooftop units moved four feet east. Does the beam schedule on S-201 change?",
    labels: ["Drawings"],
    state: "completed",
    openedDaysAgo: 38,
    updatedDaysAgo: 30,
    staffKey: "lena",
    reply: "Two beams go up one size. The revised S-201 was issued as revision 3.",
    demoClient: true,
  },
  {
    title: "Is the hourly rate the same for the tenant work",
    body: "Will the tenant improvement work be billed at the same hourly rate as the base building?",
    labels: ["Billing", "Question"],
    state: "resolved",
    openedDaysAgo: 19,
    updatedDaysAgo: 18,
    staffKey: "samir",
    reply: "Yes. The tenant work is billed at the rate on your agreement.",
    demoClient: true,
  },
  {
    title: "Second request for the stamped permit set",
    body: "Following up on the stamped sets. The city's counter closes Friday at noon.",
    labels: ["Drawings"],
    state: "duplicate",
    openedDaysAgo: 2,
    updatedDaysAgo: 2,
    staffKey: "lena",
    reply: "This is the same request as the stamped copies one, so I am closing it. The sets go out Thursday.",
    demoClient: true,
  },
  {
    title: "Calculation package for the lender",
    body: "The lender's reviewer asked for the lateral calculation package as one PDF.",
    labels: ["Drawings"],
    state: "inProgress",
    openedDaysAgo: 4,
    updatedDaysAgo: 2,
    staffKey: "hank",
    reply: "I am putting the package together and will send it tomorrow.",
  },
  {
    title: "Crack in the garage slab near the ramp",
    body: "A crack about six feet long opened near the ramp over the weekend. Should we be worried?",
    labels: ["Site visit", "Urgent"],
    state: "inProgress",
    openedDaysAgo: 1,
    updatedDaysAgo: 0,
    staffKey: "tobias",
    reply: "I will be there tomorrow morning. Please keep vehicles off that bay until I have looked at it.",
  },
  {
    title: "Window flashing detail at the corner units",
    body: "The installer says the head flashing detail does not work at the corner units. Can someone look at it?",
    labels: ["Drawings", "Question"],
    state: "waitingOnCustomer",
    openedDaysAgo: 6,
    updatedDaysAgo: 4,
    staffKey: "priyanka",
    reply: "Which corner type is it, A or B on sheet A-501? The detail differs between them.",
  },
  {
    title: "Letter for the insurance carrier",
    body: "Our carrier needs a letter that says the retrofit meets the current seismic code.",
    labels: ["Question"],
    state: "open",
    openedDaysAgo: 1,
    updatedDaysAgo: 1,
    staffKey: null,
    reply: null,
  },
  {
    title: "Shop drawing review is past ten days",
    body: "The steel shop drawings went in twelve days ago. The fabricator is asking when they come back.",
    labels: ["Drawings", "Urgent"],
    state: "inProgress",
    openedDaysAgo: 2,
    updatedDaysAgo: 1,
    staffKey: "mateo",
    reply: "They are half reviewed. You will have them back with comments by Wednesday.",
  },
  {
    title: "Invoice shows hours for a meeting that was cancelled",
    body: "The last invoice has two hours for a coordination meeting on the 3rd, which was cancelled.",
    labels: ["Billing"],
    state: "resolved",
    openedDaysAgo: 9,
    updatedDaysAgo: 7,
    staffKey: "samir",
    reply: "You are right. The two hours come off the next invoice as a credit line.",
  },
  {
    title: "Can the roof carry a solar array",
    body: "We are pricing a 60 kW array for the roof. Can the existing framing carry it?",
    labels: ["Question"],
    state: "open",
    openedDaysAgo: 3,
    updatedDaysAgo: 3,
    staffKey: "hank",
    reply: null,
  },
  {
    title: "Schedule the framing observation",
    body: "Framing on level 2 will be ready for observation next Tuesday.",
    labels: ["Site visit"],
    state: "completed",
    openedDaysAgo: 21,
    updatedDaysAgo: 13,
    staffKey: "grace",
    reply: "Observed on Tuesday. Three hold-downs were missing and are now in. The report is on the project.",
  },
  {
    title: "Electronic stamps for the county",
    body: "The county now takes electronic submittals only. Can the sheets be stamped electronically?",
    labels: ["Drawings"],
    state: "completed",
    openedDaysAgo: 33,
    updatedDaysAgo: 31,
    staffKey: "ana",
    reply: "Yes. The set was reissued with electronic stamps and signatures.",
  },
  {
    title: "Water staining below the parapet",
    body: "There is staining on the ceiling below the north parapet after last week's rain.",
    labels: ["Site visit"],
    state: "inProgress",
    openedDaysAgo: 5,
    updatedDaysAgo: 3,
    staffKey: "yuki",
    reply: "I looked at it on Friday. The coping joint is open in two places. A repair sketch follows this week.",
  },
  {
    title: "Who is our contact while Lena is out",
    body: "We heard Lena is out next week. Who should the site call?",
    labels: ["Question"],
    state: "resolved",
    openedDaysAgo: 8,
    updatedDaysAgo: 8,
    staffKey: "nora",
    reply: "Mateo covers the project next week. He has the drawings and the open questions.",
  },
  {
    title: "Change the billing address",
    body: "Please send invoices to our new office from next month. The address is on our letterhead.",
    labels: ["Billing"],
    state: "completed",
    openedDaysAgo: 41,
    updatedDaysAgo: 40,
    staffKey: "samir",
    reply: "The billing address is changed. The next invoice goes to the new office.",
  },
  {
    title: "Core samples from the existing slab",
    body: "Do you need core samples before the retrofit design starts, and who arranges the lab?",
    labels: ["Question"],
    state: "waitingOnCustomer",
    openedDaysAgo: 10,
    updatedDaysAgo: 7,
    staffKey: "hank",
    reply: "Yes, three cores. We arrange the lab. Can you tell us which days the tenant allows access?",
  },
  {
    title: "Drawings in the contractor's file format",
    body: "The contractor asked for the structural model, not only the PDF sheets.",
    labels: ["Drawings"],
    state: "notPlanned",
    openedDaysAgo: 27,
    updatedDaysAgo: 25,
    staffKey: "nora",
    reply: "Our agreement covers the drawings as PDF. We can quote the model as an added service if you want it.",
  },
  {
    title: "Guardrail load at the roof deck",
    body: "The inspector asked what load the roof deck guardrail posts were designed for.",
    labels: ["Question"],
    state: "resolved",
    openedDaysAgo: 14,
    updatedDaysAgo: 13,
    staffKey: "tobias",
    reply: "200 pounds at the top rail in any direction, per the code. The calculation sheet is attached to the project.",
  },
  {
    title: "Payment went to the old bank account",
    body: "We paid the last invoice by transfer to the account on an older invoice. Did it arrive?",
    labels: ["Billing"],
    state: "inProgress",
    openedDaysAgo: 2,
    updatedDaysAgo: 1,
    staffKey: "samir",
    reply: "I am checking with the bank. The old account is still open, so the money is not lost.",
  },
  {
    title: "Temporary shoring for the opening in the bearing wall",
    body: "The contractor wants to cut the new opening next week. Is a shoring design in your scope?",
    labels: ["Question", "Urgent"],
    state: "open",
    openedDaysAgo: 0,
    updatedDaysAgo: 0,
    staffKey: null,
    reply: null,
  },
  {
    title: "Final letter for the certificate of occupancy",
    body: "The building official needs your final structural observation letter before the certificate is issued.",
    labels: ["Drawings"],
    state: "resolved",
    openedDaysAgo: 6,
    updatedDaysAgo: 5,
    staffKey: "lena",
    reply: "The letter is signed and was sent to you and to the building official.",
  },
  {
    title: "Fee estimate for a second building",
    body: "We are planning a second building on the lot next door, about the same size. Could we get a fee estimate?",
    labels: ["Question"],
    state: "open",
    openedDaysAgo: 4,
    updatedDaysAgo: 4,
    staffKey: "nora",
    reply: null,
  },
  {
    title: "Stair stringer connection does not match the shop drawing",
    body: "The stair fabricator's connection at the landing differs from S-501. Is their version acceptable?",
    labels: ["Drawings"],
    state: "inProgress",
    openedDaysAgo: 3,
    updatedDaysAgo: 2,
    staffKey: "devon",
    reply: "I am checking their connection for the landing reaction. An answer follows tomorrow.",
  },
  {
    title: "Receipt for the retainer",
    body: "Could we get a receipt for the retainer we paid in the spring?",
    labels: ["Billing"],
    state: "completed",
    openedDaysAgo: 47,
    updatedDaysAgo: 46,
    staffKey: "samir",
    reply: "The receipt was sent to your billing address.",
  },
  {
    title: "Snow load for the canopy",
    body: "What snow load was the entry canopy designed for? The canopy supplier is asking.",
    labels: ["Question"],
    state: "open",
    openedDaysAgo: 1,
    updatedDaysAgo: 1,
    staffKey: null,
    reply: null,
  },
];

/**
 * The demo's requests, each with the client who filed it. The demo client's
 * requests are his own, so the portal shows them to him. The others go
 * around the clients the firm still works for, and each is filed
 * by that client's first contact.
 */
export function buildRequests(clients: PlanClient[]): PlanRequest[] {
  const demoClient = clients.find((client) => {
    return client.contacts.some((contact) => contact.email === DEMO_CLIENT_EMAIL);
  });

  const others = clients.filter((client) => {
    return client !== demoClient
      && client.key !== INTERNAL_CLIENT_KEY
      && client.endsOn === null
      && client.contacts.length > 0;
  });

  if (demoClient === undefined || others.length === 0) {
    throw new Error("The demo's requests need the demo client and one other client with a contact.");
  }

  let next = 0;

  return REQUESTS.map((request) => {
    const client = request.demoClient ? demoClient : others[next++ % others.length];
    const contact = client.contacts[0];

    return {
      ...request,
      clientKey: client.key,
      contactName: contact.name,
      contactEmail: contact.email,
    };
  });
}
