"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { deleteAccount } from "../../../services/auth";
import { PasswordField } from "./FormField";
import { usePieceContext } from "./PieceContext";

/** Eliminazione definitiva dell'account, confermata scrivendo la password. */
export default function DeleteAccount({ email }: { email: string }) {
  const { t } = usePieceContext();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [isDeleting, setIsDeleting] = useState(false);

  const close = () => {
    setIsOpen(false);
    setPassword("");
    setError(undefined);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) {
      setError(t.errorPasswordRequired);
      return;
    }

    setIsDeleting(true);
    const result = await deleteAccount(email, password);
    setIsDeleting(false);

    if (result === "deleted") {
      toast.success(t.accountDeleted);
      router.push("/");
    } else {
      setError(result === "wrong_password" ? t.currentPasswordWrong : t.deleteAccountFailed);
    }
  };

  return (
    <section aria-labelledby="delete-account-title" className="bv-glass bv-form mt-6 rounded-3xl p-6 shadow-lg">
      <h2 id="delete-account-title" className="text-xl font-bold">{t.deleteAccount}</h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--bv-muted)]">{t.deleteAccountNote}</p>
      {isOpen ? (
        <form onSubmit={handleSubmit} noValidate className="mt-5 max-w-md space-y-4">
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <PasswordField
            id="delete-account-password"
            label={t.deleteAccountPassword}
            value={password}
            onChange={(value) => {
              setPassword(value);
              setError(undefined);
            }}
            autoComplete="current-password"
            autoFocus
            error={error}
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={close} disabled={isDeleting} className="bv-button-ghost">{t.cancel}</button>
            <button type="submit" disabled={isDeleting} className="bv-button-ghost bv-button-danger">
              {isDeleting ? t.deletingAccount : t.deleteAccountConfirm}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setIsOpen(true)} className="bv-button-ghost bv-button-danger mt-5">
          {t.deleteAccount}
        </button>
      )}
    </section>
  );
}
