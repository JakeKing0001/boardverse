import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Menu as HeadlessMenu,
  MenuButton,
  MenuItem,
  MenuItems,
} from '@headlessui/react';
import {
  BarChart3,
  Check,
  ChevronDown,
  Gamepad2,
  GraduationCap,
  History,
  Home,
  Info,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { supabase } from '../../../lib/supabase';
import Avatar from './Avatar';
import FriendsChatModal from './FriendsChatModal';
import NotificationBell, { CountBadge } from './NotificationBell';
import { useNotifications } from './Notifications';
import { saveGuestPreference, usePieceContext } from './PieceContext';

const LANGUAGES = [
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
] as const;

const menuItemClass = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[0.95rem] font-semibold data-[focus]:bg-[var(--bv-surface-muted)]';

export default function NavBar({ current = 0 }: { current?: number }) {
  const { t, darkMode, setDarkMode, language, setLanguage, isLoggedIn, setIsLoggedIn, user } = usePieceContext();
  const { isChatOpen, setIsChatOpen, unreadCount } = useNotifications();

  // Cambiando pagina la chat si chiude.
  useEffect(() => () => setIsChatOpen(false), [setIsChatOpen]);

  const navigation = useMemo(() => [
    { name: t.home, href: '/', current: current === 0, icon: Home },
    { name: t.gameTypes, href: '/gameMode', current: current === 1, icon: Gamepad2 },
    { name: t.learn, href: '/learn', current: current === 6, icon: GraduationCap },
    { name: t.statistics, href: '/statistics', current: current === 2, icon: BarChart3 },
    { name: t.leaderboard, href: '/leaderboard', current: current === 5, icon: Trophy },
    { name: t.friends, href: '/friends', current: current === 3, icon: UsersRound },
    { name: t.about, href: '/about', current: current === 4, icon: Info },
  ], [current, t]);

  const toggleGuestTheme = () => {
    setDarkMode(!darkMode);
    saveGuestPreference('theme', darkMode ? 'light' : 'dark');
  };

  const chooseGuestLanguage = (code: string) => {
    setLanguage(code);
    saveGuestPreference('language', code);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setIsLoggedIn(false);
  };

  return (
    <Disclosure
      as="nav"
      aria-label={t.mainNavigation}
      className="relative mx-auto max-w-[74rem] px-2 sm:px-3"
    >
      <div className="relative flex h-16 items-center gap-2">
        <DisclosureButton
          className="group grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[var(--bv-text)] transition-colors hover:bg-[var(--bv-surface-muted)] sm:hidden"
          aria-label={t.openMenu}
        >
          <Menu aria-hidden="true" className="h-5 w-5 group-data-[open]:hidden" />
          <X aria-hidden="true" className="hidden h-5 w-5 group-data-[open]:block" />
        </DisclosureButton>

        <Link
          href="/"
          aria-label="BoardVerse home"
          className="flex shrink-0 items-center gap-2 rounded-xl px-1.5 py-1"
        >
          <Image
            alt=""
            src="/logo.svg"
            width={56}
            height={56}
            className="h-11 w-11 rounded-xl object-contain"
            priority
          />
          <span className="hidden text-lg font-bold tracking-tight text-[var(--bv-text)] lg:block">
            BoardVerse
          </span>
        </Link>

        <div className="hidden min-w-0 flex-1 items-center justify-center gap-1 sm:flex">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                className={`flex h-16 items-center gap-2 border-b-2 px-3 text-[0.95rem] font-semibold transition-colors xl:px-4 ${
                  item.current
                    ? 'border-[var(--bv-primary)] text-[var(--bv-primary)]'
                    : 'border-transparent text-[var(--bv-muted)] hover:text-[var(--bv-text)]'
                }`}
              >
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 lg:hidden" />
                <span className="sr-only lg:not-sr-only">{item.name}</span>
              </Link>
            );
          })}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {isLoggedIn && user && <NotificationBell />}

          {isLoggedIn && user && (
            <button
              type="button"
              onClick={() => setIsChatOpen(!isChatOpen)}
              aria-expanded={isChatOpen}
              aria-label={unreadCount > 0 ? `${t.friendsChat}: ${unreadCount}` : t.friendsChat}
              className={`relative grid h-11 w-11 place-items-center rounded-xl border transition ${
                isChatOpen
                  ? 'border-[var(--bv-primary)] text-[var(--bv-primary)]'
                  : 'border-[var(--bv-line)] text-[var(--bv-muted)] hover:text-[var(--bv-text)]'
              }`}
            >
              <MessageCircle aria-hidden="true" className="h-5 w-5" />
              <CountBadge count={unreadCount} />
            </button>
          )}

          {isLoggedIn && user && (
            <FriendsChatModal
              show={isChatOpen}
              onClose={() => setIsChatOpen(false)}
              darkMode={darkMode}
              t={t}
            />
          )}

          {!isLoggedIn && (
            <Link href="/login" className="bv-button-primary !min-h-10 !px-4 !py-2 text-[0.95rem]">
              {t.signin}
            </Link>
          )}

          <HeadlessMenu as="div" className="relative">
            <MenuButton className="flex h-11 items-center gap-1 rounded-xl border border-[var(--bv-line)] p-1 pr-2 text-[var(--bv-text)] transition-colors hover:border-[var(--bv-line-strong)]">
              {isLoggedIn ? (
                <Avatar src={user?.avatar} name={user?.username} size={36} className="h-9 w-9 rounded-md object-cover" />
              ) : (
                <Settings aria-hidden="true" className="ml-1.5 h-5 w-5 text-[var(--bv-muted)]" />
              )}
              <ChevronDown aria-hidden="true" className="h-4 w-4 opacity-55" />
              <span className="sr-only">{isLoggedIn ? t.profile : t.languageAndTheme}</span>
            </MenuButton>

            <MenuItems
              transition
              anchor="bottom end"
              className="bv-glass-strong z-[120] mt-2 w-56 origin-top-right rounded-2xl p-1.5 text-[var(--bv-text)] shadow-2xl transition [--anchor-gap:0.5rem] focus:outline-none data-[closed]:opacity-0"
            >
              {isLoggedIn ? (
                <>
                  <MenuItem>
                    <Link href="/profile" className={menuItemClass}>
                      <UserRound aria-hidden="true" className="h-4 w-4" />
                      {t.profile}
                    </Link>
                  </MenuItem>
                  <MenuItem>
                    <Link href="/games" className={menuItemClass}>
                      <History aria-hidden="true" className="h-4 w-4" />
                      {t.myGames}
                    </Link>
                  </MenuItem>
                  <MenuItem>
                    <Link href="/settingsProfile" className={menuItemClass}>
                      <Settings aria-hidden="true" className="h-4 w-4" />
                      {t.settings}
                    </Link>
                  </MenuItem>
                  {user?.is_admin && (
                    <MenuItem>
                      <Link href="/admin" className={menuItemClass}>
                        <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                        {t.admin}
                      </Link>
                    </MenuItem>
                  )}
                  <MenuItem>
                    <button type="button" onClick={logout} className={`${menuItemClass} text-[var(--bv-danger)]`}>
                      <LogOut aria-hidden="true" className="h-4 w-4" />
                      {t.logout}
                    </button>
                  </MenuItem>
                </>
              ) : (
                <>
                  <MenuItem>
                    <button type="button" onClick={toggleGuestTheme} className={menuItemClass}>
                      {darkMode
                        ? <Sun aria-hidden="true" className="h-4 w-4" />
                        : <Moon aria-hidden="true" className="h-4 w-4" />}
                      {t.theme}: {darkMode ? t.light : t.dark}
                    </button>
                  </MenuItem>
                  <div className="my-1.5 border-t border-[var(--bv-line)]" />
                  {LANGUAGES.map((option) => (
                    <MenuItem key={option.code}>
                      <button
                        type="button"
                        lang={option.code}
                        aria-current={language === option.code ? 'true' : undefined}
                        onClick={() => chooseGuestLanguage(option.code)}
                        className={menuItemClass}
                      >
                        <Check
                          aria-hidden="true"
                          className={`h-4 w-4 ${language === option.code ? 'text-[var(--bv-primary)]' : 'opacity-0'}`}
                        />
                        {option.name}
                      </button>
                    </MenuItem>
                  ))}
                </>
              )}
            </MenuItems>
          </HeadlessMenu>
        </div>
      </div>

      <DisclosurePanel className="border-t border-[var(--bv-line)] py-2 sm:hidden">
        <div className="grid grid-cols-2 gap-1">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <DisclosureButton
                key={item.name}
                as={Link}
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-xl px-3 py-3 text-base font-semibold ${
                  item.current
                    ? 'bg-[var(--bv-surface-muted)] text-[var(--bv-primary)]'
                    : 'text-[var(--bv-muted)] hover:text-[var(--bv-text)]'
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                {item.name}
              </DisclosureButton>
            );
          })}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
