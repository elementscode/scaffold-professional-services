/*
 * The people, clients and vendors of the demo firm, as plain data.
 * app/demo/plan.ts turns them into a history. To change who the firm works
 * for or who works there, edit these lists and regenerate the demo
 * migration (app/demo/generate.ts says how).
 *
 * Every name, email, address and amount is invented.
 */

/** A person on staff. */
export interface RosterStaff {
  key: string;
  name: string;
  email: string;
  title: string;

  /** The roles the person signs in with. */
  roles: string[];

  /** The month they were hired, counted from the firm's first month. */
  hiredMonth: number;

  /** Salary for a year, in cents. */
  salaryCents: number;

  /** The share of their day that is billable, from 0 to 1. */
  utilization: number;
}

export const STAFF: RosterStaff[] = [
  { key: "nora", name: "Nora Lindqvist", email: "nora@services.test", title: "Principal", roles: ["staff", "finance", "owner"], hiredMonth: 0, salaryCents: 19000000, utilization: 0.5 },
  { key: "lena", name: "Lena Brandt", email: "lena@services.test", title: "Senior Structural Engineer", roles: ["staff"], hiredMonth: 0, salaryCents: 13800000, utilization: 0.88 },
  { key: "mateo", name: "Mateo Ruiz", email: "mateo@services.test", title: "Structural Engineer", roles: ["staff"], hiredMonth: 2, salaryCents: 11200000, utilization: 0.88 },
  { key: "samir", name: "Samir Haddad", email: "samir@services.test", title: "Finance and Operations", roles: ["staff", "finance"], hiredMonth: 3, salaryCents: 9800000, utilization: 0 },
  { key: "priyanka", name: "Priyanka Nair", email: "priyanka@services.test", title: "Building Envelope Lead", roles: ["staff"], hiredMonth: 5, salaryCents: 13200000, utilization: 0.86 },
  { key: "tobias", name: "Tobias Engel", email: "tobias@services.test", title: "Structural Engineer", roles: ["staff"], hiredMonth: 8, salaryCents: 11000000, utilization: 0.88 },
  { key: "grace", name: "Grace Oduya", email: "grace@services.test", title: "Project Engineer", roles: ["staff"], hiredMonth: 11, salaryCents: 10400000, utilization: 0.87 },
  { key: "hank", name: "Hank Morrow", email: "hank@services.test", title: "Senior Engineer, Seismic", roles: ["staff"], hiredMonth: 14, salaryCents: 14200000, utilization: 0.84 },
  { key: "yuki", name: "Yuki Tanaka", email: "yuki@services.test", title: "Envelope Engineer", roles: ["staff"], hiredMonth: 17, salaryCents: 10800000, utilization: 0.87 },
  { key: "callum", name: "Callum Reyes", email: "callum@services.test", title: "Engineer in Training", roles: ["staff"], hiredMonth: 20, salaryCents: 8600000, utilization: 0.9 },
  { key: "ana", name: "Ana Petrov", email: "ana@services.test", title: "Structural Drafter", roles: ["staff"], hiredMonth: 23, salaryCents: 8200000, utilization: 0.84 },
  { key: "devon", name: "Devon Clarke", email: "devon@services.test", title: "Project Engineer", roles: ["staff"], hiredMonth: 26, salaryCents: 10200000, utilization: 0.88 },
];

/** The kinds of project the firm takes, which decide what a project's tasks are called. */
export type ProjectKind = "newBuilding" | "seismic" | "envelope" | "repair" | "residential" | "tenant" | "study" | "onCall";

interface KindWords {
  /** What an invoice line calls a month of the work. */
  service: string;

  /** Titles for the project's tasks. */
  tasks: string[];
}

export const PROJECT_KINDS: Record<ProjectKind, KindWords> = {
  newBuilding: {
    service: "structural design",
    tasks: [
      "Gravity framing calculations",
      "Lateral analysis and diaphragm design",
      "Foundation design",
      "Permit set drawings",
      "Plan check comment responses",
      "Steel shop drawing review",
      "Rebar submittal review",
      "RFI responses",
      "Connection design",
      "Structural observation and field report",
    ],
  },
  seismic: {
    service: "seismic evaluation and retrofit design",
    tasks: [
      "Tier 1 seismic screening",
      "Tier 2 deficiency evaluation",
      "Retrofit scheme options memo",
      "Shear wall and collector design",
      "Roof diaphragm strengthening details",
      "Foundation and anchorage check",
      "Construction document set",
      "Special inspection coordination",
    ],
  },
  envelope: {
    service: "building envelope consulting",
    tasks: [
      "Envelope condition survey",
      "Water intrusion testing",
      "Window and flashing details",
      "Cladding attachment calculations",
      "Roofing submittal review",
      "Mockup observation",
      "Repair scope and bid documents",
      "Field report: installation review",
    ],
  },
  repair: {
    service: "investigation and repair design",
    tasks: [
      "Site investigation",
      "Concrete testing coordination",
      "Repair details",
      "Shoring review",
      "Load path assessment",
      "Findings report",
      "Contractor submittal review",
    ],
  },
  residential: {
    service: "structural design",
    tasks: [
      "Wood framing calculations",
      "Shear wall schedule",
      "Foundation plan",
      "Truss and joist layout review",
      "Retaining wall design",
      "Permit resubmittal",
      "Framing site visit",
    ],
  },
  tenant: {
    service: "structural engineering",
    tasks: [
      "Existing structure review",
      "Equipment anchorage calculations",
      "Mezzanine framing design",
      "Slab capacity check",
      "Permit drawings",
      "Installation site visit",
    ],
  },
  study: {
    service: "engineering study",
    tasks: [
      "Document review",
      "Analysis model",
      "Load rating calculations",
      "Peer review comments",
      "Draft report",
      "Final report",
    ],
  },
  onCall: {
    service: "on-call engineering support",
    tasks: [
      "On-call support",
      "Site visit and letter",
      "Slab crack assessment",
      "Rooftop unit support check",
      "Anchor bolt substitution review",
      "Opening in bearing wall",
      "Guardrail load check",
      "Review of contractor question",
    ],
  },
};

/** A project of a client. Its months count from the client's first month. */
export interface RosterProject {
  name: string;
  kind: ProjectKind;
  startMonth: number;

  /** How many months it runs, or null for one with no planned end. */
  months: number | null;
  rateCents?: number;
  onHold?: boolean;
}

export interface RosterContact {
  name: string;
  title: string;
  email: string;
  phone: string;
}

/** A client of the firm. */
export interface RosterClient {
  key: string;
  name: string;
  billingEmail: string | null;
  line1: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;

  /** The hourly rate billed when a project names none, in cents. */
  rateCents: number;
  paymentTermsDays: number;

  /** The month the work started, counted from the firm's first month. */
  startMonth: number;

  /** The last month of work for a past client, or null. A past client's status is Former. */
  endMonth: number | null;

  /** True for a past client the firm has archived, which the Clients page lists only under Archived. */
  archived?: boolean;

  /** How much of the firm's time the client takes, against the other clients. */
  weight: number;

  /** How the client pays: 0 on time, 1 sometimes late, 2 often late. */
  lateness: 0 | 1 | 2;

  /** How many of the last full months of time were never invoiced, for a client the firm is behind on billing. */
  skipBillingMonths?: number;
  contacts: RosterContact[];
  projects: RosterProject[];
}

/**
 * A company the firm has not worked for yet. A prospect is one the firm is
 * writing a scope for. A lead is a request sent from the contact form of
 * the home page, which gives a name, an email, and at most a company and a
 * note: it has no address, no hourly rate and no title or phone for the
 * person. It has no project, no time and no invoice.
 */
export interface RosterProspect {
  lifecycle: "lead" | "prospect";
  name: string;
  line1: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;

  /** The hourly rate the scope quotes, in cents. 0 for a lead. */
  rateCents: number;
  paymentTermsDays: number;

  /** What the firm knows of the project, or the words the person sent with the form. */
  note: string;

  /** The month it was added, counted back from the month the plan ends in: 1 is the month before. */
  monthsAgo: number;

  /** The day of that month, from 1. */
  day: number;
  contact: { name: string; title: string | null; email: string; phone: string | null };
}

export const PROSPECTS: RosterProspect[] = [
  {
    lifecycle: "prospect",
    name: "Tidewater Cannery Lofts",
    line1: "88 Cannery Pier",
    city: "Astoria",
    region: "OR",
    postalCode: "97103",
    rateCents: 19000,
    paymentTermsDays: 30,
    note: "Seismic retrofit of a 1920s cannery that is becoming housing. Scope and fee sent.",
    monthsAgo: 3,
    day: 9,
    contact: { name: "Rosalind Achebe", title: "Development Manager", email: "rosalind@tidewater.test", phone: "(503) 555-0151" },
  },
  {
    lifecycle: "prospect",
    name: "Bellfountain School District",
    line1: "210 Schoolhouse Road",
    city: "Monroe",
    region: "OR",
    postalCode: "97456",
    rateCents: 17000,
    paymentTermsDays: 45,
    note: "Roof replacement at the middle school gymnasium. We walked the building, and the board is reviewing the scope.",
    monthsAgo: 2,
    day: 14,
    contact: { name: "Gideon Park", title: "Facilities Manager", email: "gideon@bellfountain.test", phone: "(503) 555-0152" },
  },
  {
    lifecycle: "prospect",
    name: "Hawthorne Row Partners",
    line1: "1420 Orchard Lane",
    city: "Portland",
    region: "OR",
    postalCode: "97214",
    rateCents: 20000,
    paymentTermsDays: 30,
    note: "Five story mixed-use building on a corner lot. The fee waits on the geotechnical report.",
    monthsAgo: 1,
    day: 6,
    contact: { name: "Mireille Santos", title: "Partner", email: "mireille@hawthornerow.test", phone: "(503) 555-0153" },
  },
  {
    lifecycle: "lead",
    name: "Sellwood Boathouse",
    line1: null,
    city: null,
    region: null,
    postalCode: null,
    rateCents: 0,
    paymentTermsDays: 30,
    note: "Water comes in at the north wall of the boathouse after every storm. It is a 1950s wood frame building with two stories. Can someone come and look?",
    monthsAgo: 1,
    day: 19,
    contact: { name: "Thea Lindgren", title: null, email: "thea@sellwoodboathouse.test", phone: null },
  },
  {
    lifecycle: "lead",
    name: "Marcus Oyelaran",
    line1: null,
    city: null,
    region: null,
    postalCode: null,
    rateCents: 0,
    paymentTermsDays: 30,
    note: "I own a three story brick building at 12th and Ash and want to add a roof deck. I have the original drawings.",
    monthsAgo: 1,
    day: 24,
    contact: { name: "Marcus Oyelaran", title: null, email: "marcus@oyelaran.test", phone: null },
  },
];

/** The key of the firm itself, the client its own unbilled work is logged to. */
export const INTERNAL_CLIENT_KEY = "internal";

export const CLIENTS: RosterClient[] = [
  {
    key: INTERNAL_CLIENT_KEY,
    name: "Professional Services (internal)",
    billingEmail: null,
    line1: null,
    city: null,
    region: null,
    postalCode: null,
    rateCents: 0,
    paymentTermsDays: 30,
    startMonth: 0,
    endMonth: null,
    weight: 0,
    lateness: 0,
    contacts: [],
    projects: [],
  },
  {
    key: "hollis",
    name: "Hollis Builders",
    billingEmail: "ap@hollis.test",
    line1: "120 Alder Street",
    city: "Portland",
    region: "OR",
    postalCode: "97214",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 0,
    endMonth: null,
    weight: 9,
    lateness: 0,
    contacts: [{ name: "Daniel Hollis", title: "President", email: "daniel@hollis.test", phone: "(503) 555-0110" }],
    projects: [
      { name: "Alder Yard Block 7 mixed-use", kind: "newBuilding", startMonth: 1, months: null },
      { name: "Division Street parking structure repair", kind: "repair", startMonth: 22, months: null, rateCents: 19500 },
    ],
  },
  {
    key: "fenwick",
    name: "Fenwick Lowe Architects",
    billingEmail: "ap@fenwick.test",
    line1: "157 Burnside Avenue",
    city: "Portland",
    region: "OR",
    postalCode: "97209",
    rateCents: 17500,
    paymentTermsDays: 30,
    startMonth: 0,
    endMonth: null,
    weight: 8,
    lateness: 0,
    contacts: [{ name: "Marguerite Lowe", title: "Principal", email: "marguerite@fenwick.test", phone: "(503) 555-0111" }],
    projects: [
      { name: "Stonemill library addition", kind: "newBuilding", startMonth: 2, months: 20 },
      { name: "Eastbank fire station 4", kind: "newBuilding", startMonth: 19, months: null },
    ],
  },
  {
    key: "redcedar",
    name: "Redcedar Construction",
    billingEmail: "ap@redcedar.test",
    line1: "194 Foundry Row",
    city: "Beaverton",
    region: "OR",
    postalCode: "97005",
    rateCents: 17000,
    paymentTermsDays: 30,
    startMonth: 1,
    endMonth: null,
    weight: 6,
    lateness: 1,
    contacts: [{ name: "Owen Castellano", title: "Project Executive", email: "owen@redcedar.test", phone: "(503) 555-0112" }],
    projects: [
      { name: "Tilt-up distribution center, lot 12", kind: "newBuilding", startMonth: 0, months: 14 },
      { name: "Cold storage expansion", kind: "newBuilding", startMonth: 17, months: null },
    ],
  },
  {
    key: "marrow",
    name: "Studio Marrow",
    billingEmail: "ap@marrow.test",
    line1: "231 Harbor Way",
    city: "Portland",
    region: "OR",
    postalCode: "97232",
    rateCents: 17500,
    paymentTermsDays: 15,
    startMonth: 1,
    endMonth: null,
    weight: 4,
    lateness: 0,
    contacts: [{ name: "Ingrid Solberg", title: "Partner", email: "ingrid@marrow.test", phone: "(503) 555-0113" }],
    projects: [
      { name: "Foster Road townhomes", kind: "residential", startMonth: 3, months: 16 },
      { name: "Maple Court cottage cluster", kind: "residential", startMonth: 21, months: null },
    ],
  },
  {
    key: "pearlrow",
    name: "Pearl Row Condominium Association",
    billingEmail: "ap@pearlrow.test",
    line1: "268 Kiln Road",
    city: "Portland",
    region: "OR",
    postalCode: "97209",
    rateCents: 18000,
    paymentTermsDays: 30,
    startMonth: 2,
    endMonth: null,
    weight: 3,
    lateness: 1,
    contacts: [{ name: "Harriet Vance", title: "Board Treasurer", email: "harriet@pearlrow.test", phone: "(503) 555-0114" }],
    projects: [
      { name: "Envelope condition assessment", kind: "envelope", startMonth: 0, months: 7 },
      { name: "Window and cladding replacement", kind: "envelope", startMonth: 9, months: null },
    ],
  },
  {
    key: "alderyard",
    name: "Alder Yard Development",
    billingEmail: "ap@alderyard.test",
    line1: "305 Larch Avenue",
    city: "Portland",
    region: "OR",
    postalCode: "97214",
    rateCents: 19000,
    paymentTermsDays: 45,
    startMonth: 3,
    endMonth: null,
    weight: 8,
    lateness: 1,
    contacts: [{ name: "Jonah Whitfield", title: "Development Manager", email: "jonah@alderyard.test", phone: "(503) 555-0115" }],
    projects: [
      { name: "Block 9 five-over-one podium", kind: "newBuilding", startMonth: 0, months: null },
      { name: "Block 11 feasibility study", kind: "study", startMonth: 20, months: 5 },
    ],
  },
  {
    key: "willamette",
    name: "Willamette Ridge School District",
    billingEmail: "ap@willamette.test",
    line1: "342 Mason Street",
    city: "Oregon City",
    region: "OR",
    postalCode: "97045",
    rateCents: 16500,
    paymentTermsDays: 45,
    startMonth: 4,
    endMonth: null,
    weight: 7,
    lateness: 2,
    contacts: [{ name: "Paula Engstrom", title: "Facilities Director", email: "paula@willamette.test", phone: "(503) 555-0116" }],
    projects: [
      { name: "Gymnasium seismic retrofit", kind: "seismic", startMonth: 0, months: 18 },
      { name: "Elementary school seismic evaluations", kind: "seismic", startMonth: 15, months: null },
    ],
  },
  {
    key: "ironbridge",
    name: "Ironbridge General Contractors",
    billingEmail: "ap@ironbridge.test",
    line1: "379 Quay Street",
    city: "Vancouver",
    region: "WA",
    postalCode: "98660",
    rateCents: 18000,
    paymentTermsDays: 30,
    startMonth: 5,
    endMonth: null,
    weight: 5,
    lateness: 0,
    contacts: [{ name: "Russell Okoro", title: "Senior Project Manager", email: "russell@ironbridge.test", phone: "(503) 555-0117" }],
    projects: [
      { name: "Pedestrian bridge at Mill Creek", kind: "newBuilding", startMonth: 0, months: 12 },
      { name: "Transit center canopy", kind: "newBuilding", startMonth: 14, months: null },
    ],
  },
  {
    key: "nordvik",
    name: "Atelier Nordvik",
    billingEmail: "ap@nordvik.test",
    line1: "416 Rail Avenue",
    city: "Portland",
    region: "OR",
    postalCode: "97205",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 5,
    endMonth: 20,
    archived: true,
    weight: 3,
    lateness: 0,
    contacts: [{ name: "Freya Nordvik", title: "Founder", email: "freya@nordvik.test", phone: "(503) 555-0118" }],
    projects: [
      { name: "Gallery tenant improvement", kind: "tenant", startMonth: 0, months: 8 },
    ],
  },
  {
    key: "brennick",
    name: "Brennick Brewing Company",
    billingEmail: "ap@brennick.test",
    line1: "453 Tannery Lane",
    city: "Portland",
    region: "OR",
    postalCode: "97227",
    rateCents: 18000,
    paymentTermsDays: 15,
    startMonth: 6,
    endMonth: null,
    weight: 2,
    lateness: 0,
    contacts: [{ name: "Cole Brennick", title: "Owner", email: "cole@brennick.test", phone: "(503) 555-0119" }],
    projects: [
      { name: "Brewhouse mezzanine and tank pads", kind: "tenant", startMonth: 0, months: 6 },
      { name: "Taproom roof deck", kind: "tenant", startMonth: 18, months: null },
    ],
  },
  {
    key: "grayling",
    name: "Grayling Properties",
    billingEmail: "ap@grayling.test",
    line1: "490 Union Street",
    city: "Lake Oswego",
    region: "OR",
    postalCode: "97034",
    rateCents: 19000,
    paymentTermsDays: 30,
    startMonth: 7,
    endMonth: null,
    weight: 6,
    lateness: 1,
    contacts: [{ name: "Simone Achterberg", title: "Asset Manager", email: "simone@grayling.test", phone: "(503) 555-0120" }],
    projects: [
      { name: "Kruse Way office envelope repairs", kind: "envelope", startMonth: 0, months: 14 },
      { name: "Parking garage post-tension review", kind: "repair", startMonth: 16, months: null },
    ],
  },
  {
    key: "calderpine",
    name: "Calder & Pine Architecture",
    billingEmail: "ap@calderpine.test",
    line1: "527 Weir Road",
    city: "Portland",
    region: "OR",
    postalCode: "97210",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 8,
    endMonth: null,
    weight: 5,
    lateness: 0,
    contacts: [{ name: "Theo Calder", title: "Principal", email: "theo@calderpine.test", phone: "(503) 555-0121" }],
    projects: [
      { name: "Hillside residence", kind: "residential", startMonth: 0, months: 10 },
      { name: "Northrup medical office building", kind: "newBuilding", startMonth: 9, months: null, rateCents: 19500 },
    ],
  },
  {
    key: "tamarack",
    name: "Tamarack Builders",
    billingEmail: "ap@tamarack.test",
    line1: "564 Alder Street",
    city: "Gresham",
    region: "OR",
    postalCode: "97030",
    rateCents: 17500,
    paymentTermsDays: 30,
    startMonth: 8,
    endMonth: null,
    weight: 4,
    lateness: 1,
    contacts: [{ name: "Lucia Ferrante", title: "Operations Manager", email: "lucia@tamarack.test", phone: "(503) 555-0122" }],
    projects: [
      { name: "Self-storage, three stories", kind: "newBuilding", startMonth: 1, months: 11 },
      { name: "Warehouse racking and slab review", kind: "repair", startMonth: 15, months: null },
    ],
  },
  {
    key: "tillicum",
    name: "Port of Tillicum",
    billingEmail: "ap@tillicum.test",
    line1: "601 Burnside Avenue",
    city: "Astoria",
    region: "OR",
    postalCode: "97103",
    rateCents: 17000,
    paymentTermsDays: 45,
    startMonth: 9,
    endMonth: null,
    weight: 5,
    lateness: 2,
    contacts: [{ name: "Bernard Aalto", title: "Chief Engineer", email: "bernard@tillicum.test", phone: "(503) 555-0123" }],
    projects: [
      { name: "Pier 2 load rating", kind: "study", startMonth: 0, months: 9 },
      { name: "Terminal warehouse seismic upgrade", kind: "seismic", startMonth: 11, months: null },
    ],
  },
  {
    key: "foxglove",
    name: "Foxglove Property Management",
    billingEmail: "ap@foxglove.test",
    line1: "638 Foundry Row",
    city: "Portland",
    region: "OR",
    postalCode: "97202",
    rateCents: 18000,
    paymentTermsDays: 30,
    startMonth: 10,
    endMonth: null,
    weight: 2,
    lateness: 0,
    skipBillingMonths: 2,
    contacts: [{ name: "Dana Mireles", title: "Portfolio Manager", email: "dana@foxglove.test", phone: "(503) 555-0124" }],
    projects: [],
  },
  {
    key: "sixth",
    name: "Sixth Meridian Partners",
    billingEmail: "ap@sixth.test",
    line1: "675 Harbor Way",
    city: "Seattle",
    region: "WA",
    postalCode: "98104",
    rateCents: 20500,
    paymentTermsDays: 30,
    startMonth: 10,
    endMonth: null,
    weight: 7,
    lateness: 0,
    contacts: [{ name: "Adrian Bok", title: "Vice President, Development", email: "adrian@sixth.test", phone: "(503) 555-0125" }],
    projects: [
      { name: "Yesler mass timber office", kind: "newBuilding", startMonth: 0, months: null, rateCents: 21500 },
      { name: "Rainier Avenue housing", kind: "residential", startMonth: 12, months: null },
    ],
  },
  {
    key: "brightwater",
    name: "Brightwater Design Group",
    billingEmail: "ap@brightwater.test",
    line1: "712 Kiln Road",
    city: "Bend",
    region: "OR",
    postalCode: "97701",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 11,
    endMonth: null,
    weight: 4,
    lateness: 0,
    contacts: [{ name: "Nell Sorensen", title: "Studio Director", email: "nell@brightwater.test", phone: "(503) 555-0126" }],
    projects: [
      { name: "Riverfront hotel, 84 rooms", kind: "newBuilding", startMonth: 0, months: null },
    ],
  },
  {
    key: "summit",
    name: "Summit Cold Storage",
    billingEmail: "ap@summit.test",
    line1: "749 Larch Avenue",
    city: "Salem",
    region: "OR",
    postalCode: "97301",
    rateCents: 18000,
    paymentTermsDays: 30,
    startMonth: 12,
    endMonth: 24,
    weight: 2,
    lateness: 1,
    contacts: [{ name: "Victor Dragan", title: "Plant Manager", email: "victor@summit.test", phone: "(503) 555-0127" }],
    projects: [
      { name: "Freezer building slab heave investigation", kind: "repair", startMonth: 0, months: 9 },
    ],
  },
  {
    key: "slateridge",
    name: "Slate Ridge Construction",
    billingEmail: "ap@slateridge.test",
    line1: "786 Mason Street",
    city: "Hillsboro",
    region: "OR",
    postalCode: "97124",
    rateCents: 19000,
    paymentTermsDays: 30,
    startMonth: 12,
    endMonth: null,
    weight: 6,
    lateness: 0,
    contacts: [{ name: "Kamala Deshmukh", title: "Preconstruction Director", email: "kamala@slateridge.test", phone: "(503) 555-0128" }],
    projects: [
      { name: "Semiconductor support building", kind: "newBuilding", startMonth: 0, months: null, rateCents: 20000 },
      { name: "Tool install platforms", kind: "tenant", startMonth: 8, months: null },
    ],
  },
  {
    key: "cedarhollow",
    name: "Cedar Hollow Medical Center",
    billingEmail: "ap@cedarhollow.test",
    line1: "823 Quay Street",
    city: "Tigard",
    region: "OR",
    postalCode: "97223",
    rateCents: 19500,
    paymentTermsDays: 45,
    startMonth: 13,
    endMonth: null,
    weight: 5,
    lateness: 1,
    contacts: [{ name: "Elaine Broussard", title: "Director of Facilities", email: "elaine@cedarhollow.test", phone: "(503) 555-0129" }],
    projects: [
      { name: "Imaging suite equipment anchorage", kind: "tenant", startMonth: 0, months: 7 },
      { name: "East wing seismic upgrade", kind: "seismic", startMonth: 6, months: null },
    ],
  },
  {
    key: "milldistrict",
    name: "Mill District Lofts HOA",
    billingEmail: "ap@milldistrict.test",
    line1: "860 Rail Avenue",
    city: "Portland",
    region: "OR",
    postalCode: "97209",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 14,
    endMonth: null,
    weight: 2,
    lateness: 0,
    skipBillingMonths: 1,
    contacts: [{ name: "Graham Liddell", title: "Board President", email: "graham@milldistrict.test", phone: "(503) 555-0130" }],
    projects: [
      { name: "Balcony and guardrail repairs", kind: "repair", startMonth: 0, months: 10 },
    ],
  },
  {
    key: "tessel",
    name: "Tessel Architecture",
    billingEmail: "ap@tessel.test",
    line1: "897 Tannery Lane",
    city: "Portland",
    region: "OR",
    postalCode: "97214",
    rateCents: 19000,
    paymentTermsDays: 30,
    startMonth: 14,
    endMonth: null,
    weight: 4,
    lateness: 0,
    contacts: [{ name: "Mina Takahashi", title: "Associate Principal", email: "mina@tessel.test", phone: "(503) 555-0131" }],
    projects: [
      { name: "Albina community center", kind: "newBuilding", startMonth: 0, months: null },
    ],
  },
  {
    key: "cobalt",
    name: "Cobalt Harbor Development",
    billingEmail: "ap@cobalt.test",
    line1: "934 Union Street",
    city: "Tacoma",
    region: "WA",
    postalCode: "98402",
    rateCents: 20500,
    paymentTermsDays: 30,
    startMonth: 15,
    endMonth: null,
    weight: 6,
    lateness: 1,
    contacts: [{ name: "Everett Lindholm", title: "Managing Partner", email: "everett@cobalt.test", phone: "(503) 555-0132" }],
    projects: [
      { name: "Harbor Street apartments, 142 units", kind: "newBuilding", startMonth: 0, months: null },
    ],
  },
  {
    key: "elkhorn",
    name: "Elkhorn Valley Fire District",
    billingEmail: "ap@elkhorn.test",
    line1: "971 Weir Road",
    city: "Molalla",
    region: "OR",
    postalCode: "97038",
    rateCents: 17000,
    paymentTermsDays: 45,
    startMonth: 15,
    endMonth: null,
    weight: 3,
    lateness: 2,
    contacts: [{ name: "Chief Marta Quist", title: "Fire Chief", email: "marta@elkhorn.test", phone: "(503) 555-0133" }],
    projects: [
      { name: "Station 2 apparatus bay addition", kind: "newBuilding", startMonth: 0, months: 12 },
    ],
  },
  {
    key: "kettlecreek",
    name: "Kettle Creek Builders",
    billingEmail: "ap@kettlecreek.test",
    line1: "1008 Alder Street",
    city: "Camas",
    region: "WA",
    postalCode: "98607",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 16,
    endMonth: null,
    weight: 4,
    lateness: 0,
    skipBillingMonths: 1,
    contacts: [{ name: "Jared Pruitt", title: "Owner", email: "jared@kettlecreek.test", phone: "(503) 555-0134" }],
    projects: [
      { name: "Winery production building", kind: "newBuilding", startMonth: 0, months: 10 },
      { name: "Custom homes, Prune Hill", kind: "residential", startMonth: 9, months: null },
    ],
  },
  {
    key: "juniper",
    name: "Juniper Row Studio",
    billingEmail: "ap@juniper.test",
    line1: "1045 Burnside Avenue",
    city: "Hood River",
    region: "OR",
    postalCode: "97031",
    rateCents: 19000,
    paymentTermsDays: 15,
    startMonth: 17,
    endMonth: null,
    weight: 3,
    lateness: 0,
    contacts: [{ name: "Sasha Belmonte", title: "Architect", email: "sasha@juniper.test", phone: "(503) 555-0135" }],
    projects: [
      { name: "Orchard workforce housing", kind: "residential", startMonth: 0, months: null },
    ],
  },
  {
    key: "halvorsen",
    name: "Halvorsen Marine Supply",
    billingEmail: "ap@halvorsen.test",
    line1: "1082 Foundry Row",
    city: "Astoria",
    region: "OR",
    postalCode: "97103",
    rateCents: 18500,
    paymentTermsDays: 30,
    startMonth: 17,
    endMonth: 26,
    weight: 1,
    lateness: 0,
    contacts: [{ name: "Erik Halvorsen", title: "General Manager", email: "erik@halvorsen.test", phone: "(503) 555-0136" }],
    projects: [
      { name: "Warehouse mezzanine", kind: "tenant", startMonth: 0, months: 5 },
    ],
  },
  {
    key: "hearthline",
    name: "Hearthline Homes",
    billingEmail: "ap@hearthline.test",
    line1: "1119 Harbor Way",
    city: "Happy Valley",
    region: "OR",
    postalCode: "97086",
    rateCents: 18000,
    paymentTermsDays: 30,
    startMonth: 18,
    endMonth: null,
    weight: 5,
    lateness: 1,
    contacts: [{ name: "Monique Farrow", title: "Director of Construction", email: "monique@hearthline.test", phone: "(503) 555-0137" }],
    projects: [
      { name: "Scouters Ridge phase 2 foundations", kind: "residential", startMonth: 0, months: null },
    ],
  },
  {
    key: "stonemill",
    name: "Stonemill Community College",
    billingEmail: "ap@stonemill.test",
    line1: "1156 Kiln Road",
    city: "Albany",
    region: "OR",
    postalCode: "97321",
    rateCents: 17500,
    paymentTermsDays: 45,
    startMonth: 18,
    endMonth: null,
    weight: 4,
    lateness: 2,
    contacts: [{ name: "Howard Epps", title: "Capital Projects Manager", email: "howard@stonemill.test", phone: "(503) 555-0138" }],
    projects: [
      { name: "Science building roof replacement", kind: "envelope", startMonth: 0, months: 9 },
      { name: "Campus seismic screening", kind: "seismic", startMonth: 8, months: null },
    ],
  },
  {
    key: "ostrander",
    name: "Ostrander Hale Architects",
    billingEmail: "ap@ostrander.test",
    line1: "1193 Larch Avenue",
    city: "Portland",
    region: "OR",
    postalCode: "97204",
    rateCents: 20000,
    paymentTermsDays: 30,
    startMonth: 19,
    endMonth: null,
    weight: 6,
    lateness: 0,
    contacts: [{ name: "Camille Ostrander", title: "Partner", email: "camille@ostrander.test", phone: "(503) 555-0139" }],
    projects: [
      { name: "Broadway office conversion to housing", kind: "seismic", startMonth: 0, months: null, rateCents: 21000 },
    ],
  },
  {
    key: "northbank",
    name: "Northbank Constructors",
    billingEmail: "ap@northbank.test",
    line1: "1230 Mason Street",
    city: "Vancouver",
    region: "WA",
    postalCode: "98661",
    rateCents: 19500,
    paymentTermsDays: 30,
    startMonth: 20,
    endMonth: null,
    weight: 5,
    lateness: 0,
    contacts: [{ name: "Dmitri Vasquez", title: "Project Manager", email: "dmitri@northbank.test", phone: "(503) 555-0140" }],
    projects: [
      { name: "Waterfront block C retail podium", kind: "newBuilding", startMonth: 0, months: null },
    ],
  },
  {
    key: "lumen",
    name: "Lumen Self Storage",
    billingEmail: "ap@lumen.test",
    line1: "1267 Quay Street",
    city: "Tualatin",
    region: "OR",
    postalCode: "97062",
    rateCents: 19000,
    paymentTermsDays: 30,
    startMonth: 20,
    endMonth: null,
    weight: 2,
    lateness: 1,
    contacts: [{ name: "Priscilla Yoon", title: "Regional Manager", email: "priscilla@lumen.test", phone: "(503) 555-0141" }],
    projects: [
      { name: "Canopy and solar array supports", kind: "tenant", startMonth: 0, months: 6 },
    ],
  },
  {
    key: "larchpoint",
    name: "City of Larch Point",
    billingEmail: "ap@larchpoint.test",
    line1: "1304 Rail Avenue",
    city: "Larch Point",
    region: "OR",
    postalCode: "97140",
    rateCents: 17500,
    paymentTermsDays: 45,
    startMonth: 21,
    endMonth: null,
    weight: 4,
    lateness: 1,
    contacts: [{ name: "Abel Fontaine", title: "Public Works Director", email: "abel@larchpoint.test", phone: "(503) 555-0142" }],
    projects: [
      { name: "City hall seismic retrofit", kind: "seismic", startMonth: 0, months: null },
    ],
  },
  {
    key: "wrenfield",
    name: "Wrenfield Architecture",
    billingEmail: "ap@wrenfield.test",
    line1: "1341 Tannery Lane",
    city: "Eugene",
    region: "OR",
    postalCode: "97401",
    rateCents: 19500,
    paymentTermsDays: 30,
    startMonth: 22,
    endMonth: null,
    weight: 4,
    lateness: 0,
    contacts: [{ name: "Beatrix Wren", title: "Principal", email: "beatrix@wrenfield.test", phone: "(503) 555-0143" }],
    projects: [
      { name: "University district student housing", kind: "residential", startMonth: 0, months: null },
    ],
  },
  {
    key: "marrowstone",
    name: "Marrowstone Capital",
    billingEmail: "ap@marrowstone.test",
    line1: "1378 Union Street",
    city: "Bellevue",
    region: "WA",
    postalCode: "98004",
    rateCents: 21500,
    paymentTermsDays: 30,
    startMonth: 23,
    endMonth: null,
    weight: 6,
    lateness: 0,
    contacts: [{ name: "Leland Roth", title: "Director of Construction", email: "leland@marrowstone.test", phone: "(503) 555-0144" }],
    projects: [
      { name: "Eastgate life science shell", kind: "newBuilding", startMonth: 0, months: null, rateCents: 22500 },
    ],
  },
  {
    key: "quarry",
    name: "Quarry Lane Athletic Club",
    billingEmail: "ap@quarry.test",
    line1: "1415 Weir Road",
    city: "Portland",
    region: "OR",
    postalCode: "97219",
    rateCents: 19500,
    paymentTermsDays: 30,
    startMonth: 23,
    endMonth: null,
    weight: 2,
    lateness: 0,
    contacts: [{ name: "Renee Castaneda", title: "General Manager", email: "renee@quarry.test", phone: "(503) 555-0145" }],
    projects: [
      { name: "Natatorium roof and envelope repair", kind: "envelope", startMonth: 0, months: null },
    ],
  },
  {
    key: "pike",
    name: "Pike & Sons Concrete",
    billingEmail: "ap@pike.test",
    line1: "1452 Alder Street",
    city: "Portland",
    region: "OR",
    postalCode: "97217",
    rateCents: 18500,
    paymentTermsDays: 15,
    startMonth: 24,
    endMonth: null,
    weight: 3,
    lateness: 0,
    contacts: [{ name: "Walter Pike", title: "Estimator", email: "walter@pike.test", phone: "(503) 555-0146" }],
    projects: [],
  },
  {
    key: "driftwood",
    name: "Driftwood Hotel Group",
    billingEmail: "ap@driftwood.test",
    line1: "1489 Burnside Avenue",
    city: "Cannon Beach",
    region: "OR",
    postalCode: "97110",
    rateCents: 20500,
    paymentTermsDays: 30,
    startMonth: 25,
    endMonth: null,
    weight: 4,
    lateness: 1,
    contacts: [{ name: "Odette Marchetti", title: "Vice President, Assets", email: "odette@driftwood.test", phone: "(503) 555-0147" }],
    projects: [
      { name: "Oceanfront hotel balcony replacement", kind: "envelope", startMonth: 0, months: null },
    ],
  },
  {
    key: "larkspur",
    name: "Larkspur Collective",
    billingEmail: "ap@larkspur.test",
    line1: "1526 Foundry Row",
    city: "Portland",
    region: "OR",
    postalCode: "97211",
    rateCents: 20000,
    paymentTermsDays: 30,
    startMonth: 26,
    endMonth: null,
    weight: 3,
    lateness: 0,
    contacts: [{ name: "Imani Brooks", title: "Design Director", email: "imani@larkspur.test", phone: "(503) 555-0148" }],
    projects: [
      { name: "Alberta arts building", kind: "newBuilding", startMonth: 0, months: null },
    ],
  },
  {
    key: "vantage",
    name: "Vantage Row Development",
    billingEmail: "ap@vantage.test",
    line1: "1563 Harbor Way",
    city: "Portland",
    region: "OR",
    postalCode: "97239",
    rateCents: 21000,
    paymentTermsDays: 30,
    startMonth: 27,
    endMonth: null,
    weight: 5,
    lateness: 0,
    contacts: [{ name: "Curtis Halloran", title: "Partner", email: "curtis@vantage.test", phone: "(503) 555-0149" }],
    projects: [
      { name: "South Waterfront tower peer review", kind: "study", startMonth: 0, months: null, rateCents: 22000 },
    ],
  },
  {
    key: "orchard",
    name: "Orchard Street Co-op",
    billingEmail: "ap@orchard.test",
    line1: "1600 Kiln Road",
    city: "Corvallis",
    region: "OR",
    postalCode: "97330",
    rateCents: 19000,
    paymentTermsDays: 30,
    startMonth: 28,
    endMonth: null,
    weight: 2,
    lateness: 0,
    contacts: [{ name: "Tamsin Oyelaran", title: "Operations Lead", email: "tamsin@orchard.test", phone: "(503) 555-0150" }],
    projects: [
      { name: "Store expansion and loading dock", kind: "tenant", startMonth: 0, months: null },
    ],
  },
];

/** The descriptions the bank prints for the firm's vendors, and the rules that give each its account. */
export const VENDORS = {
  rent: "ALDER STREET PROPERTIES RENT",
  health: "CASCADIA HEALTH PLAN PREMIUM",
  insurance: "BEACON MUTUAL PROF LIABILITY",
  bankFee: "MONTHLY SERVICE FEE",
  geotech: "ACH DEBIT TERRAFIRM GEOTECHNICAL",
  lab: "ACH DEBIT NORTHWEST MATERIALS LAB",
  accountant: "DUNMORE PRATT CPA",
  analysis: "STRUCTA ANALYSIS SUITE",
  cad: "DRAFTLINE CAD SUBSCRIPTION",
  supplies: "PAPER AND POST SUPPLY",
  marketing: "AEC FORUM SPONSORSHIP",
  licenses: "STATE ENGINEERING BOARD RENEWAL",
  travel: ["SKYWAY PARKING", "CASCADE RAIL TICKET", "HARBOR INN LODGING", "RIDGELINE CAR RENTAL", "FUEL STOP 118"],
  meals: ["THE DAILY GRIND CAFE", "LUNA TAQUERIA", "NOODLE HOUSE NW", "BRIDGE CITY DELI"],
  rules: [
    { pattern: "ALDER STREET PROPERTIES", code: "6510" },
    { pattern: "CASCADIA HEALTH PLAN", code: "6020" },
    { pattern: "BEACON MUTUAL", code: "6200" },
    { pattern: "MONTHLY SERVICE FEE", code: "6800" },
    { pattern: "TERRAFIRM GEOTECHNICAL", code: "5000" },
    { pattern: "NORTHWEST MATERIALS LAB", code: "5100" },
    { pattern: "DUNMORE PRATT", code: "6300" },
    { pattern: "STRUCTA ANALYSIS", code: "6100" },
    { pattern: "DRAFTLINE CAD", code: "6100" },
    { pattern: "PAPER AND POST", code: "6500" },
    { pattern: "AEC FORUM", code: "6400" },
    { pattern: "STATE ENGINEERING BOARD", code: "6700" },
    { pattern: "MEMBER DISTRIBUTION", code: "3300" },
    { pattern: "SKYWAY PARKING", code: "6600" },
    { pattern: "CASCADE RAIL", code: "6600" },
    { pattern: "HARBOR INN", code: "6600" },
    { pattern: "RIDGELINE CAR RENTAL", code: "6600" },
    { pattern: "FUEL STOP", code: "6600" },
    { pattern: "DAILY GRIND", code: "6610" },
    { pattern: "LUNA TAQUERIA", code: "6610" },
    { pattern: "NOODLE HOUSE", code: "6610" },
    { pattern: "BRIDGE CITY DELI", code: "6610" },
  ],
};

/** Recent bank rows no rule matches. They wait on the Review page for a person to pick an account. */
export const REVIEW_ROWS: { account: "checking" | "card"; daysAgo: number; description: string; amountCents: number }[] = [
  { account: "checking", daysAgo: 9, description: "CHECK 1482", amountCents: -125000 },
  { account: "checking", daysAgo: 6, description: "CITY PERMIT CENTER", amountCents: -48600 },
  { account: "checking", daysAgo: 4, description: "WIRE TRANSFER FEE", amountCents: -2500 },
  { account: "card", daysAgo: 5, description: "RIVERBEND CATERING", amountCents: -61240 },
  { account: "card", daysAgo: 2, description: "SURVEY EQUIPMENT RENTAL", amountCents: -38500 },
];
