import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  ClipboardList,
  Droplet,
  Edit3,
  HeartHandshake,
  Music2,
  PhoneCall,
  Pill,
  Plus,
  Send,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { formatScratchpadTimestamp, toIsoDate, type PartnerName } from '../utils/spaceLogic';
import {
  CANCER_SIDE_EFFECT_OPTIONS,
  CARE_STATUS_SIGNALS,
  clampNumericVital,
  computeMedicationProgressForDate,
  getCareStatusMeta,
  toggleMedicationTakenForDate,
  type CareAppointment,
  type CareStatusSignalId,
} from '../utils/healthCareLogic';

const QUICK_COMFORT_GESTURES = [
  'Sending strength, warmth, and love today — zero pressure to reply.',
  'Gentle reminder to take a small sip of water and rest your eyes.',
  'I’m here on standby whenever you want a quiet voice call.',
  'Let’s put on calm tracks in the Music Room together when you’re ready.',
];

const APPOINTMENT_CATEGORY_LABELS: Record<CareAppointment['category'], string> = {
  chemo: 'Treatment',
  lab: 'Lab / Blood work',
  scan: 'Imaging / Scan',
  consult: 'Oncology Consult',
  followup: 'Follow-up',
};

function formatShortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function CancerCareTab() {
  const {
    state,
    activePartner,
    activeDisplayName,
    resolveSlotLabel,
    updateHealth,
    addEvent,
    openRooms,
    showToast,
  } = useSpace();
  const care = state.health.cancerCare;
  const todayIso = toIsoDate(new Date());

  const patientPartner: PartnerName = care.patientPartner;
  const caregiverPartner: PartnerName = patientPartner === 'Syasya' ? 'Yousef' : 'Syasya';
  const patientLabel = resolveSlotLabel(patientPartner);
  const caregiverLabel = resolveSlotLabel(caregiverPartner);

  const [roleView, setRoleView] = useState<'patient' | 'caregiver'>(
    activePartner === patientPartner ? 'patient' : 'caregiver'
  );

  useEffect(() => {
    setRoleView(activePartner === care.patientPartner ? 'patient' : 'caregiver');
  }, [activePartner, care.patientPartner]);

  const activeStatus = useMemo(() => getCareStatusMeta(care.currentSignal), [care.currentSignal]);
  const medProgress = useMemo(
    () => computeMedicationProgressForDate(care.medications, todayIso),
    [care.medications, todayIso]
  );

  const todayHydration = care.hydrationTodayDate === todayIso ? care.hydrationTodayCount : 0;
  const hydrationPct = Math.min(100, Math.round((todayHydration / Math.max(1, care.hydrationGoalGlasses)) * 100));

  // Support feed message draft
  const [supportDraft, setSupportDraft] = useState('');

  // Symptom log form state
  const [energyLevel, setEnergyLevel] = useState(3);
  const [painLevel, setPainLevel] = useState(2);
  const [nauseaLevel, setNauseaLevel] = useState(1);
  const [tempInput, setTempInput] = useState('');
  const [sideEffects, setSideEffects] = useState<string[]>([]);
  const [symptomNote, setSymptomNote] = useState('');
  const [symptomError, setSymptomError] = useState<string | null>(null);

  // Add medication form state
  const [showAddMed, setShowAddMed] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('08:00 AM');
  const [medPurpose, setMedPurpose] = useState('');

  // Add appointment form state
  const [showAddAppt, setShowAddAppt] = useState(false);
  const [apptTitle, setApptTitle] = useState('');
  const [apptCategory, setApptCategory] = useState<CareAppointment['category']>('consult');
  const [apptDate, setApptDate] = useState(todayIso);
  const [apptTime, setApptTime] = useState('10:00 AM');
  const [apptLocation, setApptLocation] = useState('');
  const [apptNotes, setApptNotes] = useState('');

  // Doctor question form state
  const [questionDraft, setQuestionDraft] = useState('');

  // Care team editing state
  const [editingTeam, setEditingTeam] = useState(false);
  const [teamDraft, setTeamDraft] = useState(care.careTeam);
  useEffect(() => {
    setTeamDraft(care.careTeam);
  }, [care.careTeam]);

  const handleSwapRoles = () => {
    const nextPatient: PartnerName = patientPartner === 'Syasya' ? 'Yousef' : 'Syasya';
    const nextPatientLabel = resolveSlotLabel(nextPatient);
    const nextCaregiverLabel = resolveSlotLabel(patientPartner);
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          patientPartner: nextPatient,
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} updated care roles`,
        detail: `${nextPatientLabel} (Patient) · ${nextCaregiverLabel} (Caregiver)`,
      }
    );
    showToast(`Care roles updated: ${nextPatientLabel} (Patient) · ${nextCaregiverLabel} (Caregiver)`);
  };

  const handleSelectSignal = (signalId: CareStatusSignalId) => {
    const meta = getCareStatusMeta(signalId);
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          currentSignal: signalId,
          signalUpdatedAt: Date.now(),
          signalUpdatedBy: activePartner,
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} updated care check-in`,
        detail: meta.label,
      }
    );
    showToast(`Status updated: ${meta.label}`);
  };

  const handleAdjustHydration = (delta: number) => {
    const next = Math.max(0, Math.min(20, todayHydration + delta));
    if (next === todayHydration) return;
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          hydrationTodayDate: todayIso,
          hydrationTodayCount: next,
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} updated hydration`,
        detail: `${next} of ${care.hydrationGoalGlasses} glasses today`,
      }
    );
  };

  const handlePostSupportMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          supportFeed: [
            {
              id: `csup_${Date.now().toString(36)}`,
              sender: activePartner,
              role: roleView,
              text: trimmed,
              createdAt: Date.now(),
            },
            ...prev.cancerCare.supportFeed,
          ].slice(0, 30),
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} sent a care note`,
        detail: trimmed.slice(0, 72),
      }
    );
    setSupportDraft('');
    showToast('Support note shared');
  };

  const handleLogSymptoms = (e: React.FormEvent) => {
    e.preventDefault();
    let parsedTemp: number | undefined;
    if (tempInput.trim()) {
      const clamped = clampNumericVital(parseFloat(tempInput), 34, 42);
      if (clamped === null) {
        setSymptomError('Temperature must be between 34.0 and 42.0 °C.');
        return;
      }
      parsedTemp = clamped;
    }
    setSymptomError(null);
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          symptomLogs: [
            {
              id: `csym_${Date.now().toString(36)}`,
              date: todayIso,
              loggedBy: activePartner,
              energyLevel,
              painLevel,
              nauseaLevel,
              hydrationGlasses: todayHydration,
              temperatureC: parsedTemp,
              sideEffects,
              note: symptomNote.trim(),
              createdAt: Date.now(),
            },
            ...prev.cancerCare.symptomLogs,
          ].slice(0, 40),
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} logged a daily care check-in`,
        detail: `Energy ${energyLevel}/5 · Pain ${painLevel}/10 · Nausea ${nauseaLevel}/5`,
      }
    );
    setTempInput('');
    setSideEffects([]);
    setSymptomNote('');
    showToast('Symptom check-in saved');
  };

  const handleToggleMedication = (medId: string) => {
    const target = care.medications.find((m) => m.id === medId);
    const wasTaken = target?.takenDates.includes(todayIso) ?? false;
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          medications: prev.cancerCare.medications.map((m) =>
            m.id === medId ? toggleMedicationTakenForDate(m, todayIso) : m
          ),
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} ${wasTaken ? 'unchecked' : 'marked taken'} ${target?.name || 'medication'}`,
        detail: `${target?.scheduleTime || 'Today'} in Medications`,
      }
    );
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const trimmedName = medName.trim();
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          medications: [
            ...prev.cancerCare.medications,
            {
              id: `cmed_${Date.now().toString(36)}`,
              name: trimmedName,
              dosage: medDosage.trim() || 'As prescribed',
              scheduleTime: medTime.trim() || 'Daily',
              purpose: medPurpose.trim() || 'Treatment support',
              takenDates: [],
            },
          ],
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} added medication “${trimmedName}”`,
        detail: `${medTime.trim() || 'Daily'} · ${medDosage.trim() || 'As prescribed'}`,
      }
    );
    setMedName('');
    setMedDosage('');
    setMedPurpose('');
    setShowAddMed(false);
    showToast('Medication added');
  };

  const handleAddAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim() || !apptDate) return;
    const trimmedTitle = apptTitle.trim();
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          appointments: [
            ...prev.cancerCare.appointments,
            {
              id: `capp_${Date.now().toString(36)}`,
              title: trimmedTitle,
              category: apptCategory,
              date: apptDate,
              time: apptTime.trim() || 'TBD',
              location: apptLocation.trim() || 'Treatment center',
              notes: apptNotes.trim(),
            },
          ].sort((a, b) => a.date.localeCompare(b.date)),
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} scheduled “${trimmedTitle}”`,
        detail: `${formatShortDate(apptDate)} · ${apptTime.trim() || 'TBD'}`,
      }
    );
    setApptTitle('');
    setApptLocation('');
    setApptNotes('');
    setShowAddAppt(false);
    showToast('Appointment added');
  };

  const handleSyncAppointmentToCalendar = (appt: CareAppointment) => {
    addEvent({
      title: `Care · ${appt.title}`,
      date: appt.date,
      time: appt.time,
      category: 'plan',
      notes: [appt.location, appt.notes].filter(Boolean).join(' — '),
      createdBy: activePartner,
    });
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = questionDraft.trim();
    if (!trimmed) return;
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          doctorQuestions: [
            {
              id: `cdq_${Date.now().toString(36)}`,
              question: trimmed,
              addedBy: activePartner,
              answered: false,
            },
            ...prev.cancerCare.doctorQuestions,
          ],
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} added a doctor question`,
        detail: trimmed.slice(0, 90),
      }
    );
    setQuestionDraft('');
    showToast('Question added for next visit');
  };

  const handleSaveCareTeam = (e: React.FormEvent) => {
    e.preventDefault();
    updateHealth(
      (prev) => ({
        ...prev,
        cancerCare: {
          ...prev.cancerCare,
          careTeam: {
            oncologist: teamDraft.oncologist.trim(),
            nurseLine: teamDraft.nurseLine.trim(),
            hospital: teamDraft.hospital.trim(),
            pharmacy: teamDraft.pharmacy.trim(),
          },
        },
      }),
      {
        hub: 'cancer',
        headline: `${activeDisplayName} updated Care Team contacts`,
        detail: teamDraft.oncologist.trim() || 'Oncology clinic & nurse line updated',
      }
    );
    setEditingTeam(false);
    showToast('Care team contacts saved');
  };

  const parsedTempNum = parseFloat(tempInput);
  const showFeverNotice = Number.isFinite(parsedTempNum) && parsedTempNum >= 38.0;

  return (
    <div className="space-y-5">
      {/* Role Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="glass-pill inline-flex items-center gap-1 p-1 rounded-full self-start">
          <button
            type="button"
            onClick={() => setRoleView('patient')}
            className="px-4 py-2 rounded-full text-xs font-bold transition-all min-h-[38px]"
            style={{
              background: roleView === 'patient' ? 'var(--acc)' : 'transparent',
              color: roleView === 'patient' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            Patient Check-In ({patientLabel})
          </button>
          <button
            type="button"
            onClick={() => setRoleView('caregiver')}
            className="px-4 py-2 rounded-full text-xs font-bold transition-all min-h-[38px]"
            style={{
              background: roleView === 'caregiver' ? 'var(--acc)' : 'transparent',
              color: roleView === 'caregiver' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            Caregiver Support ({caregiverLabel})
          </button>
        </div>

        <button
          type="button"
          onClick={handleSwapRoles}
          className="glass-pill px-4 py-2 rounded-full text-xs font-bold self-start sm:self-auto min-h-[38px]"
          style={{ color: 'var(--ink)' }}
        >
          Swap Patient / Caregiver roles
        </button>
      </div>

      {/* Live Status Signal Hero */}
      <section className="surface-hero p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.09em]" style={{ color: 'var(--mut)' }}>
              Live Partner Care Status · {patientLabel} &amp; {caregiverLabel}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{activeStatus.label}</h2>
            <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
              {care.signalUpdatedAt > 0
                ? `Updated by ${resolveSlotLabel(care.signalUpdatedBy)} · ${formatScratchpadTimestamp(care.signalUpdatedAt)}`
                : 'No status check-in logged yet'}{' '}
              · Personal care companion (always follow your oncology team’s medical advice)
            </p>
          </div>
          <button
            type="button"
            onClick={() => openRooms('music')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] text-xs font-bold border min-h-[42px] shrink-0"
            style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Music2 className="w-4 h-4" style={{ color: 'var(--acc)' }} />
            <span>Quiet Music Room</span>
          </button>
        </div>

        {/* One-tap Status Signals */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
            {roleView === 'patient' ? 'Tap how you feel right now (updates instantly for your partner)' : 'Update shared check-in signal'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {CARE_STATUS_SIGNALS.map((sig) => {
              const active = care.currentSignal === sig.id;
              return (
                <button
                  key={sig.id}
                  type="button"
                  onClick={() => handleSelectSignal(sig.id)}
                  aria-pressed={active}
                  className="px-3.5 py-3 rounded-[16px] border text-left text-xs font-bold transition-colors min-h-[44px] flex items-center justify-between gap-2"
                  style={{
                    background: active ? 'var(--acc)' : 'var(--card)',
                    borderColor: active ? 'var(--acc)' : 'var(--line)',
                    color: active ? 'var(--acc-ink)' : 'var(--ink)',
                  }}
                >
                  <span>{sig.label}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Caregiver Guidance */}
        <div
          className="p-4 rounded-[18px] border flex items-start gap-3"
          style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
        >
          <HeartHandshake className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--acc)' }} />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
              Support cue for {caregiverLabel}
            </p>
            <p className="text-sm font-medium mt-0.5 leading-relaxed">{activeStatus.guidanceForCaregiver}</p>
          </div>
        </div>
      </section>

      {/* Support Feed + Daily Symptom & Hydration Journal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Caregiver Comfort & Shared Support Feed */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight">Caregiver &amp; Patient Support Feed</h3>
            <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
              Zero-pressure check-ins, gentle reminders, and words of strength
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
              One-tap comfort notes
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_COMFORT_GESTURES.map((msg) => (
                <button
                  key={msg}
                  type="button"
                  onClick={() => handlePostSupportMessage(msg)}
                  className="px-3 py-2 rounded-[14px] text-xs font-bold border text-left transition-colors min-h-[38px]"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  {msg}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePostSupportMessage(supportDraft);
            }}
            className="flex gap-2"
          >
            <label htmlFor="care-support-message" className="sr-only">
              Write a support note
            </label>
            <input
              id="care-support-message"
              type="text"
              value={supportDraft}
              onChange={(e) => setSupportDraft(e.target.value)}
              placeholder={`Leave a warm note as ${activeDisplayName}...`}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[14px] border text-sm"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[14px] text-xs font-bold min-h-[42px] shrink-0"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>

          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {care.supportFeed.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--mut)' }}>
                No support notes yet. Tap a comfort note or write one above.
              </p>
            ) : (
              care.supportFeed.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-[16px] border space-y-1"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold">
                      {resolveSlotLabel(item.sender)} ·{' '}
                      <span className="capitalize font-semibold" style={{ color: 'var(--mut)' }}>
                        {item.role}
                      </span>
                    </span>
                    <span style={{ color: 'var(--mut)' }}>{formatScratchpadTimestamp(item.createdAt)}</span>
                  </div>
                  <p className="text-sm leading-relaxed">{item.text}</p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Daily Hydration & Symptom Journal */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          {/* Hydration tracker */}
          <div className="p-4 rounded-[18px] border space-y-2.5" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Droplet className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <div>
                  <h3 className="text-sm font-extrabold">Today’s Hydration</h3>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--mut)' }}>
                    {todayHydration} of {care.hydrationGoalGlasses} glasses ({hydrationPct}%)
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAdjustHydration(-1)}
                  aria-label="Decrease hydration glasses"
                  className="w-10 h-10 rounded-[12px] border font-bold"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustHydration(1)}
                  aria-label="Add hydration glass"
                  className="w-10 h-10 rounded-[12px] font-bold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  +
                </button>
              </div>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${hydrationPct}%`, background: 'var(--acc)' }} />
            </div>
          </div>

          {/* Symptom Check-In Form */}
          <form onSubmit={handleLogSymptoms} className="space-y-3.5">
            <h3 className="text-base font-extrabold tracking-tight">Daily Symptom & Energy Log</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="care-energy-range" className="flex justify-between text-xs font-bold mb-1">
                  <span>Energy</span>
                  <span className="tabular-nums" style={{ color: 'var(--acc)' }}>{energyLevel}/5</span>
                </label>
                <input
                  id="care-energy-range"
                  type="range"
                  min={1}
                  max={5}
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(Number(e.target.value))}
                  className="w-full accent-[var(--acc)]"
                />
              </div>
              <div>
                <label htmlFor="care-pain-range" className="flex justify-between text-xs font-bold mb-1">
                  <span>Pain</span>
                  <span className="tabular-nums" style={{ color: 'var(--acc)' }}>{painLevel}/10</span>
                </label>
                <input
                  id="care-pain-range"
                  type="range"
                  min={0}
                  max={10}
                  value={painLevel}
                  onChange={(e) => setPainLevel(Number(e.target.value))}
                  className="w-full accent-[var(--acc)]"
                />
              </div>
              <div>
                <label htmlFor="care-nausea-range" className="flex justify-between text-xs font-bold mb-1">
                  <span>Nausea</span>
                  <span className="tabular-nums" style={{ color: 'var(--acc)' }}>{nauseaLevel}/5</span>
                </label>
                <input
                  id="care-nausea-range"
                  type="range"
                  min={0}
                  max={5}
                  value={nauseaLevel}
                  onChange={(e) => setNauseaLevel(Number(e.target.value))}
                  className="w-full accent-[var(--acc)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CANCER_SIDE_EFFECT_OPTIONS.map((se) => {
                const active = sideEffects.includes(se);
                return (
                  <button
                    key={se}
                    type="button"
                    onClick={() =>
                      setSideEffects((prev) => (prev.includes(se) ? prev.filter((x) => x !== se) : [...prev, se]))
                    }
                    aria-pressed={active}
                    className="px-2.5 py-1.5 rounded-[10px] text-xs font-bold border min-h-[34px]"
                    style={{
                      background: active ? 'var(--soft)' : 'transparent',
                      borderColor: active ? 'var(--acc)' : 'var(--line)',
                      color: active ? 'var(--acc)' : 'var(--ink)',
                    }}
                  >
                    {se}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-2.5">
              <div>
                <label htmlFor="care-temp-input" className="block text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                  Temp °C (opt.)
                </label>
                <input
                  id="care-temp-input"
                  type="number"
                  step="0.1"
                  min="34"
                  max="42"
                  value={tempInput}
                  onChange={(e) => setTempInput(e.target.value)}
                  placeholder="36.7"
                  className="w-full px-3 py-2 rounded-[12px] border text-sm tabular-nums"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>
              <div>
                <label htmlFor="care-symptom-note" className="block text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                  Notes for oncology visit
                </label>
                <input
                  id="care-symptom-note"
                  type="text"
                  value={symptomNote}
                  onChange={(e) => setSymptomNote(e.target.value)}
                  placeholder="Sleep, appetite, comfort details..."
                  className="w-full px-3 py-2 rounded-[12px] border text-sm"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>
            </div>

            {showFeverNotice && (
              <div
                role="status"
                className="p-3 rounded-[14px] border flex items-start gap-2 text-xs font-semibold"
                style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'var(--wall)' }}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Temperature is 38.0 °C or higher. During cancer treatment, please contact your oncology nurse line right away as advised by your doctor.
                </span>
              </div>
            )}

            {symptomError && (
              <p role="alert" className="text-xs font-bold" style={{ color: 'var(--danger)' }}>
                {symptomError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-[14px] text-xs font-extrabold min-h-[42px]"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              Save Daily Symptom Check-In
            </button>
          </form>

          {/* Recent Symptom History */}
          {care.symptomLogs.length > 0 && (
            <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--line)' }}>
              <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                Recent logs ({care.symptomLogs.length})
              </p>
              <div className="space-y-2 max-h-[170px] overflow-y-auto pr-1">
                {care.symptomLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-[14px] border text-xs space-y-1"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold tabular-nums">
                      <span>
                        {formatShortDate(log.date)} · Energy {log.energyLevel}/5 · Pain {log.painLevel}/10 · Nausea {log.nauseaLevel}/5
                        {log.temperatureC !== undefined ? ` · ${log.temperatureC}°C` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateHealth(
                            (prev) => ({
                              ...prev,
                              cancerCare: {
                                ...prev.cancerCare,
                                symptomLogs: prev.cancerCare.symptomLogs.filter((s) => s.id !== log.id),
                              },
                            }),
                            {
                              hub: 'cancer',
                              headline: `${activeDisplayName} removed a symptom log`,
                              detail: `Entry from ${formatShortDate(log.date)}`,
                            }
                          )
                        }
                        aria-label={`Delete symptom log from ${log.date}`}
                        className="p-1"
                        style={{ color: 'var(--mut)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {log.sideEffects.length > 0 && (
                      <p style={{ color: 'var(--mut)' }}>{log.sideEffects.join(' · ')}</p>
                    )}
                    {log.note && <p className="italic">{log.note}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Medications + Appointments + Doctor Questions + Care Team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Medications Checklist */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                <Pill className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <span>Medications & Daily Doses</span>
              </h3>
              <p className="text-xs font-medium mt-0.5 tabular-nums" style={{ color: 'var(--mut)' }}>
                {medProgress.taken} of {medProgress.total} taken today ({medProgress.percent}%)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddMed((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-[12px] text-xs font-bold border min-h-[38px]"
              style={{ borderColor: 'var(--line)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Med</span>
            </button>
          </div>

          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${medProgress.percent}%`, background: 'var(--ok)' }} />
          </div>

          {showAddMed && (
            <form onSubmit={handleAddMedication} className="p-3.5 rounded-[16px] border space-y-2.5" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
              <input
                type="text"
                required
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Medication name"
                aria-label="Medication name"
                className="w-full px-3 py-2 rounded-[12px] border text-sm"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={medDosage}
                  onChange={(e) => setMedDosage(e.target.value)}
                  placeholder="Dosage (e.g. 1 tablet)"
                  aria-label="Medication dosage"
                  className="px-3 py-2 rounded-[12px] border text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <input
                  type="text"
                  value={medTime}
                  onChange={(e) => setMedTime(e.target.value)}
                  placeholder="Time (e.g. 08:00 AM)"
                  aria-label="Medication time"
                  className="px-3 py-2 rounded-[12px] border text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>
              <input
                type="text"
                value={medPurpose}
                onChange={(e) => setMedPurpose(e.target.value)}
                placeholder="Purpose (optional)"
                aria-label="Medication purpose"
                className="w-full px-3 py-2 rounded-[12px] border text-xs"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMed(false)}
                  className="px-3 py-1.5 rounded-[10px] text-xs font-bold"
                  style={{ color: 'var(--mut)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[10px] text-xs font-bold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  Save Med
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {care.medications.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--mut)' }}>
                No medications added yet. Tap Add Med to log your schedule.
              </p>
            ) : (
              care.medications.map((med) => {
                const taken = med.takenDates.includes(todayIso);
                return (
                  <div
                    key={med.id}
                    className="p-3.5 rounded-[16px] border flex items-center justify-between gap-3"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleMedication(med.id)}
                      aria-pressed={taken}
                      aria-label={`${taken ? 'Unmark' : 'Mark'} ${med.name} as taken today`}
                      className="flex items-start gap-3 text-left flex-1 min-w-0"
                    >
                      <span
                        className="w-6 h-6 rounded-[8px] border flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          background: taken ? 'var(--ok)' : 'var(--card)',
                          borderColor: taken ? 'var(--ok)' : 'var(--line)',
                          color: '#ffffff',
                        }}
                      >
                        {taken && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-bold ${taken ? 'line-through opacity-70' : ''}`}>{med.name}</p>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                          {med.scheduleTime} · {med.dosage} · {med.purpose}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateHealth(
                          (prev) => ({
                            ...prev,
                            cancerCare: {
                              ...prev.cancerCare,
                              medications: prev.cancerCare.medications.filter((m) => m.id !== med.id),
                            },
                          }),
                          {
                            hub: 'cancer',
                            headline: `${activeDisplayName} removed medication “${med.name}”`,
                            detail: 'Updated daily medication schedule',
                          }
                        )
                      }
                      aria-label={`Delete ${med.name}`}
                      className="p-2 rounded-[10px]"
                      style={{ color: 'var(--mut)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Treatment Appointments */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                <Stethoscope className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <span>Treatment & Clinic Appointments</span>
              </h3>
              <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                Keep chemo, lab work, scans, and checkups synced for both partners
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddAppt((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-[12px] text-xs font-bold border min-h-[38px]"
              style={{ borderColor: 'var(--line)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Visit</span>
            </button>
          </div>

          {showAddAppt && (
            <form onSubmit={handleAddAppointment} className="p-3.5 rounded-[16px] border space-y-2.5" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
              <input
                type="text"
                required
                value={apptTitle}
                onChange={(e) => setApptTitle(e.target.value)}
                placeholder="Appointment title (e.g. Cycle 3 infusion)"
                aria-label="Appointment title"
                className="w-full px-3 py-2 rounded-[12px] border text-sm"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={apptCategory}
                  onChange={(e) => setApptCategory(e.target.value as CareAppointment['category'])}
                  aria-label="Appointment type"
                  className="px-3 py-2 rounded-[12px] border text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  {Object.entries(APPOINTMENT_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={apptDate}
                  onChange={(e) => setApptDate(e.target.value)}
                  aria-label="Appointment date"
                  className="px-3 py-2 rounded-[12px] border text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <input
                  type="text"
                  value={apptTime}
                  onChange={(e) => setApptTime(e.target.value)}
                  placeholder="10:00 AM"
                  aria-label="Appointment time"
                  className="px-3 py-2 rounded-[12px] border text-xs"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>
              <input
                type="text"
                value={apptLocation}
                onChange={(e) => setApptLocation(e.target.value)}
                placeholder="Clinic / hospital wing"
                aria-label="Appointment location"
                className="w-full px-3 py-2 rounded-[12px] border text-xs"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <input
                type="text"
                value={apptNotes}
                onChange={(e) => setApptNotes(e.target.value)}
                placeholder="Prep notes (e.g. bring water, warm socks)"
                aria-label="Appointment prep notes"
                className="w-full px-3 py-2 rounded-[12px] border text-xs"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAppt(false)}
                  className="px-3 py-1.5 rounded-[10px] text-xs font-bold"
                  style={{ color: 'var(--mut)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[10px] text-xs font-bold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  Save Visit
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {care.appointments.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--mut)' }}>
                No upcoming visits scheduled yet. Tap Add Visit to log an appointment.
              </p>
            ) : (
              care.appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-3.5 rounded-[16px] border space-y-2"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.06em]" style={{ color: 'var(--acc)' }}>
                        {APPOINTMENT_CATEGORY_LABELS[appt.category]} · {formatShortDate(appt.date)} · {appt.time}
                      </p>
                      <h4 className="text-sm font-extrabold mt-0.5">{appt.title}</h4>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                        {appt.location}
                        {appt.notes ? ` · ${appt.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateHealth(
                          (prev) => ({
                            ...prev,
                            cancerCare: {
                              ...prev.cancerCare,
                              appointments: prev.cancerCare.appointments.filter((a) => a.id !== appt.id),
                            },
                          }),
                          {
                            hub: 'cancer',
                            headline: `${activeDisplayName} removed visit “${appt.title}”`,
                            detail: `${formatShortDate(appt.date)} · ${appt.time}`,
                          }
                        )
                      }
                      aria-label={`Delete appointment ${appt.title}`}
                      className="p-1.5"
                      style={{ color: 'var(--mut)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSyncAppointmentToCalendar(appt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-bold border min-h-[34px]"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                    <span>Add to Shared Calendar</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Questions for the Doctor */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
              <ClipboardList className="w-4 h-4" style={{ color: 'var(--acc)' }} />
              <span>Questions for the Doctor</span>
            </h3>
            <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
              Either partner can jot down questions before the next appointment
            </p>
          </div>

          <form onSubmit={handleAddQuestion} className="flex gap-2">
            <label htmlFor="doctor-question-input" className="sr-only">
              Add a question for the doctor
            </label>
            <input
              id="doctor-question-input"
              type="text"
              value={questionDraft}
              onChange={(e) => setQuestionDraft(e.target.value)}
              placeholder="Write a question to ask the oncology team..."
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[14px] border text-sm"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-[14px] text-xs font-bold min-h-[42px] shrink-0"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              Add
            </button>
          </form>

          <div className="space-y-2">
            {care.doctorQuestions.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--mut)' }}>
                No questions saved yet. Jot down anything you’d like to ask at the next visit.
              </p>
            ) : (
              care.doctorQuestions.map((dq) => (
                <div
                  key={dq.id}
                  className="p-3 rounded-[14px] border flex items-start justify-between gap-2.5"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateHealth(
                        (prev) => ({
                          ...prev,
                          cancerCare: {
                            ...prev.cancerCare,
                            doctorQuestions: prev.cancerCare.doctorQuestions.map((q) =>
                              q.id === dq.id ? { ...q, answered: !q.answered } : q
                            ),
                          },
                        }),
                        {
                          hub: 'cancer',
                          headline: `${activeDisplayName} marked doctor question ${dq.answered ? 'open' : 'answered'}`,
                          detail: dq.question.slice(0, 90),
                        }
                      )
                    }
                    aria-pressed={dq.answered}
                    aria-label={`Mark question "${dq.question}" as ${dq.answered ? 'unanswered' : 'answered'}`}
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                  >
                    <span
                      className="w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        background: dq.answered ? 'var(--ok)' : 'var(--card)',
                        borderColor: dq.answered ? 'var(--ok)' : 'var(--line)',
                        color: '#ffffff',
                      }}
                    >
                      {dq.answered && <Check className="w-3 h-3" />}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${dq.answered ? 'line-through opacity-70' : ''}`}>
                        {dq.question}
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--mut)' }}>
                        Added by {resolveSlotLabel(dq.addedBy)}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateHealth(
                        (prev) => ({
                          ...prev,
                          cancerCare: {
                            ...prev.cancerCare,
                            doctorQuestions: prev.cancerCare.doctorQuestions.filter((q) => q.id !== dq.id),
                          },
                        }),
                        {
                          hub: 'cancer',
                          headline: `${activeDisplayName} removed a doctor question`,
                          detail: dq.question.slice(0, 90),
                        }
                      )
                    }
                    aria-label={`Delete question "${dq.question}"`}
                    className="p-1.5"
                    style={{ color: 'var(--mut)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Care Team Quick Reference */}
        <section className="surface-warm p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                <PhoneCall className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <span>Care Team & Key Contacts</span>
              </h3>
              <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                Shared quick reference so both partners have key numbers ready
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTeam((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-[12px] text-xs font-bold border min-h-[38px]"
              style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editingTeam ? 'Cancel' : 'Edit'}</span>
            </button>
          </div>

          {editingTeam ? (
            <form onSubmit={handleSaveCareTeam} className="space-y-2.5">
              {(
                [
                  { key: 'oncologist', label: 'Oncologist & Clinic' },
                  { key: 'nurseLine', label: '24h Oncology Nurse Line' },
                  { key: 'hospital', label: 'Treatment Center / Ward' },
                  { key: 'pharmacy', label: 'Specialty Pharmacy' },
                ] as const
              ).map(({ key, label }) => (
                <div key={key}>
                  <label htmlFor={`care-team-${key}`} className="block text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                    {label}
                  </label>
                  <input
                    id={`care-team-${key}`}
                    type="text"
                    value={teamDraft[key]}
                    onChange={(e) => setTeamDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-[12px] border text-sm"
                    style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
              ))}
              <button
                type="submit"
                className="w-full py-2.5 rounded-[14px] text-xs font-extrabold min-h-[42px]"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                Save Care Team Contacts
              </button>
            </form>
          ) : (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { label: 'Oncologist', value: care.careTeam.oncologist },
                  { label: '24h Nurse Line', value: care.careTeam.nurseLine },
                  { label: 'Treatment Center', value: care.careTeam.hospital },
                  { label: 'Pharmacy', value: care.careTeam.pharmacy },
                ] as const
              ).map((row) => (
                <div
                  key={row.label}
                  className="p-3.5 rounded-[16px] border"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                >
                  <dt className="text-[11px] font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                    {row.label}
                  </dt>
                  <dd className="text-sm font-bold mt-1">{row.value || 'Not added yet'}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
