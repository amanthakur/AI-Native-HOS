# Mock data

`createDataset(now)` in `lib/mock-data/index.ts` builds the whole hospital. The same date always gives the same data.

| Records | Count | File |
| --- | --- | --- |
| Branches, departments, doctors, staff | 3, 8, 15, 15 | `hospital.ts` |
| Services, roles, integrations, settings | 15, 6, 7, 1 | `hospital.ts` |
| Patients | 100 | `patients.ts` |
| Appointments | 50 | `appointments.ts` |
| Products, suppliers, purchase orders, invoices | 20, 4, 4, 15 | `operations.ts` |
| Agents, conversations, AI activities, workflows | 7, 20, 10, 6 | `ai.ts` |
| Daily totals for charts | 180 days for each branch | `history.ts` |

## Rules it keeps

- Dates are placed around the day the demo is first opened. When that day has passed, the dashboard offers a reset.
- Appointments always fall inside the doctor's working days and hours, and never overlap. A test checks a full week.
- Booking references use the financial year: December 2026 is in FY 2026-27, so its references start with `HOS-2027-`.
- Phone numbers follow the +91 format with a `90000` prefix. Emails use the reserved `.example` domain.
- Medicine names are generic. Manufacturers and suppliers are invented.

## Where changes are kept

Records are saved in the browser's `localStorage` under `hospital-os-demo-v1`. Change that key in `store/db.ts` when a
record's shape changes, so old saved data is not loaded into new code.

Totals for today are counted from the live records. Totals for earlier days, and doctor utilization, are sample figures.
