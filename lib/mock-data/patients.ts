import type { ISODate, Patient } from "@/types";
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
const KINDS: [string, string][] = [["Blood test report.pdf", "Lab report"], ["Referral letter.pdf", "Letter"], ["ID proof.jpg", "Identity"], ["Discharge summary.pdf", "Summary"], ["X-ray.jpg", "Imaging"]];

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
    const registeredOn = i > 94 ? today : addDays(today, -1 - back);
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
      documents: Array.from({ length: i === 0 ? 3 : r.int(0, 3) }, (_, d) => {
        const [name, kind] = KINDS[(i + d) % KINDS.length];
        return { id: `D-${i}-${d}`, name, kind, size: r.int(90, 2400) * 1024, uploadedOn: registeredOn };
      }),
    };
  });
}
