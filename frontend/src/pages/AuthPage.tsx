import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../hooks/useAuth";

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, string>) => void } } };
  }
}

export function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setAuth = useAuth((s) => s.setAuth);
  const navigate = useNavigate();
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleClientId = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current) return;
    const renderGoogleButton = () => {
      if (!window.google || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          setError(null);
          setLoading(true);
          try {
            const result = await api.googleLogin(credential);
            setAuth(result.user, result.token);
            navigate("/");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Google sign-in failed");
          } finally {
            setLoading(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, { theme: "filled_black", size: "large", width: "320" });
    };
    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) renderGoogleButton();
    else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    }
  }, [googleClientId, navigate, setAuth]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result =
        mode === "login" ? await api.login(email, password) : await api.signup(email, password, name);
      setAuth(result.user, result.token);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleGuestLogin() {
    setError(null);
    setLoading(true);
    try {
      const result = await api.guestLogin();
      setAuth(result.user, result.token);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Guest access failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_15%_20%,rgba(220,101,68,0.16),transparent_28%),#0d0d10] px-5 text-white">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-2xl border border-surface-700 bg-surface-900/90 p-8 shadow-2xl shadow-black/30">
        <div className="mb-7 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-600 text-sm font-bold">AJ</div>
          <div>
            <h1 className="display-font text-2xl leading-none">ChatVerse</h1>
            <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-gray-500">A quieter way to think</p>
          </div>
        </div>
        <p className="mb-6 text-sm text-gray-400">
          {mode === "login" ? "Welcome back — sign in to continue." : "Create an account to get started."}
        </p>

        {mode === "signup" && (
          <input
            className="mb-3 w-full rounded-lg bg-surface-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-500"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <input
          className="mb-3 w-full rounded-lg bg-surface-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-500"
          placeholder="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="mb-4 w-full rounded-lg bg-surface-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-500"
          placeholder="Password"
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-accent-600 py-2 text-sm font-medium hover:bg-accent-500 disabled:opacity-50"
        >
          {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Sign up"}
        </button>

        {googleClientId && (
          <>
            <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-gray-600">
              <span className="h-px flex-1 bg-surface-700" />
              or continue with
              <span className="h-px flex-1 bg-surface-700" />
            </div>
            <div ref={googleButtonRef} className="flex justify-center" />
          </>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleGuestLogin}
          className="mt-4 w-full rounded-lg border border-surface-700 py-2 text-sm text-gray-300 hover:border-accent-500 hover:text-white disabled:opacity-50"
        >
          Continue as guest
        </button>

        <p className="mt-4 text-center text-sm text-gray-400">
          {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
          <button
            type="button"
            className="text-accent-500 hover:underline"
            onClick={() => setMode(mode === "login" ? "signup" : "login")}
          >
            {mode === "login" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}
