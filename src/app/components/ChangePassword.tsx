"use client";

import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { changePassword } from "../../../services/auth";
import { getPasswordProblem } from "../../lib/passwordRules";
import { PasswordField } from "./FormField";
import { usePieceContext } from "./PieceContext";

const EMPTY = { current: "", next: "", confirmation: "" };

/** Cambio password per chi è già entrato, senza passare dall'email di recupero. */
export default function ChangePassword({ email }: { email: string }) {
  const { t } = usePieceContext();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<typeof EMPTY>>({});
  const [isSaving, setIsSaving] = useState(false);

  const setField = (name: keyof typeof EMPTY) => (value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = getPasswordProblem(values.next);
    const found = {
      ...(!values.current && { current: t.errorPasswordRequired }),
      ...(problem && { next: t[problem] }),
      ...(values.next !== values.confirmation && { confirmation: t.errorPasswordsMismatch }),
    };
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setIsSaving(true);
    const result = await changePassword(email, values.current, values.next);
    setIsSaving(false);

    if (result === "changed") {
      setValues(EMPTY);
      toast.success(t.passwordChanged);
    } else if (result === "wrong_password") {
      setErrors({ current: t.currentPasswordWrong });
    } else if (result === "same_password") {
      setErrors({ next: t.samePasswordError });
    } else {
      toast.error(t.passwordUpdateError);
    }
  };

  return (
    <section aria-labelledby="change-password-title" className="bv-glass bv-form mt-6 rounded-3xl p-6 shadow-lg">
      <h2 id="change-password-title" className="text-xl font-bold">{t.changePassword}</h2>
      <p className="mt-1 text-sm text-[var(--bv-muted)]">{t.changePasswordNote}</p>
      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-4 md:grid-cols-3">
        {/* Dice al gestore delle password a quale account si riferiscono i campi. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <PasswordField
          id="current-password"
          label={t.currentPassword}
          value={values.current}
          onChange={setField("current")}
          autoComplete="current-password"
          error={errors.current}
        />
        <PasswordField
          id="new-password"
          label={t.newPassword}
          value={values.next}
          onChange={setField("next")}
          autoComplete="new-password"
          error={errors.next}
        />
        <PasswordField
          id="confirm-password"
          label={t.confirmPassword}
          value={values.confirmation}
          onChange={setField("confirmation")}
          autoComplete="new-password"
          error={errors.confirmation}
        />
        <button type="submit" disabled={isSaving} className="bv-button-secondary justify-self-start md:col-span-3">
          {isSaving ? t.savingPassword : t.savePassword}
        </button>
      </form>
    </section>
  );
}
