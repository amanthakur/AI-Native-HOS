export const REPORT_KINDS = ["Blood or urine test", "X-ray or scan", "Prescription", "Discharge summary", "Video for the doctor", "Something else"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
