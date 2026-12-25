export type PasswordProblem =
  | 'errorPasswordRequired'
  | 'errorPasswordTooShort'
  | 'errorPasswordUppercase'
  | 'errorPasswordNumber'
  | 'errorPasswordSpecial';

/** Prima regola non rispettata da una password nuova, come chiave della traduzione. */
export function getPasswordProblem(password: string): PasswordProblem | null {
  if (!password) return 'errorPasswordRequired';
  if (password.length < 6) return 'errorPasswordTooShort';
  if (!/[A-Z]/.test(password)) return 'errorPasswordUppercase';
  if (!/[0-9]/.test(password)) return 'errorPasswordNumber';
  if (!/[!@#$%^&*]/.test(password)) return 'errorPasswordSpecial';
  return null;
}
