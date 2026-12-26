"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { PasswordField, TextField } from "./FormField";
import AuthRank from "./AuthRank";
import NavBar from "./NavBar";
import { registerUser } from "../../../services/auth";
import { getOwnProfile } from "../../../services/login";
import { formatText } from "../../lib/formatText";
import { readTyped, useIsReady } from "../../lib/hydration";
import { getPasswordProblem } from "../../lib/passwordRules";
import { usePieceContext } from "./PieceContext";

/**
 * RegisterPage component renders a user registration form with responsive design and animated background.
 * 
 * Features:
 * - Collects user information: full name, username, email, password, and password confirmation.
 * - Validates input fields with custom error messages (using translations from context).
 * - Tells the player when the chosen username was taken and the database assigned another one.
 * - Displays loading spinner during registration process.
 * - Handles responsive layout for small and large screens.
 * - Provides animated and decorative background elements.
 * - Redirects to the home page upon successful registration.
 * - Displays error messages for invalid input or registration failure.
 * - Includes a link to the login page for existing users.
 * 
 * Context:
 * - Uses `usePieceContext` for translations and dark mode state.
 * 
 * State:
 * - `formData`: Stores form input values.
 * - `errors`: Stores validation error messages for each field.
 * - `isLoading`: Indicates if the registration process is ongoing.
 * 
 * @component
 */
const RegisterPage = () => {
  // Chi scrive o preme il pulsante prima che la pagina sia pronta non perde il testo,
  // e il browser non manda da solo il modulo con i dati nell'indirizzo.
  const isReady = useIsReady();
  const [formData, setFormData] = useState(() => {
    const read = (id: string) => (isReady ? "" : readTyped(id));
    return {
      name: read("name"),
      username: read("username"),
      email: read("email"),
      password: read("password"),
      confirmPassword: read("confirmPassword"),
    };
  });
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const { t, language, darkMode } = usePieceContext();

  interface Errors {
    [key: string]: string | undefined;
    name?: string;
    username?: string; // Aggiunto errore per username
    email?: string;
    password?: string;
    confirmPassword?: string;
  }

  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    const style = document.getElementById("check-border-style");
    if (style) {
      document.head.removeChild(style);
    }
  }, []);

  const setField = (name: keyof typeof formData) => (value: string) => {
    setFormData((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  const validate = () => {
    const newErrors: Errors = {};

    if (!formData.name.trim()) {
      newErrors.name = `${t.errorNameRequired}`;
    }

    if (!formData.username.trim()) {
      newErrors.username = `${t.errorUsernameRequired}`;
    } else if (formData.username.trim().length < 3) {
      newErrors.username = `${t.errorUsernameTooShort}`;
    }

    if (!formData.email.trim()) {
      newErrors.email = `${t.errorEmailRequired}`;
    } else if (!/^\S+@\S+\.\S+$/.test(formData.email.trim())) {
      newErrors.email = `${t.errorEmailInvalid}`;
    }

    const passwordProblem = getPasswordProblem(formData.password);
    if (passwordProblem) newErrors.password = t[passwordProblem];

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = `${t.errorPasswordsMismatch}`;
    }

    setErrors(newErrors);
    const firstWrong = Object.keys(newErrors)[0];
    if (firstWrong) document.getElementById(firstWrong)?.focus();
    return !firstWrong;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!validate()) {
      return;
    }

    setIsLoading(true);

    try {
      const { session } = await registerUser(formData, language);
      if (!session) {
        router.push("/login?confirmation=pending");
        return;
      }

      // Se il nome era preso il database ne assegna uno simile: va detto subito.
      const wanted = formData.username.trim();
      const profile = await getOwnProfile(session.user.id).catch(() => null);
      if (profile?.username && profile.username !== wanted) {
        toast(formatText(t.usernameAdjusted, { wanted, name: profile.username }), { duration: 9_000 });
      }
      router.push("/");
    } catch (error) {
      console.error("Errore nella registrazione:", error);
      const code = (error as { code?: string }).code;
      const isEmailTaken = code === "user_already_exists" || code === "email_exists";
      setErrors({ email: isEmailTaken ? t.errorEmailTaken : t.errorRegistrationFailed });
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
        <div className="relative flex flex-col items-center justify-center w-full">
          {/* Container principale */}
          <div className="bv-glass bv-auth-card bv-auth-card-wide z-10 text-[var(--bv-text)]">
            <AuthRank count={6} />
            <h1 className="mb-6 text-2xl font-bold tracking-tight md:text-3xl">
              {t.joinBoardverse}
            </h1>

            <form onSubmit={handleSubmit} noValidate className="grid gap-x-6 gap-y-4 md:grid-cols-2">
              <TextField
                id="name"
                label={t.fullName}
                value={formData.name}
                onChange={setField("name")}
                autoComplete="name"
                maxLength={100}
                placeholder={t.yourName}
                error={errors.name}
              />
              <TextField
                id="username"
                label={t.username}
                value={formData.username}
                onChange={setField("username")}
                autoComplete="username"
                maxLength={40}
                placeholder={t.yourUsername}
                error={errors.username}
              />
              <div className="md:col-span-2">
                <TextField
                  id="email"
                  type="email"
                  label={t.email}
                  value={formData.email}
                  onChange={setField("email")}
                  autoComplete="email"
                  placeholder={t.yourEmail}
                  error={errors.email}
                />
              </div>
              <PasswordField
                id="password"
                label={t.password}
                value={formData.password}
                onChange={setField("password")}
                autoComplete="new-password"
                placeholder={t.yourPassword}
                error={errors.password}
              />
              <PasswordField
                id="confirmPassword"
                label={t.confirmPassword}
                value={formData.confirmPassword}
                onChange={setField("confirmPassword")}
                autoComplete="new-password"
                placeholder={t.confirmYourPassword}
                error={errors.confirmPassword}
              />

              {/* Pulsante di invio */}
              <div className="pt-2 md:col-span-2">
                <button
                  type="submit"
                  disabled={isLoading || !isReady}
                  className="bv-button-primary w-full text-lg"
                >
                  {isLoading ? (
                    <span className="flex items-center">
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      {t.registering}
                    </span>
                  ) : (
                    <span className="relative">
                      {t.register}
                    </span>
                  )}
                </button>
              </div>
            </form>

            <div className="mt-6 text-center">
              <p className={`text-sm ${darkMode ? 'text-white' : 'text-green-700'}`}>
                {t.alreadyHaveAccount}{" "}
                <Link href="/login" className={`font-medium ${darkMode ? 'text-green-400 hover:text-green-300' : 'text-green-600 hover:text-green-700'}`}>
                  {t.login}
                </Link>
              </p>
              <p className="mt-3 text-sm">
                <Link href="/privacy" className="font-medium text-[var(--bv-primary)] underline underline-offset-4">{t.privacyRead}</Link>
              </p>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
};

export default RegisterPage;
