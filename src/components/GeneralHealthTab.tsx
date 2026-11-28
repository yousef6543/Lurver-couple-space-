import React, { useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  Check,
  Droplet,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  Moon,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { toIsoDate } from '../utils/spaceLogic';
import {
  GENERAL_SYMPTOM_OPTIONS,
  GENERAL_WELLNESS_MOODS,
  createEmptyGeneralHealthPersonalData,
  type GeneralHealthPersonalData,
  type GeneralVitalEntry,
} from '../utils/healthCareLogic';

function formatShortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function GeneralHealthTab() {
  const { accountProfile, pairStatus, updateAccountProfile } = useAuth();
  const {
    state,
    activePartner,
    peerPartner,
    activeDisplayName,
    pairedPartnerName,
    isPaired,
    updateHealth,
    showToast,
  } = useSpace();

  const todayIso = toIsoDate(new Date());
  const [personTab, setPersonTab] = useState<'mine' | 'partner'>('mine');
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const myEnabled = Boolean(accountProfile?.preferences?.generalHealthEnabled);
  const myShared = Boolean(accountProfile?.preferences?.shareGeneralHealthWithPartner);
  const partnerShared = Boolean(
    isPaired &&
      pairStatus?.partner?.preferences?.generalHealthEnabled &&
      pairStatus?.partner?.preferences?.shareGeneralHealthWithPartner
  );

  const myData: GeneralHealthPersonalData = useMemo(
    () => state.health.generalHealthBySlot?.[activePartner] ?? createEmptyGeneralHealthPersonalData(),
    [state.health.generalHealthBySlot, activePartner]
  );

  const partnerData: GeneralHealthPersonalData = useMemo(
    () => state.health.generalHealthBySlot?.[peerPartner] ?? createEmptyGeneralHealthPersonalData(),
    [state.health.generalHealthBySlot, peerPartner]
  );

  // Daily check-in form state
  const [energyLevel, setEnergyLevel] = useState(4);
  const [mood, setMood] = useState<string>('Calm');
  const [sleepHours, setSleepHours] = useState('7.5');
  const [hydrationGlasses, setHydrationGlasses] = useState(4);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [note, setNote] = useState('');

  // Medication form state
  const [showAddMed, setShowAddMed] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('08:00 AM');

  // Appointment form state
  const [showAddAppt, setShowAddAppt] = useState(false);
  const [apptTitle, setApptTitle] = useState('');
  const [apptDate, setApptDate] = useState(todayIso);
  const [apptTime, setApptTime] = useState('10:00 AM');
  const [apptLocation, setApptLocation] = useState('');
  const [apptNotes, setApptNotes] = useState('');

  // Vital form state
  const [vitalLabel, setVitalLabel] = useState<GeneralVitalEntry['label']>('Weight (kg)');
  const [vitalValue, setVitalValue] = useState('');
  const [vitalNote, setVitalNote] = useState('');

  const handleToggleEnabled = async (next: boolean) => {
    setSavingPrivacy(true);
    try {
      const res = await updateAccountProfile({
        preferences: next
          ? { generalHealthEnabled: true }
          : { generalHealthEnabled: false, shareGeneralHealthWithPartner: false },
      });
      if (res.ok) {
        showToast(next ? 'Health & Wellness enabled' : 'Health & Wellness turned off');
      } else if (res.error) {
        showToast(res.error);
      }
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleToggleShare = async (next: boolean) => {
    setSavingPrivacy(true);
    try {
      const res = await updateAccountProfile({
        preferences: next
          ? { generalHealthEnabled: true, shareGeneralHealthWithPartner: true }
          : { shareGeneralHealthWithPartner: false },
      });
      if (res.ok) {
        showToast(
          next
            ? `Sharing your Health & Wellness with ${pairedPartnerName}`
            : 'Your Health & Wellness is now private'
        );
      } else if (res.error) {
        showToast(res.error);
      }
    } finally {
      setSavingPrivacy(false);
    }
  };

  const mutateMyHealth = (
    updater: (prev: GeneralHealthPersonalData) => GeneralHealthPersonalData,
    headline: string,
    detail: string
  ) => {
    updateHealth(
      (prev) => {
        const current = prev.generalHealthBySlot?.[activePartner] ?? createEmptyGeneralHealthPersonalData();
        const nextMine = { ...updater(current), updatedAt: Date.now() };
        return {
          ...prev,
          generalHealthBySlot: {
            ...(prev.generalHealthBySlot ?? {}),
            [activePartner]: nextMine,
          },
        };
      },
      { hub: 'general', headline, detail }
    );
  };

  const handleSaveCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSleep = Math.max(0, Math.min(16, Number.parseFloat(sleepHours) || 0));
    mutateMyHealth(
      (prev) => ({
        ...prev,
        checkIns: [
          {
            id: `gci_${Date.now().toString(36)}`,
            date: todayIso,
            energyLevel,
            mood,
            sleepHours: Math.round(parsedSleep * 10) / 10,
            hydrationGlasses,
            symptoms,
            note: note.trim(),
            createdAt: Date.now(),
          },
          ...prev.checkIns,
        ].slice(0, 60),
      }),
      `${activeDisplayName} logged a daily wellness check-in`,
      `${mood} · Energy ${energyLevel}/5 · Sleep ${parsedSleep}h`
    );
    setSymptoms([]);
    setNote('');
    showToast('Wellness check-in saved');
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const trimmed = medName.trim();
    mutateMyHealth(
      (prev) => ({
        ...prev,
        medications: [
          ...prev.medications,
          {
            id: `gmed_${Date.now().toString(36)}`,
            name: trimmed,
            dosage: medDosage.trim() || 'Daily',
            scheduleTime: medTime.trim() || 'Morning',
            takenDates: [],
          },
        ],
      }),
      `${activeDisplayName} added “${trimmed}”`,
      `${medTime.trim() || 'Morning'} · ${medDosage.trim() || 'Daily'}`
    );
    setMedName('');
    setMedDosage('');
    setShowAddMed(false);
    showToast('Medication added');
  };

  const handleToggleMedication = (medId: string) => {
    const target = myData.medications.find((m) => m.id === medId);
    const wasTaken = target?.takenDates.includes(todayIso) ?? false;
    mutateMyHealth(
      (prev) => ({
        ...prev,
        medications: prev.medications.map((m) => {
          if (m.id !== medId) return m;
          const nextTaken = m.takenDates.includes(todayIso)
            ? m.takenDates.filter((d) => d !== todayIso)
            : [...m.takenDates, todayIso];
          return { ...m, takenDates: nextTaken };
        }),
      }),
      `${activeDisplayName} ${wasTaken ? 'unchecked' : 'took'} ${target?.name || 'medication'}`,
      `Health & Wellness · ${formatShortDate(todayIso)}`
    );
  };

  const handleAddAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim() || !apptDate) return;
    const trimmed = apptTitle.trim();
    mutateMyHealth(
      (prev) => ({
        ...prev,
        appointments: [
          ...prev.appointments,
          {
            id: `gappt_${Date.now().toString(36)}`,
            title: trimmed,
            date: apptDate,
            time: apptTime.trim() || 'TBD',
            location: apptLocation.trim() || 'Clinic',
            notes: apptNotes.trim(),
          },
        ].sort((a, b) => a.date.localeCompare(b.date)),
      }),
      `${activeDisplayName} added a doctor visit`,
      `${trimmed} · ${formatShortDate(apptDate)}`
    );
    setApptTitle('');
    setApptLocation('');
    setApptNotes('');
    setShowAddAppt(false);
    showToast('Visit added');
  };

  const handleAddVital = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vitalValue.trim()) return;
    const cleanedVal = vitalValue.trim();
    mutateMyHealth(
      (prev) => ({
        ...prev,
        vitals: [
          {
            id: `gvit_${Date.now().toString(36)}`,
            date: todayIso,
            label: vitalLabel,
            value: cleanedVal,
            note: vitalNote.trim() || undefined,
            createdAt: Date.now(),
          },
          ...prev.vitals,
        ].slice(0, 40),
      }),
      `${activeDisplayName} logged ${vitalLabel}`,
      `${cleanedVal} on ${formatShortDate(todayIso)}`
    );
    setVitalValue('');
    setVitalNote('');
    showToast(`${vitalLabel} saved`);
  };

  const renderPartnerReadOnly = () => {
    if (!isPaired) {
      return (
        <section className="surface-card p-6 sm:p-8 text-center space-y-2.5" data-testid="partner-general-unpaired">
          <Lock className="w-7 h-7 mx-auto" style={{ color: 'var(--mut)' }} />
          <h3 className="text-lg font-extrabold">No partner paired yet</h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--mut)' }}>
            Pair 1-to-1 with your partner in Settings. If they choose to share their Health &amp; Wellness log, you’ll see it here.
          </p>
        </section>
      );
    }

    if (!partnerShared) {
      return (
        <section className="surface-card p-6 sm:p-8 text-center space-y-2.5" data-testid="partner-general-private">
          <EyeOff className="w-7 h-7 mx-auto" style={{ color: 'var(--mut)' }} />
          <h3 className="text-lg font-extrabold">{pairedPartnerName}’s Health &amp; Wellness is private</h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--mut)' }}>
            Sharing is optional. {pairedPartnerName} hasn’t enabled sharing for their Health &amp; Wellness log yet.
          </p>
        </section>
      );
    }

    const latestCheckIn = partnerData.checkIns[0];
    const hasAnyData =
      partnerData.checkIns.length > 0 ||
      partnerData.medications.length > 0 ||
      partnerData.appointments.length > 0 ||
      partnerData.vitals.length > 0;

    if (!hasAnyData) {
      return (
        <section className="surface-card p-6 sm:p-8 text-center space-y-2">
          <HeartPulse className="w-7 h-7 mx-auto" style={{ color: 'var(--acc)' }} />
          <h3 className="text-lg font-extrabold">{pairedPartnerName} hasn’t logged anything yet</h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--mut)' }}>
            When {pairedPartnerName} logs a daily wellness check-in, medication, or visit, it will appear here automatically.
          </p>
        </section>
      );
    }

    return (
      <div className="space-y-5" data-testid="partner-general-shared-view">
        {latestCheckIn && (
          <section className="surface-hero p-5 sm:p-6 space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--mut)' }}>
              {pairedPartnerName}’s Latest Check-In · {formatShortDate(latestCheckIn.date)}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl font-extrabold">{latestCheckIn.mood}</span>
              <span className="glass-pill px-3 py-1 rounded-full text-xs font-bold">
                Energy {latestCheckIn.energyLevel}/5
              </span>
              <span className="glass-pill px-3 py-1 rounded-full text-xs font-bold">
                Sleep {latestCheckIn.sleepHours}h
              </span>
              <span className="glass-pill px-3 py-1 rounded-full text-xs font-bold">
                Water {latestCheckIn.hydrationGlasses} glasses
              </span>
            </div>
            {latestCheckIn.symptoms.length > 0 && (
              <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                Noted: {latestCheckIn.symptoms.join(' · ')}
              </p>
            )}
            {latestCheckIn.note && <p className="text-sm italic">“{latestCheckIn.note}”</p>}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="surface-card p-5 space-y-3">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Pill className="w-4 h-4" style={{ color: 'var(--acc)' }} />
              <span>{pairedPartnerName}’s Medications &amp; Supplements</span>
            </h3>
            {partnerData.medications.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--mut)' }}>
                No medications logged.
              </p>
            ) : (
              <ul className="space-y-2">
                {partnerData.medications.map((m) => {
                  const taken = m.takenDates.includes(todayIso);
                  return (
                    <li
                      key={m.id}
                      className="p-3 rounded-[14px] border flex items-center justify-between gap-2 text-xs"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      <div>
                        <p className="font-bold text-sm">{m.name}</p>
                        <p style={{ color: 'var(--mut)' }}>
                          {m.scheduleTime} · {m.dosage}
                        </p>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full font-bold"
                        style={{
                          background: taken ? 'var(--soft)' : 'var(--card)',
                          color: taken ? 'var(--ok)' : 'var(--mut)',
                        }}
                      >
                        {taken ? 'Taken today' : 'Pending'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="surface-card p-5 space-y-3">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Stethoscope className="w-4 h-4" style={{ color: 'var(--acc)' }} />
              <span>{pairedPartnerName}’s Upcoming Visits &amp; Vitals</span>
            </h3>
            {partnerData.appointments.length === 0 && partnerData.vitals.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--mut)' }}>
                No visits or vitals shared yet.
              </p>
            ) : (
              <div className="space-y-3">
                {partnerData.appointments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-[14px] border text-xs"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                  >
                    <p className="font-bold text-sm">{a.title}</p>
                    <p style={{ color: 'var(--mut)' }}>
                      {formatShortDate(a.date)} · {a.time} · {a.location}
                    </p>
                  </div>
                ))}
                {partnerData.vitals.slice(0, 5).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between px-3 py-2 rounded-[12px] border text-xs"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                  >
                    <span className="font-bold">
                      {v.label}: {v.value}
                    </span>
                    <span style={{ color: 'var(--mut)' }}>{formatShortDate(v.date)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="general-health-tab">
      {/* Privacy & Settings Control Bar */}
      <section
        data-testid="general-health-settings"
        className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-pill inline-flex items-center gap-1 p-1 rounded-full">
            <button
              type="button"
              data-testid="general-view-mine"
              onClick={() => setPersonTab('mine')}
              className="px-4 py-1.5 rounded-full text-xs font-extrabold transition-all min-h-[36px]"
              style={{
                background: personTab === 'mine' ? 'var(--acc)' : 'transparent',
                color: personTab === 'mine' ? 'var(--acc-ink)' : 'var(--ink)',
              }}
            >
              My Wellness ({activeDisplayName})
            </button>
            <button
              type="button"
              data-testid="general-view-partner"
              onClick={() => setPersonTab('partner')}
              className="px-4 py-1.5 rounded-full text-xs font-extrabold transition-all min-h-[36px]"
              style={{
                background: personTab === 'partner' ? 'var(--acc)' : 'transparent',
                color: personTab === 'partner' ? 'var(--acc-ink)' : 'var(--ink)',
              }}
            >
              {pairedPartnerName} · Shared
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={savingPrivacy}
            data-testid="toggle-general-enabled"
            aria-pressed={myEnabled}
            onClick={() => void handleToggleEnabled(!myEnabled)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border min-h-[36px] transition-colors"
            style={{
              background: myEnabled ? 'var(--soft)' : 'var(--wall)',
              borderColor: myEnabled ? 'var(--acc)' : 'var(--line)',
              color: myEnabled ? 'var(--acc)' : 'var(--ink)',
            }}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{myEnabled ? 'Wellness tracker: On' : 'Wellness tracker: Off'}</span>
          </button>

          <button
            type="button"
            disabled={savingPrivacy}
            data-testid="toggle-general-share"
            aria-pressed={myShared}
            onClick={() => void handleToggleShare(!myShared)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border min-h-[36px] transition-colors"
            style={{
              background: myShared ? 'var(--soft)' : 'var(--wall)',
              borderColor: myShared ? 'var(--acc)' : 'var(--line)',
              color: myShared ? 'var(--acc)' : 'var(--ink)',
            }}
          >
            {myShared ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>
              {myShared ? `Shared with ${pairedPartnerName}` : 'Private (only you)'}
            </span>
          </button>
        </div>
      </section>

      {personTab === 'partner' ? (
        renderPartnerReadOnly()
      ) : !myEnabled ? (
        <section
          data-testid="general-health-optin-card"
          className="surface-hero p-7 sm:p-9 text-center space-y-4"
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border"
            style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
          >
            <HeartPulse className="w-6 h-6" style={{ color: 'var(--acc)' }} />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-2xl font-extrabold tracking-tight">
              Health &amp; Wellness is optional
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--mut)' }}>
              No health data has been collected yet. Turn it on anytime to log daily energy, sleep, hydration, medications, doctor visits, and vitals — for both men and women. Everything stays private unless you choose to share it with {pairedPartnerName}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={savingPrivacy}
              data-testid="enable-general-health-btn"
              onClick={() => void handleToggleEnabled(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-extrabold shadow-sm min-h-[44px]"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <HeartPulse className="w-4 h-4" />
              <span>Enable Health &amp; Wellness</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-5" data-testid="general-health-workspace">
          {/* Top Row: Daily Check-In + Recent Check-Ins */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">Daily Wellness Check-In</h3>
                <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                  Track how you feel today · {myShared ? `Synced with ${pairedPartnerName}` : 'Private to your account'}
                </p>
              </div>

              <form onSubmit={handleSaveCheckIn} className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                    Mood
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {GENERAL_WELLNESS_MOODS.map((m) => {
                      const active = mood === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMood(m)}
                          aria-pressed={active}
                          className="px-3 py-1.5 rounded-[12px] text-xs font-bold border min-h-[34px]"
                          style={{
                            background: active ? 'var(--soft)' : 'transparent',
                            borderColor: active ? 'var(--acc)' : 'var(--line)',
                            color: active ? 'var(--acc)' : 'var(--ink)',
                          }}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="gen-energy" className="flex justify-between text-xs font-bold mb-1">
                      <span>Energy</span>
                      <span className="tabular-nums" style={{ color: 'var(--acc)' }}>
                        {energyLevel}/5
                      </span>
                    </label>
                    <input
                      id="gen-energy"
                      type="range"
                      min={1}
                      max={5}
                      value={energyLevel}
                      onChange={(e) => setEnergyLevel(Number(e.target.value))}
                      className="w-full accent-[var(--acc)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="gen-sleep" className="flex items-center gap-1 text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                      <Moon className="w-3.5 h-3.5" /> Sleep (hrs)
                    </label>
                    <input
                      id="gen-sleep"
                      type="number"
                      step="0.5"
                      min="0"
                      max="16"
                      value={sleepHours}
                      onChange={(e) => setSleepHours(e.target.value)}
                      className="w-full px-3 py-2 rounded-[12px] border text-sm tabular-nums"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="gen-water" className="flex items-center gap-1 text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                      <Droplet className="w-3.5 h-3.5" /> Water (glasses)
                    </label>
                    <input
                      id="gen-water"
                      type="number"
                      min="0"
                      max="16"
                      value={hydrationGlasses}
                      onChange={(e) => setHydrationGlasses(Math.max(0, Math.min(16, Number(e.target.value) || 0)))}
                      className="w-full px-3 py-2 rounded-[12px] border text-sm tabular-nums"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                    Symptoms or notes
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {GENERAL_SYMPTOM_OPTIONS.map((sym) => {
                      const active = symptoms.includes(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() =>
                            setSymptoms((prev) =>
                              prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym]
                            )
                          }
                          aria-pressed={active}
                          className="px-2.5 py-1.5 rounded-[10px] text-xs font-bold border min-h-[32px]"
                          style={{
                            background: active ? 'var(--soft)' : 'transparent',
                            borderColor: active ? 'var(--acc)' : 'var(--line)',
                            color: active ? 'var(--acc)' : 'var(--ink)',
                          }}
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional daily note..."
                    aria-label="Wellness note"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[14px] border text-sm"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <button
                    type="submit"
                    data-testid="save-general-checkin-btn"
                    className="px-4 py-2.5 rounded-[14px] text-xs font-extrabold min-h-[42px] shrink-0"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Save Check-In
                  </button>
                </div>
              </form>
            </section>

            {/* Recent Check-In History */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                  <Activity className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                  <span>Recent Check-Ins</span>
                </h3>
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--mut)' }}>
                  {myData.checkIns.length} logged
                </span>
              </div>

              {myData.checkIns.length === 0 ? (
                <div
                  className="p-6 rounded-[18px] border text-center space-y-1.5"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <p className="text-sm font-bold">No check-ins recorded yet</p>
                  <p className="text-xs" style={{ color: 'var(--mut)' }}>
                    Log your first daily wellness check-in to start building your personal health journal.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {myData.checkIns.map((ci) => (
                    <div
                      key={ci.id}
                      className="p-3.5 rounded-[16px] border space-y-1 text-xs"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>
                          {formatShortDate(ci.date)} · {ci.mood} · Energy {ci.energyLevel}/5 · Sleep {ci.sleepHours}h · Water {ci.hydrationGlasses}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            mutateMyHealth(
                              (prev) => ({
                                ...prev,
                                checkIns: prev.checkIns.filter((x) => x.id !== ci.id),
                              }),
                              `${activeDisplayName} removed a wellness check-in`,
                              formatShortDate(ci.date)
                            )
                          }
                          aria-label={`Delete check-in from ${ci.date}`}
                          className="p-1"
                          style={{ color: 'var(--mut)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {ci.symptoms.length > 0 && (
                        <p style={{ color: 'var(--mut)' }}>{ci.symptoms.join(' · ')}</p>
                      )}
                      {ci.note && <p className="italic text-sm">“{ci.note}”</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Second Row: Medications, Visits & Vitals */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Medications & Supplements */}
            <section className="surface-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Pill className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                  <span>Medications &amp; Supplements</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddMed((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-xs font-bold border"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {showAddMed && (
                <form onSubmit={handleAddMedication} className="space-y-2 p-3 rounded-[14px] border" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Name (e.g. Vitamin D)"
                    className="w-full px-3 py-2 rounded-[10px] border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      placeholder="Dosage"
                      className="px-3 py-2 rounded-[10px] border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                    <input
                      type="text"
                      value={medTime}
                      onChange={(e) => setMedTime(e.target.value)}
                      placeholder="Time"
                      className="px-3 py-2 rounded-[10px] border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-[10px] text-xs font-extrabold"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Save
                  </button>
                </form>
              )}

              {myData.medications.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  No medications or supplements added yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {myData.medications.map((med) => {
                    const taken = med.takenDates.includes(todayIso);
                    return (
                      <div
                        key={med.id}
                        className="p-3 rounded-[14px] border flex items-center justify-between gap-2"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleMedication(med.id)}
                          aria-pressed={taken}
                          className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                        >
                          <span
                            className="w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 mt-0.5"
                            style={{
                              background: taken ? 'var(--ok)' : 'var(--card)',
                              borderColor: taken ? 'var(--ok)' : 'var(--line)',
                              color: '#ffffff',
                            }}
                          >
                            {taken && <Check className="w-3 h-3" />}
                          </span>
                          <div className="min-w-0">
                            <p className={`text-sm font-bold truncate ${taken ? 'line-through opacity-70' : ''}`}>
                              {med.name}
                            </p>
                            <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                              {med.scheduleTime} · {med.dosage}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateMyHealth(
                              (prev) => ({
                                ...prev,
                                medications: prev.medications.filter((m) => m.id !== med.id),
                              }),
                              `${activeDisplayName} removed ${med.name}`,
                              'Medications list updated'
                            )
                          }
                          aria-label={`Delete ${med.name}`}
                          className="p-1.5"
                          style={{ color: 'var(--mut)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Doctor & Clinic Visits */}
            <section className="surface-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Calendar className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                  <span>Doctor Visits</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddAppt((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-xs font-bold border"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {showAddAppt && (
                <form onSubmit={handleAddAppointment} className="space-y-2 p-3 rounded-[14px] border" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                  <input
                    type="text"
                    required
                    value={apptTitle}
                    onChange={(e) => setApptTitle(e.target.value)}
                    placeholder="Visit title (e.g. Annual checkup)"
                    className="w-full px-3 py-2 rounded-[10px] border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      required
                      value={apptDate}
                      onChange={(e) => setApptDate(e.target.value)}
                      className="px-3 py-2 rounded-[10px] border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                    <input
                      type="text"
                      value={apptTime}
                      onChange={(e) => setApptTime(e.target.value)}
                      placeholder="10:00 AM"
                      className="px-3 py-2 rounded-[10px] border text-xs"
                      style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                  <input
                    type="text"
                    value={apptLocation}
                    onChange={(e) => setApptLocation(e.target.value)}
                    placeholder="Clinic / doctor"
                    className="w-full px-3 py-2 rounded-[10px] border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <input
                    type="text"
                    value={apptNotes}
                    onChange={(e) => setApptNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="w-full px-3 py-2 rounded-[10px] border text-xs"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-[10px] text-xs font-extrabold"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Save Visit
                  </button>
                </form>
              )}

              {myData.appointments.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  No upcoming doctor visits scheduled.
                </p>
              ) : (
                <div className="space-y-2">
                  {myData.appointments.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-[14px] border flex items-start justify-between gap-2 text-xs"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate">{a.title}</p>
                        <p style={{ color: 'var(--mut)' }}>
                          {formatShortDate(a.date)} · {a.time}
                        </p>
                        <p style={{ color: 'var(--mut)' }}>{a.location}</p>
                        {a.notes && <p className="italic mt-0.5">{a.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          mutateMyHealth(
                            (prev) => ({
                              ...prev,
                              appointments: prev.appointments.filter((x) => x.id !== a.id),
                            }),
                            `${activeDisplayName} removed a visit`,
                            a.title
                          )
                        }
                        aria-label={`Delete visit ${a.title}`}
                        className="p-1.5"
                        style={{ color: 'var(--mut)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Personal Vitals */}
            <section className="surface-card p-5 space-y-4">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Stethoscope className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <span>Personal Vitals</span>
              </h3>

              <form onSubmit={handleAddVital} className="space-y-2">
                <select
                  value={vitalLabel}
                  onChange={(e) => setVitalLabel(e.target.value as GeneralVitalEntry['label'])}
                  aria-label="Vital metric"
                  className="w-full px-3 py-2 rounded-[12px] border text-xs font-bold"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <option value="Weight (kg)">Weight (kg)</option>
                  <option value="Temperature (°C)">Temperature (°C)</option>
                  <option value="Blood Pressure">Blood Pressure</option>
                  <option value="Heart Rate (bpm)">Heart Rate (bpm)</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={vitalValue}
                    onChange={(e) => setVitalValue(e.target.value)}
                    placeholder={
                      vitalLabel === 'Blood Pressure'
                        ? 'e.g. 120/80'
                        : vitalLabel === 'Heart Rate (bpm)'
                          ? 'e.g. 72'
                          : vitalLabel === 'Temperature (°C)'
                            ? 'e.g. 36.7'
                            : 'e.g. 68.5'
                    }
                    aria-label="Vital value"
                    className="flex-1 min-w-0 px-3 py-2 rounded-[12px] border text-xs tabular-nums"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-[12px] text-xs font-extrabold shrink-0"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Log
                  </button>
                </div>
                <input
                  type="text"
                  value={vitalNote}
                  onChange={(e) => setVitalNote(e.target.value)}
                  placeholder="Optional note"
                  aria-label="Vital note"
                  className="w-full px-3 py-1.5 rounded-[12px] border text-xs"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </form>

              {myData.vitals.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  No vitals logged yet.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                  {myData.vitals.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] border text-xs"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {v.label}: {v.value}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                          {formatShortDate(v.date)}
                          {v.note ? ` · ${v.note}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          mutateMyHealth(
                            (prev) => ({
                              ...prev,
                              vitals: prev.vitals.filter((x) => x.id !== v.id),
                            }),
                            `${activeDisplayName} removed a vital log`,
                            v.label
                          )
                        }
                        aria-label={`Delete vital ${v.label}`}
                        className="p-1"
                        style={{ color: 'var(--mut)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
