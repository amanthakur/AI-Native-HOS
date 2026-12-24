# Connecting an API

Pages never call a server. They read lists with hooks and change records through `api` in `lib/api`. Two transports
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
`/notifications` `/roles`

| Request | Body | Answer |
| --- | --- | --- |
| `GET /patients` | | An array of patients |
| `POST /patients` | A patient without `id` | The saved patient, with its `id` |
| `PATCH /patients/:id` | The changed fields | 204 |
| `DELETE /patients/:id` | | 204 |
| `GET /settings`, `PUT /settings` | All settings | The settings, or 204 |

Requests send cookies (`credentials: "include"`), so use an HTTP-only session cookie and allow the app's origin in CORS.

## What the server must own

The demo decides these in the browser. A real server has to decide them again, because the browser can't be trusted.

| Rule | Where it is now |
| --- | --- |
| A slot can be booked once | `slotProblem` in `lib/scheduling.ts`. Use a unique constraint on doctor, date and time |
| Reference and invoice numbers | `lib/api/ids.ts` |
| Form rules | `lib/validations`, which the server can import |
| Steps that change several records | `lib/services`. Make each one a single transaction |
| Who can see and change what | Not enforced. The permissions are in `roles` |

## Next steps for each integration

- **Large lists.** The app loads whole lists. Add `?page=`, `?q=` and filters to the API, then page inside
  `RecordTable` and the hooks, before the patient list grows past a few thousand.
- **Charts.** Serve `DailyStat` rows from `/analytics/daily`, and use them in `useHistory` in `hooks/use-data.ts`.
- **AI Receptionist.** Replace `respond` in `lib/ai/receptionist.ts` with a server route that returns the same `Reply`.
  What it says is in `lib/ai/phrases.ts`.
  Keep the emergency and medical-advice checks in code, ahead of the model. Keep the model key on the server.
- **WhatsApp.** Receive messages at `/webhooks/whatsapp` and check their signature. Push new messages to the inbox over
  a WebSocket or server-sent events, and write them with `useDb.setState`.
- **Notifications.** `lib/services/notify.ts` fills the bell and follows the "In the app" column in settings. The email
  and WhatsApp columns are saved, but need a server to send anything.
- **Payments.** `recordPayment` in `lib/services/operations.ts` only records a payment. Create payment links on the
  server and update the invoice from the gateway's webhook.
- **Sign-in.** `components/layout/login-form.tsx` opens the dashboard without a check. `ME` in `store/ui.ts` stands in
  for the signed-in person.
- **Documents.** Uploads keep a file's name and size only. Add signed upload URLs and store files privately.
