"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import NavBar from "./NavBar";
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
  const [email, setEmail] = useState("");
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
      toast.success(t.emailSentTitle || "Email sent!");
      setIsSubmitted(true);
    } catch (err: unknown) {
      console.error("Reset password error:", err);
      toast.error(t.errorSendingEmail || "Error sending email");
      setError(t.errorSendingEmail || "Error sending email");
    } finally {
      setIsLoading(false);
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
            {!isSubmitted ? (
              <>
                <h1 className="mb-3 text-2xl font-bold tracking-tight md:text-3xl">
                  {t.forgotPasswordTitle || "Recupero Password"}
                </h1>
                <p className="mb-6 text-[var(--bv-muted)]">
                  {t.forgotPasswordDesc || "Inserisci il tuo indirizzo email per ricevere un link di recupero della password."}
                </p>
                
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2">
                    <label htmlFor="email" className="block text-sm font-medium text-green-700">
                      Email
                    </label>
                    <input
                      type="email"
                      id="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full px-4 py-3 bg-white/50 border border-green-200 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all"
                      placeholder={t.yourEmail || "Inserisci la tua email"}
                    />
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
                        {t.sending || "Invio in corso..."}
                      </span>
                    ) : (
                      <span className="relative">
                        {t.sendRecoveryLink || "Invia link di recupero"}
                      </span>
                    )}
                  </button>
                  {error && (
                    <p className="text-red-600 text-center mt-2 text-sm">{error}</p>
                  )}
                </form>
              </>
            ) : (
              <div className="text-center">
                <div className="flex justify-center mb-6">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
                <h2 className="mb-4 text-2xl font-bold">{t.emailSentTitle || "Password reimpostata"}</h2>
                <p className="mb-6 text-[var(--bv-muted)]">
                  {t.emailSentDesc.replace('{email}', email)}
                </p>
                <Link href="/login">
                  <button className="inline-flex items-center justify-center px-6 py-2 text-sm font-medium text-green-700 bg-green-100 rounded-full hover:bg-green-200 transition-colors">
                    {t.backToLogin}
                  </button>
                </Link>
              </div>
            )}
            
            <div className="mt-6 text-center">
              <p className="text-sm text-green-700">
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
