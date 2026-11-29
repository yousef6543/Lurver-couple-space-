import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock,
  FileText,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Phone,
  Play,
  Search,
  Send,
  Smile,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import type { ChatMessage } from '../data/seedData';
import { toIsoDate, tokenizeChatText } from '../utils/spaceLogic';
import { getMoodPreset } from '../utils/creativeSpaceLogic';

const EMOJIS = [
  '😀', '😂', '🥰', '😍', '😘', '🤗',
  '😎', '🥺', '😭', '😡', '👍', '🙏',
  '💪', '🔥', '✨', '🎉', '❤️', '🧡',
  '💛', '💚', '💙', '🍓', '🌵', '🌹',
];
const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

function formatHm(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBytes(b = 0): string {
  return b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
}

function formatMmss(s = 0): string {
  const safe = Math.max(0, Math.floor(s));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function previewMsg(m: ChatMessage): string {
  if (m.del) return 'Deleted message';
  switch (m.k) {
    case 't':
      return m.x || '';
    case 'img':
      return m.mom ? '📸 Moment' : '📷 Photo';
    case 'vid':
      return '🎬 Video';
    case 'doc':
      return `📄 ${m.nm || 'Document'}`;
    case 'vo':
      return '🎤 Voice message';
    case 'poll':
      return `📊 ${m.x || 'Poll'}`;
    case 'loc':
      return '📍 Location';
    case 'call':
      return m.x || 'Call';
  }
}

function RichText({ text }: { text: string }) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const tokens = tokenizeChatText(text);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === 'br') return <br key={i} />;
        if (tok.type === 'bold') return <strong key={i}>{tok.value}</strong>;
        if (tok.type === 'italic') return <em key={i}>{tok.value}</em>;
        if (tok.type === 'strike') return <s key={i}>{tok.value}</s>;
        if (tok.type === 'code') {
          return (
            <code key={i} className="font-mono px-1 rounded bg-black/10 dark:bg-white/15">
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'spoiler') {
          return (
            <span
              key={i}
              onClick={() => setRevealed((r) => ({ ...r, [i]: !r[i] }))}
              className={`spoiler-blur ${revealed[i] ? 'revealed' : ''}`}
              title="Tap to reveal"
            >
              {tok.value}
            </span>
          );
        }
        return <React.Fragment key={i}>{tok.value}</React.Fragment>;
      })}
    </>
  );
}

export function ChatView() {
  const {
    isPaired,
    pairedPartnerName,
    activePartner,
    peerPartner,
    state,
    updateChat,
    addMemory,
    addTask,
    addEvent,
    showToast,
  } = useSpace();
  const chat = state.chat;
  const partnerLabel = isPaired ? pairedPartnerName : 'Partner';
  const partnerInitial = partnerLabel.slice(0, 1).toUpperCase() || 'P';
  const partnerMood = state.moodStatuses?.[peerPartner];
  const partnerMoodPreset = partnerMood ? getMoodPreset(partnerMood.moodId) : undefined;

  const [curThread, setCurThread] = useState<'us' | 'sv'>('us');
  const [vanishMode, setVanishMode] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinIndex, setPinIndex] = useState(0);

  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [pollMode, setPollMode] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);

  // Popups
  const [openMenu, setOpenMenu] = useState<'more' | 'attach' | 'emoji' | 'schedule' | null>(null);
  const [contextMsg, setContextMsg] = useState<{ msg: ChatMessage; x: number; y: number } | null>(null);
  const [lightboxMsg, setLightboxMsg] = useState<ChatMessage | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recWave, setRecWave] = useState<number[]>([]);
  const recRef = useRef<{
    t0: number;
    wf: number[];
    chunks: Blob[];
    recorder?: MediaRecorder;
    stream?: MediaStream;
    iv?: number;
  } | null>(null);

  // Voice playback state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playProgress, setPlayProgress] = useState(0);
  const audioPlayRef = useRef<{ id: string; audio: HTMLAudioElement | null; iv: number } | null>(null);

  // Call overlay state
  const [callState, setCallState] = useState<{
    video: boolean;
    status: string;
    muted: boolean;
    camOff: boolean;
    startedAt?: number;
  } | null>(null);
  const callVideoRef = useRef<HTMLVideoElement | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);
  const callTimersRef = useRef<number[]>([]);

  const msgsEndRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const momInputRef = useRef<HTMLInputElement | null>(null);

  const messages = chat[curThread];
  const visibleMessages = messages
    .filter((m) => !searchQuery.trim() || (m.x || '').toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => a.ts - b.ts);

  const pinnedMessages = messages.filter((m) => m.pin && !m.del);
  const activePinned = pinnedMessages.length > 0 ? pinnedMessages[pinIndex % pinnedMessages.length] : null;

  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, curThread]);

  // Scheduled messages delivery loop
  useEffect(() => {
    const iv = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      updateChat((prev) => {
        const patchList = (list: ChatMessage[]) =>
          list.map((m) => {
            if (m.sch && m.sch <= now) {
              changed = true;
              return { ...m, sch: 0, s: 2 as const };
            }
            return m;
          });
        const nextUs = patchList(prev.us);
        const nextSv = patchList(prev.sv);
        return changed ? { ...prev, us: nextUs, sv: nextSv } : prev;
      });
    }, 1500);
    return () => window.clearInterval(iv);
  }, [updateChat]);

  // Clear vanish messages when leaving view or toggling vanish off
  const clearVanish = () => {
    updateChat((prev) => ({
      ...prev,
      us: prev.us.filter((m) => !m.v),
      sv: prev.sv.filter((m) => !m.v),
    }));
  };

  useEffect(() => {
    return () => {
      clearVanish();
      if (audioPlayRef.current) {
        window.clearInterval(audioPlayRef.current.iv);
        audioPlayRef.current.audio?.pause();
      }
      callStreamRef.current?.getTracks().forEach((t) => t.stop());
      callTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addMessage = (partial: Omit<ChatMessage, 'id' | 'ts'> & { ts?: number }, thread = curThread) => {
    const id = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const msg: ChatMessage = {
      ...partial,
      id,
      ts: partial.ts ?? Date.now(),
      v: partial.w === 'me' && vanishMode && thread === curThread ? true : undefined,
      s: partial.w === 'me' && thread === 'sv' ? 3 : partial.w === 'me' ? 1 : undefined,
    };
    updateChat((prev) => ({ ...prev, [thread]: [...prev[thread], msg] }));
    if (msg.w === 'me' && thread === 'us' && msg.k !== 'call' && !(msg.sch && msg.sch > Date.now())) {
      window.setTimeout(() => {
        updateChat((prev) => ({
          ...prev,
          us: prev.us.map((m) => (m.id === id ? { ...m, s: 2, td: Date.now() } : m)),
        }));
      }, 600);
      window.setTimeout(() => {
        updateChat((prev) => ({
          ...prev,
          us: prev.us.map((m) => (m.id === id ? { ...m, s: 3, tr: Date.now() } : m)),
        }));
      }, 1500);
    }
  };

  const handleSend = (opts?: { sil?: boolean; at?: number }) => {
    const trimmed = draft.trim();
    if (!trimmed) return;

    if (editingId) {
      updateChat((prev) => ({
        ...prev,
        [curThread]: prev[curThread].map((m) => (m.id === editingId ? { ...m, x: trimmed, ed: true } : m)),
      }));
      setEditingId(null);
      setDraft('');
      return;
    }

    if (pollMode) {
      setPollMode(false);
      const parts = trimmed.split('|').map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 3) {
        addMessage({
          w: 'me',
          k: 'poll',
          x: parts[0],
          o: parts.slice(1, 5).map((t) => ({ t, v: 0 })),
        });
        setDraft('');
        return;
      }
    }

    addMessage({
      w: 'me',
      k: 't',
      x: trimmed,
      q: replyingId || undefined,
      sil: opts?.sil,
      sch: opts?.at,
      ts: opts?.at || Date.now(),
    });
    setReplyingId(null);
    setDraft('');
    setOpenMenu(null);
  };

  const bumpMomentStreak = () => {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    updateChat((prev) => {
      if (prev.lastMomentDay === today) return prev;
      return {
        ...prev,
        streakCount: prev.lastMomentDay === yesterday ? prev.streakCount + 1 : 1,
        lastMomentDay: today,
      };
    });
  };

  const startVoiceRecording = async () => {
    const rec: NonNullable<typeof recRef.current> = { t0: Date.now(), wf: [], chunks: [] };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec.stream = stream;
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => rec.chunks.push(e.data);
      mr.start();
      rec.recorder = mr;
    } catch {
      showToast('Microphone unavailable — recording simulated waveform');
    }
    rec.iv = window.setInterval(() => {
      const amp = Math.random() * 0.75 + 0.18;
      rec.wf.push(amp);
      setRecSeconds((Date.now() - rec.t0) / 1000);
      setRecWave(rec.wf.slice(-26).map((h) => Math.round(h * 100)));
    }, 100);
    recRef.current = rec;
    setRecording(true);
  };

  const stopVoiceRecording = (sendVoice: boolean) => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    if (rec.iv) window.clearInterval(rec.iv);
    setRecording(false);
    setRecSeconds(0);
    setRecWave([]);

    const finish = (url: string) => {
      if (sendVoice && rec.wf.length > 3) {
        const bars = Array.from({ length: 28 }, (_, i) => {
          const idx = Math.floor((i * rec.wf.length) / 28);
          return Math.max(15, Math.round((rec.wf[idx] ?? 0.3) * 100));
        });
        addMessage({
          w: 'me',
          k: 'vo',
          u: url,
          d: Math.max(1, (Date.now() - rec.t0) / 1000),
          wf: bars,
          sp: 1,
          q: replyingId || undefined,
        });
        setReplyingId(null);
      }
    };

    if (rec.recorder && rec.recorder.state !== 'inactive') {
      rec.recorder.onstop = () => {
        rec.stream?.getTracks().forEach((t) => t.stop());
        const blobUrl = sendVoice ? URL.createObjectURL(new Blob(rec.chunks, { type: rec.recorder?.mimeType })) : '';
        finish(blobUrl);
      };
      rec.recorder.stop();
    } else {
      finish('');
    }
  };

  const togglePlayVoice = (m: ChatMessage) => {
    if (playingId === m.id) {
      if (audioPlayRef.current) {
        window.clearInterval(audioPlayRef.current.iv);
        audioPlayRef.current.audio?.pause();
        audioPlayRef.current = null;
      }
      setPlayingId(null);
      setPlayProgress(0);
      return;
    }
    if (audioPlayRef.current) {
      window.clearInterval(audioPlayRef.current.iv);
      audioPlayRef.current.audio?.pause();
    }
    const sp = m.sp || 1;
    const audio = m.u ? new Audio(m.u) : null;
    if (audio) {
      audio.playbackRate = sp;
      audio.play().catch(() => {});
    }
    const t0 = Date.now();
    const dur = Math.max(1, m.d || 3);
    setPlayingId(m.id);
    const iv = window.setInterval(() => {
      const frac = ((Date.now() - t0) * sp) / 1000 / dur;
      if (frac >= 1) {
        window.clearInterval(iv);
        audio?.pause();
        audioPlayRef.current = null;
        setPlayingId(null);
        setPlayProgress(0);
      } else {
        setPlayProgress(frac);
      }
    }, 80);
    audioPlayRef.current = { id: m.id, audio, iv };
  };

  const startCall = async (video: boolean) => {
    setCallState({ video, status: `${video ? 'Video' : 'Voice'} call · calling…`, muted: false, camOff: false });
    if (video) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        callStreamRef.current = s;
        if (callVideoRef.current) {
          callVideoRef.current.srcObject = s;
          void callVideoRef.current.play();
        }
      } catch {
        showToast('Camera unavailable — showing call screen');
      }
    }
    const t1 = window.setTimeout(() => {
      setCallState((c) => (c ? { ...c, status: 'Ringing…' } : null));
    }, 900);
    const t2 = window.setTimeout(() => {
      const startedAt = Date.now();
      setCallState((c) => (c ? { ...c, startedAt, status: '0:00' } : null));
      const iv = window.setInterval(() => {
        setCallState((c) => (c && c.startedAt ? { ...c, status: formatMmss((Date.now() - c.startedAt) / 1000) } : c));
      }, 500);
      callTimersRef.current.push(iv);
    }, 2600);
    callTimersRef.current.push(t1, t2);
  };

  const endCall = () => {
    callTimersRef.current.forEach((id) => window.clearTimeout(id));
    callTimersRef.current = [];
    callStreamRef.current?.getTracks().forEach((t) => t.stop());
    callStreamRef.current = null;
    if (callState) {
      addMessage({
        w: 'me',
        k: 'call',
        x: `${callState.video ? '🎥 Video call' : '📞 Voice call'} · ${
          callState.startedAt ? formatMmss((Date.now() - callState.startedAt) / 1000) : 'No answer'
        }`,
      });
    }
    setCallState(null);
  };

  const shareLocation = () => {
    if (!navigator.geolocation) {
      showToast('Location is unavailable on this browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => addMessage({ w: 'me', k: 'loc', la: p.coords.latitude, lo: p.coords.longitude }),
      () => showToast('Location permission was declined')
    );
  };

  const lastUs = chat.us[chat.us.length - 1];
  const lastSv = chat.sv[chat.sv.length - 1];

  return (
    <section
      data-testid="chat-workspace"
      className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[300px_1fr] gap-3 lg:gap-4"
      onClick={() => {
        setOpenMenu(null);
        setContextMsg(null);
      }}
    >
      {/* Thread List (Desktop Sidebar + Compact Mobile/Tablet Switcher) */}
      <div
        data-testid="chat-threads-panel"
        className="surface-card shrink-0 p-3 sm:p-3.5 lg:p-4 flex flex-col gap-2.5 lg:gap-3 lg:h-full lg:overflow-y-auto"
      >
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg sm:text-xl font-extrabold">Chats</h2>
          <button
            type="button"
            onClick={() => {
              if (curThread !== 'us') setCurThread('us');
              momInputRef.current?.click();
            }}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap"
            style={{ background: 'var(--soft)', color: 'var(--acc)' }}
          >
            🔥 {chat.streakCount} · + Moment
          </button>
        </div>

        <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-0.5 lg:pb-0">
          {(
            [
              ['us', partnerLabel, partnerInitial, lastUs],
              ['sv', 'Saved messages', '🔖', lastSv],
            ] as const
          ).map(([key, name, avatar, last]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key !== curThread) {
                  clearVanish();
                  setCurThread(key);
                  setEditingId(null);
                  setReplyingId(null);
                }
              }}
              className="flex items-center gap-2.5 sm:gap-3 p-2 sm:p-2.5 rounded-2xl text-left min-w-[185px] lg:min-w-0 lg:w-full transition-colors shrink-0 lg:shrink"
              style={{ background: curThread === key ? 'var(--soft)' : 'transparent' }}
            >
              <span
                className="w-10 h-10 lg:w-11 lg:h-11 rounded-full grid place-items-center font-extrabold shrink-0"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                {avatar}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-sm truncate">{name}</strong>
                <small className="block text-xs truncate" style={{ color: 'var(--mut)' }}>
                  {last ? previewMsg(last) : 'No messages yet'}
                </small>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Column */}
      <div
        data-testid="chat-conversation-panel"
        className={`surface-card flex-1 min-h-0 overflow-hidden flex flex-col relative ${vanishMode ? 'chat-vanish' : ''}`}
      >
        {/* Header */}
        <div
          className="shrink-0 flex items-center gap-2 px-4 py-3 border-b"
          style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
        >
          <div
            className="w-10 h-10 rounded-full grid place-items-center font-extrabold shrink-0"
            style={{ background: 'var(--hero)', color: 'var(--acc)' }}
          >
            {curThread === 'us' ? partnerInitial : '🔖'}
          </div>
          <div className="min-w-0 flex-1 ml-1">
            <div className="flex items-center gap-2 min-w-0">
              <strong className="block text-base leading-tight truncate">
                {curThread === 'us' ? partnerLabel : 'Saved messages'}
              </strong>
              {curThread === 'us' && partnerMoodPreset && (
                <span
                  data-testid="chat-partner-mood"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border truncate max-w-[200px]"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  title={partnerMood?.customNote || partnerMoodPreset.label}
                >
                  <span>{partnerMoodPreset.emoji}</span>
                  <span className="truncate">{partnerMood?.customNote || partnerMoodPreset.label}</span>
                </span>
              )}
            </div>
            <small className="block text-xs truncate" style={{ color: 'var(--mut)' }}>
              {curThread === 'us'
                ? partnerMoodPreset
                  ? `${partnerMoodPreset.emoji} ${partnerMood?.customNote || partnerMoodPreset.label}${partnerMood?.city ? ` · ${partnerMood.city}` : ''}`
                  : isPaired
                    ? 'paired 1-to-1'
                    : 'pair with your partner to chat together'
                : 'only you can see this'}
            </small>
          </div>

          {curThread === 'us' && (
            <>
              <button
                type="button"
                onClick={() => void startCall(true)}
                aria-label="Video call"
                className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)]"
              >
                <Video className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => void startCall(false)}
                aria-label="Voice call"
                className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)]"
              >
                <Phone className="w-5 h-5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchOpen((o) => !o);
              setSearchQuery('');
            }}
            aria-label="Search in chat"
            className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)]"
          >
            <Search className="w-5 h-5" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'more' ? null : 'more'));
              }}
              aria-label="More options"
              className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)]"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
            {openMenu === 'more' && (
              <div
                className="absolute right-0 top-11 w-56 rounded-2xl p-1.5 shadow-2xl z-30 border"
                style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (vanishMode) clearVanish();
                    setVanishMode((v) => !v);
                    setOpenMenu(null);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  {vanishMode ? '☀ Turn off vanish mode' : '🌙 Turn on vanish mode'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurThread((t) => (t === 'us' ? 'sv' : 'us'));
                    setOpenMenu(null);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  🔖 Open {curThread === 'us' ? 'Saved messages' : 'chat'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateChat((prev) => ({ ...prev, [curThread]: [] }));
                    setOpenMenu(null);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  🧹 Clear chat
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Bar */}
        {activePinned && (
          <button
            type="button"
            onClick={() => setPinIndex((i) => i + 1)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-left border-b"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <span>
              📌 Pinned{pinnedMessages.length > 1 ? ` (${(pinIndex % pinnedMessages.length) + 1}/${pinnedMessages.length})` : ''} ·{' '}
              {previewMsg(activePinned).slice(0, 60)}
            </span>
          </button>
        )}

        {/* Search Bar */}
        {searchOpen && (
          <div className="flex items-center gap-2 px-4 py-2 border-b" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in chat…"
              className="flex-1 bg-transparent text-sm outline-none"
            />
            <button type="button" onClick={() => { setSearchOpen(false); setSearchQuery(''); }}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-[5%] py-4 flex flex-col gap-1.5 chat-wallpaper">
          {vanishMode && (
            <div className="self-center px-3 py-1 rounded-full text-xs my-1" style={{ background: 'var(--card)', color: 'var(--mut)' }}>
              Vanish mode · messages disappear after you leave
            </div>
          )}

          {visibleMessages.length === 0 && (
            <div className="m-auto text-center max-w-xs px-4 py-6 rounded-2xl" style={{ background: 'var(--card)', color: 'var(--mut)' }}>
              <p className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
                {curThread === 'us' ? `Start chatting with ${partnerLabel}` : 'Your private saved notes'}
              </p>
              <p className="text-xs mt-1">
                {curThread === 'us'
                  ? 'Send a message, photo, voice note, or poll below.'
                  : 'Keep links, reminders, and quick thoughts just for yourself.'}
              </p>
            </div>
          )}

          {visibleMessages.map((m) => {
            if (m.k === 'call') {
              return (
                <div
                  key={m.id}
                  className="self-center px-3 py-1 rounded-full text-xs my-1.5"
                  style={{ background: 'var(--card)', color: 'var(--mut)' }}
                >
                  {m.x} · {formatHm(m.ts)}
                </div>
              );
            }
            const isMe = m.w === 'me';
            const quoted = m.q ? messages.find((x) => x.id === m.q) : undefined;
            const scheduled = Boolean(m.sch && m.sch > Date.now());

            return (
              <div
                key={m.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMsg({ msg: m, x: e.clientX, y: e.clientY });
                }}
                onDoubleClick={() => {
                  if (m.del) return;
                  updateChat((prev) => ({
                    ...prev,
                    [curThread]: prev[curThread].map((x) =>
                      x.id === m.id ? { ...x, rx: x.rx === '❤️' ? '' : '❤️' } : x
                    ),
                  }));
                }}
                className={`group relative max-w-[min(520px,84%)] px-3 py-2 rounded-[16px] shadow-xs break-words ${
                  isMe ? 'self-end' : 'self-start'
                } ${m.rx ? 'mb-3' : ''}`}
                style={{ background: isMe ? 'var(--out)' : 'var(--card)' }}
              >
                {!m.del && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setContextMsg({ msg: m, x: rect.left, y: rect.bottom + 6 });
                    }}
                    aria-label="Message actions"
                    title="Reply, react, save to Memories, Task, or Calendar"
                    className={`absolute top-1 ${isMe ? '-left-7' : '-right-7'} w-6 h-6 rounded-full grid place-items-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity`}
                    style={{ background: 'var(--card)', color: 'var(--mut)' }}
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                )}
                {m.pin && <span className="absolute -top-2 -left-1 text-xs">📌</span>}

                {quoted && (
                  <div
                    className="border-l-[3px] rounded-md px-2 py-1 mb-1.5 text-xs"
                    style={{ borderColor: 'var(--acc)', background: 'rgba(127,127,127,0.14)', color: 'var(--mut)' }}
                  >
                    <strong className="block">{quoted.w === 'me' ? 'You' : partnerLabel}</strong>
                    {previewMsg(quoted).slice(0, 60)}
                  </div>
                )}

                {m.del ? (
                  <em className="text-sm opacity-75">🚫 This message was deleted</em>
                ) : m.k === 't' ? (
                  <span className="text-[15px] leading-snug">
                    <RichText text={m.x || ''} />
                  </span>
                ) : m.k === 'img' || m.k === 'vid' ? (
                  <div>
                    {m.once ? (
                      m.seen ? (
                        <em className="text-sm">🔥 Opened</em>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setLightboxMsg(m)}
                          className="px-3.5 py-2 rounded-xl font-bold text-sm bg-black/15"
                        >
                          👁 View once {m.k === 'img' ? 'photo' : 'video'}
                        </button>
                      )
                    ) : m.k === 'img' ? (
                      <img
                        src={m.u}
                        alt=""
                        onClick={() => setLightboxMsg(m)}
                        className="max-w-full max-h-[280px] rounded-xl cursor-pointer"
                      />
                    ) : (
                      <video src={m.u} controls className="max-w-full max-h-[280px] rounded-xl" />
                    )}
                    {m.mom && <small className="block mt-1 opacity-80">📸 Moment</small>}
                  </div>
                ) : m.k === 'doc' ? (
                  <a
                    href={m.u}
                    download={m.nm}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-black/10 no-underline text-inherit"
                  >
                    <FileText className="w-5 h-5 shrink-0" />
                    <span className="min-w-0">
                      <strong className="block text-sm truncate">{m.nm}</strong>
                      <small className="text-xs opacity-75">{formatBytes(m.sz)}</small>
                    </span>
                  </a>
                ) : m.k === 'vo' ? (
                  <div className="min-w-[220px]">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => togglePlayVoice(m)}
                        aria-label="Play voice message"
                        className="w-9 h-9 rounded-full grid place-items-center shrink-0"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        {playingId === m.id ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <div className="flex items-center gap-0.5 h-8 flex-1">
                        {(m.wf || []).map((h, idx) => {
                          const played = playingId === m.id && idx / (m.wf?.length || 1) < playProgress;
                          return (
                            <i
                              key={idx}
                              className="flex-1 rounded-sm min-h-[3px]"
                              style={{
                                height: `${h}%`,
                                background: played ? 'var(--acc)' : 'var(--mut)',
                              }}
                            />
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextSp: 1 | 1.5 | 2 = m.sp === 1.5 ? 2 : m.sp === 2 ? 1 : 1.5;
                          updateChat((prev) => ({
                            ...prev,
                            [curThread]: prev[curThread].map((x) => (x.id === m.id ? { ...x, sp: nextSp } : x)),
                          }));
                        }}
                        className="text-xs font-bold px-2 py-0.5 rounded-full bg-black/15 tabular-nums"
                      >
                        {m.sp || 1}×
                      </button>
                    </div>
                    <small className="text-[11px] opacity-75 tabular-nums">{formatMmss(m.d)}</small>
                  </div>
                ) : m.k === 'poll' ? (
                  <div className="min-w-[210px] space-y-1.5">
                    <strong className="block text-sm">📊 {m.x}</strong>
                    {(m.o || []).map((opt, idx) => {
                      const total = (m.o || []).reduce((acc, o) => acc + o.v, 0);
                      const pct = total ? Math.round((opt.v / total) * 100) : 0;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            updateChat((prev) => ({
                              ...prev,
                              [curThread]: prev[curThread].map((x) => {
                                if (x.id !== m.id || !x.o) return x;
                                const nextOpts = x.o.map((o, j) =>
                                  j === idx ? { ...o, y: !o.y, v: o.v + (o.y ? -1 : 1) } : o
                                );
                                return { ...x, o: nextOpts };
                              }),
                            }));
                          }}
                          className="relative block w-full text-left px-3 py-1.5 rounded-lg overflow-hidden bg-black/10 text-sm"
                        >
                          <span
                            className="absolute inset-y-0 left-0"
                            style={{ width: `${pct}%`, background: 'var(--soft)' }}
                          />
                          <span className="relative font-semibold">
                            {opt.y ? '✓ ' : ''}
                            {opt.t} · {opt.v}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : m.k === 'loc' && typeof m.la === 'number' && typeof m.lo === 'number' ? (
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${m.la}&mlon=${m.lo}#map=16/${m.la}/${m.lo}`}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-black/10 text-inherit no-underline"
                  >
                    <span>📍</span>
                    <span>
                      <strong className="block text-sm">Shared location</strong>
                      <small className="text-xs tabular-nums opacity-75">
                        {m.la.toFixed(4)}, {m.lo.toFixed(4)}
                      </small>
                    </span>
                  </a>
                ) : null}

                <span
                  className="float-right ml-3 mt-1.5 text-[11px] flex items-center gap-1 tabular-nums"
                  style={{ color: 'var(--mut)' }}
                >
                  {m.sil && '🔕'}
                  {m.ed && 'edited '}
                  {scheduled && '🕒 '}
                  {formatHm(m.ts)}
                  {isMe && curThread === 'us' && !scheduled && (
                    m.s === 3 ? (
                      <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                    ) : m.s === 2 ? (
                      <CheckCheck className="w-3.5 h-3.5" />
                    ) : m.s === 1 ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )
                  )}
                </span>

                {m.rx && (
                  <span
                    className="absolute -bottom-3 right-2 px-1.5 py-0.5 rounded-full text-xs shadow"
                    style={{ background: 'var(--card)' }}
                  >
                    {m.rx}
                  </span>
                )}
              </div>
            );
          })}
          <div ref={msgsEndRef} />
        </div>

        {/* Reply / Edit Banner */}
        {(editingId || replyingId) && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 text-xs font-semibold" style={{ background: 'var(--hero)' }}>
            <span className="truncate">
              {editingId ? 'Editing message' : 'Replying to message'}
            </span>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setReplyingId(null);
                setDraft('');
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Composer or Voice Recorder */}
        {recording ? (
          <div className="shrink-0 flex items-center gap-3 px-3 py-2.5 border-t" style={{ background: 'var(--side)', borderColor: 'var(--line)' }}>
            <button
              type="button"
              onClick={() => stopVoiceRecording(false)}
              aria-label="Discard voice message"
              className="w-10 h-10 rounded-full grid place-items-center"
            >
              <Trash2 className="w-5 h-5" />
            </button>
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 rec-dot" />
            <strong className="text-sm tabular-nums">{formatMmss(recSeconds)}</strong>
            <div className="flex-1 flex items-center gap-0.5 h-8 overflow-hidden">
              {recWave.map((h, i) => (
                <i key={i} className="w-1 rounded-sm" style={{ height: `${h}%`, background: 'var(--acc)' }} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => stopVoiceRecording(true)}
              aria-label="Send voice message"
              className="w-11 h-11 rounded-full grid place-items-center"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div
            data-testid="chat-composer"
            className="shrink-0 relative flex items-end gap-1.5 px-3 py-2.5 border-t"
            style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'emoji' ? null : 'emoji'));
              }}
              aria-label="Emoji picker"
              className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)] shrink-0"
            >
              <Smile className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'attach' ? null : 'attach'));
              }}
              aria-label="Attach"
              className="w-10 h-10 rounded-full grid place-items-center hover:bg-[var(--soft)] shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={pollMode ? 'Question | Option 1 | Option 2' : 'Type a message (*bold*, ||spoiler||)'}
              className="flex-1 resize-none rounded-3xl px-4 py-2.5 text-sm max-h-28 border outline-none"
              style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />

            <button
              type="button"
              onClick={() => (draft.trim() ? handleSend() : void startVoiceRecording())}
              onContextMenu={(e) => {
                e.preventDefault();
                if (draft.trim()) setOpenMenu('schedule');
              }}
              aria-label={draft.trim() ? 'Send message' : 'Record voice message'}
              title={draft.trim() ? 'Send (right-click to schedule)' : 'Record voice note'}
              className="w-11 h-11 rounded-full grid place-items-center shrink-0"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {draft.trim() ? <Send className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {/* Emoji Popover */}
            {openMenu === 'emoji' && (
              <div
                className="absolute left-3 bottom-16 grid grid-cols-6 gap-1 p-2 rounded-2xl shadow-2xl z-30 border"
                style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                onClick={(e) => e.stopPropagation()}
              >
                {EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setDraft((d) => d + em)}
                    className="w-9 h-9 text-xl rounded-xl hover:bg-[var(--soft)]"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* Attach Popover */}
            {openMenu === 'attach' && (
              <div
                className="absolute left-12 bottom-16 w-56 rounded-2xl p-1.5 shadow-2xl z-30 border"
                style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button type="button" onClick={() => { imgInputRef.current?.click(); setOpenMenu(null); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  🖼 Photo or video
                </button>
                <button type="button" onClick={() => { docInputRef.current?.click(); setOpenMenu(null); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  📄 Document
                </button>
                <button type="button" onClick={() => { momInputRef.current?.click(); setOpenMenu(null); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  📸 Moment (camera)
                </button>
                <button type="button" onClick={() => { shareLocation(); setOpenMenu(null); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  📍 Location
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPollMode(true);
                    setDraft('Dinner tonight? | Pasta | Sushi');
                    setOpenMenu(null);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  📊 Poll
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewOnce((v) => !v);
                    showToast(!viewOnce ? 'View once is on' : 'View once is off');
                    setOpenMenu(null);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  👁 View once: {viewOnce ? 'on' : 'off'}
                </button>
              </div>
            )}

            {/* Schedule Send Popover */}
            {openMenu === 'schedule' && (
              <div
                className="absolute right-3 bottom-16 w-56 rounded-2xl p-1.5 shadow-2xl z-30 border"
                style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button type="button" onClick={() => handleSend({ sil: true })} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  🔕 Send without sound
                </button>
                <button type="button" onClick={() => handleSend({ at: Date.now() + 60000 })} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  🕒 Schedule · in 1 minute
                </button>
                <button type="button" onClick={() => handleSend({ at: Date.now() + 3600000 })} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]">
                  🕒 Schedule · in 1 hour
                </button>
              </div>
            )}
          </div>
        )}

        {/* Message Context Menu */}
        {contextMsg && (
          <div
            className="fixed w-56 rounded-2xl p-1.5 shadow-2xl z-40 border"
            style={{
              left: Math.min(contextMsg.x, window.innerWidth - 240),
              top: Math.min(contextMsg.y, window.innerHeight - 300),
              background: 'var(--card)',
              borderColor: 'var(--line)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-around pb-1 border-b mb-1" style={{ borderColor: 'var(--line)' }}>
              {QUICK_REACTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    updateChat((prev) => ({
                      ...prev,
                      [curThread]: prev[curThread].map((x) =>
                        x.id === contextMsg.msg.id ? { ...x, rx: x.rx === em ? '' : em } : x
                      ),
                    }));
                    setContextMsg(null);
                  }}
                  className="text-lg p-1 rounded-lg hover:bg-[var(--soft)]"
                >
                  {em}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setReplyingId(contextMsg.msg.id);
                setEditingId(null);
                setContextMsg(null);
              }}
              className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
            >
              ↩ Reply
            </button>
            {contextMsg.msg.w === 'me' && contextMsg.msg.k === 't' && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(contextMsg.msg.id);
                  setReplyingId(null);
                  setDraft(contextMsg.msg.x || '');
                  setContextMsg(null);
                }}
                className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
              >
                ✏ Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                updateChat((prev) => ({
                  ...prev,
                  [curThread]: prev[curThread].map((x) =>
                    x.id === contextMsg.msg.id ? { ...x, pin: !x.pin } : x
                  ),
                }));
                setContextMsg(null);
              }}
              className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
            >
              📌 {contextMsg.msg.pin ? 'Unpin' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={() => {
                updateChat((prev) => ({
                  ...prev,
                  sv: [
                    ...prev.sv,
                    {
                      ...contextMsg.msg,
                      id: `sv_${Date.now().toString(36)}`,
                      w: 'me',
                      s: 3,
                      pin: false,
                      rx: '',
                      ts: Date.now(),
                    },
                  ],
                }));
                showToast('Saved to Saved messages');
                setContextMsg(null);
              }}
              className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
            >
              🔖 Save to Saved messages
            </button>
            {(contextMsg.msg.k === 't' || contextMsg.msg.k === 'img') && !contextMsg.msg.del && (
              <>
                <div className="my-1 border-t" style={{ borderColor: 'var(--line)' }} />
                <button
                  type="button"
                  data-testid="chat-action-save-memory"
                  onClick={() => {
                    const text = (contextMsg.msg.x || '').trim();
                    addMemory({
                      title: text ? text.slice(0, 60) : 'Moment from chat',
                      caption: text || 'Saved directly from Couple Chat.',
                      location: 'Couple Chat',
                      date: toIsoDate(new Date(contextMsg.msg.ts)),
                      author: activePartner,
                      tag: 'Everyday',
                      favorite: true,
                      imageUrl: contextMsg.msg.k === 'img' && contextMsg.msg.u ? contextMsg.msg.u : undefined,
                    });
                    setContextMsg(null);
                  }}
                  className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                >
                  ✨ Save to Memories
                </button>
                {contextMsg.msg.k === 't' && (contextMsg.msg.x || '').trim() && (
                  <>
                    <button
                      type="button"
                      data-testid="chat-action-make-task"
                      onClick={() => {
                        addTask({
                          title: (contextMsg.msg.x || '').trim().slice(0, 90),
                          assignee: 'Both',
                          dueDate: toIsoDate(new Date()),
                          dueTime: 'Today',
                          statusLabel: 'from chat',
                          done: false,
                          category: 'shared',
                          priority: 'medium',
                        });
                        setContextMsg(null);
                      }}
                      className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                    >
                      ✅ Turn into Shared Task
                    </button>
                    <button
                      type="button"
                      data-testid="chat-action-add-calendar"
                      onClick={() => {
                        addEvent({
                          title: (contextMsg.msg.x || '').trim().slice(0, 80),
                          date: toIsoDate(new Date()),
                          time: '7:00 PM',
                          category: 'date',
                          notes: 'Created from Couple Chat',
                          createdBy: activePartner,
                        });
                        setContextMsg(null);
                      }}
                      className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                    >
                      📅 Add to Shared Calendar
                    </button>
                  </>
                )}
              </>
            )}
            {contextMsg.msg.w === 'me' && (
              <button
                type="button"
                onClick={() => {
                  updateChat((prev) => ({
                    ...prev,
                    [curThread]: prev[curThread].map((x) =>
                      x.id === contextMsg.msg.id ? { ...x, del: true, pin: false, rx: '' } : x
                    ),
                  }));
                  setContextMsg(null);
                }}
                className="block w-full text-left px-3 py-1.5 rounded-xl text-sm font-semibold hover:bg-[var(--soft)]"
                style={{ color: 'var(--danger)' }}
              >
                🗑 Delete
              </button>
            )}
          </div>
        )}

        {/* Voice / Video Call Overlay */}
        {callState && (
          <div
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-6"
            style={{ background: 'linear-gradient(160deg, var(--hero), var(--side))' }}
          >
            {callState.video && (
              <video
                ref={callVideoRef}
                playsInline
                muted
                className="absolute right-4 bottom-24 w-32 rounded-2xl bg-black"
              />
            )}
            <div
              className="w-28 h-28 rounded-full grid place-items-center text-4xl font-extrabold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              {partnerInitial}
            </div>
            <h3 className="text-2xl font-extrabold">{partnerLabel}</h3>
            <p className="text-sm tabular-nums" style={{ color: 'var(--mut)' }}>
              {callState.status}
            </p>
            <div className="flex gap-4 mt-4">
              <button
                type="button"
                onClick={() => {
                  callStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = callState.muted));
                  setCallState((c) => (c ? { ...c, muted: !c.muted } : null));
                }}
                className={`w-14 h-14 rounded-full grid place-items-center text-xl ${callState.muted ? 'opacity-45' : ''}`}
                style={{ background: 'var(--card)' }}
                aria-label="Toggle mute"
              >
                🎙
              </button>
              <button
                type="button"
                onClick={() => {
                  callStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = callState.camOff));
                  setCallState((c) => (c ? { ...c, camOff: !c.camOff } : null));
                }}
                className={`w-14 h-14 rounded-full grid place-items-center text-xl ${callState.camOff ? 'opacity-45' : ''}`}
                style={{ background: 'var(--card)' }}
                aria-label="Toggle camera"
              >
                📷
              </button>
              <button
                type="button"
                onClick={endCall}
                className="w-14 h-14 rounded-full grid place-items-center bg-red-600 text-white font-bold"
                aria-label="End call"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lightbox for Chat Media */}
      {lightboxMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 grid place-items-center p-4"
          onClick={() => {
            if (lightboxMsg.once) {
              updateChat((prev) => ({
                ...prev,
                [curThread]: prev[curThread].map((x) =>
                  x.id === lightboxMsg.id ? { ...x, seen: true, u: '' } : x
                ),
              }));
            }
            setLightboxMsg(null);
          }}
        >
          {lightboxMsg.k === 'img' ? (
            <img src={lightboxMsg.u} alt="" className="max-w-[92vw] max-h-[88vh] rounded-2xl" />
          ) : (
            <video src={lightboxMsg.u} controls autoPlay className="max-w-[92vw] max-h-[88vh] rounded-2xl" />
          )}
        </div>
      )}

      {/* Hidden File Pickers */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          Array.from(e.target.files || []).forEach((f) => {
            addMessage({
              w: 'me',
              k: f.type.startsWith('video') ? 'vid' : 'img',
              u: URL.createObjectURL(f),
              once: viewOnce,
            });
          });
          e.target.value = '';
        }}
      />
      <input
        ref={docInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          Array.from(e.target.files || []).forEach((f) => {
            addMessage({ w: 'me', k: 'doc', nm: f.name, sz: f.size, u: URL.createObjectURL(f) });
          });
          e.target.value = '';
        }}
      />
      <input
        ref={momInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            addMessage({ w: 'me', k: 'img', mom: true, u: URL.createObjectURL(f), q: replyingId || undefined }, 'us');
            setReplyingId(null);
            bumpMomentStreak();
          }
          e.target.value = '';
        }}
      />
    </section>
  );
}
