"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type Mode = "signin" | "signup" | "forgot";

function getStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "", color: "#1e2a35" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { score, label: "Weak", color: "#ff3d57" };
  if (score <= 3) return { score, label: "Fair", color: "#ffc107" };
  if (score === 4) return { score, label: "Strong", color: "#00b4d8" };
  return { score, label: "Very strong", color: "#00e676" };
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState(""); // optional display name → powers the "Good morning, <name>" greeting
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.replace("/");
    });
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setSuccess("");
    setPassword("");
    setConfirm("");
    setShowPw(false);
  }

  const strength = mode === "signup" ? getStrength(password) : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/api/auth/callback`,
      });
      if (error) {
        setError(error.message);
      } else {
        setSuccess("Check your email for a password reset link.");
        setMode("signin");
      }
      setLoading(false);
      return;
    }

    if (mode === "signup") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        setLoading(false);
        return;
      }
      if (!/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        setError("Password must contain at least one uppercase letter and one number.");
        setLoading(false);
        return;
      }
      if (password !== confirm) {
        setError("Passwords do not match.");
        setLoading(false);
        return;
      }
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/api/auth/callback`,
          data: { display_name: name.trim() || null }, // greets you by name from day one
        },
      });
      if (error) {
        setError(error.message);
      } else {
        setSuccess("Account created! Check your email to confirm, then sign in.");
        setMode("signin");
        setPassword("");
        setConfirm("");
      }
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/home");
      router.refresh();
    }
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Syne:wght@700;800&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #f2f4ef; color: #172421; font-family: Inter, system-ui, sans-serif; }
        .wrap {
          display: grid; place-items: center; min-height: 100svh;
          padding: clamp(20px, 5vw, 64px);
        }
        .layout {
          display: grid; grid-template-columns: minmax(0, 1fr) minmax(310px, 430px);
          align-items: center; width: min(100%, 1080px); gap: clamp(32px, 7vw, 96px);
        }
        .hero { min-width: 0; max-width: 540px; }
        .hero-logo { display: inline-flex; align-items: center; gap: 12px; margin-bottom: clamp(20px, 5vw, 44px); color: inherit; text-decoration: none; }
        .lmark { width: 39px; height: 39px; border-radius: 12px; display: grid; place-items: center; background: #0d5945; color: #fff; font-weight: 800; }
        .ltxt { font-size: 1rem; font-weight: 800; }
        .lsub { font-size: .8125rem; color: #46534e; margin-top: 2px; }
        .hero-title { font: 800 clamp(2.5rem, 5vw, 4.75rem)/1.02 Syne, Inter, sans-serif; letter-spacing: -.052em; }
        .hero-sub { color: #46534e; font-size: 1rem; margin: 16px 0 12px; line-height: 1.6; }
        .card {
          width: 100%; min-width: 0; padding: clamp(19px, 4vw, 38px);
          background: #fff; border: 1px solid #d5ded5; border-radius: 20px;
          box-shadow: 0 20px 42px #18302b10;
        }
        .card-head { margin-bottom: 20px; }
        .card-head h2 { font: 800 1.65rem/1.15 Syne, Inter, sans-serif; letter-spacing: -.025em; }
        .card-head p { color: #46534e; font-size: .9375rem; margin-top: 7px; line-height: 1.5; }
        .mode-tabs { display: flex; gap: 5px; padding: 4px; margin-bottom: 20px; border-radius: 10px; background: #eef2ed; }
        .mode-tab { flex: 1; padding: 8px; min-height: 44px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: #46534e; font: 600 .875rem Inter, sans-serif; cursor: pointer; }
        .mode-tab.active { background: white; color: #0d5945; border-color: #d5ded5; }
        .field { margin-bottom: 15px; }
        .field label { display: block; margin-bottom: 6px; font-size: .875rem; font-weight: 650; }
        .field input { width: 100%; min-height: 46px; padding: 10px 12px; border: 1px solid #aebdb2; border-radius: 8px; background: #f8faf7; color: #172421; font: 1rem Inter, sans-serif; }
        .field input::placeholder { color: #64736b; }
        .pw-wrap { position: relative; }
        .pw-wrap input { padding-right: 80px; }
        .pw-toggle { position: absolute; inset: 1px 1px 1px auto; min-width: 68px; border-radius: 7px; border: 0; background: transparent; color: #0d5945; font: 700 .875rem Inter, sans-serif; cursor: pointer; }
        .pw-toggle:hover { background: #e5eee5; }
        .submit-btn { width: 100%; min-height: 46px; border: 0; border-radius: 8px; padding: 10px 14px; color: white; background: #0d5945; font: 700 .9375rem Inter, sans-serif; cursor: pointer; }
        .submit-btn:hover { background: #093f32; }
        .submit-btn:disabled { opacity: .65; cursor: not-allowed; }
        .error-msg,.success-msg { padding: 10px 12px; margin-bottom: 14px; border-radius: 8px; line-height: 1.5; overflow-wrap: anywhere; font-size: .875rem; }
        .error-msg { color: #852331; background: #fff0f0; }
        .success-msg { color: #13503f; background: #e8f5ec; }
        .forgot-link,.back-link { display: inline-flex; align-items: center; min-height: 44px; border: 0; background: transparent; cursor: pointer; color: #0d5945; font: 650 .875rem Inter, sans-serif; }
        .forgot-link:hover,.back-link:hover,.hero-research:hover { text-decoration: underline; }
        .hero-research { display: inline-flex; align-items: center; min-height: 44px; color: #0d5945; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
        .strength-bar { display: flex; gap: 3px; margin-top: 8px; }
        .strength-seg { flex: 1; height: 4px; border-radius: 4px; }
        .strength-label,.pw-rules { color: #46534e; font-size: .8125rem; margin-top: 5px; }
        .pw-rules span { display: inline-block; margin-right: 8px; }
        .pw-rules span.ok { color: #0d5945; }
        .footer-note { color: #46534e; font-size: .8125rem; line-height: 1.45; margin-top: 18px; text-align: center; }
        :where(a,button,input):focus-visible { outline: 2px solid #0d5945; outline-offset: 3px; }
        @media (max-width: 760px) {
          .wrap { place-items: start center; }
          .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; max-width: 460px; }
          .hero-logo { margin-bottom: 15px; }
          .hero-title { font-size: clamp(2rem, 9vw, 3.3rem); }
          .hero-sub { margin: 9px 0 3px; }
        }
      `}</style>

      <main className="wrap">
        <div className="layout">
          <div className="hero">
            <a className="hero-logo" href="/x-ray" aria-label="Plainview X-Ray">
              <div className="lmark"><span>P</span></div>
              <div>
                <div className="ltxt">Plainview</div>
                <div className="lsub">Command Center</div>
              </div>
            </a>
            <h1 className="hero-title">Your investment research workspace</h1>
            <p className="hero-sub">Track holdings, research tickers, and review how new evidence affects your theses.</p>
            <a className="hero-research" href="/x-ray">Explore X-Ray</a>
          </div>

          <div className="card">
            <div className="card-head">
              <h2>{mode === "forgot" ? "Reset password" : mode === "signup" ? "Create your account" : "Welcome back"}</h2>
              <p>{mode === "forgot" ? "Enter your email to receive a reset link." : mode === "signup" ? "Set up your Plainview workspace." : "Sign in to your command center."}</p>
            </div>

            {mode !== "forgot" && (
            <div className="mode-tabs">
              <button type="button" className={`mode-tab${mode === "signin" ? " active" : ""}`} aria-pressed={mode === "signin"} onClick={() => switchMode("signin")}>
                Sign In
              </button>
              <button type="button" className={`mode-tab${mode === "signup" ? " active" : ""}`} aria-pressed={mode === "signup"} onClick={() => switchMode("signup")}>
                Create Account
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {error && <div className="error-msg" role="alert">{error}</div>}
            {success && <div className="success-msg" role="status">{success}</div>}

            {mode === "forgot" ? (
              <>
                <button type="button" className="back-link" onClick={() => switchMode("signin")}>Back to sign in</button>
                <div className="field">
                  <label htmlFor="login-email">Email</label>
                  <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com" required autoFocus autoComplete="email" />
                </div>
                <button type="submit" className="submit-btn" disabled={loading}>
                  {loading ? "Sending…" : "Send Reset Link"}
                </button>
              </>
            ) : (
              <>
                {mode === "signup" && (
                  <div className="field">
                    <label htmlFor="login-name">Display name (optional)</label>
                    <input id="login-name" type="text" value={name} onChange={(e) => setName(e.target.value)}
                      placeholder="Dar" autoComplete="given-name" maxLength={40} />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="login-email">Email</label>
                  <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com" required autoFocus autoComplete="email" />
                </div>

                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <div className="pw-wrap">
                    <input
                      id="login-password"
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    />
                    <button type="button" className="pw-toggle" onClick={() => setShowPw(v => !v)} aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw}>
                      {showPw ? "Hide" : "Show"}
                    </button>
                  </div>
                  {mode === "signin" && (
                    <button type="button" className="forgot-link" onClick={() => switchMode("forgot")}>
                      Forgot password?
                    </button>
                  )}
                  {mode === "signup" && password && strength && (
                    <>
                      <div className="strength-bar">
                        {[1, 2, 3, 4, 5].map(i => (
                          <div key={i} className="strength-seg" style={{ background: i <= strength.score ? strength.color : "#d5ded5" }} />
                        ))}
                      </div>
                      <div className="strength-label">{strength.label}</div>
                      <div className="pw-rules">
                        <span className={password.length >= 8 ? "ok" : ""}>✓ 8+ chars</span>
                        <span className={/[A-Z]/.test(password) ? "ok" : ""}>✓ Uppercase</span>
                        <span className={/[0-9]/.test(password) ? "ok" : ""}>✓ Number</span>
                        <span className={/[^A-Za-z0-9]/.test(password) ? "ok" : ""}>✓ Symbol</span>
                      </div>
                    </>
                  )}
                </div>

                {mode === "signup" && (
                  <div className="field">
                    <label htmlFor="login-confirm-password">Confirm password</label>
                    <div className="pw-wrap">
                      <input
                        id="login-confirm-password"
                      type={showPw ? "text" : "password"}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                )}

                <button type="submit" className="submit-btn" disabled={loading}>
                  {loading
                    ? mode === "signup" ? "Creating account…" : "Signing in…"
                    : mode === "signup" ? "Create Account" : "Sign In"}
                </button>
              </>
            )}
          </form>

          <p className="footer-note">
            {mode === "signup"
              ? "Use a unique password you don't use elsewhere · Data encrypted via Supabase"
              : "Data synced via Supabase · Each user has their own data"}
          </p>
          </div>
        </div>
      </main>
    </>
  );
}
