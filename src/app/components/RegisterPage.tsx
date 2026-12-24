"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import NavBar from "./NavBar";
import { registerUser } from "../../../services/auth";
import { usePieceContext } from "./PieceContext";
import { EyeIcon, EyeOffIcon } from "lucide-react";

/**
 * RegisterPage component renders a user registration form with responsive design and animated background.
 * 
 * Features:
 * - Collects user information: full name, username, email, password, and password confirmation.
 * - Validates input fields with custom error messages (using translations from context).
 * - Shows/hides password fields with toggleable eye icons.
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
 * - `isSmallScreen`: Tracks if the screen is small for responsive layout.
 * - `showPassword` / `showConfirmPassword`: Toggles visibility of password fields.
 * 
 * @component
 */
const RegisterPage = () => {
  const [formData, setFormData] = useState({
    name: "",
    username: "", // Aggiunto campo username
    email: "",
    password: "",
    confirmPassword: ""
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSmallScreen, setIsSmallScreen] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const { t, darkMode } = usePieceContext();

  interface Errors {
    [key: string]: string | undefined;
    name?: string;
    username?: string; // Aggiunto errore per username
    email?: string;
    password?: string;
    confirmPassword?: string;
  }

  const [errors, setErrors] = useState<Errors>({});

  // Gestione della responsività
  useEffect(() => {
    const handleResize = () => {
      setIsSmallScreen(window.innerWidth < 768);
    };

    // Set iniziale
    handleResize();

    // Listener per il ridimensionamento
    window.addEventListener('resize', handleResize);

    // Pulizia
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    const style = document.getElementById("check-border-style");
    if (style) {
      document.head.removeChild(style);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Reset error for this field
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ""
      }));
    }
  };

  const validate = () => {
    const newErrors: Errors = {};

    if (!formData.name.trim()) {
      newErrors.name = `${t.errorNameRequired}`;
    }

    if (!formData.username.trim()) {
      newErrors.username = `${t.errorUsernameRequired}`;
    } else if (formData.username.length < 3) {
      newErrors.username = `${t.errorUsernameTooShort}`;
    }

    if (!formData.email.trim()) {
      newErrors.email = `${t.errorEmailRequired}`;
    } else if (!/^\S+@\S+\.\S+$/.test(formData.email)) {
      newErrors.email = `${t.errorEmailInvalid}`;
    }

    if (!formData.password) {
      newErrors.password = `${t.errorPasswordRequired}`;
    } else if (formData.password.length < 6) {
      newErrors.password = `${t.errorPasswordTooShort}`;
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = `${t.errorPasswordUppercase}`;
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = `${t.errorPasswordNumber}`;
    } else if (!/[!@#$%^&*]/.test(formData.password)) {
      newErrors.password = `${t.errorPasswordSpecial}`;
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = `${t.errorPasswordsMismatch}`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!validate()) {
      return;
    }

    setIsLoading(true);

    try {
      const registration = await registerUser(formData);
      window.location.href = registration.session ? "/" : "/login?confirmation=pending";
    } catch (error) {
      console.error("Errore nella registrazione:", error);
      setErrors(prev => ({ ...prev, email: `${t.errorRegistrationFailed}` }));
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
        <div className="relative flex flex-col items-center justify-center w-full px-4 md:px-0">
          {/* Container principale */}
          <div className="bv-glass bv-auth-card bv-auth-card-wide z-10 text-[var(--bv-text)]">
            <h1 className="mb-6 text-2xl font-bold tracking-tight md:text-3xl">
              {t.joinBoardverse}
            </h1>

            <form onSubmit={handleSubmit} className={`${isSmallScreen ? 'space-y-4' : 'grid grid-cols-2 gap-x-6 gap-y-4'}`}>
              {/* Nome */}
              <div className={`space-y-1 ${isSmallScreen ? '' : 'col-span-1'}`}>
                <label htmlFor="name" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
                  {t.fullName}
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 text-white' : 'bg-white/50'} border ${errors.name ? 'border-red-300' : 'border-green-200'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all`}
                  placeholder={t.yourName}
                />
                {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
              </div>

              {/* Username */}
              <div className={`space-y-1 ${isSmallScreen ? '' : 'col-span-1'}`}>
                <label htmlFor="username" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
                  {t.username}
                </label>
                <input
                  type="text"
                  id="username"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 text-white' : 'bg-white/50'} border ${errors.username ? 'border-red-300' : 'border-green-200'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all`}
                  placeholder={t.yourUsername}
                />
                {errors.username && <p className="text-red-500 text-xs mt-1">{errors.username}</p>}
              </div>

              {/* Email */}
              <div className={`space-y-1 ${isSmallScreen ? '' : 'col-span-2'}`}>
                <label htmlFor="email" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
                  {t.email}
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 text-white' : 'bg-white/50'} border ${errors.email ? 'border-red-300' : 'border-green-200'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all`}
                  placeholder={t.yourEmail}
                />
                {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
              </div>

              {/* Password */}
              <div className={`space-y-1 ${isSmallScreen ? '' : 'col-span-1'}`}>
                <label htmlFor="password" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
                  {t.password}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 text-white' : 'bg-white/50'} border ${errors.password ? 'border-red-300' : 'border-green-200'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all pr-12`}
                    placeholder={t.yourPassword}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-gray-500"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? (
                      // Occhio aperto
                      <EyeIcon className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0zm6 0c0 3.866-4.477 7-10 7S1 15.866 1 12s4.477-7 10-7 10 3.134 10 7z" />
                      </EyeIcon>
                    ) : (
                      // Occhio barrato
                      <EyeOffIcon className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-5.523 0-10-3.134-10-7a9.956 9.956 0 012.458-6.617m2.122-2.122A9.956 9.956 0 0112 5c5.523 0 10 3.134 10 7 0 1.657-.672 3.182-1.825 4.425M15 12a3 3 0 11-6 0 3 3 0 016 0zm-6.364 6.364L4 20m16 0l-1.636-1.636" />
                      </EyeOffIcon>
                    )}
                  </button>
                </div>
                {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
              </div>

              {/* Conferma Password */}
              <div className={`space-y-1 ${isSmallScreen ? '' : 'col-span-1'}`}>
                <label htmlFor="confirmPassword" className={`block text-sm font-medium ${darkMode ? 'text-white' : 'text-green-700'}`}>
                  {t.confirmPassword}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    id="confirmPassword"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 ${darkMode ? 'bg-slate-700 text-white' : 'bg-white/50'} border ${errors.confirmPassword ? 'border-red-300' : 'border-green-200'} rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all pr-12`}
                    placeholder={t.confirmYourPassword}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-gray-500"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                  >
                    {showConfirmPassword ? (
                      // Occhio aperto
                      <EyeIcon className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0zm6 0c0 3.866-4.477 7-10 7S1 15.866 1 12s4.477-7 10-7 10 3.134 10 7z" />
                      </EyeIcon>
                    ) : (
                      // Occhio barrato
                      <EyeOffIcon className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-5.523 0-10-3.134-10-7a9.956 9.956 0 012.458-6.617m2.122-2.122A9.956 9.956 0 0112 5c5.523 0 10 3.134 10 7 0 1.657-.672 3.182-1.825 4.425M15 12a3 3 0 11-6 0 3 3 0 016 0zm-6.364 6.364L4 20m16 0l-1.636-1.636" />
                      </EyeOffIcon>
                    )}
                  </button>
                </div>
                {errors.confirmPassword && <p className="text-red-500 text-xs mt-1">{errors.confirmPassword}</p>}
              </div>

              {/* Pulsante di invio */}
              <div className={`pt-2 ${isSmallScreen ? '' : 'col-span-2'}`}>
                <button
                  type="submit"
                  disabled={isLoading}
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
            </div>
          </div>

        </div>
      </main>
    </div>
  );
};

export default RegisterPage;
