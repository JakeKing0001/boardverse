"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";
import { usePieceContext } from "./PieceContext";

interface FormFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "id"> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** Campo con etichetta ed errore collegati, così chi usa un lettore di schermo li sente insieme. */
export function TextField({ id, label, onChange, error, className = "", children, ...input }: FormFieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          {...input}
          id={id}
          name={input.name ?? id}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`bv-input ${className}`}
        />
        {children}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-[var(--bv-danger)]">{error}</p>}
    </div>
  );
}

/** Campo password con il pulsante per mostrarla. */
export function PasswordField(props: Omit<FormFieldProps, "type" | "children">) {
  const { t } = usePieceContext();
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? Eye : EyeOff;

  return (
    <TextField {...props} type={isVisible ? "text" : "password"} className="!pr-12">
      <button
        type="button"
        onClick={() => setIsVisible((visible) => !visible)}
        aria-label={isVisible ? t.hidePassword : t.showPassword}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg text-[var(--bv-muted)] hover:text-[var(--bv-text)]"
      >
        <Icon aria-hidden="true" className="h-5 w-5" />
      </button>
    </TextField>
  );
}
