# Security: what the demo does, and what a real server must do

**The demo is not secure, and does not try to be.** Sign-in, roles and hospital limits all run in the browser. Anyone can
open the developer tools and read every record. That is acceptable only because every record is made up.

The checks in the app are for people: they hide what a role cannot use and explain a refusal. They are not a security
boundary. Before one real patient is entered, everything below has to exist on a server.

## What the demo does

| Part | Where | What it does |
| --- | --- | --- |
| Sign-in | `lib/auth` | Compares one shared password, printed on the login page. The one-time code is fixed and shown on screen |
| Session | `store/session.ts` | A user ID in session storage, or in local storage with "Remember me". It ends after the time in System Settings |
| Permissions | `lib/permissions/permissions.ts` | The full list. Screens, buttons and changes check these names |
| Roles | `lib/permissions/roles.ts` | The ten built-in roles. Custom roles are records, and can never hold a platform permission |
| Rules for changes | `lib/permissions/rules.ts` | Which permission each change needs, checked in `lib/api` |
| Record limits | `lib/permissions/scope.ts` | Hospital first, then branch, then role: own patients, assigned patients, medicines, supplies, own record |
| Page guard | `components/layout/area-screen.tsx` | Refuses an address before its page is downloaded, tells the person, and logs it |
| Audit log | `audit()` in `lib/api` | Sign-ins, refusals, users, roles, refunds, settings and support access. Record IDs, never names |

## What a server must own

1. **Sessions.** Issue a random session ID in a cookie that is `HttpOnly`, `Secure` and `SameSite=Lax`. Keep the session on
   the server with an idle limit and a hard limit. Change the ID after sign-in. End every session of a user when they
   are deactivated or their password is reset.
2. **Passwords.** Hash with Argon2id. Check new ones against known leaked passwords. Limit attempts by account and by
   address. Give the same answer for a wrong password and an unknown account.
3. **One-time codes.** Random, stored hashed, valid for five minutes, used once, with few attempts. Require a second factor
   for platform staff, owners and anyone who opens medical information.
4. **Permission on every request.** Work out the user, hospital, branches and permissions from the session, never from the
   request body or a header the browser sets. `lib/permissions` has no browser code in it, so the server can import it.
   Refuse by default.
5. **Hospital isolation.** Add `hospital_id` to every table and every unique key. In PostgreSQL, use row-level security with
   the hospital taken from the session, so a forgotten filter returns nothing. Test it with two hospitals.
6. **Branch and role limits.** Apply `visible()` as part of the query, not afterwards. A doctor's request for someone else's
   patient answers 404, not 403, so it does not confirm that the record exists.
7. **Least data.** Do not send fields the role may not see. The demo hides medical information from the front desk on
   screen, but the browser still holds it. The same goes for internal notes in the patient portal, and for
   patient names on other doctors' bookings (`busyTimes`).
8. **Invitations and deactivation.** Send a link that works once and expires. The person sets their own password. Nobody
   types a password for someone else.
9. **Audit log.** Written by the server in the same transaction as the change, append-only, with user, session, hospital,
   action, record ID, time and address. Log reads of medical records too. No patient names and no free text.
10. **Support access.** The flow in the demo is the one to keep: a request with a reason, a yes from the hospital, a time limit
    and a log entry for each use. The server must check the grant on every request, and it should never include
    clinical data. If that is ever unavoidable, make it a separate grant with a second approver.

## Addresses, logs and exports

- Addresses hold record IDs only. No names, phone numbers or reasons.
- The app writes nothing to the browser console.
- CSV exports contain patient data. A server should produce them, log them and check `reports.export` or `billing.export`.
- Files that people add lie in the browser's own database (`lib/files.ts`) without encryption. They stay there after signing out, and
  anyone with that browser can read them. The form says so and asks for sample files only.

## Before real data

Have the product reviewed against the Digital Personal Data Protection Act, 2023 and its rules, and against the ABDM health
data policies if it connects to ABHA. Plan for consent, purpose, retention, deletion requests, breach reporting,
encryption at rest, backups and a penetration test. This list is a starting point, not legal advice.
