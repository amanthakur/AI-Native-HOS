import { Icon } from "neev";
import { AssistantMark } from "@/components/assistant/panel";

const TALK: [from: "patient" | "ai", text: string][] = [
  ["patient", "I want to book an appointment with a cardiologist."],
  ["ai", "Certainly. Would you prefer an appointment today or tomorrow?"],
  ["patient", "Tomorrow morning."],
  ["ai", "Dr. Sharma is available at 10:00 AM and 11:30 AM. Which slot would you prefer?"],
  ["patient", "10 AM."],
];

/** Beside the sign-in form: one evening message becoming a booking, the way the product does it. */
export function AuthPanel() {
  return (
    <aside className="auth__side" aria-label="About Hospital OS">
      <div className="scene">
        <h2>A patient writes at 9 PM. The visit is booked by 9:01.</h2>
        <div className="scene__talk">
          {TALK.map(([from, text], i) => <div key={text} className="bubble" data-from={from} style={{ animationDelay: `${300 + i * 420}ms` }}>{from === "ai" && <span className="bubble__by"><Icon name="spark" /> AI Receptionist</span>}<p>{text}</p></div>)}
          <div className="scene__done" style={{ animationDelay: `${300 + TALK.length * 420}ms` }}>
            <Icon name="check-circle" />
            <span><strong>Booked with Dr. Sharma</strong><small>Tomorrow, 10:00 AM. The front desk sees it at once.</small></span>
          </div>
        </div>
        <p className="scene__foot"><AssistantMark size={24} />People stay in charge. The AI books visits and prepares work. It never gives medical advice.</p>
      </div>
    </aside>
  );
}
