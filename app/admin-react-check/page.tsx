"use client";

import { useState } from "react";

export default function AdminReactCheckPage() {
  const [message, setMessage] = useState("React is waiting for interaction.");

  return (
    <main style={{ minHeight: "100vh", padding: 40, background: "#fff", color: "#111", position: "relative", zIndex: 999999 }}>
      <a href="/" style={{ display: "inline-block", padding: 12, color: "#111" }}>Back to home</a>
      <h1 style={{ fontSize: 28, margin: "24px 0" }}>Admin React interaction check</h1>
      <label style={{ display: "grid", gap: 8, maxWidth: 360 }}>
        Type here
        <input
          type="text"
          onChange={(event) => setMessage("React received: " + event.target.value)}
          style={{ width: "100%", padding: 12, border: "1px solid #777", color: "#111", background: "#fff" }}
        />
      </label>
      <button
        type="button"
        onClick={() => setMessage("The React button responded.")}
        style={{ marginTop: 18, padding: 12, border: "1px solid #777", background: "#eee", color: "#111", cursor: "pointer" }}
      >
        Test React button
      </button>
      <p style={{ marginTop: 18 }}>{message}</p>
    </main>
  );
}
