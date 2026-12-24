// Everything the scripted receptionist can say, in English and in Hindi as people type it on WhatsApp.

export type Lang = "en" | "hi";

const en = {
  crisis: "I’m really glad you wrote. Please call 112 now if anyone is in danger. You can also call Tele-MANAS on 14416, free, at any hour. I am asking a person here to reply right away.",
  emergency: "This may be an emergency. Please call 112, or 108 for an ambulance, or come to our emergency desk now. I can’t give medical advice, so I am alerting our front desk.",
  person: "Of course. I am passing you to our front desk. They will reply here.",
  noVisit: "I can’t find an upcoming appointment for this number. Would you like to book one?",
  askCancel: (doctor: string, when: string) => `You have an appointment with ${doctor} on ${when}. Shall I cancel it? Please reply yes or no.`,
  cancelled: (ref: string) => `Appointment ${ref} is cancelled. Would you like to book another time?`,
  kept: "No problem, your appointment stays as it is. Anything else I can help with?",
  askMove: (doctor: string, when: string) => `Your visit with ${doctor} is on ${when}. Which day would suit you better?`,
  moved: (ref: string, when: string) => `Done. Appointment ${ref} is now on ${when}.`,
  medical: "I can’t give medical advice, but a doctor can help. Which department would you like, or shall I book General Medicine?",
  medicalFor: (department: string) => `I can’t give medical advice, but our ${department} doctors can help. Would you prefer an appointment today or tomorrow?`,
  askDepartment: "Certainly. Which department would you like? For example Cardiology, Paediatrics or General Medicine.",
  askDay: "Certainly. Would you prefer an appointment today or tomorrow?",
  tooFar: (days: number, limit: string) => `We book up to ${days} days ahead. Please pick a day before ${limit}.`,
  nothingOn: (day: string) => `There is nothing free on ${day}. `,
  nothingIn: (period: string) => `There is nothing free in the ${period}. `,
  offer: (doctor: string, place: string, day: string, times: string, several: boolean) => `${doctor} is available${place && ` at ${place}`}${day && ` on ${day}`} at ${times}. ${several ? "Which slot would you prefer?" : "Shall I book it?"}`,
  noSlots: "I can’t find a free slot in the next two weeks. I am passing you to our front desk so they can help.",
  booked: (ref: string) => `Your appointment request is confirmed. Your booking reference is ${ref}.`,
  thanks: "You’re welcome. Message us here any time.",
  giveUp: "I’m not sure I understood that, so I am passing you to our front desk. They will reply here.",
  againTimes: (times: string) => `Please pick one of these times: ${times}.`,
  againDay: "Which day would you like? For example today, tomorrow or Monday.",
  againDepartment: "Which department would you like? For example Cardiology or Paediatrics.",
  again: "I can book, move or cancel an appointment, or tell you our timings and fees. What would you like to do?",
  fee: (department: string, fee: string) => `A ${department} consultation is ${fee}. Would you like to book one?`,
  feeRange: (low: string, high: string) => `${low} to ${high}, depending on the doctor`,
  feeAsk: "Fees depend on the department. Which department are you asking about?",
  hours: (branch: string, from: string, to: string) => `${branch} is open from ${from} to ${to}. The emergency desk is open at all hours.`,
  address: (branch: string, address: string) => `${branch} is at ${address}. There is patient parking at the main gate.`,
  myVisit: (doctor: string, when: string, ref: string) => `You are booked with ${doctor} on ${when}. Your reference is ${ref}.`,
  taken: "That slot was just taken. Would you like another time?",
  at: (day: string, time: string) => `${day} at ${time}`,
  and: " and ",
};
type Phrases = typeof en;

const formal: Partial<Phrases> = {
  kept: "Certainly. Your appointment remains as booked. May I help with anything else?",
  askDepartment: "Certainly. Please tell me which department you require, for example Cardiology, Paediatrics or General Medicine.",
  thanks: "Thank you for writing to us. Please message here whenever you need assistance.",
};

const hi: Phrases = {
  crisis: "Aapne likha, yeh bahut accha kiya. Agar koi khatre mein hai to abhi 112 par call karein. Tele-MANAS 14416 par bhi call kar sakte hain, yeh free hai aur din-raat khula hai. Main abhi yahan ek vyakti ko jawab dene ke liye bol raha hoon.",
  emergency: "Yeh emergency ho sakti hai. Abhi 112 par call karein, ambulance ke liye 108, ya hamare emergency desk par aa jaiye. Main medical salah nahi de sakta, isliye front desk ko bata raha hoon.",
  person: "Zaroor. Main aapko front desk se jod raha hoon. Woh yahin jawab denge.",
  noVisit: "Is number par koi aane wala appointment nahi mila. Kya aap naya book karna chahenge?",
  askCancel: (doctor, when) => `Aapka appointment ${doctor} ke saath ${when} ka hai. Kya main ise cancel kar doon? Haan ya nahi likhein.`,
  cancelled: (ref) => `Appointment ${ref} cancel ho gaya hai. Kya aap doosra time book karna chahenge?`,
  kept: "Theek hai, aapka appointment waisa hi rahega. Aur kuch madad chahiye?",
  askMove: (doctor, when) => `Aapki visit ${doctor} ke saath ${when} ko hai. Aapko kaunsa din theek rahega?`,
  moved: (ref, when) => `Ho gaya. Appointment ${ref} ab ${when} ko hai.`,
  medical: "Main medical salah nahi de sakta, lekin doctor madad kar sakte hain. Kis department ke liye appointment chahiye? General Medicine book kar doon?",
  medicalFor: (department) => `Main medical salah nahi de sakta, lekin hamare ${department} ke doctor madad kar sakte hain. Appointment aaj chahiye ya kal?`,
  askDepartment: "Zaroor. Kis department ke liye? Jaise Cardiology, Paediatrics ya General Medicine.",
  askDay: "Zaroor. Appointment aaj chahiye ya kal?",
  tooFar: (days, limit) => `Hum ${days} din aage tak book karte hain. ${limit} se pehle ka din chunein.`,
  nothingOn: (day) => `${day} ko koi slot khaali nahi hai. `,
  nothingIn: () => "Us samay koi slot khaali nahi hai. ",
  offer: (doctor, place, day, times, several) => `${doctor}${place && ` ${place} mein`}${day && ` ${day} ko`} ${times} par available hain. ${several ? "Kaunsa slot chahiye?" : "Book kar doon?"}`,
  noSlots: "Agle do hafte mein koi slot khaali nahi hai. Main aapko front desk se jod raha hoon.",
  booked: (ref) => `Aapka appointment confirm ho gaya hai. Aapka booking reference ${ref} hai.`,
  thanks: "Dhanyavaad. Kabhi bhi yahan message kijiye.",
  giveUp: "Main theek se samajh nahi paya, isliye aapko front desk se jod raha hoon. Woh yahin jawab denge.",
  againTimes: (times) => `In mein se ek time chunein: ${times}.`,
  againDay: "Kaunsa din chahiye? Jaise aaj, kal ya Monday.",
  againDepartment: "Kis department ke liye? Jaise Cardiology ya Paediatrics.",
  again: "Main appointment book, change ya cancel kar sakta hoon, aur timings aur fees bata sakta hoon. Aapko kya chahiye?",
  fee: (department, fee) => `${department} ki consultation fee ${fee} hai. Kya main book kar doon?`,
  feeRange: (low, high) => `${low} se ${high}, doctor ke hisaab se,`,
  feeAsk: "Fee department par depend karti hai. Kis department ke baare mein pooch rahe hain?",
  hours: (branch, from, to) => `${branch} ${from} se ${to} tak khula hai. Emergency desk hamesha khula rehta hai.`,
  address: (branch, address) => `${branch} ka address: ${address}. Main gate par parking hai.`,
  myVisit: (doctor, when, ref) => `Aapki booking ${doctor} ke saath ${when} ki hai. Reference: ${ref}.`,
  taken: "Woh slot abhi bhar gaya. Doosra time chahiye?",
  at: (day, time) => `${day}, ${time}`,
  and: " aur ",
};

export const phrases = (lang: Lang, tone: "Formal" | "Friendly"): Phrases => (lang === "hi" ? hi : tone === "Formal" ? { ...en, ...formal } : en);

const HINDI = /[\u0900-\u097f]|\b(?:mujhe|chahiye|karna|karni|karwana|hai|hain|kal|aaj|parso|subah|shaam|dopahar|dikhana|milna|nahi|haan|kitni|kitna|kahan|kab|kya|ko|ke|ki|liye|mein|zaroor|dard|bukhar)\b/;
/** Hindi in either script. Short replies like "10 AM" keep the language of the chat so far. */
export const looksHindi = (text: string) => HINDI.test(text);
