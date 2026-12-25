"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { removeFriendship, sendFriendRequest } from "../../../services/friends";
import type { FriendProfile, UserProfile } from "../../types/domain";
import InviteDialog from "./InviteDialog";
import NavBar from "./NavBar";
import { useNotifications } from "./Notifications";
import { usePieceContext } from "./PieceContext";
import PresenceText from "./PresenceText";

const rowClass = "bv-glass-soft flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between";

/** Amici, richieste ricevute e ricerca di altri giocatori. */
export default function FriendsPage() {
  const { isLoggedIn, allUsers, user, t, friends, requests, refreshSocial } = usePieceContext();
  const { inbox, answerRequest, refreshInbox } = useNotifications();
  const [activeTab, setActiveTab] = useState<"friends" | "requests">("friends");
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchedName, setSearchedName] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [invited, setInvited] = useState<{ id: number; name: string } | null>(null);

  const openSearch = () => {
    if (!isLoggedIn) {
      toast.error(t.loginRequired);
      return;
    }
    setSearchQuery("");
    setSearchedName(null);
    setShowSearch(true);
  };

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      toast.error(t.enterValidUsername);
      return;
    }
    // Chi si è iscritto dopo l'apertura della pagina non è ancora nell'elenco.
    setIsSearching(true);
    await refreshSocial();
    setIsSearching(false);
    setSearchedName(query);
  };

  const searchResults = searchedName === null ? null : allUsers.filter((candidate) => (
    candidate.id !== user?.id && candidate.username?.toLowerCase().includes(searchedName)
  ));

  const addFriend = async (candidate: UserProfile) => {
    try {
      const outcome = await sendFriendRequest(candidate.id);
      // Diventano subito amici se la richiesta era già arrivata dall'altra parte.
      toast.success(`${outcome === "sent" ? t.friendRequestSent : t.friendRequestAccepted} ${candidate.username}`);
      setShowSearch(false);
      if (outcome === "friends") await Promise.all([refreshSocial(), refreshInbox()]);
    } catch (error) {
      console.error("Unable to send the friend request:", error);
      toast.error(t.requestError);
    }
  };

  const removeFriend = async (friend: FriendProfile) => {
    try {
      await removeFriendship(friend.id);
      toast.success(`${friend.username} ${t.removedFromFriends}`);
    } catch (error) {
      console.error("Unable to remove the friend:", error);
      toast.error(t.errorRemovingFriend);
    }
    await Promise.all([refreshSocial(), refreshInbox()]);
  };

  // La presenza arriva ogni minuto con il riepilogo, l'elenco amici solo all'apertura.
  const presenceOf = (friend: FriendProfile) => (
    inbox.friends.find(({ id }) => id === friend.profileId) ?? friend
  );

  const renderPerson = (profileId: number, name: string | undefined, avatar: string | undefined, note: React.ReactNode) => (
    <div className="flex min-w-0 items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={avatar || "/default_avatar.png"} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
      <div className="min-w-0">
        <Link href={`/player/${profileId}`} className="block truncate text-lg font-bold underline-offset-4 hover:underline">
          {name}
        </Link>
        {note}
      </div>
    </div>
  );

  const renderTab = (tab: typeof activeTab, label: string, count: number) => (
    <button
      type="button"
      aria-pressed={activeTab === tab}
      onClick={() => setActiveTab(tab)}
      className={`flex-1 py-3 text-lg font-medium ${activeTab === tab ? "border-b-2 border-[var(--bv-primary)]" : ""}`}
    >
      {label} ({count})
    </button>
  );

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={3} />
      </div>

      <main className="bv-page-with-nav min-h-screen px-4 pb-14">
        <div className="mx-auto flex max-w-4xl flex-col items-center py-10 sm:py-14">
          <h1 className="bv-page-title text-center">{t.friends}</h1>
          <button type="button" onClick={openSearch} className="bv-button-primary my-8 px-8 text-lg">
            {t.addFriend}
            <Plus aria-hidden="true" className="h-5 w-5" />
          </button>

          <div className="bv-tabs mb-6 w-full">
            {renderTab("friends", t.friends, friends.length)}
            {renderTab("requests", t.requests, requests.length)}
          </div>

          <section className="bv-glass w-full rounded-2xl p-5 sm:p-8">
            <h2 className="mb-6 text-2xl font-semibold">{activeTab === "friends" ? t.myFriends : t.friendRequests}</h2>

            {activeTab === "friends" ? (
              friends.length === 0 ? <p className="text-lg text-[var(--bv-muted)]">{t.noFriendsYet}</p> : (
                <ul aria-label={t.myFriends} className="space-y-4">
                  {friends.map((friend) => (
                    <li key={friend.id} className={rowClass}>
                      {renderPerson(friend.profileId, friend.username, friend.avatar, <PresenceText {...presenceOf(friend)} />)}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setInvited({ id: friend.profileId, name: friend.username ?? "" })}
                          className="bv-button-primary text-sm"
                        >
                          {t.invite}
                        </button>
                        <button type="button" onClick={() => removeFriend(friend)} className="bv-button-ghost text-sm">
                          {t.remove}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            ) : requests.length === 0 ? <p className="text-lg text-[var(--bv-muted)]">{t.noRequests}</p> : (
              <ul aria-label={t.friendRequests} className="space-y-4">
                {requests.map((request) => (
                  <li key={request.id} className={rowClass}>
                    {renderPerson(request.sender_id, request.username, request.avatar, (
                      <p className="text-sm text-[var(--bv-muted)]">{t.requestedFriendship}: {request.requestDate}</p>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => answerRequest({ id: request.id, name: request.username ?? "" }, true)} className="bv-button-primary text-sm">
                        {t.accept}
                      </button>
                      <button type="button" onClick={() => answerRequest({ id: request.id, name: request.username ?? "" }, false)} className="bv-button-ghost text-sm">
                        {t.decline}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      {invited && <InviteDialog friend={invited} onClose={() => setInvited(null)} />}

      {showSearch && (
        <div className="bv-modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="friend-search-title" className="bv-glass-strong relative w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <button
              type="button"
              aria-label={t.close}
              onClick={() => setShowSearch(false)}
              className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-xl hover:bg-[var(--bv-surface-muted)]"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            <h3 id="friend-search-title" className="text-2xl font-bold">{t.findFriends}</h3>

            <form onSubmit={handleSearch} className="mt-6">
              <label htmlFor="friend-search" className="mb-2 block font-medium">{t.searchByUsername}</label>
              <div className="flex gap-2">
                <input
                  id="friend-search"
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t.enterUsername}
                  className="bv-input min-w-0 flex-1"
                />
                <button type="submit" disabled={isSearching} className="bv-button-primary">{t.search}</button>
              </div>
            </form>

            {searchResults?.length === 0 && <p role="status" className="mt-5">{t.noUsersFound}</p>}
            {searchResults && searchResults.length > 0 && (
              <ul aria-label={t.searchResults} className="custom-scrollbar mt-5 max-h-72 space-y-3 overflow-y-auto">
                {searchResults.map((result) => {
                  const isFriend = friends.some(({ profileId }) => profileId === result.id);
                  return (
                    <li key={result.id} className="bv-glass-soft flex items-center justify-between gap-3 rounded-lg p-3">
                      {renderPerson(result.id, result.username ?? undefined, result.avatar ?? undefined, null)}
                      {isFriend || result.allow_friend_requests === false ? (
                        <span className="shrink-0 text-sm text-[var(--bv-muted)]">{isFriend ? t.alreadyFriends : t.requestsClosed}</span>
                      ) : (
                        <button type="button" onClick={() => addFriend(result)} className="bv-button-primary shrink-0 text-sm">
                          {t.askFriendship}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
