# Connecting an API

Pages never call a server. They read lists with hooks and change records through `api` in `lib/api`. Read
[SECURITY.md](SECURITY.md) first: it says what the server has to check. Two transports
implement the same interface (`lib/api/transport.ts`): `mock.ts` and `rest.ts`.

```bash
# .env.local
NEXT_PUBLIC_API_MODE=rest
NEXT_PUBLIC_API_URL=https://api.your-hospital.in/v1
```

With these set, the app loads every list from the server when it opens and sends each change to it. An update shows at
once and is put back if the server refuses it. The REST transport has not been run against a real server yet.

## The contract

Shapes are in `types/index.ts`. Each list is one resource, named in kebab case:

`/branches` `/departments` `/doctors` `/patients` `/appointments` `/agents` `/activities` `/conversations` `/workflows`
`/products` `/movements` `/suppliers` `/purchase-orders` `/invoices` `/services` `/staff` `/tasks` `/integrations`
`/notifications` `/roles` `/vitals` `/notes` `/follow-ups` `/clinical-tasks` `/refunds` `/sales` `/stock-requests`
`/support-grants`

Platform lists: `/users` `/tenants` `/audit-log` `/platform-integrations`. `/users` also serves hospital administrators,
limited to their own hospital. `/audit-log` is read-only: the server writes it.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /patients` | | An array of patients |
| `POST /patients` | A patient without `id` | The saved patient, with its `id` |
| `PATCH /patients/:id` | The changed fields | 204 |
| `DELETE /patients/:id` | | 204 |
| `GET /settings` | | Settings by hospital ID, for the hospitals the person belongs to |
| `PUT /settings` | One hospital's settings | 204 |
| `GET /platform-settings` | | Platform rules. Hospital users need only `notice` and `supportMaxHours` |

Every hospital record has a `hospitalId`. The app sends it when it creates one, but the server must take the hospital from
the session and ignore what the browser says. Lists return only what the person may see.

| Answer | When |
| --- | --- |
| 401 | No session, or it ran out. The app goes to `/login` |
| 403 | Signed in, without the permission. `lib/permissions/rules.ts` says which one each change needs |
| 404 | The record does not exist, or belongs to someone else's hospital, branch or patient list |
| 409 | The slot was just taken, or the stock ran out |
| 422 | The form rules in `lib/validations` failed |

Requests send cookies (`credentials: "include"`), so use an HTTP-only session cookie and allow the app's origin in CORS.

## What the server must own

The demo decides these in the browser. A real server has to decide them again, because the browser can't be trusted.

| Rule | Where it is now |
| --- | --- |
| A slot can be booked once | `slotProblem` in `lib/scheduling.ts`. Use a unique constraint on doctor, date and time |
| Reference and invoice numbers | `lib/api/ids.ts` |
| Form rules | `lib/validations`, which the server can import |
| Steps that change several records | `lib/services`. Make each one a single transaction |
| Who can see what | `visible` in `lib/permissions/scope.ts`. Put it in the query |
| Who can change what | `needed` in `lib/permissions/rules.ts`, and `checkUser` in `lib/api/index.ts` |
| How long support access lasts | `grantState` in `lib/services/people.ts` |

## Next steps for each integration

- **Large lists.** The app loads whole lists. Add `?page=`, `?q=` and filters to the API, then page inside
  `RecordTable` and the hooks, before the patient list grows past a few thousand.
- **Charts.** Serve `DailyStat` rows from `/analytics/daily`, and use them in `useHistory` in `hooks/use-data.ts`.
- **AI Receptionist.** Replace `respond` in `lib/ai/receptionist.ts` with a server route that returns the same `Reply`.
  What it says is in `lib/ai/phrases.ts`.
  Keep the emergency and medical-advice checks in code, ahead of the model. Keep the model key on the server.
- **Assistant.** `answer` in `lib/assistant/answer.ts` returns a `Reply`: text, what was read, and blocks such as rows, slots
  or a proposal, and a record to open beside the chat. What it can do is listed in `lib/assistant/skills.ts`. Let a model choose among those intents as tools, on the server, with the person's own permissions. Keep three
  limits in code: record limits, a yes from the person before any change, and the emergency and medical-advice checks.
- **WhatsApp.** Receive messages at `/webhooks/whatsapp` and check their signature. Push new messages to the inbox over
  a WebSocket or server-sent events, and write them with `useDb.setState`.
- **Notifications.** `lib/services/notify.ts` fills the bell and follows the "In the app" column in settings. The email
  and WhatsApp columns are saved, but need a server to send anything.
- **Payments.** `recordPayment` in `lib/services/operations.ts` only records a payment. Create payment links on the
  server and update the invoice from the gateway's webhook.
- **Sign-in.** Replace the four functions in `lib/auth/index.ts`. The screens stay as they are.

  | Request | Body | Answer |
  | --- | --- | --- |
  | `POST /auth/login` | `identity`, `password`, `remember` | The user, or `otpRequired` |
  | `POST /auth/otp`, `POST /auth/otp/verify` | `identity`; then `identity`, `code` | 204; then the user |
  | `GET /auth/session` | | User, role, permissions, hospital, branches. Use it in `restoreSession` |
  | `PUT /auth/place` | `hospitalId`, `branchId` | 204. The server checks both are assigned |
  | `POST /auth/logout` | | 204 |
  | `POST /auth/forgot`, `POST /auth/reset` | `identity`; then `token`, `password` | 204 |
  | `POST /users/:id/invite`, `/reset-password`, `/deactivate` | | 204. Ends the user's sessions where needed |

- **Support access.** `POST /support-grants` asks, `POST /support-grants/:id/approve` is for the hospital only, and
  `POST /support-grants/:id/end` is for both. `GET /tenants/:id/support-view` answers only while a grant is active.
- **New hospitals.** `onboardHospital` in `lib/services/people.ts` creates the hospital, its settings, a branch, the agents and the
  owner's account. On a server that is one transaction.
- **Documents.** The demo keeps added files in IndexedDB (`lib/files.ts`). A server needs signed upload URLs, private storage, a
  virus scan, its own check of type and size, and links that expire. A patient may add to their own record and remove only what they
  added: `lib/services/records.ts` has the rules, and the server must check them again.
