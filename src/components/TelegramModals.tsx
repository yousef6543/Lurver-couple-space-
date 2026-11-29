import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckSquare,
  Compass,
  Forward,
  MapPin,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatTelegramChecklistText,
  type TelegramChatInfo,
  type TelegramDialogSummary,
} from '../utils/telegramLogic';
import { TelegramAvatar } from './TelegramAvatar';

export function PollCreatorModal({
  onClose,
  onSubmit,
  busy,
}: {
  onClose: () => void;
  onSubmit: (payload: {
    question: string;
    options: string[];
    anonymous: boolean;
    multipleChoice: boolean;
    quiz: boolean;
    correctIndex: number | null;
  }) => Promise<void>;
  busy: boolean;
}) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [anonymous, setAnonymous] = useState(true);
  const [multipleChoice, setMultipleChoice] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ) {
      setError('Enter a poll question.');
      return;
    }
    if (cleanOpts.length < 2) {
      setError('Add at least two poll options.');
      return;
    }
    setError(null);
    await onSubmit({
      question: cleanQ,
      options: cleanOpts,
      anonymous,
      multipleChoice: quiz ? false : multipleChoice,
      quiz,
      correctIndex: quiz ? Math.min(correctIndex, cleanOpts.length - 1) : null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="surface-card w-full max-w-md p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-label="Create Telegram Poll"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">New Poll</h3>
          <button type="button" onClick={onClose} aria-label="Close poll dialog" className="p-1.5 rounded-full hover:bg-[var(--soft)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--mut)' }}>
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question…"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Answer Options
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                {quiz && (
                  <input
                    type="radio"
                    name="quiz-correct"
                    checked={correctIndex === idx}
                    onChange={() => setCorrectIndex(idx)}
                    title="Mark as correct answer"
                  />
                )}
                <input
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 px-3 py-2 rounded-xl text-sm border outline-none"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove option"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#229ED9] pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add an Option</span>
              </button>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--line)' }}>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Anonymous Voting</span>
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Multiple Answers</span>
              <input
                type="checkbox"
                checked={multipleChoice}
                disabled={quiz}
                onChange={(e) => setMultipleChoice(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Quiz Mode</span>
              <input
                type="checkbox"
                checked={quiz}
                onChange={(e) => {
                  setQuiz(e.target.checked);
                  if (e.target.checked) setMultipleChoice(false);
                }}
              />
            </label>
          </div>

          {error && <p className="text-xs font-semibold text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] disabled:opacity-60"
          >
            {busy ? 'Creating Poll…' : 'Send Poll'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ChecklistCreatorModal({
  onClose,
  onSubmit,
  busy,
}: {
  onClose: () => void;
  onSubmit: (formattedText: string) => Promise<void>;
  busy: boolean;
}) {
  const [title, setTitle] = useState('');
  const [tasks, setTasks] = useState(['', '']);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = formatTelegramChecklistText(title, tasks);
    if (!formatted) {
      setError('Add a title and at least one task.');
      return;
    }
    setError(null);
    await onSubmit(formatted);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="surface-card w-full max-w-md p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-label="New Telegram Checklist"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[#229ED9]" />
            <span>New Checklist</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close checklist dialog" className="p-1.5 rounded-full hover:bg-[var(--soft)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Checklist Title"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold border outline-none"
            style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <div className="space-y-2">
            {tasks.map((task, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={task}
                  onChange={(e) => setTasks((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                  placeholder={`Task ${idx + 1}`}
                  className="flex-1 px-3 py-2 rounded-xl text-sm border outline-none"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                {tasks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove task"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {tasks.length < 30 && (
              <button
                type="button"
                onClick={() => setTasks((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#229ED9]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add a Task</span>
              </button>
            )}
          </div>
          {error && <p className="text-xs font-semibold text-rose-500">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] disabled:opacity-60"
          >
            {busy ? 'Sending…' : 'Send Checklist'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function LocationShareModal({
  onClose,
  onSubmit,
  busy,
}: {
  onClose: () => void;
  onSubmit: (lat: number, lng: number) => Promise<void>;
  busy: boolean;
}) {
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setError('Could not access GPS location. Enter coordinates manually below.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || nLat < -90 || nLat > 90 || !Number.isFinite(nLng) || nLng < -180 || nLng > 180) {
      setError('Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    setError(null);
    await onSubmit(nLat, nLng);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="surface-card w-full max-w-sm p-5 space-y-4"
        role="dialog"
        aria-label="Share Telegram Location"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#229ED9]" />
            <span>Share Location</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close location dialog" className="p-1.5 rounded-full hover:bg-[var(--soft)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleDetectGps}
          disabled={locating}
          className="w-full py-2.5 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-2 hover:bg-[var(--soft)]"
          style={{ borderColor: 'var(--line)' }}
        >
          <Compass className="w-4 h-4 text-[#229ED9]" />
          <span>{locating ? 'Detecting GPS coordinates…' : 'Use My Current Location'}</span>
        </button>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--mut)' }}>
                Latitude
              </label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="30.0444"
                className="w-full px-3 py-2 rounded-xl text-xs border outline-none tabular-nums"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--mut)' }}>
                Longitude
              </label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="31.2357"
                className="w-full px-3 py-2 rounded-xl text-xs border outline-none tabular-nums"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
            </div>
          </div>

          {error && <p className="text-xs font-semibold text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] disabled:opacity-60"
          >
            {busy ? 'Sharing…' : 'Send Location'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ForwardMessageModal({
  accountUid,
  dialogs,
  getToken,
  onSelectTarget,
  onClose,
}: {
  accountUid: string;
  dialogs: TelegramDialogSummary[];
  getToken: () => Promise<string | null>;
  onSelectTarget: (targetPeerId: string, title: string) => Promise<void>;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const matching = dialogs.filter((d) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return d.title.toLowerCase().includes(q) || (d.username || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="surface-card w-full max-w-md p-4 space-y-3 max-h-[80vh] flex flex-col"
        role="dialog"
        aria-label="Forward Telegram Message"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Forward className="w-4 h-4 text-[#229ED9]" />
            <span>Forward to…</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close forward dialog" className="p-1.5 rounded-full hover:bg-[var(--soft)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--mut)' }} />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search chat to forward to…"
            className="w-full ps-8 pe-3 py-2 rounded-xl text-xs border outline-none"
            style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--line)' }}>
          {matching.map((d) => (
            <button
              key={d.peerId}
              type="button"
              disabled={busyId !== null}
              onClick={async () => {
                setBusyId(d.peerId);
                await onSelectTarget(d.peerId, d.title);
                setBusyId(null);
              }}
              className="w-full flex items-center gap-3 px-2.5 py-2.5 text-start hover:bg-[var(--soft)] rounded-xl"
            >
              <TelegramAvatar
                accountUid={accountUid}
                peerId={d.peerId}
                title={d.title}
                type={d.type}
                isSavedMessages={d.isSavedMessages}
                size="sm"
                getToken={getToken}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold truncate">{d.title}</p>
                <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                  {d.username ? `@${d.username}` : d.type}
                </p>
              </div>
              {busyId === d.peerId && <span className="text-[11px] font-bold text-[#229ED9]">Sending…</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChatInfoDrawer({
  accountUid,
  chatInfo,
  activePeer,
  loading,
  activeTopicId,
  mediaFilter,
  onChangeMediaFilter,
  onSelectTopic,
  onToggleMute,
  onJumpToMessage,
  onClose,
  getToken,
}: {
  accountUid: string;
  chatInfo: TelegramChatInfo | null;
  activePeer: TelegramDialogSummary;
  loading: boolean;
  activeTopicId: number | null;
  mediaFilter: 'all' | 'media' | 'files' | 'links';
  onChangeMediaFilter: (f: 'all' | 'media' | 'files' | 'links') => void;
  onSelectTopic: (topicId: number | null) => void;
  onToggleMute: () => void;
  onJumpToMessage: (msgId: number) => void;
  onClose: () => void;
  getToken: () => Promise<string | null>;
}) {
  const muted = chatInfo?.muted ?? activePeer.muted;
  const about = chatInfo?.about;
  const members = chatInfo?.membersCount ?? activePeer.membersCount;

  return (
    <aside
      className="w-full sm:w-[300px] border-s flex flex-col min-h-0 shrink-0 overflow-y-auto"
      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
    >
      <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--line)' }}>
        <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
          Chat Info
        </span>
        <button type="button" onClick={onClose} aria-label="Close chat info" className="p-1 rounded-full hover:bg-[var(--soft)]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        <div className="flex flex-col items-center text-center gap-2">
          <TelegramAvatar
            accountUid={accountUid}
            peerId={activePeer.peerId}
            title={activePeer.title}
            type={activePeer.type}
            isSavedMessages={activePeer.isSavedMessages}
            size="lg"
            getToken={getToken}
          />
          <div>
            <p className="text-sm font-extrabold">{activePeer.title}</p>
            <p className="text-xs" style={{ color: 'var(--mut)' }}>
              {activePeer.username ? `@${activePeer.username}` : activePeer.type}
              {members ? ` · ${members.toLocaleString()} members` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border"
            style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
          >
            {muted ? <BellOff className="w-3.5 h-3.5 text-amber-500" /> : <Bell className="w-3.5 h-3.5 text-[#229ED9]" />}
            <span>{muted ? 'Unmute Notifications' : 'Mute Notifications'}</span>
          </button>
        </div>

        {loading && (
          <p className="text-xs text-center" style={{ color: 'var(--mut)' }}>
            Loading Telegram details…
          </p>
        )}

        {about && (
          <div className="p-3 rounded-2xl border space-y-1" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
            <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Bio / About
            </p>
            <p className="text-xs whitespace-pre-wrap leading-relaxed">{about}</p>
          </div>
        )}

        {chatInfo?.pinnedMessage && (
          <button
            type="button"
            onClick={() => onJumpToMessage(chatInfo.pinnedMessage!.id)}
            className="w-full text-start p-3 rounded-2xl border space-y-1 hover:bg-[var(--soft)]"
            style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
          >
            <p className="text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 text-[#229ED9]">
              <Pin className="w-3 h-3" />
              <span>Pinned Message</span>
            </p>
            <p className="text-xs line-clamp-2">{chatInfo.pinnedMessage.text}</p>
          </button>
        )}

        {chatInfo?.isForum && chatInfo.topics.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Forum Topics ({chatInfo.topics.length})
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => onSelectTopic(null)}
                className="w-full text-start px-3 py-1.5 rounded-xl text-xs font-bold"
                style={{
                  background: activeTopicId === null ? '#229ED9' : 'var(--wall)',
                  color: activeTopicId === null ? '#fff' : 'var(--ink)',
                }}
              >
                # All Messages
              </button>
              {chatInfo.topics.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTopic(t.id)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs font-bold"
                  style={{
                    background: activeTopicId === t.id ? '#229ED9' : 'var(--wall)',
                    color: activeTopicId === t.id ? '#fff' : 'var(--ink)',
                  }}
                >
                  <span className="truncate">{t.title}</span>
                  {t.unreadCount > 0 && (
                    <span className="text-[10px] px-1.5 rounded-full bg-black/20 tabular-nums">{t.unreadCount}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
            Shared Filter
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['all', 'All'],
                ['media', 'Photos / Video'],
                ['files', 'Files / Voice'],
                ['links', 'Links'],
              ] as Array<['all' | 'media' | 'files' | 'links', string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeMediaFilter(id)}
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold border"
                style={{
                  background: mediaFilter === id ? '#229ED9' : 'var(--wall)',
                  borderColor: mediaFilter === id ? '#229ED9' : 'var(--line)',
                  color: mediaFilter === id ? '#fff' : 'var(--ink)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
