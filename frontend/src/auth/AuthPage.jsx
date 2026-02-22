import { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import {
  sendVerification,
  signIn,
  signInWithGoogle,
  signUp,
  verifyCode
} from "./authApi";
import { auth, googleProvider, isFirebaseConfigured } from "./firebase";
import { SLIDER_IMAGE_URLS } from "./sliderImages";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.3v3.9h5.5c-.2 1.2-.9 2.2-1.9 3l3 2.3c1.8-1.6 2.9-4 2.9-7 0-.7-.1-1.4-.2-2.1H12z"
      />
      <path
        fill="#34A853"
        d="M12 21c2.6 0 4.8-.9 6.4-2.4l-3-2.3c-.8.6-1.9 1-3.4 1-2.6 0-4.7-1.7-5.5-4H3.4v2.5C5 18.9 8.2 21 12 21z"
      />
      <path
        fill="#FBBC05"
        d="M6.5 13.3c-.2-.6-.3-1.2-.3-1.8s.1-1.3.3-1.8V7.2H3.4C2.8 8.4 2.5 9.7 2.5 11s.3 2.6.9 3.8l3.1-1.5z"
      />
      <path
        fill="#4285F4"
        d="M12 6.8c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 3.8 14.6 3 12 3 8.2 3 5 5.1 3.4 8.2l3.1 2.5c.8-2.3 2.9-3.9 5.5-3.9z"
      />
    </svg>
  );
}

export default function AuthPage({ onAuthSuccess }) {
  const initialized = useRef(false);
  const [tab, setTab] = useState("signin");
  const [theme, setTheme] = useState("light");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const heroImages = SLIDER_IMAGE_URLS;

  const [signupForm, setSignupForm] = useState({
    name: "",
    email: "",
    password: "",
    code: ""
  });

  const [signinForm, setSigninForm] = useState({ identifier: "", password: "" });
  const [adminForm, setAdminForm] = useState({ identifier: "", password: "" });

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return;
    }
    setMessage("");
    if (tab === "signin") {
      setSigninForm({ identifier: "", password: "" });
    } else if (tab === "signup") {
      setSignupForm({ name: "", email: "", password: "", code: "" });
    } else if (tab === "admin") {
      setAdminForm({ identifier: "", password: "" });
    }
  }, [tab]);

  useEffect(() => {
    if (!heroImages.length) return undefined;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroImages.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [heroImages.length]);

  useEffect(() => {
    document.body.classList.remove("auth-theme-light", "auth-theme-dark");
    document.body.classList.add(theme === "dark" ? "auth-theme-dark" : "auth-theme-light");
    return () => {
      document.body.classList.remove("auth-theme-light", "auth-theme-dark");
    };
  }, [theme]);

  async function handleSendCode() {
    setMessage("");
    setLoading(true);
    try {
      const data = await sendVerification("email", signupForm.email, "signup");
      setMessage(data.message || "Verification code sent");
    } catch (err) {
      setMessage(err.message || "Could not send code");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode() {
    setMessage("");
    setLoading(true);
    try {
      const data = await verifyCode("email", signupForm.email, signupForm.code, "signup");
      setMessage(data.message || "Verified");
    } catch (err) {
      setMessage(err.message || "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const data = await signUp({
        name: signupForm.name,
        email: signupForm.email,
        password: signupForm.password,
        verifyMethod: "email"
      });
      onAuthSuccess(data);
    } catch (err) {
      setMessage(err.message || "Signup failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignin(e) {
    e.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const data = await signIn(signinForm.identifier, signinForm.password, "signin");
      onAuthSuccess(data);
    } catch (err) {
      setMessage(err.message || "Signin failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSignin(e) {
    e.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const data = await signIn(adminForm.identifier, adminForm.password, "signin");
      if (data?.user?.role !== "admin") {
        setMessage("This account is not an admin account.");
        return;
      }
      onAuthSuccess(data);
    } catch (err) {
      setMessage(err.message || "Admin signin failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignin() {
    setMessage("");
    if (!isFirebaseConfigured() || !auth || !googleProvider) {
      setMessage("Firebase is not configured. Please set VITE_FIREBASE_* values.");
      return;
    }

    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const googleCredential = GoogleAuthProvider.credentialFromResult(result);
      const idToken = await result.user.getIdToken(true);
      const googleIdToken = googleCredential?.idToken || "";
      const googleAccessToken = googleCredential?.accessToken || "";
      const data = await signInWithGoogle({ idToken, googleIdToken, googleAccessToken });
      onAuthSuccess(data);
    } catch (err) {
      setMessage(err.message || "Google sign-in failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`landing-root landing-split ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
      <section className="landing-left">
        <header className="landing-nav-wrap split-nav">
          <div className="landing-brand">Crowd Predictor</div>

          <div className="landing-nav-right">
            <nav className="landing-nav-tabs">
              <button className={tab === "signin" ? "active" : ""} onClick={() => setTab("signin")}>Login</button>
              <button className={tab === "signup" ? "active" : ""} onClick={() => setTab("signup")}>Signup</button>
              <button className={tab === "admin" ? "active" : ""} onClick={() => setTab("admin")}>Admin</button>
            </nav>
            <button
              type="button"
              className="theme-toggle-nav"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        <div className="landing-left-content">
          <h1>Real-Time Crowd Prediction System</h1>
          <p>AI-powered prediction of traffic, weather, and events to prevent congestion.</p>

          <div className="auth-card split-auth-card">
            {tab === "signin" && (
              <form className="auth-form" onSubmit={handleSignin} autoComplete="off">
                <input
                  placeholder="Enter your mail"
                  autoComplete="username"
                  value={signinForm.identifier}
                  onChange={(e) => setSigninForm({ ...signinForm, identifier: e.target.value })}
                />
                <input
                  placeholder="Enter your password"
                  autoComplete="new-password"
                  type="password"
                  value={signinForm.password}
                  onChange={(e) => setSigninForm({ ...signinForm, password: e.target.value })}
                />
                <button type="submit" disabled={loading}>Login</button>
                <p className="auth-divider-text" aria-hidden="true">or continue with</p>
                <div className="auth-social-buttons">
                  <button
                    type="button"
                    className="auth-alt-btn auth-google-btn"
                    onClick={handleGoogleSignin}
                    disabled={loading}
                  >
                    <GoogleIcon />
                    <span>Sign in with Google</span>
                  </button>
                </div>
                <p className="auth-switch-text">
                  Already have an account?{" "}
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => setTab("signup")}
                  >
                    Create an account
                  </button>
                </p>
              </form>
            )}

            {tab === "signup" && (
              <form className="auth-form" onSubmit={handleSignup} autoComplete="off">
                <input placeholder="Name" value={signupForm.name} onChange={(e) => setSignupForm({ ...signupForm, name: e.target.value })} />
                <input placeholder="Enter your mail" autoComplete="username" value={signupForm.email} onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })} />
                <input placeholder="Enter your password" autoComplete="new-password" type="password" value={signupForm.password} onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })} />

                <div className="inline-row">
                  <input placeholder="Enter verification code" value={signupForm.code} onChange={(e) => setSignupForm({ ...signupForm, code: e.target.value })} />
                  <button type="button" onClick={handleSendCode} disabled={loading}>Send Code</button>
                </div>

                <button type="button" onClick={handleVerifyCode} disabled={loading}>Verify Code</button>
                <button type="submit" disabled={loading}>Create Account</button>
              </form>
            )}

            {tab === "admin" && (
              <form className="auth-form" onSubmit={handleAdminSignin} autoComplete="off">
                <input
                  placeholder="Enter your mail"
                  autoComplete="username"
                  value={adminForm.identifier}
                  onChange={(e) => setAdminForm({ ...adminForm, identifier: e.target.value })}
                />
                <input
                  placeholder="Enter your password"
                  autoComplete="new-password"
                  type="password"
                  value={adminForm.password}
                  onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                />
                <button type="submit" disabled={loading}>Enter Admin Panel</button>
              </form>
            )}

            {message && <p className="auth-message">{message}</p>}
          </div>
        </div>
      </section>
      <section className="landing-right">
        <div className="landing-bg-slider" aria-hidden="true">
          {heroImages.map((image, index) => (
            <div
              key={`${image}-${index}`}
              className={`landing-bg-slide ${index === heroIndex ? "active" : ""}`}
              style={{ backgroundImage: `url(${image})` }}
            />
          ))}
        </div>
        <div className="landing-overlay" />
      </section>
    </div>
  );
}
