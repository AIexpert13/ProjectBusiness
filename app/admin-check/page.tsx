"use client";

import { useState } from "react";

export default function AdminCheckPage() {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("The admin-style button has not been clicked.");

  return (
    <main className="admin-login-shell">
      <a href="/" className="admin-back">← Back to IntentHarbour</a>
      <form className="admin-login-card" onSubmit={(event) => { event.preventDefault(); setMessage("Admin-style form submitted successfully."); }}>
        <div className="admin-brand-mark">ih</div>
        <div className="admin-eyebrow">INTENTHARBOUR HQ</div>
        <h1>Admin sign in test</h1>
        <p>This test uses the same layout and CSS as the real admin sign-in page, without connecting to Supabase.</p>
        <label htmlFor="check-email">Email address</label>
        <input id="check-email" type="email" required />
        <label htmlFor="check-password">Password</label>
        <input id="check-password" type="password" required />
        <label htmlFor="check-react">React interaction</label>
        <input id="check-react" type="text" value={value} onChange={(event) => setValue(event.target.value)} />
        <button className="admin-primary" type="submit">Test form</button>
        <p aria-live="polite">{message} Characters typed: {value.length}</p>
      </form>
    </main>
  );
}
