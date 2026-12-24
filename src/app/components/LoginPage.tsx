"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";
import toast from "react-hot-toast";
import { supabase } from "../../../lib/supabase";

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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { setIsLoggedIn, t, darkMode } = usePieceContext();
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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

  interface Errors {
    [key: string]: string | undefined;
    email?: string;
    password?: string;
  }

  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    const style = document.getElementById("check-border-style");
    if (style) {
      document.head.removeChild(style);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});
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
        setErrors((prev) => ({ ...prev, email: t.emailNotConfirmed }));
        setConfirmationRequired(true);
      } else {
        toast.error(t.invalidCredentials);
        setErrors((prev) => ({ ...prev, email: t.invalidCredentials }));
      }

    } catch (error) {
      console.error('Errore nel login:', error);
      toast.error(t.loginFailed);
      setErrors(prev => ({ ...prev, email: t.loginFailed }));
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
      <div className="bv-nav-slot">
      <NavBar current={-1} />
      </div>
      <main className="bv-auth-page">
      <div className="relative flex flex-col items-center justify-center">
        {/* Container principale */}
        <div className="bv-glass bv-auth-card z-10 text-[var(--bv-text)]">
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
          <label htmlFor="email" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
            {t.email}
          </label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white/50 border-green-200 text-slate-900'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all`}
            placeholder={t.yourEmail}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-error" : undefined}
          />
          {errors.email && (
            <p id="login-error" className="text-sm text-red-500" role="alert">
              {errors.email}
            </p>
          )}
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

            <div className="space-y-2 relative">
            <label htmlFor="password" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
              {t.password}
            </label>
            <input
              type={showPassword ? "text" : "password"}
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={`w-full px-4 py-3 pr-12 ${darkMode ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white/50 border-green-200 text-slate-900'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all`}
              placeholder={t.yourPassword}
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute top-14 right-4 transform -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
              aria-label={showPassword ? "Nascondi password" : "Mostra password"}
            >
              {showPassword ? (
              // Occhio aperto
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              ) : (
              // Occhio barrato
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.269-2.943-9.543-7a9.956 9.956 0 012.293-3.95m2.1-2.1A9.956 9.956 0 0112 5c4.478 0 8.269 2.943 9.543 7a9.973 9.973 0 01-4.422 5.568M15 12a3 3 0 11-6 0 3 3 0 016 0zm-6.364 6.364L19.07 4.93" />
              </svg>
              )}
            </button>
            </div>

          <div className="flex items-center justify-between">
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
          disabled={isLoading}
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
