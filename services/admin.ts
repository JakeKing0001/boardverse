import { supabase } from '../lib/supabase';
import type { ProfilePart } from '../src/lib/profileParts';
import type { ChallengeDifficulty } from './challenge';
import { checkPassword } from './auth';
import type { ReportReason } from './moderation';

/** Elenchi lunghi: il database ne manda trenta alla volta. */
export const PAGE_SIZE = 30;

export interface Member {
  id: number;
  username: string;
  fullName: string;
  avatar: string | null;
  bio: string | null;
  location: string | null;
  createdAt: string | null;
  /** Falso per i vecchi profili a cui nessuno accede più. */
  hasAccount: boolean;
  isAdmin: boolean;
  suspendedAt: string | null;
  suspensionReason: string | null;
  openReports: number;
}

export interface Report {
  id: number;
  reason: ReportReason;
  details: string | null;
  messageText: string | null;
  messageSentAt: string | null;
  createdAt: string;
  closedAt: string | null;
  /** Nulli se chi ha segnalato ha eliminato l'account. */
  reporterId: number | null;
  reporterName: string | null;
  member: Member;
}

export interface LogEntry {
  id: number;
  action: string;
  adminName: string | null;
  targetId: number | null;
  targetName: string | null;
  details: string | null;
  createdAt: string;
}

export interface SiteNumbers {
  members: number;
  newMembers: number;
  suspended: number;
  activeDay: number;
  activeWeek: number;
  activeMonth: number;
  games: number;
  gamesMonth: number;
  gamesRunning: number;
  challengesSolved: number;
  dailySolvedMonth: number;
  emailsSent: number;
  emailsFailed: number;
  emailsWaiting: number;
}

export const CHALLENGE_LANGUAGES = ['it', 'en', 'es', 'fr', 'de'] as const;
export type ChallengeLanguage = (typeof CHALLENGE_LANGUAGES)[number];
export const CHALLENGE_TEXTS = ['title', 'theme', 'description', 'hint'] as const;
export type ChallengeTexts = Record<(typeof CHALLENGE_TEXTS)[number], string>;

export interface ChallengeDraft {
  /** Manca in una sfida nuova. */
  id?: number;
  fen: string;
  /** Tutta la soluzione in notazione UCI, risposte dell'avversario comprese. */
  moves: string[];
  difficulty: ChallengeDifficulty;
  rating: number;
  texts: Record<ChallengeLanguage, ChallengeTexts>;
}

export interface AdminChallenge extends ChallengeDraft {
  id: number;
  position: number | null;
  hidden: boolean;
}

/** Ogni funzione `admin_…` controlla da sola che chi la chiama sia un amministratore. */
const call = async <Result>(name: string, parameters: Record<string, unknown> = {}): Promise<Result> => {
  const { data, error } = await supabase.rpc(name, parameters);
  if (error) throw error;
  return data as Result;
};

export const countOpenReports = () => call<number>('admin_count_open_reports');

export const listReports = (closed: boolean, beforeId?: number) => (
  call<Report[]>('admin_list_reports', { closed, before_id: beforeId ?? null })
);

export const closeReport = (reportId: number) => (
  call<void>('admin_close_report', { target_report_id: reportId })
);

export const listMembers = (search: string, beforeId?: number) => (
  call<Member[]>('admin_list_members', { search, before_id: beforeId ?? null })
);

/** Vuole la password appena scritta: una sessione lasciata aperta non basta. */
export const suspendMember = async (
  memberId: number,
  reason: string,
  email: string,
  password: string,
): Promise<'suspended' | 'wrong_password' | 'failed'> => {
  const { client, problem } = await checkPassword(email, password);
  if (problem) return problem;

  const { error } = await client.rpc('admin_suspend_member', { target_user_id: memberId, reason });
  await client.auth.signOut({ scope: 'local' });
  if (!error) return 'suspended';
  console.error('Unable to suspend the member:', error.message);
  return 'failed';
};

export const reactivateMember = (memberId: number) => (
  call<void>('admin_reactivate_member', { target_user_id: memberId })
);

export const clearProfile = (memberId: number, parts: ProfilePart[]) => (
  call<void>('admin_clear_profile', { target_user_id: memberId, parts })
);

export const getAdminLog = (beforeId?: number) => (
  call<LogEntry[]>('admin_get_log', { before_id: beforeId ?? null })
);

export const getSiteNumbers = () => call<SiteNumbers>('admin_get_numbers');

export const listAllChallenges = () => call<AdminChallenge[]>('admin_list_challenges');

export const saveChallenge = (challenge: ChallengeDraft) => (
  call<number>('admin_save_challenge', { challenge })
);

export const hideChallenge = (challengeId: number, hidden: boolean) => (
  call<void>('admin_hide_challenge', { target_challenge_id: challengeId, hidden })
);
