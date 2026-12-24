# Hospital OS

The frontend of an AI-native hospital operating system for clinics, hospitals and hospital groups in India. Ten roles sign in,
from the platform team to the patient, and each gets its own dashboard, sidebar and records. AI agents handle the
repetitive work and ask a person when they should.

It runs entirely on demo data in the browser. There is no backend, no AI model, no WhatsApp connection and no payment
gateway yet. Every patient, doctor and number is made up.

![The owner's dashboard: key figures for today and a board of each doctor's slots](docs/assets/dashboard.jpg)

## Built around an assistant

Every role starts from a briefing: what is going on in one sentence, the day as beats, and the few decisions that wait
for that person. Below it are the figures. The assistant is on every page (**Ask**, or Ctrl/⌘ J, or type a question into search).

- **It prepares, you approve.** "Book Ananya Kulkarni with Dr Sharma on Monday at 11" finds the slot and shows the facts. Nothing is
  saved until you press the button, and most actions can be undone.
- **It keeps to your role.** It reads the same limited records as the pages. A receptionist who asks about revenue is told no.
- **It shows its work.** Each answer says what was read and links to the records.
- **It gives no medical advice.** Signs of an emergency get 112 and 108, and nothing else.

![The assistant drafting purchase orders beside the owner's home page](docs/assets/assistant.jpg)

It follows rules in `lib/assistant`. **No AI model is connected.** [Connecting an API](docs/API.md) says how to add one.

## Sign in

Open the login page and press a role. To type it yourself, use one of these with the password **`HospitalDemo`**.

| Role | Email | Opens | Sees |
| --- | --- | --- | --- |
| SaaS Super Admin | superadmin@demo.hospitalos.in | `/platform/dashboard` | Hospitals, plans, usage, audit log. No patients |
| Hospital Owner | owner@demo.hospitalos.in | `/hospital/dashboard` | Everything in two hospitals, except medical information |
| Hospital Administrator | admin@demo.hospitalos.in | `/hospital/operations` | Daily operations. No finance |
| Doctor | doctor@demo.hospitalos.in | `/doctor/dashboard` | Own visits and own patients |
| Receptionist | reception@demo.hospitalos.in | `/reception/dashboard` | Two branches: bookings, check-in, inbox |
| Pharmacist | pharmacy@demo.hospitalos.in | `/pharmacy/dashboard` | Medicines only |
| Accountant | finance@demo.hospitalos.in | `/finance/dashboard` | Invoices, payments. Can ask for refunds, not approve them |
| Nurse | nurse@demo.hospitalos.in | `/nurse/dashboard` | Assigned patients |
| Inventory Manager | inventory@demo.hospitalos.in | `/inventory/dashboard` | Equipment and supplies, no medicines |
| Patient | patient@demo.hospitalos.in | `/patient/dashboard` | Own record |

This is demo sign-in, not security. It runs in the browser and protects nothing. [Security](docs/SECURITY.md) says what a real
server must do.

![The login page, with a button for each role](docs/assets/login.jpg)

## Run it

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds a static site into `out/` |
| `npm start` | Serves `out/` on port 3000 |
| `npm test` | Tests who can see and change what, the scheduling rules, the demo data and the scripted receptionist |
| `npm run check` | Types, lint, tests and build, as CI runs them |

## Put it online

The build is plain static files, so any host works.

- **GitHub Pages:** in the repository, open Settings, then Pages, and set Source to **GitHub Actions**. Then run the
  "Check and deploy" workflow once, or push to `main`. The site appears at `https://<owner>.github.io/<repository>/`.
- **Vercel or Netlify:** import the repository. No settings are needed.

## A ten-minute demo

1. **Receptionist.** Check in the first patient. Open AI Receptionist, press the cardiologist question, answer "Tomorrow
   morning", then "The first one". The visit is in the calendar.
2. Press "Start again", then "Mujhe dil ke doctor ko dikhana hai": it books in Hindi too. Start again with "I have chest
   pain": it gives the emergency numbers, gives no advice and calls the front desk.
3. **Doctor.** The patient who checked in has a "Write note" button. Add a medicine and a follow-up date. Saving it completes
   the visit.
4. **Patient.** Book a skin visit, then send the hospital a message. It lands in the receptionist's inbox.
5. **Accountant.** Open an invoice and request a refund. There is no approve button.
6. **Hospital Owner.** Approve the refund under Billing. Under Settings, Roles and permissions, make a custom role. Add a user
   with it. Switch to Nirvaah Clinic from the top bar: other patients, other doctors.
7. Still as the owner, type `/doctor/dashboard` in the address bar. The page refuses, and the refusal is logged.
8. As any role, press **Ask**. Try "Confirm pending visits" as the receptionist, or "Draft a purchase order for low stock" as the
   pharmacist, then **Undo**.
9. **SaaS Super Admin.** Open Hospitals, Aarohan Hospitals. Support access waits for the owner to allow it. Then see the audit log.

To start over, press **Reset demo data** under Settings (owner) or System Settings (super admin).

![The AI Receptionist page, with a test chat on the right](docs/assets/ai-receptionist.jpg)

![The AI Command Centre: three actions waiting for approval and the handoff queue](docs/assets/ai-command-centre.jpg)

![The permission matrix in settings](docs/assets/permissions.jpg)

## What is in it

| Area | Pages |
| --- | --- |
| `/platform` | Dashboard, Hospitals and onboarding, Subscriptions, Users, AI Usage, Integrations, Analytics, Audit Logs, System Settings |
| `/hospital` | Dashboard or Operations, AI Command Centre, Appointments, Calendar, Patients, Doctors, Departments, AI Receptionist, AI Agents, Conversations, Workflows, Pharmacy & Inventory, Staff, Billing, Services, Analytics, User Management, Branches, twelve settings pages |
| `/doctor` | Dashboard, Appointments, Calendar, Patients with notes and prescriptions, Clinical Tasks, Availability, Profile |
| `/reception` | Dashboard, Appointments, Calendar, Patients, Doctor Availability, AI Receptionist, Conversations |
| `/pharmacy` | Dashboard with sales, Medicines, Batches & Expiry, Movements, Suppliers, Purchase Orders, Reports |
| `/finance` | Dashboard, Invoices, Payments, Refunds, Outstanding, Reports with reconciliation |
| `/nurse` | Dashboard, Assigned Patients, Check-in, Vitals, Clinical Tasks, Follow-ups |
| `/inventory` | Dashboard, Inventory and stock requests, Products, Movements, Suppliers, Purchase Orders, Reports |
| `/patient` | Dashboard, Book, Appointments, Documents, Bills, Messages, Profile |

## How access works

- `lib/permissions/permissions.ts` lists every permission. `roles.ts` gives them to the ten roles.
- `lib/routes/registry.ts` lists every address with the permission it needs. The sidebars, the page guard, the search box and the
  built pages all come from it. To add a page, add a line there and a component in `lib/routes/screens.tsx`.
- `lib/permissions/scope.ts` decides which records a person sees. Every hook reads through it.
- `lib/permissions/rules.ts` says what each change needs. `lib/api` refuses the rest and writes the refusal to the audit log.
- Buttons ask `useCan()("billing.refund")`. Links use `<GoTo screen="patients">`, which finds the page in the person's own area,
  or shows nothing.

## How it is built

Next.js (App Router), React, TypeScript, Tailwind CSS, React Hook Form, Zod, TanStack Table and Zustand.

The interface is built with the [Neev](https://github.com/amanthakur/Neev) design system. Neev supplies the components,
charts and icons, so shadcn/ui, Recharts and Lucide are not used: a second set of each would look and behave
differently. `styles/theme.css` holds the only changes to Neev, which are a teal accent, 14px large corners and a chart
palette to match. Neev is pinned to one commit in `package.json`.

```
app/                 one route group for each area, and (auth)
components/ui/       shared pieces: tables, forms, filters, status badges, page layout
components/<area>/   one folder for each part of the hospital
hooks/               reading data: useList, useBranchList, useLookup, useCan, useLink
lib/auth/            demo sign-in
lib/permissions/     permissions, roles, record limits, rules for changes
lib/routes/          every page, and who may open it
lib/api/             the only way records change; mock and REST versions
lib/services/        actions that touch several records, such as booking a visit
lib/scheduling.ts    which slots exist and which are free
lib/ai/              the scripted receptionist, for patients
lib/assistant/       the assistant for people who sign in: answers, briefings, what it may read
lib/mock-data/       two demo hospitals and the platform
lib/validations/     Zod schemas for every form
store/               Zustand: records, the session, and what is open on screen
styles/              theme and the few custom layouts
types/               the shape of every record
```

- [Security](docs/SECURITY.md): what the demo does not protect, and what a server must do.
- [Mock data](docs/MOCK-DATA.md): what is in the demo and how to change it.
- [Connecting an API](docs/API.md): the REST contract, and what to build for WhatsApp, the AI and sign-in.

## Limits of this phase

- Sign-in is a demo with one shared password. Roles are enforced in the browser only, which stops nobody with developer tools.
- The assistant follows rules, and says so. It understands the requests it suggests and close variations.
- The AI Receptionist follows a script. It understands common phrasings in English and
  Hindi, not free conversation.
- Totals before today are sample figures. They are not the sum of the records in the app.
- Records are saved in one browser. Two people do not see each other's changes.
- Do not enter real patient information. Before that, the product needs a backend with access control, audit logs,
  consent, encryption and a review against India's data protection law.
