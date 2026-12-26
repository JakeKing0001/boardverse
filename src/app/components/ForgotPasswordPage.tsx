"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { TextField } from "./FormField";
import AuthRank from "./AuthRank";
import NavBar from "./NavBar";
import { readTyped, useIsReady } from "../../lib/hydration";
import { usePieceContext } from "./PieceContext";
import toast from "react-hot-toast";
import { requestPasswordReset } from "../../../services/auth";

/**
 * ForgotPasswordPage component renders a password recovery form.
 *
 * This page allows users to enter their email address to receive a password reset link.
 * It features animated background elements, a styled form, loading state, and a confirmation message upon submission.
 *
 * Features:
 * - Animated and decorative background for enhanced user experience.
 * - Email input form with validation and loading indicator.
 * - Displays a confirmation message after the reset link is "sent".
 * - Navigation links to return to the login page.
 *
 * @component
 * @returns {JSX.Element} The rendered ForgotPasswordPage component.
 */
const ForgotPasswordPage = () => {
  // Chi scrive o preme il pulsante prima che la pagina sia pronta non perde il testo,
  // e il browser non manda da solo il modulo con i dati nell'indirizzo.
  const isReady = useIsReady();
  const [email, setEmail] = useState(() => (isReady ? "" : readTyped("email")));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = usePieceContext();
  
  useEffect(() => {
    const style = document.getElementById("check-border-style");
    if (style) {
      document.head.removeChild(style);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      await requestPasswordReset(email);
      toast.success(t.emailSentTitle);
      setIsSubmitted(true);
    } catch (err: unknown) {
      console.error("Reset password error:", err);
      toast.error(t.errorSendingEmail);
      setError(t.errorSendingEmail);
    } finally {
      setIsLoading(false);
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
            {!isSubmitted ? (
              <>
                <h1 className="mb-3 text-2xl font-bold tracking-tight md:text-3xl">
                  {t.forgotPasswordTitle}
                </h1>
                <p className="mb-6 text-[var(--bv-muted)]">
                  {t.forgotPasswordDesc}
                </p>
                
                <form onSubmit={handleSubmit} className="space-y-6">
                  <TextField
                    id="email"
                    type="email"
                    label={t.email}
                    value={email}
                    onChange={setEmail}
                    autoComplete="email"
                    placeholder={t.yourEmail}
                    error={error ?? undefined}
                    required
                  />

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
                        {t.sending}
                      </span>
                    ) : (
                      <span className="relative">
                        {t.sendRecoveryLink}
                      </span>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <div role="status" className="text-center">
                <div className="flex justify-center mb-6">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
                <h2 className="mb-4 text-2xl font-bold">{t.emailSentTitle}</h2>
                <p className="text-[var(--bv-muted)]">
                  {t.emailSentDesc.replace('{email}', email)}
                </p>
              </div>
            )}
            
            <div className="mt-6 text-center">
              <p className="text-sm">
                <Link href="/login" className="font-semibold text-[var(--bv-primary)]">
                  {t.backToLogin}
                </Link>
              </p>
            </div>
          </div>
          
        </div>
      </main>
    </div>
  );
};

export default ForgotPasswordPage;
