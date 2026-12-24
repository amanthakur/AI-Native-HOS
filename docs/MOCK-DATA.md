# Mock data

`createDataset(now)` in `lib/mock-data/index.ts` builds two hospitals and the platform. The same date
always gives the same data. Every record of a hospital carries its `hospitalId`, and its `branchId` where that applies.

| Records | Count | File |
| --- | --- | --- |
| Branches, departments, doctors, staff | 3, 8, 15, 15 | `hospital.ts` |
| Services, integrations, settings | 15, 7, 1 | `hospital.ts` |
| Patients | 100 | `patients.ts` |
| Appointments | 50 | `appointments.ts` |
| Medicines, supplies, suppliers, purchase orders, invoices | 20, 8, 4, 4, 15 | `operations.ts` |
| Agents, conversations, AI activities, workflows | 7, 20, 10, 6 | `ai.ts` |
| User accounts: ten for the demo, five more | 15 | `people.ts` |
| Vitals, notes, follow-ups, clinical tasks, refunds, sales, stock requests | A few each | `people.ts` |
| Hospitals on the platform, audit log, plans, support request | 10, 10, 3, 1 | `platform.ts` |
| Nirvaah Clinic, the owner's second hospital | 1 branch, 3 doctors, 10 patients, 7 visits | `second-hospital.ts` |
| Daily totals for charts | 180 days for each branch | `history.ts` |

The counts above are for the main hospital, Aarohan Hospitals. The other eight hospitals on the platform are account
rows only: they have no patients behind them.

## Rules it keeps

- Dates are placed around the day the demo is first opened. When that day has passed, the dashboard offers a reset.
- Appointments always fall inside the doctor's working days and hours, and never overlap. A test checks a full week.
- Booking references use the financial year: December 2026 is in FY 2026-27, so its references start with `HOS-2027-`.
- Phone numbers follow the +91 format with a `90000` prefix. Emails use the reserved `.example` domain.
- Medicine names are generic. Manufacturers and suppliers are invented.

## Where changes are kept

Records are saved in the browser's `localStorage` under `hospital-os-demo-v2`. Change that key in `store/db.ts` when a
record's shape changes, so old saved data is not loaded into new code.

The signed-in user is kept apart, under `hospital-os-session`.

Totals for today are counted from the live records. Totals for earlier days, and doctor utilization, are sample figures.
