/** Parti del profilo che un amministratore può togliere, con la chiave della loro etichetta. */
export const PROFILE_PARTS = {
  avatar: 'profilePhoto',
  username: 'username',
  full_name: 'fullName',
  bio: 'bio',
  location: 'location',
} as const;

export type ProfilePart = keyof typeof PROFILE_PARTS;

export const describeParts = (parts: string[], t: Record<string, string>) => (
  parts.map((part) => (part in PROFILE_PARTS ? t[PROFILE_PARTS[part as ProfilePart]] : part)).join(', ')
);
