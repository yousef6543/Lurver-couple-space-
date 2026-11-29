import React, { useMemo, useRef, useState } from 'react';
import {
  BookHeart,
  CalendarClock,
  Check,
  Flame,
  Heart,
  ImagePlus,
  Lock,
  Mail,
  MailOpen,
  Mic,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { toIsoDate } from '../utils/spaceLogic';
import {
  CAPSULE_ENVELOPE_TINTS,
  CAPSULE_MOOD_TRIGGERS,
  PARTNER_MOOD_PRESETS,
  computeDailyStreak,
  evaluateCapsuleLock,
  getMoodPreset,
  getPromptForIsoDate,
  isDailyEntryRevealed,
  type CapsuleTriggerType,
  type PartnerMoodId,
  type TimeCapsuleLetter,
} from '../utils/creativeSpaceLogic';

export function CoupleHomeWidgets() {
  const {
    state,
    activePartner,
    peerPartner,
    activeDisplayName,
    pairedPartnerName,
    resolveSlotLabel,
    sendHeartbeatNudge,
    updateMyMood,
    addTimeCapsule,
    openTimeCapsule,
    deleteTimeCapsule,
    answerDailyQuestion,
    addGratitudeNote,
    showToast,
  } = useSpace();

  const todayIso = toIsoDate(new Date());

  // --- 1. Mood & Heartbeat Nudge State ---
  const myMoodStatus = state.moodStatuses?.[activePartner];
  const partnerMoodStatus = state.moodStatuses?.[peerPartner];
  const myMoodPreset = getMoodPreset(myMoodStatus?.moodId);
  const partnerMoodPreset = getMoodPreset(partnerMoodStatus?.moodId);
  const [moodPickerOpen, setMoodPickerOpen] = useState(false);
  const [moodNoteDraft, setMoodNoteDraft] = useState(myMoodStatus?.customNote || '');

  // --- 2. Daily Couple Question & Gratitude Streak ---
  const dailyData = state.dailyQuestions ?? { entries: [], gratitudeNotes: [] };
  const todayPromptMeta = useMemo(() => getPromptForIsoDate(todayIso), [todayIso]);
  const todayEntry = useMemo(
    () => dailyData.entries.find((e) => e.date === todayIso),
    [dailyData.entries, todayIso]
  );
  const myAnswerToday = todayEntry?.answers?.[activePartner]?.text || '';
  const partnerAnswerToday = todayEntry?.answers?.[peerPartner]?.text || '';
  const revealedToday = isDailyEntryRevealed(todayEntry);
  const streakCount = useMemo(
    () => computeDailyStreak(dailyData.entries, todayIso),
    [dailyData.entries, todayIso]
  );
  const [dailyDraft, setDailyDraft] = useState('');
  const [journalOpen, setJournalOpen] = useState(false);
  const [gratitudeInput, setGratitudeInput] = useState('');

  // --- 3. Time-Capsule Letters ("Open When...") ---
  const capsules = state.timeCapsules ?? [];
  const [capsuleComposerOpen, setCapsuleComposerOpen] = useState(false);
  const [viewingCapsule, setViewingCapsule] = useState<TimeCapsuleLetter | null>(null);
  const [unsealingStep, setUnsealingStep] = useState<'sealed' | 'breaking' | 'opened'>('opened');

  const [capTitle, setCapTitle] = useState('');
  const [capBody, setCapBody] = useState('');
  const [capTriggerType, setCapTriggerType] = useState<CapsuleTriggerType>('mood');
  const [capUnlockDate, setCapUnlockDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return toIsoDate(d);
  });
  const [capMoodTrigger, setCapMoodTrigger] = useState<string>(CAPSULE_MOOD_TRIGGERS[0]);
  const [capTint, setCapTint] = useState<string>(CAPSULE_ENVELOPE_TINTS[0]);
  const [capPhotoUrl, setCapPhotoUrl] = useState<string | undefined>(undefined);
  const [capVoiceUrl, setCapVoiceUrl] = useState<string | undefined>(undefined);
  const [capVoiceSec, setCapVoiceSec] = useState<number>(0);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef<number>(0);

  const handleSelectMood = (moodId: PartnerMoodId) => {
    updateMyMood({ moodId, customNote: moodNoteDraft.trim().slice(0, 70) });
    setMoodPickerOpen(false);
    showToast(`Status updated to ${getMoodPreset(moodId).label}`);
  };

  const handleSaveMoodNote = (e: React.FormEvent) => {
    e.preventDefault();
    updateMyMood({ customNote: moodNoteDraft.trim().slice(0, 70) });
    setMoodPickerOpen(false);
    showToast('Status note updated');
  };

  const handleSubmitDailyAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dailyDraft.trim()) return;
    answerDailyQuestion(todayIso, dailyDraft);
    setDailyDraft('');
  };

  const handleAddGratitude = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gratitudeInput.trim()) return;
    addGratitudeNote(gratitudeInput);
    setGratitudeInput('');
  };

  const handleCapsulePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file');
      return;
    }
    if (file.size > 450 * 1024) {
      showToast('Please keep capsule photo under 450 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCapPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleToggleVoiceMemo = async () => {
    if (recordingVoice && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingVoice(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      voiceStartRef.current = Date.now();
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size > 480 * 1024) {
          showToast('Voice memo too long — keep under ~25 seconds');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setCapVoiceUrl(reader.result);
            setCapVoiceSec(Math.max(1, Math.round((Date.now() - voiceStartRef.current) / 1000)));
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = mr;
      mr.start();
      setRecordingVoice(true);
    } catch {
      showToast('Microphone access unavailable');
    }
  };

  const handleSealCapsule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capTitle.trim() || !capBody.trim()) {
      showToast('Please write both a title and letter message');
      return;
    }
    addTimeCapsule({
      title: capTitle.trim().slice(0, 80),
      body: capBody.trim().slice(0, 1500),
      triggerType: capTriggerType,
      unlockDate: capTriggerType === 'date' ? capUnlockDate : undefined,
      moodTrigger: capTriggerType === 'mood' ? capMoodTrigger : undefined,
      photoDataUrl: capPhotoUrl,
      voiceDataUrl: capVoiceUrl,
      voiceDurationSec: capVoiceUrl ? capVoiceSec : undefined,
      envelopeTint: capTint,
    });
    setCapTitle('');
    setCapBody('');
    setCapPhotoUrl(undefined);
    setCapVoiceUrl(undefined);
    setCapVoiceSec(0);
    setCapsuleComposerOpen(false);
  };

  const handleOpenEnvelope = (cap: TimeCapsuleLetter) => {
    const lock = evaluateCapsuleLock(cap, state.anniversaryDate);
    if (!lock.unlocked) {
      showToast(lock.reason);
      return;
    }
    setViewingCapsule(cap);
    if (cap.openedAt) {
      setUnsealingStep('opened');
    } else {
      setUnsealingStep('sealed');
    }
  };

  const handleBreakWaxSeal = () => {
    if (!viewingCapsule) return;
    setUnsealingStep('breaking');
    window.setTimeout(() => {
      openTimeCapsule(viewingCapsule.id);
      setViewingCapsule((prev) => (prev ? { ...prev, openedAt: Date.now(), openedBy: activePartner } : null));
      setUnsealingStep('opened');
    }, 620);
  };

  return (
    <section className="space-y-4">
      {/* Row A: Couple Mood & Status Check-in + "Thinking of You" Heartbeat Nudge */}
      <div
        data-testid="couple-mood-heartbeat-bar"
        className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-3.5 min-w-0">
          {/* My Mood Button */}
          <button
            type="button"
            data-testid="my-mood-trigger"
            onClick={() => {
              setMoodNoteDraft(myMoodStatus?.customNote || '');
              setMoodPickerOpen((v) => !v);
            }}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border text-left transition-colors hover:bg-[var(--soft)]"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <span className="text-xl leading-none" aria-hidden="true">{myMoodPreset.emoji}</span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                {activeDisplayName} · Set status
              </p>
              <p className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }}>
                {myMoodPreset.label}
                {myMoodStatus?.customNote ? ` — ${myMoodStatus.customNote}` : ''}
              </p>
            </div>
          </button>

          {/* Partner Live Status */}
          <div
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border"
            style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
          >
            <span className="text-xl leading-none" aria-hidden="true">
              {partnerMoodStatus ? partnerMoodPreset.emoji : '✨'}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                {pairedPartnerName}
                {partnerMoodStatus?.city ? ` · ${partnerMoodStatus.city}` : ''}
              </p>
              <p className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }}>
                {partnerMoodStatus
                  ? `${partnerMoodPreset.label}${partnerMoodStatus.customNote ? ` — ${partnerMoodStatus.customNote}` : ''}`
                  : 'Waiting for check-in'}
              </p>
            </div>
          </div>
        </div>

        {/* One-Tap "Thinking of You" Heartbeat Nudge */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="heartbeat-nudge-btn"
            onClick={() => sendHeartbeatNudge('Thinking of you — I’m right here')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-extrabold transition-transform active:scale-95 shadow-sm"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            <Heart className="w-4 h-4 fill-current" />
            <span>Thinking of You</span>
          </button>
        </div>
      </div>

      {/* Expandable Mood Picker Drawer */}
      {moodPickerOpen && (
        <div
          data-testid="mood-picker-panel"
          className="surface-card p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Update your live couple status
            </p>
            <button
              type="button"
              onClick={() => setMoodPickerOpen(false)}
              aria-label="Close mood picker"
              className="w-7 h-7 rounded-full grid place-items-center border"
              style={{ borderColor: 'var(--line)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {PARTNER_MOOD_PRESETS.map((preset) => {
              const active = myMoodStatus?.moodId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectMood(preset.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors"
                  style={{
                    background: active ? 'var(--soft)' : 'var(--hero)',
                    borderColor: active ? 'var(--acc)' : 'var(--line)',
                    color: active ? 'var(--acc)' : 'var(--ink)',
                  }}
                >
                  <span>{preset.emoji}</span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSaveMoodNote} className="flex items-center gap-2">
            <input
              type="text"
              value={moodNoteDraft}
              onChange={(e) => setMoodNoteDraft(e.target.value)}
              maxLength={70}
              placeholder="Add a short status note (e.g. 'Making tea, call me in 10m')…"
              aria-label="Custom status note"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border text-xs font-semibold bg-transparent"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-extrabold"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              Save
            </button>
          </form>
        </div>
      )}

      {/* Row B: Daily Couple Question & Gratitude Streak + Time-Capsule Letters ("Open When...") */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily Couple Question & Gratitude Streak */}
        <article data-testid="daily-question-card" className="surface-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em]" style={{ color: 'var(--mut)' }}>
                  Daily Couple Question · {todayPromptMeta.category}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span
                  data-testid="daily-streak-count"
                  className="inline-flex items-center gap-1 text-xs font-extrabold tabular-nums"
                  style={{ color: 'var(--acc)' }}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{streakCount}d streak</span>
                </span>
                <button
                  type="button"
                  onClick={() => setJournalOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold underline-offset-2 hover:underline"
                  style={{ color: 'var(--mut)' }}
                >
                  <BookHeart className="w-3.5 h-3.5" />
                  <span>Journal</span>
                </button>
              </div>
            </div>

            <p className="text-base sm:text-lg font-extrabold leading-snug" style={{ color: 'var(--ink)' }}>
              “{todayPromptMeta.prompt}”
            </p>

            {revealedToday ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="p-3 rounded-2xl border" style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                    {activeDisplayName}
                  </p>
                  <p className="text-sm font-medium mt-1 leading-relaxed" style={{ color: 'var(--ink)' }}>
                    {myAnswerToday}
                  </p>
                </div>
                <div className="p-3 rounded-2xl border" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                    {pairedPartnerName}
                  </p>
                  <p className="text-sm font-medium mt-1 leading-relaxed" style={{ color: 'var(--ink)' }}>
                    {partnerAnswerToday}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {myAnswerToday ? (
                  <div className="p-3 rounded-2xl border space-y-1.5" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--ok)' }}>
                      <Check className="w-3.5 h-3.5" />
                      <span>Your answer saved</span>
                    </p>
                    <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                      {myAnswerToday}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitDailyAnswer} className="flex items-center gap-2">
                    <input
                      type="text"
                      data-testid="daily-question-input"
                      value={dailyDraft}
                      onChange={(e) => setDailyDraft(e.target.value)}
                      placeholder="Write your reply (hidden until both answer)…"
                      aria-label="Your answer to today's couple question"
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border text-sm bg-transparent"
                      style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                    <button
                      type="submit"
                      data-testid="daily-question-submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold shrink-0"
                      style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Seal</span>
                    </button>
                  </form>
                )}

                {/* Blurred partner preview until both have replied */}
                <div
                  className="p-3 rounded-2xl border flex items-center justify-between gap-2"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
                      {partnerAnswerToday
                        ? `${pairedPartnerName} answered! Submit yours to unblur side by side.`
                        : `Waiting for ${pairedPartnerName} to answer — replies unlock together.`}
                    </p>
                    {partnerAnswerToday && (
                      <p className="text-sm font-medium mt-1 select-none blur-[5px]" aria-hidden="true">
                        Hidden partner answer until you both reply today
                      </p>
                    )}
                  </div>
                  <Lock className="w-4 h-4 shrink-0 opacity-60" />
                </div>
              </div>
            )}
          </div>
        </article>

        {/* Time-Capsule Letters ("Open When...") */}
        <article data-testid="time-capsules-card" className="surface-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em]" style={{ color: 'var(--mut)' }}>
                  Time-Capsule Letters (“Open When…”)
                </h3>
              </div>
              <button
                type="button"
                data-testid="new-capsule-btn"
                onClick={() => setCapsuleComposerOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Seal Letter</span>
              </button>
            </div>

            {capsules.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-5 text-center space-y-2"
                style={{ borderColor: 'var(--line)', background: 'var(--hero)' }}
              >
                <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                  No sealed letters yet
                </p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--mut)' }}>
                  Write an “Open when you miss me” note, lock a photo for your anniversary, or seal a voice memo for after exams.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[210px] overflow-y-auto pr-0.5">
                {capsules.map((cap) => {
                  const lock = evaluateCapsuleLock(cap, state.anniversaryDate);
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      onClick={() => handleOpenEnvelope(cap)}
                      className="group relative text-left p-3.5 rounded-2xl border transition-all hover:scale-[1.01]"
                      style={{
                        background: 'var(--hero)',
                        borderColor: cap.openedAt ? 'var(--line)' : cap.envelopeTint,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="w-8 h-8 rounded-xl grid place-items-center shrink-0 text-white"
                          style={{ background: cap.envelopeTint }}
                        >
                          {cap.openedAt ? (
                            <MailOpen className="w-4 h-4" />
                          ) : lock.unlocked ? (
                            <Mail className="w-4 h-4" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                          {resolveSlotLabel(cap.author)}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold mt-2.5 truncate" style={{ color: 'var(--ink)' }}>
                        {cap.title}
                      </p>
                      <p className="text-[11px] font-semibold mt-0.5 truncate" style={{ color: 'var(--mut)' }}>
                        {lock.reason}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      </div>

      {/* Modal: Seal New Time-Capsule Letter */}
      {capsuleComposerOpen && (
        <div
          className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCapsuleComposerOpen(false)}
        >
          <div
            data-testid="capsule-composer-modal"
            className="glass-popover w-full max-w-lg rounded-[28px] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold">Seal a Time-Capsule Letter</h3>
                <p className="text-xs font-medium" style={{ color: 'var(--mut)' }}>
                  Locked with a wax seal until the moment arrives
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCapsuleComposerOpen(false)}
                aria-label="Close capsule composer"
                className="w-8 h-8 rounded-full grid place-items-center border"
                style={{ borderColor: 'var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSealCapsule} className="space-y-3.5">
              <input
                type="text"
                data-testid="capsule-title-input"
                value={capTitle}
                onChange={(e) => setCapTitle(e.target.value)}
                placeholder="Envelope label (e.g. Open when you miss me)"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold bg-transparent"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              />

              {/* Unlock Trigger Type */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'mood', label: 'Mood Trigger' },
                    { id: 'date', label: 'Future Date' },
                    { id: 'anniversary', label: 'Anniversary' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCapTriggerType(opt.id)}
                    className="py-2 px-2.5 rounded-xl text-xs font-extrabold border transition-colors"
                    style={{
                      background: capTriggerType === opt.id ? 'var(--soft)' : 'var(--hero)',
                      borderColor: capTriggerType === opt.id ? 'var(--acc)' : 'var(--line)',
                      color: capTriggerType === opt.id ? 'var(--acc)' : 'var(--ink)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {capTriggerType === 'mood' && (
                <div className="flex flex-wrap gap-1.5">
                  {CAPSULE_MOOD_TRIGGERS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setCapMoodTrigger(m);
                        if (!capTitle.trim()) setCapTitle(m);
                      }}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border"
                      style={{
                        background: capMoodTrigger === m ? 'var(--soft)' : 'var(--hero)',
                        borderColor: capMoodTrigger === m ? 'var(--acc)' : 'var(--line)',
                        color: capMoodTrigger === m ? 'var(--acc)' : 'var(--ink)',
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              {capTriggerType === 'date' && (
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                  <input
                    type="date"
                    value={capUnlockDate}
                    onChange={(e) => setCapUnlockDate(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border text-xs font-bold bg-transparent"
                    style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
              )}

              <textarea
                data-testid="capsule-body-input"
                value={capBody}
                onChange={(e) => setCapBody(e.target.value)}
                rows={4}
                required
                placeholder="Write your heartfelt note here…"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent resize-none"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              />

              {/* Optional Photo & Voice Memo */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <ImagePlus className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                  <span>{capPhotoUrl ? 'Photo attached' : 'Add photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCapsulePhotoUpload(e.target.files?.[0])}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void handleToggleVoiceMemo()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border"
                  style={{
                    background: recordingVoice ? 'rgba(225,29,72,0.14)' : 'var(--hero)',
                    borderColor: recordingVoice ? '#e11d48' : 'var(--line)',
                    color: recordingVoice ? '#e11d48' : 'var(--ink)',
                  }}
                >
                  {recordingVoice ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>
                    {recordingVoice
                      ? 'Stop recording'
                      : capVoiceUrl
                        ? `Voice memo (${capVoiceSec}s)`
                        : 'Record voice memo'}
                  </span>
                </button>
              </div>

              {/* Envelope Wax Tint */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--mut)' }}>
                  Wax seal:
                </span>
                {CAPSULE_ENVELOPE_TINTS.map((tint) => (
                  <button
                    key={tint}
                    type="button"
                    onClick={() => setCapTint(tint)}
                    aria-label={`Select seal color ${tint}`}
                    className="w-6 h-6 rounded-full border-2 transition-transform"
                    style={{
                      background: tint,
                      borderColor: capTint === tint ? 'var(--ink)' : 'transparent',
                      transform: capTint === tint ? 'scale(1.15)' : 'scale(1)',
                    }}
                  />
                ))}
              </div>

              <button
                type="submit"
                data-testid="seal-capsule-submit"
                className="w-full py-3 rounded-full text-sm font-extrabold"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                Seal Time-Capsule Envelope
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Wax-Seal Unsealing Animation & Letter Reader */}
      {viewingCapsule && (
        <div
          className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setViewingCapsule(null)}
        >
          <div
            data-testid="capsule-reader-modal"
            className="glass-popover w-full max-w-md rounded-[28px] p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {unsealingStep !== 'opened' ? (
              <div className="py-6 space-y-5">
                <div
                  className={`mx-auto w-24 h-24 rounded-full grid place-items-center text-white shadow-xl transition-all duration-500 ${
                    unsealingStep === 'breaking' ? 'scale-150 opacity-0 rotate-45' : 'scale-100'
                  }`}
                  style={{ background: viewingCapsule.envelopeTint }}
                >
                  <Heart className="w-10 h-10 fill-current" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest" style={{ color: 'var(--mut)' }}>
                    Sealed by {resolveSlotLabel(viewingCapsule.author)}
                  </p>
                  <h3 className="text-xl font-extrabold mt-1">{viewingCapsule.title}</h3>
                </div>
                <button
                  type="button"
                  data-testid="break-wax-seal-btn"
                  onClick={handleBreakWaxSeal}
                  className="px-6 py-3 rounded-full text-sm font-extrabold text-white shadow-md transition-transform active:scale-95"
                  style={{ background: viewingCapsule.envelopeTint }}
                >
                  Tap to Break Wax Seal
                </button>
              </div>
            ) : (
              <div className="text-left space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: viewingCapsule.envelopeTint }}>
                      From {resolveSlotLabel(viewingCapsule.author)}
                    </p>
                    <h3 className="text-lg font-extrabold mt-0.5">{viewingCapsule.title}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        deleteTimeCapsule(viewingCapsule.id);
                        setViewingCapsule(null);
                      }}
                      aria-label="Delete time capsule"
                      className="w-8 h-8 rounded-full grid place-items-center border"
                      style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingCapsule(null)}
                      aria-label="Close letter"
                      className="w-8 h-8 rounded-full grid place-items-center border"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  className="p-4 rounded-2xl border text-sm leading-relaxed whitespace-pre-wrap"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', fontFamily: "'Lora', serif" }}
                >
                  {viewingCapsule.body}
                </div>

                {viewingCapsule.photoDataUrl && (
                  <img
                    src={viewingCapsule.photoDataUrl}
                    alt={viewingCapsule.title}
                    className="w-full max-h-60 object-cover rounded-2xl border"
                    style={{ borderColor: 'var(--line)' }}
                  />
                )}

                {viewingCapsule.voiceDataUrl && (
                  <div className="p-3 rounded-2xl border space-y-1.5" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
                    <p className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
                      Voice Memo
                    </p>
                    <audio controls src={viewingCapsule.voiceDataUrl} className="w-full h-9" />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Keepsake Daily Prompt Journal & Gratitude Notes */}
      {journalOpen && (
        <div
          className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setJournalOpen(false)}
        >
          <div
            className="glass-popover w-full max-w-2xl rounded-[28px] p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold">Keepsake Journal &amp; Gratitude</h3>
                <p className="text-xs font-medium" style={{ color: 'var(--mut)' }}>
                  Every revealed daily prompt &amp; little thank-you saved together
                </p>
              </div>
              <button
                type="button"
                onClick={() => setJournalOpen(false)}
                aria-label="Close keepsake journal"
                className="w-8 h-8 rounded-full grid place-items-center border"
                style={{ borderColor: 'var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGratitude} className="flex items-center gap-2">
              <input
                type="text"
                value={gratitudeInput}
                onChange={(e) => setGratitudeInput(e.target.value)}
                placeholder="Write a quick gratitude note for today…"
                aria-label="Gratitude note"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border text-sm bg-transparent"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl text-xs font-extrabold"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                Add Note
              </button>
            </form>

            {dailyData.gratitudeNotes.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                  Recent Gratitude Notes
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {dailyData.gratitudeNotes.slice(0, 8).map((g) => (
                    <div key={g.id} className="p-3 rounded-2xl border text-xs" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
                      <p className="font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                        {g.text}
                      </p>
                      <p className="text-[10px] font-bold mt-1.5" style={{ color: 'var(--mut)' }}>
                        {resolveSlotLabel(g.author)} · {g.date}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                Daily Prompt Archive ({dailyData.entries.length})
              </p>
              {dailyData.entries.length === 0 ? (
                <p className="text-xs font-medium py-3" style={{ color: 'var(--mut)' }}>
                  Answer today’s question to start your keepsake archive.
                </p>
              ) : (
                dailyData.entries.map((entry) => {
                  const revealed = isDailyEntryRevealed(entry);
                  return (
                    <div key={entry.date} className="p-3.5 rounded-2xl border space-y-2" style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
                        <span>{entry.date}</span>
                        <span>{entry.category}</span>
                      </div>
                      <p className="text-sm font-extrabold">{entry.prompt}</p>
                      {revealed ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div className="p-2.5 rounded-xl border" style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}>
                            <p className="font-extrabold" style={{ color: 'var(--acc)' }}>
                              {resolveSlotLabel('Syasya')}
                            </p>
                            <p className="mt-0.5">{entry.answers.Syasya?.text}</p>
                          </div>
                          <div className="p-2.5 rounded-xl border" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                            <p className="font-extrabold" style={{ color: 'var(--mut)' }}>
                              {resolveSlotLabel('Yousef')}
                            </p>
                            <p className="mt-0.5">{entry.answers.Yousef?.text}</p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs italic" style={{ color: 'var(--mut)' }}>
                          Waiting for both partners to reply to reveal.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
