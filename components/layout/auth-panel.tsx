import { Icon } from "neev";

/** Beside the sign-in form: what the product does, shown with its main conversation. */
export function AuthPanel() {
  return (
    <aside className="auth__side" aria-label="About Hospital OS">
      <div className="grid max-w-md gap-6">
        <h2 className="m-0 text-2xl font-medium tracking-tight">A patient writes at 9 PM. The visit is booked by 9:01.</h2>
        <div className="grid gap-2">
          <div className="bubble" data-from="patient"><p>I want to book an appointment with a cardiologist.</p></div>
          <div className="bubble" data-from="ai"><span className="bubble__by"><Icon name="spark" /> AI Receptionist</span><p>Certainly. Would you prefer an appointment today or tomorrow?</p></div>
          <div className="bubble" data-from="patient"><p>Tomorrow morning.</p></div>
          <div className="bubble" data-from="ai"><span className="bubble__by"><Icon name="spark" /> AI Receptionist</span><p>Dr. Sharma is available at 10:00 AM and 11:30 AM. Which slot would you prefer?</p></div>
        </div>
        <p className="m-0 text-ink-2">The front desk sees every message and can take over at any point. The AI books visits. It never gives medical advice.</p>
      </div>
    </aside>
  );
}
