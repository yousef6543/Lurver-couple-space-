import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  BarChart3,
  BellOff,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Download,
  Edit3,
  FileText,
  Forward,
  Globe,
  Info,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Palette,
  Paperclip,
  Phone,
  Pin,
  QrCode,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Trash2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import {
  cancelTelegramAuth,
  deleteTelegramMessage,
  editTelegramMessage,
  fetchTelegramChatInfo,
  fetchTelegramDialogs,
  fetchTelegramMediaBlobUrl,
  fetchTelegramMessages,
  fetchTelegramStatus,
  forwardTelegramMessages,
  logoutTelegramAccount,
  markTelegramRead,
  pinTelegramMessage,
  pollTelegramQrLogin,
  reactTelegramMessage,
  resendTelegramCode,
  searchTelegramChatMessages,
  searchTelegramGlobal,
  sendTelegramCode,
  sendTelegramLocation,
  sendTelegramMedia,
  sendTelegramMessage,
  sendTelegramPoll,
  sendTelegramSavedGif,
  sendTelegramTyping,
  startTelegramQrLogin,
  toggleTelegramMuteChat,
  verifyTelegramCode,
  verifyTelegramPassword,
  voteTelegramPoll,
} from '../services/telegramClient';
import {
  TELEGRAM_MAX_UPLOAD_BYTES,
  filterTelegramDialogs,
  normalizeTelegramCode,
  normalizeTelegramPhone,
  tokenizeTelegramText,
  type TelegramChatInfo,
  type TelegramDialogSummary,
  type TelegramFolderFilter,
  type TelegramMessageItem,
  type TelegramSavedGif,
  type TelegramStatusPayload,
  type TelegramWallpaperId,
} from '../utils/telegramLogic';
import { TelegramAvatar } from './TelegramAvatar';
import { TelegramEmojiPicker } from './TelegramEmojiPicker';
import {
  ChatInfoDrawer,
  ChecklistCreatorModal,
  ForwardMessageModal,
  LocationShareModal,
  PollCreatorModal,
} from './TelegramModals';

const TG_QUICK_REACTIONS = ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶'];
const TG_WALLPAPER_STORAGE_KEY = 'ss-tg-wallpaper-v1';

const TG_WALLPAPER_STYLES: Record<TelegramWallpaperId, { label: string; style: React.CSSProperties }> = {
  clean: {
    label: 'Clean',
    style: { background: 'transparent' },
  },
  doodle: {
    label: 'Doodle',
    style: {
      backgroundColor: 'rgba(14, 165, 233, 0.04)',
      backgroundImage:
        'radial-gradient(circle at 22px 22px, rgba(34, 158, 217, 0.14) 1.5px, transparent 0), radial-gradient(circle at 52px 48px, rgba(99, 102, 241, 0.12) 1.5px, transparent 0)',
      backgroundSize: '68px 68px',
    },
  },
  iridescent: {
    label: 'Aurora',
    style: {
      background:
        'linear-gradient(135deg, rgba(14, 165, 233, 0.10), rgba(168, 85, 247, 0.09) 52%, rgba(16, 185, 129, 0.08))',
    },
  },
  glass: {
    label: 'Midnight Glass',
    style: {
      background:
        'radial-gradient(circle at 18% 15%, rgba(42, 171, 238, 0.14), transparent 45%), radial-gradient(circle at 82% 85%, rgba(99, 102, 241, 0.12), transparent 48%)',
    },
  },
};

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
  onOpenLightbox,
}: {
  peerId: string;
  message: TelegramMessageItem;
  getToken: () => Promise<string | null>;
  onOpenLightbox?: (media: { url: string; kind: 'photo' | 'video'; caption?: string }) => void;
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
        <button
          type="button"
          onClick={() =>
            message.mediaKind === 'photo' &&
            onOpenLightbox?.({ url: blobInfo.url, kind: 'photo', caption: message.text })
          }
          className={message.mediaKind === 'photo' ? 'block cursor-zoom-in text-start' : 'block text-start'}
          aria-label={message.mediaKind === 'photo' ? 'Open full-screen photo' : 'Sticker'}
        >
          <img
            src={blobInfo.url}
            alt={message.mediaFileName || 'Telegram media'}
            className={
              message.mediaKind === 'sticker'
                ? 'max-w-[180px] max-h-[180px] rounded-xl object-contain'
                : 'max-w-full max-h-[300px] rounded-2xl object-cover border border-black/10'
            }
          />
        </button>
      </div>
    );
  }

  if ((message.mediaKind === 'video' || message.mediaKind === 'gif') && blobInfo) {
    return (
      <div className="mb-1.5 relative group/vid">
        <video
          src={blobInfo.url}
          controls
          playsInline
          loop={message.mediaKind === 'gif'}
          className="max-w-full max-h-[280px] rounded-2xl bg-black"
        />
        {onOpenLightbox && (
          <button
            type="button"
            onClick={() => onOpenLightbox({ url: blobInfo.url, kind: 'video', caption: message.text })}
            className="mt-1 text-[11px] font-bold underline opacity-80 hover:opacity-100"
          >
            Open full-screen
          </button>
        )}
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
  const { user, getIdToken } = useAuth();
  const { showToast } = useSpace();
  const accountUid = user?.uid || 'tg';

  const [status, setStatus] = useState<TelegramStatusPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Login form inputs & QR state
  const [loginMethod, setLoginMethod] = useState<'qr' | 'phone'>('qr');
  const [phoneInput, setPhoneInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  // Connected Telegram Client State
  const [dialogs, setDialogs] = useState<TelegramDialogSummary[]>([]);
  const [dialogsLoading, setDialogsLoading] = useState(false);
  const [folder, setFolder] = useState<TelegramFolderFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [globalResults, setGlobalResults] = useState<TelegramDialogSummary[]>([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);

  const [activePeer, setActivePeer] = useState<TelegramDialogSummary | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<number | null>(null);
  const [chatInfo, setChatInfo] = useState<TelegramChatInfo | null>(null);
  const [chatInfoLoading, setChatInfoLoading] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'media' | 'files' | 'links'>('all');

  const [messages, setMessages] = useState<TelegramMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<TelegramMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<TelegramMessageItem | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);
  const [showFullReactionPicker, setShowFullReactionPicker] = useState(false);
  const [showComposerEmojiPicker, setShowComposerEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<TelegramMessageItem | null>(null);
  const [showSendOptions, setShowSendOptions] = useState(false);
  const [customScheduleLocal, setCustomScheduleLocal] = useState('');
  const [mediaLightbox, setMediaLightbox] = useState<{
    url: string;
    kind: 'photo' | 'video';
    caption?: string;
  } | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  // In-chat search & wallpaper
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [inChatResults, setInChatResults] = useState<TelegramMessageItem[] | null>(null);
  const [inChatSearching, setInChatSearching] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);

  const [wallpaper, setWallpaper] = useState<TelegramWallpaperId>(() => {
    if (typeof window === 'undefined') return 'doodle';
    const saved = window.localStorage.getItem(TG_WALLPAPER_STORAGE_KEY);
    return saved === 'clean' || saved === 'doodle' || saved === 'iridescent' || saved === 'glass'
      ? saved
      : 'doodle';
  });
  const [showWallpaperMenu, setShowWallpaperMenu] = useState(false);

  // Voice Note recording
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);

  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activePeerRef = useRef<TelegramDialogSummary | null>(null);
  const activeTopicIdRef = useRef<number | null>(null);
  activePeerRef.current = activePeer;
  activeTopicIdRef.current = activeTopicId;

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
    async (
      peer: TelegramDialogSummary,
      opts?: { silent?: boolean; offsetId?: number; topicId?: number | null }
    ) => {
      if (!opts?.silent && !opts?.offsetId) setMessagesLoading(true);
      if (opts?.offsetId) setLoadingOlder(true);
      const effectiveTopicId = opts?.topicId !== undefined ? opts.topicId : activeTopicIdRef.current;
      try {
        const fetched = await fetchTelegramMessages(
          getIdToken,
          peer.peerId,
          40,
          opts?.offsetId,
          effectiveTopicId ?? undefined
        );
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

  const loadChatInfo = useCallback(
    async (peerId: string) => {
      setChatInfoLoading(true);
      try {
        const info = await fetchTelegramChatInfo(getIdToken, peerId);
        setChatInfo(info);
      } catch {
        setChatInfo(null);
      } finally {
        setChatInfoLoading(false);
      }
    },
    [getIdToken]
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
      setShowFullReactionPicker(false);
      setActiveTopicId(null);
      setInChatSearchOpen(false);
      setInChatQuery('');
      setInChatResults(null);
      setMediaFilter('all');
      void loadMessages(activePeer, { topicId: null });
      void loadChatInfo(activePeer.peerId);
    }
  }, [status?.connected, activePeer?.peerId, loadMessages, loadChatInfo]);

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

  // Resend cooldown ticker
  useEffect(() => {
    const availAt = status?.resendAvailableAt;
    if (status?.step !== 'awaiting_code' || !availAt) {
      setResendCooldownSec(0);
      return;
    }
    const update = () => {
      const left = Math.max(0, Math.ceil((availAt - Date.now()) / 1000));
      setResendCooldownSec(left);
    };
    update();
    const iv = window.setInterval(update, 1000);
    return () => window.clearInterval(iv);
  }, [status?.step, status?.resendAvailableAt]);

  // Start QR login automatically when user selects QR tab and Telegram is configured
  const handleStartQr = useCallback(async () => {
    if (!status?.configured) return;
    setQrLoading(true);
    setAuthError(null);
    try {
      const res = await startTelegramQrLogin(getIdToken);
      if (res.status === 'connected' && res.telegramStatus) {
        setStatus(res.telegramStatus);
        setQrDataUrl(null);
        showToast('Telegram account connected!');
      } else if (res.qrDataUrl && res.qrDataUrl.startsWith('data:image/png;base64,')) {
        setQrDataUrl(res.qrDataUrl);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not generate Telegram QR code.');
    } finally {
      setQrLoading(false);
    }
  }, [getIdToken, showToast, status?.configured]);

  useEffect(() => {
    if (
      status &&
      !status.connected &&
      status.configured &&
      status.step === 'disconnected' &&
      loginMethod === 'qr' &&
      !qrDataUrl &&
      !qrLoading
    ) {
      void handleStartQr();
    }
  }, [status, loginMethod, qrDataUrl, qrLoading, handleStartQr]);

  // Poll Telegram QR login status every 2.5s while QR is active
  useEffect(() => {
    if (
      !status ||
      status.connected ||
      !status.configured ||
      status.step !== 'disconnected' ||
      loginMethod !== 'qr' ||
      !qrDataUrl
    ) {
      return;
    }
    let cancelled = false;
    const iv = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await pollTelegramQrLogin(getIdToken);
        if (cancelled) return;
        if (res.status === 'connected' && res.telegramStatus) {
          setQrDataUrl(null);
          setStatus(res.telegramStatus);
          showToast('Telegram account connected!');
        } else if (res.status === 'awaiting_password' && res.telegramStatus) {
          setQrDataUrl(null);
          setStatus(res.telegramStatus);
        } else if (res.status === 'expired') {
          setQrDataUrl(null);
        } else if (res.qrDataUrl && res.qrDataUrl.startsWith('data:image/png;base64,')) {
          setQrDataUrl(res.qrDataUrl);
        }
      } catch {
        // Ignore transient poll errors; user can tap Refresh QR
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(iv);
    };
  }, [status, loginMethod, qrDataUrl, getIdToken, showToast]);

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
      setQrDataUrl(null);
      showToast(next.codeTypeLabel ? `Code sent via ${next.codeTypeLabel}` : 'Verification code sent');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send Telegram code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendCode = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const next = await resendTelegramCode(getIdToken);
      setStatus(next);
      showToast(next.codeTypeLabel ? `Code resent via ${next.codeTypeLabel}` : 'Verification code resent');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not resend code. Try QR Code sign-in instead.');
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

  const handleCancelAuth = async (switchToQr = false) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const next = await cancelTelegramAuth(getIdToken);
      setQrDataUrl(null);
      setStatus(next);
      if (switchToQr) {
        setLoginMethod('qr');
      }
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

  // Voice note timer
  useEffect(() => {
    if (!recordingVoice) {
      setRecordingSec(0);
      return;
    }
    const iv = window.setInterval(() => {
      setRecordingSec(Math.max(0, Math.floor((Date.now() - recordingStartRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(iv);
  }, [recordingVoice]);

  // Messaging handlers
  const handleSendWithOptions = async (opts?: { silent?: boolean; scheduleDate?: number }) => {
    if (!activePeer) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setShowSendOptions(false);
    try {
      if (editingMsg) {
        const updated = await editTelegramMessage(getIdToken, activePeer.peerId, editingMsg.id, text);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setEditingMsg(null);
        setDraft('');
      } else {
        const sent = await sendTelegramMessage(
          getIdToken,
          activePeer.peerId,
          text,
          replyTo?.id,
          activeTopicId ?? undefined,
          opts
        );
        if (opts?.scheduleDate) {
          showToast('Scheduled message queued in Telegram');
        } else {
          setMessages((prev) => [...prev, sent]);
          if (opts?.silent) showToast('Sent silently');
        }
        setReplyTo(null);
        setDraft('');
        setShowComposerEmojiPicker(false);
        window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        void loadDialogs(true);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  const handleSendOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleSendWithOptions();
  };

  const emitTypingDebounced = useCallback(
    (peerId: string) => {
      const now = Date.now();
      if (now - lastTypingEmitRef.current < 4500) return;
      lastTypingEmitRef.current = now;
      void sendTelegramTyping(getIdToken, peerId).catch(() => {});
    },
    [getIdToken]
  );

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
        topicId: activeTopicId ?? undefined,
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

  const handleStartVoiceRecord = async () => {
    if (!activePeer || recordingVoice) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg'
        : MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm'
          : 'audio/mp4';
      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recordingStartRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const chunks = voiceChunksRef.current;
        voiceChunksRef.current = [];
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        if (chunks.length === 0 || !activePeerRef.current) return;
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 256) return;
        setSending(true);
        try {
          const base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Could not encode voice note.'));
            reader.readAsDataURL(blob);
          });
          const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
          const sent = await sendTelegramMedia(getIdToken, activePeerRef.current.peerId, {
            fileName: `voice_${Date.now()}.${ext}`,
            mimeType,
            base64Data,
            replyToMsgId: replyTo?.id,
            topicId: activeTopicIdRef.current ?? undefined,
            voiceNote: true,
            durationSec,
          });
          setMessages((prev) => [...prev, sent]);
          setReplyTo(null);
          window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
          showToast('Voice message sent');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Could not send voice note');
        } finally {
          setSending(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingVoice(true);
    } catch {
      showToast('Microphone permission is required to record voice messages.');
    }
  };

  const handleStopVoiceRecord = (discard = false) => {
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    setRecordingVoice(false);
    if (!rec) return;
    if (discard) {
      rec.ondataavailable = null;
      rec.onstop = () => {
        rec.stream?.getTracks().forEach((t) => t.stop());
      };
    }
    if (rec.state !== 'inactive') {
      rec.stop();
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
    setShowFullReactionPicker(false);
    try {
      await reactTelegramMessage(getIdToken, activePeer.peerId, msg.id, emoji);
      void loadMessages(activePeer, { silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not react to message');
    }
  };

  const handlePinToggle = async (msg: TelegramMessageItem, unpin: boolean) => {
    if (!activePeer) return;
    try {
      await pinTelegramMessage(getIdToken, activePeer.peerId, msg.id, unpin);
      showToast(unpin ? 'Message unpinned' : 'Message pinned');
      void loadChatInfo(activePeer.peerId);
      void loadMessages(activePeer, { silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update pinned message');
    }
  };

  const handleVotePoll = async (msg: TelegramMessageItem, optionIdx: number) => {
    if (!activePeer || !msg.poll || msg.poll.closed) return;
    const currentlyChosen = msg.poll.options.filter((o) => o.chosen).map((o) => o.index);
    const nextOptions = msg.poll.multipleChoice
      ? currentlyChosen.includes(optionIdx)
        ? currentlyChosen.filter((i) => i !== optionIdx)
        : [...currentlyChosen, optionIdx]
      : currentlyChosen.includes(optionIdx)
        ? []
        : [optionIdx];

    try {
      const updated = await voteTelegramPoll(getIdToken, activePeer.peerId, msg.id, nextOptions);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit vote');
    }
  };

  const handleInChatSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer) return;
    const q = inChatQuery.trim();
    if (!q) {
      setInChatResults(null);
      return;
    }
    setInChatSearching(true);
    try {
      const hits = await searchTelegramChatMessages(
        getIdToken,
        activePeer.peerId,
        q,
        30,
        activeTopicId ?? undefined
      );
      setInChatResults(hits);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setInChatSearching(false);
    }
  };

  const handleSelectTopic = (topicId: number | null) => {
    setActiveTopicId(topicId);
    if (activePeer) {
      void loadMessages(activePeer, { topicId });
    }
  };

  const handleToggleMute = async () => {
    if (!activePeer) return;
    const currentMuted = chatInfo?.muted ?? activePeer.muted;
    try {
      const nextMuted = await toggleTelegramMuteChat(getIdToken, activePeer.peerId, !currentMuted);
      setChatInfo((prev) => (prev ? { ...prev, muted: nextMuted } : prev));
      setDialogs((prev) =>
        prev.map((d) => (d.peerId === activePeer.peerId ? { ...d, muted: nextMuted } : d))
      );
      setActivePeer((prev) => (prev ? { ...prev, muted: nextMuted } : prev));
      showToast(nextMuted ? 'Chat muted' : 'Notifications unmuted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update mute setting');
    }
  };

  const handleSendGif = async (gif: TelegramSavedGif) => {
    if (!activePeer) return;
    setShowComposerEmojiPicker(false);
    setSending(true);
    try {
      const sent = await sendTelegramSavedGif(getIdToken, {
        peerId: activePeer.peerId,
        docId: gif.id,
        accessHash: gif.accessHash,
        fileReferenceB64: gif.fileReferenceB64,
        replyToMsgId: replyTo?.id,
        topicId: activeTopicId ?? undefined,
      });
      setMessages((prev) => [...prev, sent]);
      setReplyTo(null);
      window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send GIF');
    } finally {
      setSending(false);
    }
  };

  const jumpToMessage = (msgId: number) => {
    setHighlightedMsgId(msgId);
    const el = document.getElementById(`tg-msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      showToast(`Message #${msgId} is earlier in chat history — tap “Load older messages”.`);
    }
    window.setTimeout(() => setHighlightedMsgId(null), 2200);
  };

  const selectWallpaper = (id: TelegramWallpaperId) => {
    setWallpaper(id);
    setShowWallpaperMenu(false);
    try {
      window.localStorage.setItem(TG_WALLPAPER_STORAGE_KEY, id);
    } catch {
      // Ignore storage error
    }
  };

  const displayedMessages = useMemo(() => {
    const base = inChatResults ?? messages;
    if (mediaFilter === 'all') return base;
    return base.filter((m) => {
      if (mediaFilter === 'media') {
        return m.mediaKind === 'photo' || m.mediaKind === 'video' || m.mediaKind === 'gif';
      }
      if (mediaFilter === 'files') {
        return m.mediaKind === 'document' || m.mediaKind === 'voice' || m.mediaKind === 'audio';
      }
      if (mediaFilter === 'links') {
        return /https?:\/\//i.test(m.text || '');
      }
      return true;
    });
  }, [inChatResults, messages, mediaFilter]);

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
            <div className="space-y-4">
              {/* Login Method Switcher: QR Code (Recommended) vs Phone Number */}
              <div
                className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl border"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  data-testid="telegram-method-qr"
                  onClick={() => {
                    setLoginMethod('qr');
                    setAuthError(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors"
                  style={{
                    background: loginMethod === 'qr' ? 'var(--acc)' : 'transparent',
                    color: loginMethod === 'qr' ? 'var(--acc-ink)' : 'var(--mut)',
                  }}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Code (Fastest)</span>
                </button>
                <button
                  type="button"
                  data-testid="telegram-method-phone"
                  onClick={() => {
                    setLoginMethod('phone');
                    setAuthError(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors"
                  style={{
                    background: loginMethod === 'phone' ? 'var(--acc)' : 'transparent',
                    color: loginMethod === 'phone' ? 'var(--acc-ink)' : 'var(--mut)',
                  }}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Phone Number</span>
                </button>
              </div>

              {loginMethod === 'qr' ? (
                <div data-testid="telegram-qr-panel" className="space-y-4">
                  <div
                    className="p-5 rounded-2xl border flex flex-col items-center gap-3 text-center"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                  >
                    {!configured ? (
                      <p className="text-xs font-semibold py-6" style={{ color: 'var(--mut)' }}>
                        Add TELEGRAM_API_ID and TELEGRAM_API_HASH in server secrets to generate your login QR code.
                      </p>
                    ) : qrLoading && !qrDataUrl ? (
                      <div className="w-52 h-52 rounded-2xl grid place-items-center bg-white/90 text-slate-700">
                        <div className="flex flex-col items-center gap-2">
                          <RefreshCw className="w-6 h-6 animate-spin text-[#229ED9]" />
                          <span className="text-xs font-bold">Generating QR code…</span>
                        </div>
                      </div>
                    ) : qrDataUrl ? (
                      <div className="p-3 rounded-2xl bg-white shadow-md">
                        <img
                          src={qrDataUrl}
                          alt="Scan this QR code with your Telegram app to sign in"
                          className="w-48 h-48 block"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStartQr()}
                        className="px-4 py-2.5 rounded-full text-xs font-extrabold text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9]"
                      >
                        Generate Telegram QR Code
                      </button>
                    )}

                    <ol className="text-xs text-left space-y-1.5 w-full max-w-xs pt-1" style={{ color: 'var(--mut)' }}>
                      <li>
                        <strong style={{ color: 'var(--ink)' }}>1.</strong> Open <strong style={{ color: 'var(--ink)' }}>Telegram</strong> on your phone
                      </li>
                      <li>
                        <strong style={{ color: 'var(--ink)' }}>2.</strong> Go to <strong style={{ color: 'var(--ink)' }}>Settings → Devices → Link Desktop Device</strong>
                      </li>
                      <li>
                        <strong style={{ color: 'var(--ink)' }}>3.</strong> Point your phone camera at this QR code to sign in instantly
                      </li>
                    </ol>

                    {configured && qrDataUrl && (
                      <button
                        type="button"
                        onClick={() => void handleStartQr()}
                        disabled={qrLoading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border"
                        style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? 'animate-spin' : ''}`} />
                        <span>Refresh QR code</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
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
                    <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--mut)' }}>
                      Include your country code. Note: Telegram sends login codes inside the{' '}
                      <strong style={{ color: 'var(--ink)' }}>&ldquo;Telegram&rdquo;</strong> chat in your Telegram app first rather than SMS.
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
            </div>
          )}

          {step === 'awaiting_code' && (
            <form onSubmit={handleVerifyCode} className="space-y-4" noValidate>
              <div
                className="p-4 rounded-2xl border text-xs space-y-1.5"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <p className="font-extrabold">
                  Code requested for <span className="tabular-nums">{status?.pendingPhone}</span>
                </p>
                {status?.codeTypeLabel && (
                  <p className="font-bold text-[#0284c7] dark:text-[#38bdf8]">
                    Delivery channel: {status.codeTypeLabel}
                  </p>
                )}
                <p className="leading-relaxed" style={{ color: 'var(--mut)' }}>
                  {status?.codeDeliveryHint ||
                    'Open the official "Telegram" chat inside your Telegram app on any logged-in device to find the 5-digit code.'}
                </p>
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
                  onClick={() => void handleCancelAuth(false)}
                  disabled={authBusy}
                  className="px-4 py-3 rounded-full text-xs font-bold border"
                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                >
                  Change number
                </button>
              </div>

              {/* Resend / QR fallback row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-testid="telegram-resend-code-btn"
                  onClick={() => void handleResendCode()}
                  disabled={authBusy || resendCooldownSec > 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border disabled:opacity-50"
                  style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldownSec > 0
                      ? `Resend available in ${resendCooldownSec}s`
                      : status?.nextTypeLabel
                        ? `Resend via ${status.nextTypeLabel}`
                        : 'Resend code'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCancelAuth(true)}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Didn&apos;t get code? Use QR Code</span>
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
            <TelegramAvatar
              accountUid={accountUid}
              peerId="me"
              title={account?.fullName || 'Telegram'}
              size="sm"
              getToken={getIdToken}
            />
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
                aria-label="Search all of Telegram"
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
                  <TelegramAvatar
                    accountUid={accountUid}
                    peerId={res.peerId}
                    title={res.title}
                    type={res.type}
                    size="sm"
                    getToken={getIdToken}
                  />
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
                  <TelegramAvatar
                    accountUid={accountUid}
                    peerId={d.peerId}
                    title={d.title}
                    type={d.type}
                    isSavedMessages={d.isSavedMessages}
                    size="md"
                    getToken={getIdToken}
                  />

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

      {/* Right Column: Active Telegram Thread + Info Drawer */}
      <section
        className={`surface-card flex min-h-0 overflow-hidden ${
          mobileShowThread ? 'flex flex-1' : 'hidden lg:flex'
        }`}
      >
        <div className="flex-1 min-w-0 flex flex-col min-h-0 relative">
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
                className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 relative"
                style={{ borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => setShowInfoDrawer((v) => !v)}
                  className="flex items-center gap-2.5 min-w-0 text-start hover:opacity-90"
                >
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      setMobileShowThread(false);
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label="Back to chats"
                    className="lg:hidden w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </span>
                  <TelegramAvatar
                    accountUid={accountUid}
                    peerId={activePeer.peerId}
                    title={activePeer.title}
                    type={activePeer.type}
                    isSavedMessages={activePeer.isSavedMessages}
                    size="sm"
                    getToken={getIdToken}
                  />
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold truncate flex items-center gap-1.5">
                      <span>{activePeer.title}</span>
                      {(chatInfo?.muted ?? activePeer.muted) && (
                        <VolumeX className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      )}
                    </h2>
                    <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                      {activePeer.username ? `@${activePeer.username}` : activePeer.type}
                      {(chatInfo?.membersCount ?? activePeer.membersCount)
                        ? ` · ${(chatInfo?.membersCount ?? activePeer.membersCount)!.toLocaleString()} members`
                        : ''}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearchOpen((v) => !v);
                      if (inChatSearchOpen) {
                        setInChatResults(null);
                        setInChatQuery('');
                      }
                    }}
                    aria-label="Search in chat"
                    title="Search messages"
                    className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                    style={{ color: inChatSearchOpen ? '#229ED9' : 'var(--mut)' }}
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowWallpaperMenu((v) => !v)}
                      aria-label="Chat wallpaper"
                      title="Chat wallpaper"
                      className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                      style={{ color: 'var(--mut)' }}
                    >
                      <Palette className="w-4 h-4" />
                    </button>
                    {showWallpaperMenu && (
                      <div
                        className="absolute end-0 top-10 z-30 w-44 p-1.5 rounded-2xl border shadow-xl space-y-1"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        {(Object.keys(TG_WALLPAPER_STYLES) as TelegramWallpaperId[]).map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => selectWallpaper(id)}
                            className="w-full text-start px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between hover:bg-[var(--soft)]"
                          >
                            <span>{TG_WALLPAPER_STYLES[id].label}</span>
                            {wallpaper === id && <Check className="w-3.5 h-3.5 text-[#229ED9]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer((v) => !v)}
                    aria-label="Toggle chat info"
                    title="Chat info & shared media"
                    className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                    style={{ color: showInfoDrawer ? '#229ED9' : 'var(--mut)' }}
                  >
                    <Info className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadMessages(activePeer)}
                    aria-label="Reload messages"
                    className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--soft)]"
                  >
                    <RefreshCw className={`w-4 h-4 ${messagesLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </header>

              {/* In-Chat Search Bar */}
              {inChatSearchOpen && (
                <form
                  onSubmit={(e) => void handleInChatSearch(e)}
                  className="px-4 py-2 border-b flex items-center gap-2 shrink-0"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--mut)' }} />
                  <input
                    type="search"
                    value={inChatQuery}
                    onChange={(e) => {
                      setInChatQuery(e.target.value);
                      if (!e.target.value.trim()) setInChatResults(null);
                    }}
                    placeholder="Search messages in this chat…"
                    className="flex-1 bg-transparent text-xs font-semibold outline-none"
                  />
                  <button
                    type="submit"
                    disabled={inChatSearching}
                    className="px-3 py-1 rounded-full text-[11px] font-extrabold text-white bg-[#229ED9]"
                  >
                    {inChatSearching ? 'Searching…' : 'Find'}
                  </button>
                  {inChatResults && (
                    <button
                      type="button"
                      onClick={() => {
                        setInChatResults(null);
                        setInChatQuery('');
                      }}
                      className="text-[11px] font-bold"
                      style={{ color: 'var(--mut)' }}
                    >
                      Reset ({inChatResults.length})
                    </button>
                  )}
                </form>
              )}

              {/* Forum Topics Strip (like Telegram supergroup topics) */}
              {chatInfo?.isForum && chatInfo.topics.length > 0 && (
                <div
                  className="px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTopic(null)}
                    className="px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap"
                    style={{
                      background: activeTopicId === null ? '#229ED9' : 'var(--wall)',
                      color: activeTopicId === null ? '#fff' : 'var(--ink)',
                    }}
                  >
                    # All Topics
                  </button>
                  {chatInfo.topics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => handleSelectTopic(topic.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border"
                      style={{
                        background: activeTopicId === topic.id ? '#229ED9' : 'var(--wall)',
                        borderColor: activeTopicId === topic.id ? '#229ED9' : 'var(--line)',
                        color: activeTopicId === topic.id ? '#fff' : 'var(--ink)',
                      }}
                    >
                      <span>{topic.title}</span>
                      {topic.unreadCount > 0 && (
                        <span className="px-1.5 rounded-full text-[10px] bg-black/20 tabular-nums">
                          {topic.unreadCount}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Pinned Message Banner */}
              {chatInfo?.pinnedMessage && (
                <div
                  className="px-4 py-2 border-b flex items-center justify-between gap-3 shrink-0"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => jumpToMessage(chatInfo.pinnedMessage!.id)}
                    className="flex items-center gap-2.5 min-w-0 text-start flex-1"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#229ED9] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold text-[#229ED9]">
                        Pinned Message #{chatInfo.pinnedMessage.id}
                      </p>
                      <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                        {chatInfo.pinnedMessage.text}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void pinTelegramMessage(getIdToken, activePeer.peerId, chatInfo.pinnedMessage!.id, true)
                        .then(() => {
                          showToast('Message unpinned');
                          void loadChatInfo(activePeer.peerId);
                        })
                        .catch((err) => showToast(err instanceof Error ? err.message : 'Could not unpin'))
                    }
                    aria-label="Unpin message"
                    title="Unpin"
                    className="p-1 rounded-full hover:bg-[var(--soft)] shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Messages Scroll Area with Telegram Wallpaper */}
              <div
                ref={messagesScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
                  setShowScrollBottom(!nearBottom);
                }}
                className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5 relative"
                style={TG_WALLPAPER_STYLES[wallpaper].style}
              >
                {!inChatResults && messages.length >= 20 && (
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

                {messagesLoading && displayedMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                    Loading messages…
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                    {inChatResults ? 'No messages matched your search.' : 'No messages in this chat yet. Send one below!'}
                  </div>
                ) : (
                  displayedMessages.map((m) => (
                    <div
                      id={`tg-msg-${m.id}`}
                      data-tg-msg-id={m.id}
                      key={m.id}
                      className={`flex flex-col ${m.out ? 'items-end' : 'items-start'} group transition-all ${
                        highlightedMsgId === m.id ? 'ring-2 ring-[#229ED9] rounded-2xl p-1' : ''
                      }`}
                    >
                      <div className={`flex items-end gap-2 max-w-[92%] sm:max-w-[78%] ${m.out ? 'flex-row-reverse' : 'flex-row'}`}>
                        {!m.out && activePeer.type !== 'user' && (
                          <TelegramAvatar
                            accountUid={accountUid}
                            peerId={m.senderId}
                            title={m.senderName}
                            size="xs"
                            getToken={getIdToken}
                          />
                        )}

                        <div
                          className="min-w-0 rounded-[20px] px-3.5 py-2.5 border relative"
                          style={{
                            background: m.out ? 'rgba(34, 158, 217, 0.20)' : 'var(--hero)',
                            borderColor: m.out ? 'rgba(34, 158, 217, 0.38)' : 'var(--line)',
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
                            <button
                              type="button"
                              onClick={() => jumpToMessage(m.replyToMsgId!)}
                              className="mb-1.5 ps-2.5 border-s-2 border-[#229ED9] text-[11px] line-clamp-1 text-start block"
                              style={{ color: 'var(--mut)' }}
                            >
                              {m.replyPreviewText || `Reply to message #${m.replyToMsgId}`}
                            </button>
                          )}

                          <TelegramMediaAttachment
                            peerId={activePeer.peerId}
                            message={m}
                            getToken={getIdToken}
                            onOpenLightbox={(media) => setMediaLightbox(media)}
                          />

                          {/* Interactive Poll Card */}
                          {m.poll && (
                            <div className="my-1 min-w-[230px] sm:min-w-[270px] space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-extrabold">{m.poll.question}</p>
                                <span
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                                  style={{ background: 'var(--wall)', color: 'var(--mut)' }}
                                >
                                  {m.poll.quiz ? 'Quiz' : m.poll.anonymous ? 'Anonymous Poll' : 'Poll'}
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {m.poll.options.map((opt) => {
                                  const pct =
                                    m.poll!.totalVoters > 0
                                      ? Math.round((opt.voters / m.poll!.totalVoters) * 100)
                                      : 0;
                                  return (
                                    <button
                                      key={opt.optionKey || opt.index}
                                      type="button"
                                      disabled={m.poll!.closed}
                                      onClick={() => void handleVotePoll(m, opt.index)}
                                      className="w-full text-start px-3 py-2 rounded-xl border relative overflow-hidden transition-colors"
                                      style={{
                                        borderColor: opt.chosen ? '#229ED9' : 'var(--line)',
                                        background: 'var(--wall)',
                                      }}
                                    >
                                      <div
                                        className="absolute inset-y-0 start-0 transition-all"
                                        style={{
                                          width: `${pct}%`,
                                          background: opt.chosen
                                            ? 'rgba(34, 158, 217, 0.25)'
                                            : 'rgba(148, 163, 184, 0.16)',
                                        }}
                                      />
                                      <div className="relative flex items-center justify-between gap-2 text-xs font-bold">
                                        <span className="flex items-center gap-1.5">
                                          {opt.chosen && <Check className="w-3.5 h-3.5 text-[#229ED9]" />}
                                          <span>{opt.text}</span>
                                        </span>
                                        {m.poll!.totalVoters > 0 && (
                                          <span className="tabular-nums text-[11px]" style={{ color: 'var(--mut)' }}>
                                            {pct}%
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              <p className="text-[11px] tabular-nums" style={{ color: 'var(--mut)' }}>
                                {m.poll.totalVoters} {m.poll.totalVoters === 1 ? 'vote' : 'votes'}
                                {m.poll.closed ? ' · Closed' : ''}
                              </p>
                            </div>
                          )}

                          {/* Geo Location Card */}
                          {m.geo && (
                            <a
                              href={`https://maps.google.com/?q=${encodeURIComponent(`${m.geo.latitude},${m.geo.longitude}`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="my-1 flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border hover:opacity-90"
                              style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                            >
                              <div className="w-9 h-9 rounded-xl bg-[#229ED9]/20 text-[#229ED9] grid place-items-center shrink-0">
                                <MapPin className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold truncate">{m.geo.title || 'Shared Location'}</p>
                                <p className="text-[11px] tabular-nums" style={{ color: 'var(--mut)' }}>
                                  {m.geo.latitude.toFixed(5)}, {m.geo.longitude.toFixed(5)} · Open Map
                                </p>
                              </div>
                            </a>
                          )}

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
                            {m.pinned && <Pin className="w-2.5 h-2.5" />}
                            {m.edited && <span>edited</span>}
                            <span className="tabular-nums">{formatTelegramTime(m.date)}</span>
                            {m.out && <CheckCheck className="w-3 h-3 text-[#229ED9]" />}
                          </div>
                        </div>
                      </div>

                      {/* Hover Quick Actions */}
                      <div className="flex items-center gap-1 mt-0.5 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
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
                          onClick={() => setForwardMsg(m)}
                          aria-label="Forward message"
                          title="Forward"
                          className="p-1 rounded-full hover:bg-[var(--soft)]"
                          style={{ color: 'var(--mut)' }}
                        >
                          <Forward className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePinToggle(m, Boolean(m.pinned))}
                          aria-label={m.pinned ? 'Unpin message' : 'Pin message'}
                          title={m.pinned ? 'Unpin' : 'Pin message'}
                          className="p-1 rounded-full hover:bg-[var(--soft)]"
                          style={{ color: m.pinned ? '#229ED9' : 'var(--mut)' }}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReactionTargetId((prev) => (prev === m.id ? null : m.id));
                            setShowFullReactionPicker(false);
                          }}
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

                      {/* Quick Reactions + Unlimited Emoji Picker */}
                      {reactionTargetId === m.id && (
                        <div className="mt-1 space-y-1.5 z-20">
                          <div
                            className="flex items-center gap-1 px-2 py-1 rounded-full border shadow-md"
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
                            <button
                              type="button"
                              onClick={() => setShowFullReactionPicker((v) => !v)}
                              aria-label="Pick any emoji"
                              title="Pick any emoji"
                              className="px-2 h-7 rounded-full text-[11px] font-extrabold bg-[#229ED9]/15 text-[#229ED9]"
                            >
                              Any…
                            </button>
                          </div>

                          {showFullReactionPicker && (
                            <TelegramEmojiPicker
                              mode="reaction"
                              getToken={getIdToken}
                              onSelectEmoji={(emoji) => void handleReact(m, emoji)}
                              onClose={() => {
                                setShowFullReactionPicker(false);
                                setReactionTargetId(null);
                              }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  aria-label="Jump to latest messages"
                  className="absolute end-4 bottom-20 z-20 w-10 h-10 rounded-full shadow-lg border grid place-items-center"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              )}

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

              {/* Composer Emoji / Saved GIF Picker Popover */}
              {showComposerEmojiPicker && (
                <div className="absolute bottom-16 start-3 z-30">
                  <TelegramEmojiPicker
                    mode="composer"
                    getToken={getIdToken}
                    onSelectEmoji={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
                    onSelectGif={(gif) => void handleSendGif(gif)}
                    onClose={() => setShowComposerEmojiPicker(false)}
                  />
                </div>
              )}

              {/* Attachment Menu Popover (Gallery/File, Poll, Checklist, Location) */}
              {showAttachMenu && (
                <div
                  className="absolute bottom-16 end-14 z-30 w-48 p-1.5 rounded-2xl border shadow-xl space-y-1"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                  >
                    <Paperclip className="w-4 h-4 text-[#229ED9]" />
                    <span>Photo or File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowPollModal(true);
                    }}
                    className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                  >
                    <BarChart3 className="w-4 h-4 text-amber-500" />
                    <span>Poll / Quiz</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowChecklistModal(true);
                    }}
                    className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                  >
                    <CheckSquare className="w-4 h-4 text-emerald-500" />
                    <span>Checklist</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowLocationModal(true);
                    }}
                    className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                  >
                    <MapPin className="w-4 h-4 text-rose-500" />
                    <span>Location</span>
                  </button>
                </div>
              )}

              {/* Message Composer (Telegram-style: Emoji + Input + Attach + Voice/Send) */}
              <form
                onSubmit={handleSendOrEdit}
                className="p-3 border-t flex items-center gap-2 shrink-0"
                style={{ borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowComposerEmojiPicker((v) => !v);
                    setShowAttachMenu(false);
                  }}
                  aria-label="Open emoji and GIF picker"
                  title="Emojis & Saved GIFs"
                  className="w-10 h-10 rounded-full grid place-items-center border hover:bg-[var(--soft)] shrink-0"
                  style={{
                    borderColor: 'var(--line)',
                    color: showComposerEmojiPicker ? '#229ED9' : 'var(--mut)',
                  }}
                >
                  <Smile className="w-4 h-4" />
                </button>

                {recordingVoice ? (
                  <div
                    className="flex-1 px-4 py-2.5 rounded-full border flex items-center justify-between gap-2 text-xs font-extrabold"
                    style={{ background: 'rgba(225, 29, 72, 0.12)', borderColor: 'rgba(225, 29, 72, 0.35)' }}
                  >
                    <span className="flex items-center gap-2 text-rose-500">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                      Recording voice… {recordingSec}s
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStopVoiceRecord(true)}
                      className="text-xs font-bold underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft(val);
                      if (val.trim() && activePeer && !editingMsg) {
                        emitTypingDebounced(activePeer.peerId);
                      }
                    }}
                    placeholder={
                      editingMsg
                        ? 'Edit your message…'
                        : activeTopicId
                          ? 'Message in topic…'
                          : `Message ${activePeer.title}…`
                    }
                    aria-label="Telegram message input"
                    disabled={sending}
                    className="flex-1 min-w-0 px-4 py-2.5 rounded-full text-sm font-medium border outline-none"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowAttachMenu((v) => !v);
                    setShowComposerEmojiPicker(false);
                    setShowSendOptions(false);
                  }}
                  disabled={sending || recordingVoice}
                  aria-label="Attachments, poll, checklist, location"
                  title="Attach file, poll, checklist, or location"
                  className="w-10 h-10 rounded-full grid place-items-center border hover:bg-[var(--soft)] shrink-0"
                  style={{
                    borderColor: 'var(--line)',
                    color: showAttachMenu ? '#229ED9' : 'var(--mut)',
                  }}
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  onChange={(e) => void handleUploadFile(e)}
                />

                {recordingVoice ? (
                  <button
                    type="button"
                    onClick={() => handleStopVoiceRecord(false)}
                    aria-label="Send voice note"
                    className="w-10 h-10 rounded-full grid place-items-center text-white bg-rose-500 shrink-0"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : draft.trim() ? (
                  <div className="relative flex items-center gap-1 shrink-0">
                    {!editingMsg && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSendOptions((v) => !v);
                          setShowAttachMenu(false);
                          setShowComposerEmojiPicker(false);
                        }}
                        aria-label="Silent or scheduled send options"
                        title="Send silently or schedule"
                        className="w-9 h-9 rounded-full grid place-items-center border hover:bg-[var(--soft)]"
                        style={{
                          borderColor: 'var(--line)',
                          color: showSendOptions ? '#229ED9' : 'var(--mut)',
                        }}
                      >
                        <Clock className="w-4 h-4" />
                      </button>
                    )}

                    {showSendOptions && !editingMsg && (
                      <div
                        className="absolute bottom-12 end-0 z-30 w-60 p-2 rounded-2xl border shadow-xl space-y-1.5"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        <button
                          type="button"
                          onClick={() => void handleSendWithOptions({ silent: true })}
                          className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                        >
                          <BellOff className="w-3.5 h-3.5 text-[#229ED9]" />
                          <span>Send Without Sound</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleSendWithOptions({
                              scheduleDate: Math.floor(Date.now() / 1000) + 15 * 60,
                            })
                          }
                          className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          <span>Schedule in 15 min</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleSendWithOptions({
                              scheduleDate: Math.floor(Date.now() / 1000) + 60 * 60,
                            })
                          }
                          className="w-full text-start px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-[var(--soft)]"
                        >
                          <Clock className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Schedule in 1 hour</span>
                        </button>
                        <div className="pt-1.5 border-t space-y-1.5" style={{ borderColor: 'var(--line)' }}>
                          <input
                            type="datetime-local"
                            value={customScheduleLocal}
                            onChange={(e) => setCustomScheduleLocal(e.target.value)}
                            aria-label="Custom schedule date and time"
                            className="w-full px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border"
                            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                          />
                          <button
                            type="button"
                            disabled={!customScheduleLocal}
                            onClick={() => {
                              const ms = Date.parse(customScheduleLocal);
                              if (!Number.isFinite(ms) || ms <= Date.now() + 15000) {
                                showToast('Pick a future date and time.');
                                return;
                              }
                              void handleSendWithOptions({ scheduleDate: Math.floor(ms / 1000) });
                              setCustomScheduleLocal('');
                            }}
                            className="w-full py-1.5 rounded-xl text-[11px] font-extrabold text-white bg-[#229ED9] disabled:opacity-45"
                          >
                            Schedule Custom Time
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={sending}
                      aria-label={editingMsg ? 'Save edited message' : 'Send Telegram message'}
                      className="w-10 h-10 rounded-full grid place-items-center text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] shrink-0 disabled:opacity-50"
                    >
                      {editingMsg ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleStartVoiceRecord()}
                    aria-label="Record voice message"
                    title="Record voice message"
                    className="w-10 h-10 rounded-full grid place-items-center text-white bg-gradient-to-r from-[#2AABEE] to-[#229ED9] shrink-0 disabled:opacity-50"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
              </form>
            </>
          )}
        </div>

        {/* Slide-over Chat Info & Shared Media Drawer */}
        {showInfoDrawer && activePeer && (
          <ChatInfoDrawer
            accountUid={accountUid}
            chatInfo={chatInfo}
            activePeer={activePeer}
            loading={chatInfoLoading}
            activeTopicId={activeTopicId}
            mediaFilter={mediaFilter}
            onChangeMediaFilter={setMediaFilter}
            onSelectTopic={handleSelectTopic}
            onToggleMute={() => void handleToggleMute()}
            onJumpToMessage={jumpToMessage}
            onClose={() => setShowInfoDrawer(false)}
            getToken={getIdToken}
          />
        )}
      </section>

      {/* Modals */}
      {showPollModal && activePeer && (
        <PollCreatorModal
          busy={sending}
          onClose={() => setShowPollModal(false)}
          onSubmit={async (payload) => {
            setSending(true);
            try {
              const sent = await sendTelegramPoll(getIdToken, {
                peerId: activePeer.peerId,
                ...payload,
                replyToMsgId: replyTo?.id,
                topicId: activeTopicId ?? undefined,
              });
              setMessages((prev) => [...prev, sent]);
              setShowPollModal(false);
              setReplyTo(null);
              window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Could not send poll');
            } finally {
              setSending(false);
            }
          }}
        />
      )}

      {showChecklistModal && activePeer && (
        <ChecklistCreatorModal
          busy={sending}
          onClose={() => setShowChecklistModal(false)}
          onSubmit={async (formattedText) => {
            setSending(true);
            try {
              const sent = await sendTelegramMessage(
                getIdToken,
                activePeer.peerId,
                formattedText,
                replyTo?.id,
                activeTopicId ?? undefined
              );
              setMessages((prev) => [...prev, sent]);
              setShowChecklistModal(false);
              setReplyTo(null);
              window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Could not send checklist');
            } finally {
              setSending(false);
            }
          }}
        />
      )}

      {showLocationModal && activePeer && (
        <LocationShareModal
          busy={sending}
          onClose={() => setShowLocationModal(false)}
          onSubmit={async (latitude, longitude) => {
            setSending(true);
            try {
              const sent = await sendTelegramLocation(getIdToken, {
                peerId: activePeer.peerId,
                latitude,
                longitude,
                replyToMsgId: replyTo?.id,
                topicId: activeTopicId ?? undefined,
              });
              setMessages((prev) => [...prev, sent]);
              setShowLocationModal(false);
              setReplyTo(null);
              window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Could not share location');
            } finally {
              setSending(false);
            }
          }}
        />
      )}

      {forwardMsg && activePeer && (
        <ForwardMessageModal
          accountUid={accountUid}
          dialogs={dialogs}
          getToken={getIdToken}
          onClose={() => setForwardMsg(null)}
          onSelectTarget={async (targetPeerId, title) => {
            try {
              await forwardTelegramMessages(getIdToken, activePeer.peerId, targetPeerId, [forwardMsg.id]);
              setForwardMsg(null);
              showToast(`Forwarded to ${title}`);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Forward failed');
            }
          }}
        />
      )}
      {mediaLightbox && (
        <div
          data-testid="telegram-media-lightbox"
          className="fixed inset-0 z-[110] bg-black/90 flex flex-col items-center justify-center p-4 gap-3"
          onClick={() => setMediaLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setMediaLightbox(null)}
            aria-label="Close media viewer"
            className="absolute top-4 end-4 w-10 h-10 rounded-full bg-white/15 text-white grid place-items-center hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="max-w-[92vw] max-h-[82vh] flex flex-col items-center gap-3">
            {mediaLightbox.kind === 'photo' ? (
              <img
                src={mediaLightbox.url}
                alt="Full-screen Telegram photo"
                className="max-w-full max-h-[78vh] rounded-2xl object-contain shadow-2xl"
              />
            ) : (
              <video
                src={mediaLightbox.url}
                controls
                autoPlay
                playsInline
                className="max-w-full max-h-[78vh] rounded-2xl bg-black shadow-2xl"
              />
            )}
            {mediaLightbox.caption && (
              <p className="text-sm text-white/90 max-w-xl text-center">{mediaLightbox.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
