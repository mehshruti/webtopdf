"use client";

import { useState } from "react";

export function AuthModal({ initialMode = "login", onClose, onSuccess }) {
  const [tab, setTab] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Developer");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = tab === "login" ? { email, password } : { name, email, role, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onSuccess(data.user, tab === "login" ? "Welcome back!" : "Account created!");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-bg" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <button className="modal-x" onClick={onClose} aria-label="Close modal" type="button">×</button>
        <h2 style={{ margin: 0, fontSize: "1.34rem", fontWeight: 800 }}>Welcome to Vellum</h2>
        <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--ink-soft)" }}>
          {tab === "login"
            ? "Sign in to access your saved PDF history and preferences."
            : "Create your account to keep your history and defaults synced."}
        </p>

        <div className="auth-switch">
          <button type="button" className={tab === "login" ? "active" : ""} onClick={() => { setTab("login"); setError(""); }}>
            Sign In
          </button>
          <button type="button" className={tab === "register" ? "active" : ""} onClick={() => { setTab("register"); setError(""); }}>
            Create Account
          </button>
        </div>

        {error && <div className="alert-err">{error}</div>}

        <form onSubmit={handleSubmit}>
          {tab === "register" && (
            <div className="grid-2" style={{ marginBottom: 13 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="authName">Full Name</label>
                <input id="authName" className="input" type="text" placeholder="Shruti Mehta" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="authRole">Role</label>
                <select id="authRole" className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="Developer">Developer</option>
                  <option value="Student">Student</option>
                  <option value="Designer">Designer</option>
                  <option value="Researcher">Researcher</option>
                  <option value="Freelancer">Freelancer</option>
                </select>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="authEmail">Email Address</label>
            <input id="authEmail" className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div className="field">
            <label htmlFor="authPass">
              <span>Password {tab === "register" ? "(min 6 chars)" : ""}</span>
              <button type="button" className="link-btn" onClick={() => setShowPass((v) => !v)}>
                {showPass ? "Hide" : "Show"}
              </button>
            </label>
            <input
              id="authPass"
              className="input"
              type={showPass ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-seal" style={{ width: "100%", marginTop: 6 }} disabled={loading}>
            {loading ? "Please wait..." : tab === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
