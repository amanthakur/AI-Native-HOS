// Demo sign-in. The password is printed on the login page on purpose: it opens made-up records and protects nothing.
// Never put a real password, or a rule that keeps real data safe, in this file. See docs/SECURITY.md.

export const DEMO_PASSWORD = "HospitalDemo";
export const DEMO_CODE = "246810";

/** The ten accounts on the login page, in the order testers try them. */
export const DEMO_ACCOUNTS = [
  { email: "superadmin@demo.hospitalos.in", about: "Runs the platform" },
  { email: "owner@demo.hospitalos.in", about: "Two hospitals" },
  { email: "admin@demo.hospitalos.in", about: "Daily operations" },
  { email: "doctor@demo.hospitalos.in", about: "Own patients only" },
  { email: "reception@demo.hospitalos.in", about: "Bookings and check-in" },
  { email: "pharmacy@demo.hospitalos.in", about: "Medicines and sales" },
  { email: "finance@demo.hospitalos.in", about: "Invoices and refunds" },
  { email: "nurse@demo.hospitalos.in", about: "Assigned patients" },
  { email: "inventory@demo.hospitalos.in", about: "Equipment and supplies" },
  { email: "patient@demo.hospitalos.in", about: "Own visits and bills" },
] as const;
