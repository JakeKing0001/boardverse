"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { supabase } from "../../../lib/supabase";
import { getPasswordProblem } from "../../lib/passwordRules";
import { PasswordField } from "./FormField";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";

type LinkState = "checking" | "valid" | "invalid";

/**
 * Pagina aperta dal link di recupero. Supabase legge la sessione dall'indirizzo:
 * se manca, il link è scaduto o è già stato usato.
 */
export default function ResetPasswordPage() {
  const { t } = usePieceContext();
  const router = useRouter();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setLinkState(data.session ? "valid" : "invalid");
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = getPasswordProblem(password);
    if (problem) {
      setError(t[problem]);
      return;
    }
    if (password !== confirmation) {
      setError(t.errorPasswordsMismatch);
      return;
    }

    setError("");
    setIsSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      console.error("Password update error:", updateError.message);
      setError(updateError.code === "same_password" ? t.samePasswordError : t.passwordUpdateError);
      setIsSaving(false);
      return;
    }

    toast.success(t.passwordUpdated);
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={-1} />
      </div>
      <main className="bv-auth-page">
        <div className="bv-glass bv-auth-card text-[var(--bv-text)]" aria-busy={linkState === "checking"}>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t.newPasswordTitle}</h1>

          {linkState === "invalid" && (
            <>
              <p className="mb-6 mt-3 text-[var(--bv-muted)]">{t.recoveryLinkInvalid}</p>
              <Link href="/forgot-password" className="bv-button-primary w-full">
                {t.sendRecoveryLink}
              </Link>
            </>
          )}

          {linkState === "valid" && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <PasswordField
                id="new-password"
                label={t.newPassword}
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                required
              />
              <PasswordField
                id="confirm-password"
                label={t.confirmPassword}
                value={confirmation}
                onChange={setConfirmation}
                autoComplete="new-password"
                required
              />
              {error && <p role="alert" className="text-sm text-[var(--bv-danger)]">{error}</p>}
              <button type="submit" disabled={isSaving} className="bv-button-primary w-full">
                {isSaving ? t.savingPassword : t.savePassword}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
