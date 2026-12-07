import { FormEvent, useEffect, useMemo, useState } from 'react';
import { MessageSquare, Send, VolumeX, Volume2, UserCheck, Search } from 'lucide-react';
import { BLUEPRINT_LIMITS, ChatMessage, NetworkListing, ProfileTarget, UserProfile } from '../types';
import { UserAvatarBadge } from './UserAvatarBadge';
import { extractFriendlyErrorMessage } from '../lib/apiAuth';

interface MessagesViewProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  members: UserProfile[];
  listings: NetworkListing[];
  messages: ChatMessage[];
  prefillRecipient?: { uid: string; almodearUid: string; name: string } | null;
  onSendMessage: (params: {
    recipientUid: string;
    recipientAlmodearUid: string;
    recipientName: string;
    body: string;
  }) => Promise<void>;
  onToggleMuteUid: (targetUid: string) => Promise<void>;
  onSelectProfile: (target: ProfileTarget) => void;
  onRequireSignIn: () => void;
}

export function MessagesView({
  userProfile,
  isSignedIn,
  members,
  listings,
  messages,
  prefillRecipient,
  onSendMessage,
  onToggleMuteUid,
  onSelectProfile,
  onRequireSignIn,
}: MessagesViewProps) {
  const [selectedRecipientUid, setSelectedRecipientUid] = useState(prefillRecipient?.uid || '');
  const [peerSearch, setPeerSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [messageBody, setMessageBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutedUids = userProfile?.mutedUids || [];

  // Build directory of unique peers from registered members + listings (excluding self)
  const allPeers = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        almodearUid: string;
        name: string;
        isOnline: boolean;
        nationality: string;
        country: string;
        city: string;
        district: string;
      }
    >();

    for (const m of members) {
      if (m.uid === userProfile?.uid) continue;
      map.set(m.uid, {
        uid: m.uid,
        almodearUid: m.almodearUid,
        name: m.displayName,
        isOnline: m.isOnline && !mutedUids.includes(m.uid),
        nationality: m.nationality || '',
        country: m.country || '',
        city: m.city || '',
        district: m.district || '',
      });
    }

    for (const l of listings) {
      if (l.ownerUid === userProfile?.uid) continue;
      if (!map.has(l.ownerUid)) {
        map.set(l.ownerUid, {
          uid: l.ownerUid,
          almodearUid: l.ownerAlmodearUid,
          name: l.ownerName,
          isOnline: l.isOnline && !mutedUids.includes(l.ownerUid),
          nationality: '',
          country: l.country || '',
          city: l.city || '',
          district: l.district || '',
        });
      }
    }

    return Array.from(map.values());
  }, [members, listings, userProfile?.uid, mutedUids]);

  const countryOptions = useMemo(
    () => Array.from(new Set(allPeers.map((p) => p.country).filter(Boolean))).sort(),
    [allPeers]
  );

  const cityOptions = useMemo(
    () =>
      Array.from(
        new Set(
          allPeers
            .filter((p) => countryFilter === 'all' || p.country === countryFilter)
            .map((p) => p.city)
            .filter(Boolean)
        )
      ).sort(),
    [allPeers, countryFilter]
  );

  const districtOptions = useMemo(
    () =>
      Array.from(
        new Set(
          allPeers
            .filter(
              (p) =>
                (countryFilter === 'all' || p.country === countryFilter) &&
                (cityFilter === 'all' || p.city === cityFilter)
            )
            .map((p) => p.district)
            .filter(Boolean)
        )
      ).sort(),
    [allPeers, countryFilter, cityFilter]
  );

  const peers = useMemo(() => {
    const q = peerSearch.trim().toLowerCase();
    return allPeers.filter((p) => {
      if (countryFilter !== 'all' && p.country !== countryFilter) return false;
      if (cityFilter !== 'all' && p.city !== cityFilter) return false;
      if (districtFilter !== 'all' && p.district !== districtFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.almodearUid} ${p.nationality} ${p.country} ${p.city} ${p.district}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allPeers, peerSearch, countryFilter, cityFilter, districtFilter]);

  useEffect(() => {
    if (prefillRecipient?.uid && prefillRecipient.uid !== userProfile?.uid) {
      setSelectedRecipientUid(prefillRecipient.uid);
    } else if (!selectedRecipientUid && peers.length > 0) {
      setSelectedRecipientUid(peers[0].uid);
    }
  }, [prefillRecipient, peers, selectedRecipientUid, userProfile?.uid]);

  const activePeer =
    allPeers.find((p) => p.uid === selectedRecipientUid) ||
    (prefillRecipient && prefillRecipient.uid === selectedRecipientUid
      ? {
          uid: prefillRecipient.uid,
          almodearUid: prefillRecipient.almodearUid,
          name: prefillRecipient.name,
          isOnline: !mutedUids.includes(prefillRecipient.uid),
          nationality: '',
          country: '',
          city: '',
          district: '',
        }
      : null);

  const threadMessages = useMemo(() => {
    if (!userProfile || !activePeer) return [];
    return messages.filter(
      (m) =>
        (m.senderUid === userProfile.uid && m.recipientUid === activePeer.uid) ||
        (m.senderUid === activePeer.uid && m.recipientUid === userProfile.uid)
    );
  }, [messages, userProfile, activePeer]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSignedIn || !userProfile) {
      onRequireSignIn();
      return;
    }
    if (!activePeer) return;
    if (activePeer.uid === userProfile.uid || activePeer.almodearUid === userProfile.almodearUid) {
      setError('You cannot message your own Almodear UID.');
      return;
    }
    const clean = messageBody.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX);
    if (!clean) return;
    setSending(true);
    try {
      await onSendMessage({
        recipientUid: activePeer.uid,
        recipientAlmodearUid: activePeer.almodearUid,
        recipientName: activePeer.name,
        body: clean,
      });
      setMessageBody('');
    } catch (err) {
      setError(extractFriendlyErrorMessage(err, 'Unable to send message.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24 md:pb-12">
      <div className="border-b border-[#e5decb] dark:border-[#34363c] pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Direct Messaging & Visibility Controls</h1>
        <p className="text-sm text-[#5a554c] dark:text-[#b8b3a8] mt-1">
          Message any network member by UID. Muting a member makes them appear Offline to you across the map, lists, and chat until you unmute them.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Peer List + Muted Controls */}
        <section className="gold-container rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Network Contacts ({peers.length})</h2>
            <span className="text-[11px] font-mono-tabular text-[#6e5c31]">
              Muted: {mutedUids.length}
            </span>
          </div>

          {/* Search Users & Geo Filters (Country / City / District) */}
          <div className="space-y-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8a681c] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
                placeholder="Search name, ALM-#, nationality..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-[#d8c38a]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={countryFilter}
                onChange={(e) => {
                  setCountryFilter(e.target.value);
                  setCityFilter('all');
                  setDistrictFilter('all');
                }}
                className="px-1.5 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-[11px]"
              >
                <option value="all">All Countries</option>
                {countryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setDistrictFilter('all');
                }}
                className="px-1.5 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-[11px]"
              >
                <option value="all">All Cities</option>
                {cityOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="px-1.5 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-[11px]"
              >
                <option value="all">All Districts</option>
                {districtOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {peers.length === 0 ? (
              <p className="text-xs text-[#5a4e36] p-3 text-center">
                No users match your search or location filters.
              </p>
            ) : (
              peers.map((peer) => {
                const isMuted = mutedUids.includes(peer.uid);
                const isSelected = activePeer?.uid === peer.uid;
                const locMeta = [peer.nationality, peer.district, peer.city, peer.country]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <div
                    key={peer.uid}
                    onClick={() => setSelectedRecipientUid(peer.uid)}
                    className={`rounded-lg p-3 border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#efe7cf] border-[#b4892c]'
                        : 'bg-white border-[#d8c38a] hover:bg-[#fbf8ef]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <UserAvatarBadge
                        uid={peer.uid}
                        almodearUid={peer.almodearUid}
                        name={peer.name}
                        members={members}
                        onSelectProfile={onSelectProfile}
                        mutedUids={mutedUids}
                        size="sm"
                        showOnlineDot
                        subtitle={
                          `${isMuted ? 'Offline (Muted)' : peer.isOnline ? 'Online' : 'Offline'}${locMeta ? ` · ${locMeta}` : ''}`
                        }
                      />
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSignedIn) {
                          void onToggleMuteUid(peer.uid);
                        } else {
                          onRequireSignIn();
                        }
                      }}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                        isMuted
                          ? 'gold-accent-btn'
                          : 'border border-[#d8c38a] bg-white text-[#5a4e36] hover:bg-[#fef2f2]'
                      }`}
                      title={isMuted ? 'Unmute member' : 'Mute member (appears offline to you)'}
                    >
                      {isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Active Conversation Thread */}
        <section className="lg:col-span-2 gold-container rounded-xl p-5 flex flex-col min-h-[480px] space-y-4">
          {activePeer ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d8c38a]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MessageSquare className="w-4 h-4 text-[#8a681c] shrink-0" />
                  <UserAvatarBadge
                    uid={activePeer.uid}
                    almodearUid={activePeer.almodearUid}
                    name={activePeer.name}
                    members={members}
                    onSelectProfile={onSelectProfile}
                    mutedUids={mutedUids}
                    size="md"
                    showOnlineDot
                    subtitle={
                      `${
                        mutedUids.includes(activePeer.uid)
                          ? 'Offline to you (Muted)'
                          : activePeer.isOnline
                            ? 'Online'
                            : 'Offline'
                      }${
                        activePeer.nationality || activePeer.city || activePeer.country
                          ? ` · ${[activePeer.nationality, activePeer.district, activePeer.city, activePeer.country].filter(Boolean).join(', ')}`
                          : ''
                      }`
                    }
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    isSignedIn ? void onToggleMuteUid(activePeer.uid) : onRequireSignIn()
                  }
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#d8c38a] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {mutedUids.includes(activePeer.uid) ? (
                    <>
                      <Volume2 className="w-4 h-4 text-[#166534]" />
                      <span>Unmute User</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4 text-[#991b1b]" />
                      <span>Mute (Show as Offline)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 bg-white rounded-lg border border-[#d8c38a] p-4 overflow-y-auto space-y-2.5 max-h-[340px]">
                {mutedUids.includes(activePeer.uid) ? (
                  <div className="text-xs text-[#5a4e36] p-4 text-center space-y-2">
                    <VolumeX className="w-6 h-6 mx-auto text-[#991b1b]" />
                    <p>
                      You muted <strong>{activePeer.name}</strong>. Their presence shows as Offline to you across the platform. Click <strong>Unmute User</strong> anytime to resume viewing them online.
                    </p>
                  </div>
                ) : threadMessages.length === 0 ? (
                  <div className="text-xs text-[#5a4e36] p-4 text-center">
                    No messages yet with {activePeer.name} ({activePeer.almodearUid}). Start coordinating below.
                  </div>
                ) : (
                  threadMessages.map((msg) => {
                    const isMine = msg.senderUid === userProfile?.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[82%] rounded-xl px-3.5 py-2 text-xs ${
                          isMine
                            ? 'ml-auto gold-container font-medium'
                            : 'mr-auto bg-[#f6f6f7] text-[#111111] border border-[#e5decb]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px] text-[#6e5c31] mb-1">
                          <UserAvatarBadge
                            uid={msg.senderUid}
                            almodearUid={msg.senderAlmodearUid}
                            name={isMine ? userProfile?.displayName || 'You' : msg.senderName}
                            members={members}
                            onSelectProfile={onSelectProfile}
                            mutedUids={mutedUids}
                            size="xs"
                          />
                        </div>
                        <p className="leading-relaxed">{msg.body}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {error && (
                <div className="text-xs text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={messageBody}
                  maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
                  onChange={(e) => setMessageBody(e.target.value)}
                  placeholder={
                    isSignedIn
                      ? `Message ${activePeer.name} (${activePeer.almodearUid})...`
                      : 'Sign in to send messages...'
                  }
                  className="flex-1 px-3 py-2.5 rounded-lg text-sm bg-white border border-[#d8c38a] text-[#1a1610]"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="gold-accent-btn px-4 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-xs text-[#5a4e36] space-y-2">
              <UserCheck className="w-6 h-6 text-[#8a681c]" />
              <p>Select a network member on the left to message or manage mute visibility.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
