# Hospital OS

The frontend of an AI-native hospital operating system for clinics, hospitals and hospital groups in India. Staff run
appointments, patients, pharmacy, billing and rosters in it, while AI agents handle the repetitive work and ask a person
when they should.

It runs entirely on demo data in the browser. There is no backend, no AI model, no WhatsApp connection and no payment
gateway yet. Every patient, doctor and number is made up.

![The dashboard: key figures for today and a board of each doctor's slots](docs/assets/dashboard.jpg)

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
| `npm test` | Tests the scheduling rules, the demo data and the scripted receptionist |
| `npm run check` | Types, lint, tests and build, as CI runs them |

## Put it online

The build is plain static files, so any host works.

- **GitHub Pages:** in the repository, open Settings, then Pages, and set Source to **GitHub Actions**. Then run the
  "Check and deploy" workflow once, or push to `main`. The site appears at `https://<owner>.github.io/<repository>/`.
- **Vercel or Netlify:** import the repository. No settings are needed.

## A five-minute demo

1. **AI Receptionist.** Under "Try it as a patient", press the cardiologist question, answer "Tomorrow morning", then
   "The first one". The booking reference is real within the demo.
2. **Calendar.** Go to tomorrow. The new visit is there. Drag it to another free slot.
3. **AI Receptionist** again, "Start again", then "Mujhe dil ke doctor ko dikhana hai". It books in Hindi too. Start again
   once more with "I have chest pain". It gives the emergency numbers, gives no advice
   and calls the front desk.
4. **Conversations.** Open that chat, take over from the AI, reply, and add an internal note.
5. **AI Command Centre.** Approve the drafted purchase order. Then find it under Pharmacy & Inventory, Purchase orders,
   and receive the stock.

To start over, go to Hospital Settings and press **Reset demo data**.

![The AI Receptionist page, with a test chat on the right](docs/assets/ai-receptionist.jpg)

![The AI Command Centre: three actions waiting for approval and the handoff queue](docs/assets/ai-command-centre.jpg)

## What is in it

| Area | Pages |
| --- | --- |
| Overview | Dashboard, AI Command Centre |
| Patient operations | Appointments, Calendar (day, week, month), Patients and profiles, Doctors and profiles, Departments |
| AI workforce | AI Receptionist, AI Agents and their details, Conversations, Automation Workflows |
| Hospital operations | Pharmacy & Inventory, Staff, Billing & Payments, Services & Procedures |
| Insights | Analytics & Reports |
| Administration | Eleven settings pages, including branches, roles, WhatsApp and integrations |
| Sign-in | Login, Forgot password |

## How it is built

Next.js (App Router), React, TypeScript, Tailwind CSS, React Hook Form, Zod, TanStack Table and Zustand.

The interface is built with the [Neev](https://github.com/amanthakur/Neev) design system. Neev supplies the components,
charts and icons, so shadcn/ui, Recharts and Lucide are not used: a second set of each would look and behave
differently. `styles/theme.css` holds the only changes to Neev, which are a teal accent, 14px large corners and a chart
palette to match. Neev is pinned to one commit in `package.json`.

```
app/                 routes: (auth) and (dashboard)
components/ui/       shared pieces: tables, forms, filters, status badges, page layout
components/<area>/   one folder for each part of the hospital
hooks/               reading data: useList, useBranchList, useLookup, useDays
lib/api/             the only way records change; mock and REST versions
lib/services/        actions that touch several records, such as booking a visit
lib/scheduling.ts    which slots exist and which are free
lib/ai/              the scripted receptionist
lib/mock-data/       the demo hospital
lib/validations/     Zod schemas for every form
store/               Zustand: records, and what is open on screen
styles/              theme and the few custom layouts
types/               the shape of every record
```

- [Mock data](docs/MOCK-DATA.md): what is in the demo and how to change it.
- [Connecting an API](docs/API.md): the REST contract, and what to build for WhatsApp, the AI and sign-in.

## Limits of this phase

- Sign-in accepts anything and protects nothing. Roles and permissions can be edited but are not enforced.
- The AI Receptionist follows a script. It understands common phrasings in English and
  Hindi, not free conversation.
- Totals before today are sample figures. They are not the sum of the records in the app.
- Records are saved in one browser. Two people do not see each other's changes.
- Do not enter real patient information. Before that, the product needs a backend with access control, audit logs,
  consent, encryption and a review against India's data protection law.
