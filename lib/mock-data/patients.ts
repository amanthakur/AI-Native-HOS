import type { SampleId, ISODate, Patient } from "@/types";
import { addDays } from "@/lib/utils/dates";
import { seeded } from "./random";

const WOMEN = "Ananya,Priya,Kavya,Ishita,Sanya,Divya,Pooja,Ritika,Shreya,Nandini,Aditi,Fatima,Gurleen,Lavanya,Mansi,Neha,Pallavi,Radhika,Simran,Tara,Uma,Vaishnavi,Zoya,Bhavna,Chitra".split(",");
const MEN = "Aarav,Vihaan,Kabir,Rohan,Siddharth,Aman,Karthik,Yash,Nikhil,Omkar,Pranav,Rahul,Sameer,Tejas,Varun,Zaid,Abhishek,Dev,Gaurav,Harsh,Irfan,Jatin,Manoj,Parth,Suresh".split(",");
const LAST = "Kulkarni,Mehta,Reddy,Nair,Verma,Deshpande,Shaikh,Iyer,Chavan,Agarwal,Pillai,Bose,Singh,Patel,Joshi,Naik,Thakkar,Rao,Fernandes,Gaikwad,Malhotra,Shetty,Das,Pathak,Salunkhe".split(",");
const AREAS: Record<string, [string, string[]]> = {
  "BR-1": ["Pune", ["Baner", "Aundh", "Wakad", "Kothrud", "Pashan"]],
  "BR-2": ["Mumbai", ["Andheri East", "Powai", "Goregaon", "Vile Parle", "Jogeshwari"]],
  "BR-3": ["Nashik", ["College Road", "Gangapur Road", "Indira Nagar", "Panchavati"]],
};
const CONDITIONS = ["Type 2 diabetes", "High blood pressure", "Asthma", "Hypothyroidism", "Migraine", "High cholesterol"];
const ALLERGIES = ["Penicillin", "Dust", "Peanuts", "Sulfa drugs", "Shellfish"];
const MEDICINES: [string, string][] = [["Metformin 500 mg", "Twice a day"], ["Telmisartan 40 mg", "Once a day"], ["Levothyroxine 50 mcg", "Once a day, before breakfast"], ["Atorvastatin 10 mg", "At night"]];
type Sample = [name: string, kind: string, sample: SampleId];
const CHEST: Sample = ["Chest X-ray", "X-ray", "chest-a"];
const KINDS: Sample[] = [["Complete blood count", "Lab report", "blood-count"], CHEST, ["Referral letter", "Letter", "referral"], ["ECG", "Heart tracing", "ecg"], ["Right knee X-ray", "X-ray", "knee"], ["Visit summary", "Summary", "visit-summary"], ["Blood sugar", "Lab report", "sugar"], ["Left hand X-ray", "X-ray", "hand"], ["Thyroid profile", "Lab report", "thyroid"]];
/** The demo patient has a longer story, with one kind of film taken twice so that they can be compared. */
const FIRST: [back: number, ...Sample][] = [
  [6, "Complete blood count", "Lab report", "blood-count"], [34, ...CHEST], [35, "ECG", "Heart tracing", "ecg"], [41, "Referral letter", "Letter", "referral"], [96, "Cholesterol and fats", "Lab report", "lipids"],
  [160, "Blood sugar", "Lab report", "sugar"], [161, "Thyroid profile", "Lab report", "thyroid"], [298, "Visit summary", "Summary", "visit-summary"], [402, "Chest X-ray", "X-ray", "chest-b"], [403, "Complete blood count", "Lab report", "blood-count"], [655, "Left hand X-ray", "X-ray", "hand"],
];

/** Passes over random numbers that older sample files used, so that everyone after them stays the same person. */
const skip = (r: ReturnType<typeof seeded>, n: number) => { for (let k = 0; k < n; k++) r.next(); return true; };

/** 100 made-up patients. The first few are named in the sample conversations. */
export function seedPatients(today: ISODate): Patient[] {
  const r = seeded(2027);
  return Array.from({ length: 100 }, (_, i) => {
    const female = i % 2 === 0;
    const half = Math.floor(i / 2);
    const first = (female ? WOMEN : MEN)[half % 25];
    const last = LAST[(half * 7 + (female ? 0 : 3) + Math.floor(half / 25) * 5) % 25];
    const branchId = i % 10 < 5 ? "BR-1" : i % 10 < 8 ? "BR-2" : "BR-3";
    const [city, areas] = AREAS[branchId];
    const age = r.chance(0.18) ? r.int(1, 15) : r.int(19, 78);
    const older = age > 38;
    const conditions = older && r.chance(0.55) ? [r.pick(CONDITIONS)] : [];
    // More people registered lately than a year ago.
    const back = Math.floor(Math.pow(r.next(), 1.5) * 350);
    const registeredOn = i === 0 ? addDays(today, -760) : i > 94 ? today : addDays(today, -1 - back);
    return {
      id: `PT-${1001 + i}`,
      name: `${first} ${last}`,
      phone: `+91 90000 ${String(40001 + i)}`,
      email: r.chance(0.6) ? `${first}.${last}@mail.example`.toLowerCase() : undefined,
      age,
      gender: female ? "Female" : "Male",
      bloodGroup: r.pick(["A+", "B+", "O+", "AB+", "O−", "B−", "A−"]),
      address: `${r.int(2, 98)}, ${r.pick(areas)}`,
      city,
      branchId,
      registeredOn,
      registeredVia: r.pick(["Reception", "WhatsApp", "WhatsApp", "Website"] as const),
      emergencyContact: { name: `${r.pick(female ? MEN : WOMEN)} ${last}`, relation: age < 18 ? "Parent" : r.pick(["Spouse", "Sibling", "Parent"]), phone: `+91 90000 ${String(50001 + i)}` },
      conditions,
      allergies: r.chance(0.25) ? [r.pick(ALLERGIES)] : [],
      medications: conditions.length ? [r.pick(MEDICINES)].map(([name, dose], m) => ({ id: `M-${i}-${m}`, name, dose, since: addDays(registeredOn, -r.int(20, 400)) })) : [],
      documents: skip(r, i === 0 ? 3 : r.int(0, 3)) && i === 0
        ? FIRST.map(([days, name, kind, sample], d) => ({ id: `D-0-${d}`, name, kind, sample, size: (180 + d * 41) * 1024, uploadedOn: addDays(today, -days) }))
        : Array.from({ length: 2 + (i % 3) }, (_, d) => {
            const [name, kind, sample] = KINDS[(i + d * 4) % KINDS.length];
            return { id: `D-${i}-${d}`, name, kind, sample, size: (120 + ((i * 37 + d * 211) % 900)) * 1024, uploadedOn: addDays(today, -Math.round((d * 0.3 + 0.08) * (60 + i * 3))) };
          }),
    };
  });
}
