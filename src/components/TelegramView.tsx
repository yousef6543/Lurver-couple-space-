import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCheck,
  Download,
  Edit3,
  FileText,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Paperclip,
  Phone,
  Pin,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import {
  cancelTelegramAuth,
  deleteTelegramMessage,
  editTelegramMessage,
  fetchTelegramDialogs,
  fetchTelegramMediaBlobUrl,
  fetchTelegramMessages,
  fetchTelegramStatus,
  logoutTelegramAccount,
  markTelegramRead,
  reactTelegramMessage,
  searchTelegramGlobal,
  sendTelegramCode,
  sendTelegramMedia,
  sendTelegramMessage,
  verifyTelegramCode,
  verifyTelegramPassword,
} from '../services/telegramClient';
import {
  TELEGRAM_MAX_UPLOAD_BYTES,
  filterTelegramDialogs,
  normalizeTelegramCode,
  normalizeTelegramPhone,
  tokenizeTelegramText,
  type TelegramDialogSummary,
  type TelegramFolderFilter,
  type TelegramMessageItem,
  type TelegramStatusPayload,
} from '../utils/telegramLogic';

const TG_QUICK_REACTIONS = ['❤️', '👍', '🔥', '😂', '😮', '🙏'];

function formatTelegramTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

function SafeTelegramText({ text }: { text: string }) {
  const tokens = useMemo(() => tokenizeTelegramText(text), [text]);
  return (
    <span className="whitespace-pre-wrap break-words">
      {tokens.map((tok, i) =>
        tok.type === 'link' ? (
          <a
            key={i}
            href={tok.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/60 hover:opacity-80 break-all"
          >
            {tok.value}
          </a>
        ) : (
          <React.Fragment key={i}>{tok.value}</React.Fragment>
        )
      )}
    </span>
  );
}

function TelegramMediaAttachment({
  peerId,
  message,
  getToken,
}: {
  peerId: string;
  message: TelegramMessageItem;
  getToken: () => Promise<string | null>;
}) {
  const [blobInfo, setBlobInfo] = useState<{ url: string; mimeType: string; fileName: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (message.mediaKind === 'photo' || message.mediaKind === 'sticker') {
      setLoading(true);
      void fetchTelegramMediaBlobUrl(getToken, peerId, message.id)
        .then((res) => {
          if (!active) {
            if (res?.url) URL.revokeObjectURL(res.url);
            return;
          }
          if (res) {
            createdUrl = res.url;
            setBlobInfo(res);
          } else {
            setFailed(true);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [getToken, peerId, message.id, message.mediaKind]);

  const handleLoadOrDownload = async () => {
    if (blobInfo) {
      const a = document.createElement('a');
      a.href = blobInfo.url;
      a.download = blobInfo.fileName || message.mediaFileName || `telegram_${message.id}`;
      a.click();
      return;
    }
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetchTelegramMediaBlobUrl(getToken, peerId, message.id);
      if (res) {
        setBlobInfo(res);
        if (message.mediaKind === 'document') {
          const a = document.createElement('a');
          a.href = res.url;
          a.download = res.fileName;
          a.click();
        }
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (!message.mediaKind) return null;

  if ((message.mediaKind === 'photo' || message.mediaKind === 'sticker') && blobInfo) {
    return (
      <div className="mb-1.5">
        <img
          src={blobInfo.url}
          alt={message.mediaFileName || 'Telegram media'}
          className={
            message.mediaKind === 'sticker'
              ? 'max-w-[180px] max-h-[180px] rounded-xl object-contain'
              : 'max-w-full max-h-[300px] rounded-2xl object-cover border border-black/10'
          }
        />
      </div>
    );
  }

  if ((message.mediaKind === 'video' || message.mediaKind === 'gif') && blobInfo) {
    return (
      <div className="mb-1.5">
        <video
          src={blobInfo.url}
          controls
          playsInline
          loop={message.mediaKind === 'gif'}
          className="max-w-full max-h-[280px] rounded-2xl bg-black"
        />
      </div>
    );
  }

  if ((message.mediaKind === 'voice' || message.mediaKind === 'audio') && blobInfo) {
    return (
      <div className="mb-1.5">
        <audio src={blobInfo.url} controls className="max-w-full h-9" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleLoadOrDownload()}
      disabled={loading}
      className="mb-1.5 flex items-center gap-2.5 px-3 py-2 rounded-2xl border text-start w-full max-w-[280px] transition-opacity hover:opacity-90 disabled:opacity-60"
      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: 'rgba(14, 165, 233, 0.16)', color: '#0284c7' }}
      >
        {message.mediaKind === 'document' ? <FileText className="w-4 h-4" /> : <Download className="w-4 h-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold truncate">
          {loading
            ? 'Loading from Telegram…'
            : failed
              ? 'Could not load media (tap to retry)'
              : message.mediaFileName || `Load ${message.mediaKind}`}
        </p>
        <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
          {message.mediaKind.toUpperCase()}
          {message.mediaSize ? ` · ${formatFileSize(message.mediaSize)}` : ''}
        </p>
      </div>
    </button>
  );
}

export function TelegramView() {
  const { getIdToken } = useAuth();
  const { showToast } = useSpace();

  const [status, setStatus] = useState<TelegramStatusPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Login form inputs
  const [phoneInput, setPhoneInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // Connected Telegram Client State
  const [dialogs, setDialogs] = useState<TelegramDialogSummary[]>([]);
  const [dialogsLoading, setDialogsLoading] = useState(false);
  const [folder, setFolder] = useState<TelegramFolderFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [globalResults, setGlobalResults] = useState<TelegramDialogSummary[]>([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);

  const [activePeer, setActivePeer] = useState<TelegramDialogSummary | null>(null);
  const [messages, setMessages] = useState<TelegramMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<TelegramMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<TelegramMessageItem | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activePeerRef = useRef<TelegramDialogSummary | null>(null);
  activePeerRef.current = activePeer;

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const next = await fetchTelegramStatus(getIdToken);
      setStatus(next);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not check Telegram status.');
    } finally {
      setStatusLoading(false);
    }
  }, [getIdToken]);

  const loadDialogs = useCallback(
    async (silent = false) => {
      if (!silent) setDialogsLoading(true);
      try {
        const list = await fetchTelegramDialogs(getIdToken, 60);
        setDialogs(list);
        if (!activePeerRef.current && list.length > 0) {
          setActivePeer(list[0]);
        }
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Failed to load Telegram chats');
        }
      } finally {
        if (!silent) setDialogsLoading(false);
      }
    },
    [getIdToken, showToast]
  );

  const loadMessages = useCallback(
    async (peer: TelegramDialogSummary, opts?: { silent?: boolean; offsetId?: number }) => {
      if (!opts?.silent && !opts?.offsetId) setMessagesLoading(true);
      if (opts?.offsetId) setLoadingOlder(true);
      try {
        const fetched = await fetchTelegramMessages(getIdToken, peer.peerId, 40, opts?.offsetId);
        if (opts?.offsetId) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const uniqueOlder = fetched.filter((m) => !existingIds.has(m.id));
            return [...uniqueOlder, ...prev];
          });
        } else {
          setMessages(fetched);
          if (!opts?.silent) {
            window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
          }
        }
        if (!opts?.offsetId && peer.unreadCount > 0) {
          void markTelegramRead(getIdToken, peer.peerId).catch(() => {});
          setDialogs((prev) =>
            prev.map((d) => (d.peerId === peer.peerId ? { ...d, unreadCount: 0 } : d))
          );
        }
      } catch (err) {
        if (!opts?.silent) {
          showToast(err instanceof Error ? err.message : 'Failed to load messages');
        }
      } finally {
        setMessagesLoading(false);
        setLoadingOlder(false);
      }
    },
    [getIdToken, showToast]
  );

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (status?.connected) {
      void loadDialogs();
    }
  }, [status?.connected, loadDialogs]);

  useEffect(() => {
    if (status?.connected && activePeer) {
      setReplyTo(null);
      setEditingMsg(null);
      setReactionTargetId(null);
      void loadMessages(activePeer);
    }
  }, [status?.connected, activePeer?.peerId, loadMessages]);

  // Lightweight live sync polling while Telegram view is open & connected
  useEffect(() => {
    if (!status?.connected) return;
    const interval = window.setInterval(() => {
      void loadDialogs(true);
      if (activePeerRef.current) {
        void loadMessages(activePeerRef.current, { silent: true });
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [status?.connected, loadDialogs, loadMessages]);

  // Auth Handlers
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const normalized = normalizeTelegramPhone(phoneInput);
    if (!normalized) {
      setAuthError('Enter your phone number with country code, for example +201001234567.');
      return;
    }
    setAuthBusy(true);
    try {
      const next = await sendTelegramCode(getIdToken, normalized);
      setStatus(next);
      setCodeInput('');
      showToast('Verification code sent to your Telegram');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send Telegram code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleaned = normalizeTelegramCode(codeInput);
    if (!cleaned) {
      setAuthError('Enter the 5-digit verification code from Telegram.');
      return;
    }
    setAuthBusy(true);
    try {
      const next = await verifyTelegramCode(getIdToken, cleaned);
      setStatus(next);
      setCodeInput('');
      if (next.connected) {
        showToast('Telegram account connected!');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError('Please enter your Telegram Two-Step Verification password.');
      return;
    }
    setAuthBusy(true);
    try {
      const next = await verifyTelegramPassword(getIdToken, passwordInput);
      setStatus(next);
      setPasswordInput('');
      if (next.connected) {
        showToast('Telegram account connected!');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Incorrect Telegram 2FA password.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCancelAuth = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const next = await cancelTelegramAuth(getIdToken);
      setStatus(next);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      const next = await logoutTelegramAccount(getIdToken);
      setStatus(next);
      setDialogs([]);
      setMessages([]);
      setActivePeer(null);
      showToast('Disconnected from Telegram');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not disconnect Telegram');
    } finally {
      setAuthBusy(false);
    }
  };

  // Global search handler
  const handleGlobalSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      return;
    }
    setSearchingGlobal(true);
    try {
      const res = await searchTelegramGlobal(getIdToken, q);
      setGlobalResults(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Telegram search failed');
    } finally {
      setSearchingGlobal(false);
    }
  };

  // Messaging handlers
  const handleSendOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    try {
      if (editingMsg) {
        const updated = await editTelegramMessage(getIdToken, activePeer.peerId, editingMsg.id, text);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setEditingMsg(null);
        setDraft('');
      } else {
        const sent = await sendTelegramMessage(getIdToken, activePeer.peerId, text, replyTo?.id);
        setMessages((prev) => [...prev, sent]);
        setReplyTo(null);
        setDraft('');
        window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        void loadDialogs(true);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePeer) return;
    if (file.size > TELEGRAM_MAX_UPLOAD_BYTES) {
      showToast('File must be 10 MB or smaller.');
      return;
    }
    setSending(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const sent = await sendTelegramMedia(getIdToken, activePeer.peerId, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        caption: draft.trim(),
        replyToMsgId: replyTo?.id,
      });
      setMessages((prev) => [...prev, sent]);
      setDraft('');
      setReplyTo(null);
      window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      showToast('Media sent on Telegram');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg: TelegramMessageItem) => {
    if (!activePeer) return;
    try {
      await deleteTelegramMessage(getIdToken, activePeer.peerId, msg.id, true);
      setMessages((prev) => prev.filter((m) => m.id !== msg.id));
      showToast('Message deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete message');
    }
  };

  const handleReact = async (msg: TelegramMessageItem, emoji: string) => {
    if (!activePeer) return;
    setReactionTargetId(null);
    try {
      await reactTelegramMessage(getIdToken, activePeer.peerId, msg.id, emoji);
      void loadMessages(activePeer, { silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not react to message');
    }
  };

  const filteredDialogs = useMemo(
    () => filterTelegramDialogs(dialogs, folder, searchQuery),
    [dialogs, folder, searchQuery]
  );

  // Loading state
  if (statusLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6" data-testid="telegram-view">
        <div className="surface-card px-6 py-5 text-center space-y-2">
          <RefreshCw className="w-6 h-6 mx-auto animate-spin text-[#0ea5e9]" />
          <p className="text-sm font-bold">Connecting to Telegram service…</p>
        </div>
      </div>
    );
  }

  // Disconnected / Authentication Flow
  if (!status?.connected) {
    const step = status?.step || 'disconnected';
    const configured = Boolean(status?.configured);

    return (
      <div
        data-testid="telegram-view"
        className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-3 sm:p-6"
      >
        <div className="surface-card w-full max-w-[520px] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2AABEE] to-[#229ED9] text-white flex items-center justify-center shrink-0 shadow-lg">
              <Send className="w-7 h-7 -rotate-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">Telegram Account</h1>
              <p className="text-sm mt-1" style={{ color: 'var(--mut)' }}>
                Sign in with your own Telegram phone number to read chats, send messages, share media, and react directly inside this website.
              </p>
            </div>
          </div>

          {!configured && (
            <div
              data-testid="telegram-config-notice"
              className="p-4 rounded-2xl border space-y-2 text-xs sm:text-sm"
              style={{
                background: 'rgba(14, 165, 233, 0.10)',
                borderColor: 'rgba(14, 165, 233, 0.35)',
                color: 'var(--ink)',
              }}
            >
              <p className="font-extrabold flex items-center gap-2 text-[#0284c7] dark:text-[#38bdf8]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Server Telegram API Secrets Needed</span>
              </p>
              <p className="leading-relaxed" style={{ color: 'var(--mut)' }}>
                To keep your API credentials protected on the server, add{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/10 font-mono text-xs">TELEGRAM_API_ID</code> and{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/10 font-mono text-xs">TELEGRAM_API_HASH</code> in{' '}
                <strong style={{ color: 'var(--ink)' }}>Settings → Secrets</strong> (or Cloud Run environment variables), then refresh this page.
              </p>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              data-testid="telegram-auth-error"
              className="px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border"
              style={{
                background: 'rgba(225, 29, 72, 0.14)',
                borderColor: 'rgba(225, 29, 72, 0.38)',
                color: 'var(--ink)',
              }}
            >
              {authError}
            </div>
          )}

          {step === 'disconnected' && (
            <form onSubmit={handleSendCode} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="tg-phone-input"
                  className="block text-xs font-extrabold uppercase tracking-wider mb-1.5"
                  style={{ color: 'var(--mut)' }}
                >
                  Telegram Phone Number
                </label>
                <div className="relative">
                  <Phone
                    className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--mut)' }}
                  />
                  <input
                    id="tg-phone-input"
                    data-testid="telegram-phone-input"
                    type="tel"
                    placeholder="+20 100 123 4567"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    disabled={authBusy}
                    className="w-full ps-10 pe-4 py-3 rounded-2xl text-sm font-semibold border outline-none"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
                <p className="text-xs mt-1.5" style={{ color: 'var(--mut)' }}>
                  Include your country code. Telegram will send a login code to your official Telegram app or SMS.
                </p>
              </div>

              <button
                type="submit"
                data-testid="telegram-send-code-btn"
                disabled={authBusy}
                className="w-full py-3 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] hover:opacity-95 transition-opacity disabled:opacity-60"
              >
                {authBusy ? 'Sending verification code…' : 'Send Telegram Login Code'}
              </button>
            </form>
          )}

          {step === 'awaiting_code' && (
            <form onSubmit={handleVerifyCode} className="space-y-4" noValidate>
              <div
                className="p-3.5 rounded-2xl border text-xs space-y-1"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <p className="font-bold">
                  Code sent to <span className="tabular-nums">{status?.pendingPhone}</span>
                </p>
                {status?.codeTypeLabel && (
                  <p style={{ color: 'var(--mut)' }}>Delivery method: {status.codeTypeLabel}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tg-code-input"
                  className="block text-xs font-extrabold uppercase tracking-wider mb-1.5"
                  style={{ color: 'var(--mut)' }}
                >
                  Verification Code
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--mut)' }}
                  />
                  <input
                    id="tg-code-input"
                    data-testid="telegram-code-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="12345"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    disabled={authBusy}
                    className="w-full ps-10 pe-4 py-3 rounded-2xl text-base font-extrabold tracking-[0.2em] border outline-none tabular-nums"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  data-testid="telegram-verify-code-btn"
                  disabled={authBusy}
                  className="flex-1 py-3 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] disabled:opacity-60"
                >
                  {authBusy ? 'Verifying…' : 'Verify & Connect'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCancelAuth()}
                  disabled={authBusy}
                  className="px-4 py-3 rounded-full text-xs font-bold border"
                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                >
                  Change number
                </button>
              </div>
            </form>
          )}

          {step === 'awaiting_password' && (
            <form onSubmit={handleVerifyPassword} className="space-y-4" noValidate>
              <div
                className="p-3.5 rounded-2xl border text-xs space-y-1"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <p className="font-bold">Two-Step Verification Required</p>
                {status?.passwordHint && (
                  <p style={{ color: 'var(--mut)' }}>Password hint: {status.passwordHint}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tg-password-input"
                  className="block text-xs font-extrabold uppercase tracking-wider mb-1.5"
                  style={{ color: 'var(--mut)' }}
                >
                  Telegram Cloud Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--mut)' }}
                  />
                  <input
                    id="tg-password-input"
                    data-testid="telegram-password-input"
                    type="password"
                    placeholder="Enter your 2FA password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    disabled={authBusy}
                    className="w-full ps-10 pe-4 py-3 rounded-2xl text-sm font-semibold border outline-none"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  data-testid="telegram-verify-password-btn"
                  disabled={authBusy}
                  className="flex-1 py-3 rounded-full text-sm font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] disabled:opacity-60"
                >
                  {authBusy ? 'Signing in…' : 'Unlock Telegram'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCancelAuth()}
                  disabled={authBusy}
                  className="px-4 py-3 rounded-full text-xs font-bold border"
                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div
            className="flex items-start gap-2.5 p-3.5 rounded-2xl border text-xs leading-relaxed"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#229ED9]" />
            <span>
              Your Telegram session is encrypted on the server and strictly private to your signed-in account. Neither your partner nor any other user can see your Telegram messages.
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Connected Full Telegram Client Workspace
  const account = status.account;

  return (
    <div
      data-testid="telegram-view"
      className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[330px_1fr] gap-3 overflow-hidden"
    >
      {/* Left Column: Account Bar + Folders + Dialogs */}
      <aside
        className={`surface-card flex flex-col min-h-0 overflow-hidden ${
          mobileShowThread ? 'hidden lg:flex' : 'flex flex-1 lg:flex-none'
        }`}
      >
        {/* Connected Telegram Profile Header */}
        <div
          className="p-3.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2AABEE] to-[#229ED9] text-white font-extrabold flex items-center justify-center shrink-0">
              {(account?.fullName || 'T').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">{account?.fullName || 'Telegram'}</p>
              <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                {account?.username ? `@${account.username}` : account?.phone || 'Connected'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void loadDialogs()}
              aria-label="Refresh Telegram chats"
              title="Refresh chats"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${dialogsLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              data-testid="telegram-logout-btn"
              onClick={() => void handleLogout()}
              disabled={authBusy}
              aria-label="Log out of Telegram"
              title="Log out of Telegram"
              className="w-8 h-8 rounded-full grid place-items-center hover:bg-rose-500/15 text-rose-500 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input + Global Search Trigger */}
        <div className="p-3 space-y-2 border-b" style={{ borderColor: 'var(--line)' }}>
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--mut)' }}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) setGlobalResults([]);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleGlobalSearch();
                }}
                placeholder="Search chats or @username…"
                aria-label="Search Telegram chats"
                className="w-full ps-8 pe-3 py-2 rounded-full text-xs font-semibold border outline-none"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
            </div>
            {searchQuery.trim().length >= 2 && (
              <button
                type="button"
                onClick={() => void handleGlobalSearch()}
                disabled={searchingGlobal}
                title="Search all of Telegram"
                className="px-2.5 py-2 rounded-full text-[11px] font-extrabold text-white bg-[#229ED9] shrink-0"
              >
                <Globe className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Folder Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                ['all', 'All'],
                ['user', 'Personal'],
                ['group', 'Groups'],
                ['channel', 'Channels'],
                ['unread', 'Unread'],
              ] as Array<[TelegramFolderFilter, string]>
            ).map(([id, label]) => {
              const active = folder === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFolder(id)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors"
                  style={{
                    background: active ? '#229ED9' : 'var(--hero)',
                    color: active ? '#ffffff' : 'var(--mut)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dialog List */}
        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--line)' }}>
          {globalResults.length > 0 && (
            <div className="p-2" style={{ background: 'var(--hero)' }}>
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                  Global Telegram Search
                </span>
                <button
                  type="button"
                  onClick={() => setGlobalResults([])}
                  className="text-[10px] font-bold text-[#229ED9]"
                >
                  Clear
                </button>
              </div>
              {globalResults.map((res) => (
                <button
                  key={`global-${res.peerId}`}
                  type="button"
                  onClick={() => {
                    setActivePeer(res);
                    setMobileShowThread(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-start hover:bg-[var(--soft)]"
                >
                  <div className="w-9 h-9 rounded-full bg-[#229ED9]/20 text-[#229ED9] font-extrabold text-xs grid place-items-center shrink-0">
                    {res.title.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold truncate">{res.title}</p>
                    <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                      {res.username ? `@${res.username}` : res.type}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {filteredDialogs.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--mut)' }}>
              {dialogsLoading ? 'Loading your Telegram chats…' : 'No matching chats found.'}
            </div>
          ) : (
            filteredDialogs.map((d) => {
              const selected = activePeer?.peerId === d.peerId;
              return (
                <button
                  key={d.peerId}
                  type="button"
                  onClick={() => {
                    setActivePeer(d);
                    setMobileShowThread(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 text-start transition-colors"
                  style={{
                    background: selected ? 'var(--soft)' : 'transparent',
                  }}
                >
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center font-extrabold text-sm shrink-0 text-white"
                    style={{
                      background: d.isSavedMessages
                        ? 'linear-gradient(135deg, #2AABEE, #229ED9)'
                        : d.type === 'channel'
                          ? 'linear-gradient(135deg, #6366f1, #4f46e5)'
                          : d.type === 'group'
                            ? 'linear-gradient(135deg, #10b981, #059669)'
                            : 'linear-gradient(135deg, #0ea5e9, #0284c7)',
                    }}
                  >
                    {d.isSavedMessages ? (
                      <Bookmark className="w-5 h-5" />
                    ) : d.type === 'group' ? (
                      <Users className="w-5 h-5" />
                    ) : (
                      d.title.slice(0, 1).toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold truncate flex items-center gap-1">
                        {d.title}
                        {d.muted && <VolumeX className="w-3 h-3 opacity-60 shrink-0" />}
                      </span>
                      <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--mut)' }}>
                        {formatTelegramTime(d.lastMessageDate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                        {d.lastMessageOut && <span className="font-bold">You: </span>}
                        {d.lastMessageText || 'No messages yet'}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        {d.pinned && <Pin className="w-3 h-3 opacity-60" />}
                        {d.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#229ED9] text-white text-[10px] font-extrabold grid place-items-center tabular-nums">
                            {d.unreadCount > 99 ? '99+' : d.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Column: Active Telegram Thread */}
      <section
        className={`surface-card flex flex-col min-h-0 overflow-hidden ${
          mobileShowThread ? 'flex flex-1' : 'hidden lg:flex'
        }`}
      >
        {!activePeer ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <MessageCircle className="w-12 h-12 text-[#229ED9] opacity-80" />
            <p className="text-base font-extrabold">Select a Telegram chat</p>
            <p className="text-xs max-w-xs" style={{ color: 'var(--mut)' }}>
              Pick any conversation, group, channel, or Saved Messages on the left to start chatting.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header
              className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ borderColor: 'var(--line)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to chats"
                  className="lg:hidden w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2AABEE] to-[#229ED9] text-white font-extrabold text-sm grid place-items-center shrink-0">
                  {activePeer.isSavedMessages ? <Bookmark className="w-4 h-4" /> : activePeer.title.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold truncate">{activePeer.title}</h2>
                  <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                    {activePeer.username ? `@${activePeer.username}` : activePeer.type}
                    {activePeer.membersCount ? ` · ${activePeer.membersCount.toLocaleString()} members` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void loadMessages(activePeer)}
                aria-label="Reload messages"
                className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
              >
                <RefreshCw className={`w-4 h-4 ${messagesLoading ? 'animate-spin' : ''}`} />
              </button>
            </header>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5">
              {messages.length >= 20 && (
                <div className="text-center pb-2">
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={() => {
                      const oldest = messages[0];
                      if (oldest) void loadMessages(activePeer, { offsetId: oldest.id });
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
                  >
                    {loadingOlder ? 'Loading older messages…' : 'Load older messages'}
                  </button>
                </div>
              )}

              {messagesLoading && messages.length === 0 ? (
                <div className="py-12 text-center text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                  Loading messages…
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                  No messages in this chat yet. Send one below!
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.out ? 'items-end' : 'items-start'} group`}>
                    <div
                      className="max-w-[85%] sm:max-w-[74%] rounded-[20px] px-3.5 py-2.5 border relative"
                      style={{
                        background: m.out ? 'rgba(34, 158, 217, 0.18)' : 'var(--hero)',
                        borderColor: m.out ? 'rgba(34, 158, 217, 0.35)' : 'var(--line)',
                        color: 'var(--ink)',
                      }}
                    >
                      {!m.out && activePeer.type !== 'user' && (
                        <p className="text-[11px] font-extrabold text-[#229ED9] mb-0.5">{m.senderName}</p>
                      )}

                      {m.forwardFromName && (
                        <p className="text-[11px] font-semibold italic mb-1" style={{ color: 'var(--mut)' }}>
                          Forwarded from {m.forwardFromName}
                        </p>
                      )}

                      {m.replyToMsgId && (
                        <div
                          className="mb-1.5 ps-2.5 border-s-2 border-[#229ED9] text-[11px] line-clamp-1"
                          style={{ color: 'var(--mut)' }}
                        >
                          {m.replyPreviewText || `Reply to message #${m.replyToMsgId}`}
                        </div>
                      )}

                      <TelegramMediaAttachment peerId={activePeer.peerId} message={m} getToken={getIdToken} />

                      {m.text && (
                        <p className="text-sm leading-relaxed">
                          <SafeTelegramText text={m.text} />
                        </p>
                      )}

                      {m.reactions.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {m.reactions.map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => void handleReact(m, r.chosen ? '' : r.emoji)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border"
                              style={{
                                background: r.chosen ? 'rgba(34, 158, 217, 0.25)' : 'var(--wall)',
                                borderColor: r.chosen ? '#229ED9' : 'var(--line)',
                              }}
                            >
                              <span>{r.emoji}</span>
                              <span className="tabular-nums">{r.count}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px]" style={{ color: 'var(--mut)' }}>
                        {m.edited && <span>edited</span>}
                        <span className="tabular-nums">{formatTelegramTime(m.date)}</span>
                        {m.out && <CheckCheck className="w-3 h-3 text-[#229ED9]" />}
                      </div>
                    </div>

                    {/* Hover Quick Actions */}
                    <div className="flex items-center gap-1 mt-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(m);
                          setEditingMsg(null);
                        }}
                        aria-label="Reply to message"
                        className="p-1 rounded-full hover:bg-[var(--soft)]"
                        style={{ color: 'var(--mut)' }}
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReactionTargetId((prev) => (prev === m.id ? null : m.id))}
                        aria-label="React to message"
                        className="px-1.5 py-0.5 rounded-full text-[11px] hover:bg-[var(--soft)]"
                        style={{ color: 'var(--mut)' }}
                      >
                        +😀
                      </button>
                      {m.out && m.text && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsg(m);
                            setReplyTo(null);
                            setDraft(m.text);
                          }}
                          aria-label="Edit message"
                          className="p-1 rounded-full hover:bg-[var(--soft)]"
                          style={{ color: 'var(--mut)' }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteMessage(m)}
                        aria-label="Delete message"
                        className="p-1 rounded-full hover:bg-rose-500/15 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {reactionTargetId === m.id && (
                      <div
                        className="flex items-center gap-1 px-2 py-1 rounded-full border mt-1 shadow-md"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        {TG_QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleReact(m, emoji)}
                            className="w-7 h-7 rounded-full hover:scale-125 transition-transform text-sm"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply / Edit Banner */}
            {(replyTo || editingMsg) && (
              <div
                className="px-4 py-2 border-t flex items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <div className="min-w-0">
                  <p className="font-extrabold text-[#229ED9]">
                    {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
                  </p>
                  <p className="truncate" style={{ color: 'var(--mut)' }}>
                    {(editingMsg || replyTo)?.text || (editingMsg || replyTo)?.mediaFileName || 'Media message'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    setDraft('');
                  }}
                  aria-label="Cancel reply or edit"
                  className="p-1 rounded-full hover:bg-[var(--soft)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Message Composer */}
            <form
              onSubmit={handleSendOrEdit}
              className="p-3 border-t flex items-center gap-2 shrink-0"
              style={{ borderColor: 'var(--line)' }}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                aria-label="Attach photo or file"
                title="Attach photo or file (up to 10 MB)"
                className="w-10 h-10 rounded-full grid place-items-center border hover:bg-[var(--soft)] shrink-0"
                style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                onChange={(e) => void handleUploadFile(e)}
              />

              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={editingMsg ? 'Edit your message…' : `Message ${activePeer.title}…`}
                aria-label="Telegram message input"
                disabled={sending}
                className="flex-1 min-w-0 px-4 py-2.5 rounded-full text-sm font-medium border outline-none"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />

              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label={editingMsg ? 'Save edited message' : 'Send Telegram message'}
                className="w-10 h-10 rounded-full grid place-items-center text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] shrink-0 disabled:opacity-50"
              >
                {editingMsg ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
