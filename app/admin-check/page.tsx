export default function AdminCheckPage() {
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

      <form
        style={{
          display: "grid",
          gap: "16px",
          maxWidth: "360px",
        }}
      >
        <label style={{ display: "grid", gap: "6px" }}>
          Email
          <input
            type="email"
            name="email"
            autoComplete="username"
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

        <label style={{ display: "grid", gap: "6px" }}>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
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
      </form>
    </main>
  );
}
