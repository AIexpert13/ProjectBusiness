"use client";

import { useState } from "react";

export default function AdminCheckPage() {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("React test has not been clicked.");

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "40px",
        background: "#ffffff",
        color: "#111111",
        position: "relative",
        zIndex: 999999,
      }}
    >
      <a
        href="/"
        style={{
          display: "inline-block",
          padding: "12px",
          color: "#111111",
          textDecoration: "underline",
        }}
      >
        Back to home
      </a>

      <h1 style={{ margin: "24px 0", fontSize: "28px" }}>
        Admin page interaction check
      </h1>

      <div style={{ display: "grid", gap: "16px", maxWidth: "360px" }}>
        <label style={{ display: "grid", gap: "6px" }}>
          Type a few characters here
          <input
            type="text"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            style={{
              display: "block",
              width: "100%",
              padding: "12px",
              border: "1px solid #777777",
              background: "#ffffff",
              color: "#111111",
            }}
          />
        </label>

        <button
          type="button"
          onClick={() => setMessage("React button is working.")}
          style={{
            padding: "12px",
            border: "1px solid #333333",
            background: "#eeeeee",
            color: "#111111",
            cursor: "pointer",
          }}
        >
          Test React button
        </button>

        <p aria-live="polite">{message}</p>
        <p>Characters entered: {value.length}</p>
      </div>
    </main>
  );
}
