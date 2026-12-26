"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { PasswordField, TextField } from "./FormField";
import AuthRank from "./AuthRank";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";
import toast from "react-hot-toast";
import { supabase } from "../../../lib/supabase";
import { readTyped, useIsReady } from "../../lib/hydration";

/**
 * LoginPage component renders the login form and handles user authentication.
 *
 * Features:
 * - Allows users to input their email and password to log in.
 * - Supports "Remember Me" functionality to persist login state.
 * - Provides a toggle to show/hide the password input.
 * - Displays loading state and error messages during authentication.
 * - Integrates with context for localization, theme (dark mode), and user state.
 * - Uses toast notifications for success and error feedback.
 * - Redirects to the home page upon successful login.
 * - Includes links for password recovery and registration.
 * - Styled with animated backgrounds and responsive design.
 *
 * Context Dependencies:
 * - setIsLoggedIn: Function to update login state.
 * - allUsers: List of all registered users.
 * - t: Localization object for translated strings.
 * - darkMode: Boolean indicating if dark mode is enabled.
 *
 * @component
 * @returns {JSX.Element} The rendered login page component.
 */
const LoginPage = () => {
  // Chi scrive o preme il pulsante prima che la pagina sia pronta non perde il testo,
  // e il browser non manda da solo il modulo con i dati nell'indirizzo.
  const isReady = useIsReady();
  const [email, setEmail] = useState(() => (isReady ? "" : readTyped("email")));
  const [password, setPassword] = useState(() => (isReady ? "" : readTyped("password")));
  const [isLoading, setIsLoading] = useState(false);
  const { setIsLoggedIn, t, darkMode } = usePieceContext();
  const [rememberMe, setRememberMe] = useState(false);
  const [showConfirmationNotice, setShowConfirmationNotice] = useState(false);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setRememberMe(localStorage.getItem("rememberMe") === "true");

      const url = new URL(window.location.href);
      if (url.searchParams.get("confirmation") === "pending") {
        setShowConfirmationNotice(true);
        url.searchParams.delete("confirmation");
        window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, []);

  const handleRememberMeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRememberMe(e.target.checked);
  };

  const [error, setError] = useState("");

  useEffect(() => {
    const style = document.getElementById("check-border-style");
    if (style) {
      document.head.removeChild(style);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    setConfirmationRequired(false);

    try {
      if (rememberMe) {
        localStorage.setItem('rememberMe', 'true');
      } else {
        localStorage.removeItem('rememberMe');
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (!error && data.session) {
        setIsLoggedIn(true);
        toast.success(t.loginSuccess);
        setTimeout(() => { window.location.href = '/'; }, 500);
      } else if (error?.code === 'email_not_confirmed') {
        toast.error(t.emailNotConfirmed);
        setError(t.emailNotConfirmed);
        setConfirmationRequired(true);
      } else {
        // Solo una risposta 400 parla delle credenziali: senza rete o con troppi tentativi il motivo è un altro.
        const message = error?.status === 400 ? t.invalidCredentials : t.loginFailed;
        toast.error(message);
        setError(message);
      }

    } catch (error) {
      console.error('Errore nel login:', error);
      toast.error(t.loginFailed);
      setError(t.loginFailed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    setIsResendingConfirmation(true);

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) throw error;
      toast.success(t.confirmationResent);
    } catch (error) {
      console.error('Errore nel reinvio della conferma:', error);
      toast.error(t.confirmationResendFailed);
    } finally {
      setIsResendingConfirmation(false);
    }
  };

  return (
    <div className="bv-page">
          <div className="bv-nav-slot on-band">
      <NavBar current={-1} />
      </div>
      <main className="bv-auth-page">
      <div className="relative flex flex-col items-center justify-center">
        {/* Container principale */}
        <div className="bv-glass bv-auth-card z-10 text-[var(--bv-text)]">
                      <AuthRank />
        <h1 className="mb-6 text-2xl font-bold tracking-tight md:text-3xl">
          {t.loginPageTitle}
        </h1>

        {showConfirmationNotice && (
          <div className={`mb-6 rounded-lg border px-4 py-3 text-sm ${darkMode ? 'border-amber-500/50 bg-amber-500/10 text-amber-200' : 'border-amber-300 bg-amber-50 text-amber-800'}`}>
            {t.registrationConfirmationPending}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
          <TextField
            id="email"
            type="email"
            label={t.email}
            value={email}
            onChange={setEmail}
            autoComplete="email"
            placeholder={t.yourEmail}
            error={error}
            required
          />
          {confirmationRequired && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={isResendingConfirmation}
              className={`text-sm font-medium underline disabled:cursor-not-allowed disabled:opacity-60 ${darkMode ? 'text-amber-300 hover:text-amber-200' : 'text-amber-700 hover:text-amber-800'}`}
            >
              {isResendingConfirmation ? t.sending : t.resendConfirmation}
            </button>
          )}
          </div>

          <PasswordField
            id="password"
            label={t.password}
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            placeholder={t.yourPassword}
            required
          />

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center">
            <input
            id="remember-me"
            name="remember-me"
            type="checkbox"
            className={`h-4 w-4 ${darkMode ? 'text-slate-400 focus:ring-slate-500 border-slate-600' : 'text-green-600 focus:ring-green-500 border-green-300'} rounded`}
            checked={rememberMe}
            onChange={handleRememberMeChange}
            />
            <label htmlFor="remember-me" className={`ml-2 block text-sm ${darkMode ? 'text-white' : 'text-green-700'}`}>
            {t.rememberMe}
            </label>
          </div>

          <div className="text-sm">
            <Link href="/forgot-password" className={`font-medium ${darkMode ? 'text-slate-400 hover:text-slate-300' : 'text-green-600 hover:text-green-700'}`}>
            {t.forgotPassword}
            </Link>
          </div>
          </div>

          <button
          type="submit"
          disabled={isLoading || !isReady}
          className="bv-button-primary group relative w-full text-lg"
          >
          {isLoading ? (
            <span className="flex items-center">
            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            {t.loading}
            </span>
          ) : (
            <span className="relative">
            {t.login}
            </span>
          )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className={`text-sm ${darkMode ? 'text-white' : 'text-green-700'}`}>
          {t.noAccount}{" "}
          <Link href="/register" className={`font-medium ${darkMode ? 'text-slate-400 hover:text-slate-300' : 'text-green-600 hover:text-green-700'}`}>
            {t.registerHere}
          </Link>
          </p>
        </div>
        </div>

      </div>
      </main>
    </div>
  );
};

export default LoginPage;
