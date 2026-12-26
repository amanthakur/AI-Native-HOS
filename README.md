# Hospital OS

The frontend of an AI-native hospital operating system for clinics, hospitals and hospital groups in India. Ten roles sign in,
from the platform team to the patient, and each gets its own dashboard, sidebar and records. AI agents handle the
repetitive work and ask a person when they should.

It runs entirely on demo data in the browser. There is no backend, no AI model, no WhatsApp connection and no payment
gateway yet. Every patient, doctor and number is made up.

![A doctor asking about a patient, with the record open beside the chat](docs/assets/assistant.jpg)

## Work starts in a chat

Every role lands on **Ask**: the day in one sentence, one place to write and the work that is already prepared. The pages and
dashboards are still in the sidebar for people who want to look around.

- **The day is a line you can move through.** Each beat is an hour and holds its patients. Choose a beat, then a person, and the
  chat starts with their record open. The light stands over the current hour and changes colour from morning to night.
- **It understands while you type.** "book ananya monday 11 am" shows the visit it would prepare before you press Enter. A name it
  does not know, or something your role may not do, shows up there too.
- **Answers are pictures first:** calendar leaves for a move, gauges for stock, tiles for a patient, and one line for everything that
  happened to them.

- **Ask about a patient, then keep going.** "Prepare me for my next patient", then "Is she allergic to anything?", "Show her
  vitals". The chat remembers who it is about and shows the name above the message box. Type `@` to pick someone.
- **The record opens beside the chat** and stays live: save a note or a reading in the chat and it changes there.
- **Say what to do.** Doctors write notes, plan follow-ups and take leave. Nurses record vitals ("120/80 pulse 72 temp 36.8 oxygen
  98"). The front desk books, moves and replies. The pharmacy sells and receives orders. Accounts record payments. Patients
  book, move visits and write to the front desk. Anyone can ask for a report.
- **It prepares, you approve.** Notes and replies can be edited first. Nothing is saved until you press the button, and many
  actions can be undone.
- **It keeps to your role.** It reads the same limited records as the pages. A receptionist who asks about allergies is told no.
- **It never guesses a name.** If it can't find someone, it says so, and does not use the last patient instead.
- **It gives no medical advice.** Asked if a medicine is safe, it declines and shows what the record holds.

On any other page, **Ask** or Ctrl/⌘ J opens the same chat beside the page. Chats live in memory only: signing out or
reloading clears them, because they can name patients.

![The first page of the hospital owner](docs/assets/dashboard.jpg)

It follows rules in `lib/assistant`. **No AI model is connected.** [Connecting an API](docs/API.md) says how to add one.

## The inbox

**Conversations** answers one question first: who is waiting for a person?

- **Three lists.** "Needs you", "With AI" and "Done". A possible emergency comes first, then the longest wait. A closing
  "ok thanks" does not count as waiting.
- **One line on top of each chat** says what it is about and who wrote last, with the one likely next step.
- **A suggested reply** to send, edit or hide. Nothing goes out until a person presses Send.
- **Type `/`** for ready answers such as hours and address. "Team note" writes something only the staff can see.
- **Writing in a chat the AI has takes it over.** "Mark as done" opens the next person waiting, with Undo.

The lists, summaries and suggested replies follow written rules in `lib/assistant/inbox.ts` and the page itself.

![The inbox](docs/assets/inbox.jpg)

## Records

A patient opens **My Records**. A doctor or nurse opens a patient and presses **Reports and X-rays**. Both see the same file:
X-rays, laboratory reports, ECG, letters, medicines taken now and before, and prescriptions. Patients also see their bills.

- **Every file opens in full**, as an A4 page or as a film on black, with the rest of the file beside it. The arrow keys walk
  through it.
- **Films** can be zoomed, moved, made lighter, turned black on white, and compared with an earlier one of the same part.
- **Print or save PDF** gives one A4 page.
- **Reports from other labs.** A patient adds a PDF, photo or video from the dashboard or My Records, with the lab, the date and a
  note. The doctor finds it under **New from your patients**, and the patient sees who opened it. The files stay in the browser
  they were added in, so use sample files only.
- **Who sees it.** Patients see their own file, doctors their own patients, nurses the ones assigned to them. Owners,
  administrators and the front desk have no Records tab. Bills need the billing permission, which doctors do not hold. When
  staff open a file, the audit log records its number.

Everything in it is a sample and says so on the page. The X-rays are computed from simple shapes by `scripts/draw_xrays.py`, so they
show nobody. The app lists files. It does not read or explain them.

![An X-ray compared with an earlier one](docs/assets/records.jpg)

## Two brands

**Hospital OS** is the product: the top of the menu, the sign-in page and the tab icon. **The hospital** is where people work or are
treated, so its logo stands under the product's name in the menu, in the top bar on phones, on the profile badge, and at the head of
every bill, prescription and report. Those pages carry "Made with Hospital OS" in small print.

Owners and administrators change it in **Settings, Hospital profile**. Empty space around a logo is cut off, a white logo gets a dark
ground, and an SVG is turned into pixels. Each hospital has its own, and one without a logo shows its initials. The logos of
Aarohan and Nirvaah are made up. The code is in `lib/branding.ts`, and the product's mark in `components/layout/brand.tsx`.

## My profile

The picture at the top right opens a menu, and its first line opens **My Profile**. All ten roles have one at `/<area>/profile`.

- **A badge** with photo, name, role, ID and place of work. The photo is cut small and stays in the browser.
- **Account.** What the app calls you, your mobile number, light or dark, and the branch you work in now. Name, email and
  role stay with an administrator.
- **What I can do** lists the role in plain words. **Sign-ins** shows the last ones.
- A doctor also sees their practice, and a patient their record and contact details.

![My profile](docs/assets/profile.jpg)

## Colour and components

| Colour | Role |
| --- | --- |
| `#123B50` Primary | The stage, the profile badge, main buttons, your messages |
| `#0D9488` Accent | The logo, icons, the first chart colour, what is live, the glow on the stage |
| `#F5F8FA` Background | The ground of every page |
| `#FFFFFF` Surface | Cards and the side menu |
| `#172B4D` Text | Headings and text |
| `#16A34A` Success, `#D97706` Warning, `#DC2626` Error | Status dots, gauges and icons, always with a word beside them |

All of it is in `styles/theme.css`. Small text in teal, green, amber or red uses a darker step of the same colour, because the brand
colours alone are below 4.5:1 on white. Dark mode is built from the primary colour, with a lighter step of the accent (`#2DD4BF`).

The chat is made of Neev's components: `ChatThread`, `AskComposer`, `AgentSteps`, `ApprovalCard`, `PromptSuggestions`, `StatCard`,
`BarList`, `WorkIndicator` and `DocumentCanvas` for the record beside it.

## Sign in

Open the login page and press a role. To type it yourself, use one of these with the password **`HospitalDemo`**.

| Role | Email | Opens | Sees |
| --- | --- | --- | --- |
| SaaS Super Admin | superadmin@demo.hospitalos.in | `/platform/ask` | Hospitals, plans, usage, audit log. No patients |
| Hospital Owner | owner@demo.hospitalos.in | `/hospital/ask` | Everything in two hospitals, except medical information |
| Hospital Administrator | admin@demo.hospitalos.in | `/hospital/ask` | Daily operations. No finance |
| Doctor | doctor@demo.hospitalos.in | `/doctor/ask` | Own visits and own patients |
| Receptionist | reception@demo.hospitalos.in | `/reception/ask` | Two branches: bookings, check-in, inbox |
| Pharmacist | pharmacy@demo.hospitalos.in | `/pharmacy/ask` | Medicines only |
| Accountant | finance@demo.hospitalos.in | `/finance/ask` | Invoices, payments. Can ask for refunds, not approve them |
| Nurse | nurse@demo.hospitalos.in | `/nurse/ask` | Assigned patients |
| Inventory Manager | inventory@demo.hospitalos.in | `/inventory/ask` | Equipment and supplies, no medicines |
| Patient | patient@demo.hospitalos.in | `/patient/ask` | Own record |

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
4. **Patient.** Book a skin visit, then send the hospital a message. It lands in the receptionist's inbox, under **With AI** or **Needs you**.
5. **Accountant.** Open an invoice and request a refund. There is no approve button.
6. **Hospital Owner.** Approve the refund under Billing. Under Settings, Roles and permissions, make a custom role. Add a user
   with it. Switch to Nirvaah Clinic from the top bar: other patients, other doctors.
7. Still as the owner, type `/doctor/ask` in the address bar. The page refuses, and the refusal is logged.
8. As any role, use **Ask**. As the doctor, "Prepare me for my next patient" and then "Write a note for her". Try "Confirm pending visits" as the receptionist, or "Draft a purchase order for low stock" as the
   pharmacist, then **Undo**.
9. **SaaS Super Admin.** Open Hospitals, Aarohan Hospitals. Support access waits for the owner to allow it. Then see the audit log.

To start over, press **Reset demo data** under Settings (owner) or System Settings (super admin).

![The AI Receptionist page, with a test chat on the right](docs/assets/ai-receptionist.jpg)

![The AI Command Centre: three actions waiting for approval and the handoff queue](docs/assets/ai-command-centre.jpg)

![The permission matrix in settings](docs/assets/permissions.jpg)

## What is in it

| Area | Pages |
| --- | --- |
| `/platform` | Ask, Dashboard, Hospitals and onboarding, Subscriptions, Users, AI Usage, Integrations, Analytics, Audit Logs, System Settings |
| `/hospital` | Ask, Dashboard or Operations, AI Command Centre, Appointments, Calendar, Patients, Doctors, Departments, AI Receptionist, AI Agents, Conversations, Workflows, Pharmacy & Inventory, Staff, Billing, Services, Analytics, User Management, Branches, twelve settings pages |
| `/doctor` | Ask, Dashboard, Appointments, Calendar, Patients with notes and prescriptions, Clinical Tasks, Availability, Profile |
| `/reception` | Ask, Dashboard, Appointments, Calendar, Patients, Doctor Availability, AI Receptionist, Conversations |
| `/pharmacy` | Ask, Dashboard with sales, Medicines, Batches & Expiry, Movements, Suppliers, Purchase Orders, Reports |
| `/finance` | Ask, Dashboard, Invoices, Payments, Refunds, Outstanding, Reports with reconciliation |
| `/nurse` | Ask, Dashboard, Assigned Patients, Check-in, Vitals, Clinical Tasks, Follow-ups |
| `/inventory` | Ask, Dashboard, Inventory and stock requests, Products, Movements, Suppliers, Purchase Orders, Reports |
| `/patient` | Ask, Dashboard, Book, Appointments, Records, Bills, Messages, Profile |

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
lib/assistant/       the assistant for people who sign in: answers, skills, reports, what it may read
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
