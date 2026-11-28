import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HeartHandshake,
  Image as ImageIcon,
  Link2Off,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useWallpaper } from '../context/WallpaperContext';
import { SUPPORTED_CURRENCIES } from '../utils/currencyLogic';
import type { UserGender } from '../utils/pairingLogic';

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    state,
    setAnniversaryDate,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
    showToast,
  } = useSpace();
  const { accountProfile, pairStatus, pairWithPartner, unpairPartner, updateAccountProfile } = useAuth();
  const { activeWallpaper, setPickerOpen } = useWallpaper();

  const [dateInput, setDateInput] = useState(state.anniversaryDate);
  const [nameInput, setNameInput] = useState(accountProfile?.displayName || '');
  const [genderInput, setGenderInput] = useState<UserGender>(accountProfile?.gender || 'other');
  const [currencyInput, setCurrencyInput] = useState(accountProfile?.currency || 'USD');
  const [profileBusy, setProfileBusy] = useState(false);

  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [pairError, setPairError] = useState<string | null>(null);
  const [pairBusy, setPairBusy] = useState(false);
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDateInput(state.anniversaryDate);
  }, [state.anniversaryDate]);

  useEffect(() => {
    if (accountProfile) {
      setNameInput(accountProfile.displayName || '');
      setGenderInput(accountProfile.gender || 'other');
      setCurrencyInput(accountProfile.currency || 'USD');
    }
  }, [accountProfile]);

  if (!settingsOpen) return null;

  const prefs = accountProfile?.preferences ?? {
    generalHealthEnabled: false,
    shareGeneralHealthWithPartner: false,
    periodTrackingEnabled: false,
    sharePeriodWithPartner: false,
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    try {
      const res = await updateAccountProfile({
        displayName: nameInput.trim() || undefined,
        gender: genderInput,
        currency: currencyInput,
      });
      if (res.ok) {
        showToast('Profile & currency settings saved');
      } else {
        showToast(res.error || 'Could not update profile');
      }
    } finally {
      setProfileBusy(false);
    }
  };

  const handleTogglePref = async (
    patch: Partial<{
      generalHealthEnabled: boolean;
      shareGeneralHealthWithPartner: boolean;
      periodTrackingEnabled: boolean;
      sharePeriodWithPartner: boolean;
    }>
  ) => {
    setProfileBusy(true);
    try {
      const res = await updateAccountProfile({ preferences: patch });
      if (res.ok) {
        showToast('Health privacy updated');
      } else if (res.error) {
        showToast(res.error);
      }
    } finally {
      setProfileBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pairStatus?.pairCode) return;
    try {
      await navigator.clipboard.writeText(pairStatus.pairCode);
      setCopiedCode(true);
      showToast('Pairing code copied');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairError(null);
    if (!partnerCodeInput.trim()) {
      setPairError('Enter your partner’s pairing code or email.');
      return;
    }
    setPairBusy(true);
    try {
      const res = await pairWithPartner(partnerCodeInput.trim());
      if (!res.ok) {
        setPairError(res.error || 'Could not pair with that account.');
      } else {
        setPartnerCodeInput('');
        showToast('Paired 1-to-1 with your partner!');
      }
    } finally {
      setPairBusy(false);
    }
  };

  const handleUnpair = async () => {
    setPairBusy(true);
    setPairError(null);
    try {
      const res = await unpairPartner();
      if (!res.ok) {
        setPairError(res.error || 'Could not unpair.');
      } else {
        setConfirmUnpair(false);
        showToast('Unpaired cleanly');
      }
    } finally {
      setPairBusy(false);
    }
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `couple-space-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importBackupJson(String(reader.result || ''));
      if (!ok) showToast('Invalid backup JSON file');
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="surface-card max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Profile, pairing &amp; settings</h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="w-8 h-8 rounded-full grid place-items-center"
            style={{ background: 'var(--hero)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Background Wallpaper */}
        <div
          className="p-4 rounded-2xl border flex items-center justify-between gap-3"
          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
        >
          <div className="min-w-0">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--mut)' }}
            >
              <ImageIcon className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
              <span>Background Wallpaper</span>
            </span>
            <p className="text-sm font-extrabold truncate mt-1">{activeWallpaper.name}</p>
            <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
              {activeWallpaper.kind === 'video' ? 'Live video wallpaper' : activeWallpaper.subtitle}
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-open-wallpaper-btn"
            onClick={() => {
              setSettingsOpen(false);
              setPickerOpen(true);
            }}
            className="px-3.5 py-2 rounded-full text-xs font-extrabold shrink-0"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            Change / Upload
          </button>
        </div>

        {/* Account Profile, Gender & Currency */}
        <form
          onSubmit={handleSaveProfile}
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
        >
          <span
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--mut)' }}
          >
            <UserCog className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
            <span>Your Profile &amp; Currency</span>
          </span>

          <div className="space-y-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Display name"
              aria-label="Display name"
              className="w-full px-3.5 py-2 rounded-full text-xs font-semibold border"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                data-testid="settings-gender-select"
                value={genderInput}
                onChange={(e) => setGenderInput(e.target.value as UserGender)}
                aria-label="Gender"
                className="px-3 py-2 rounded-full text-xs font-semibold border"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>

              <select
                data-testid="settings-currency-select"
                value={currencyInput}
                onChange={(e) => setCurrencyInput(e.target.value)}
                aria-label="Preferred currency"
                className="px-3 py-2 rounded-full text-xs font-semibold border"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={profileBusy}
              className="w-full py-2 rounded-full text-xs font-extrabold disabled:opacity-60"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {profileBusy ? 'Saving…' : 'Save Profile & Currency'}
            </button>
          </div>
        </form>

        {/* Health & Care Privacy Controls */}
        <div
          className="p-4 rounded-2xl border space-y-2.5"
          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
        >
          <span
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--mut)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
            <span>Health &amp; Care Privacy</span>
          </span>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Use Health &amp; Wellness tracker</span>
              <input
                type="checkbox"
                checked={prefs.generalHealthEnabled}
                disabled={profileBusy}
                onChange={(e) =>
                  void handleTogglePref(
                    e.target.checked
                      ? { generalHealthEnabled: true }
                      : { generalHealthEnabled: false, shareGeneralHealthWithPartner: false }
                  )
                }
                className="accent-[var(--acc)] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Share Health &amp; Wellness with partner</span>
              <input
                type="checkbox"
                checked={prefs.shareGeneralHealthWithPartner}
                disabled={profileBusy}
                onChange={(e) =>
                  void handleTogglePref(
                    e.target.checked
                      ? { generalHealthEnabled: true, shareGeneralHealthWithPartner: true }
                      : { shareGeneralHealthWithPartner: false }
                  )
                }
                className="accent-[var(--acc)] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
              <span className="font-semibold">Use Period &amp; Cycle tracker</span>
              <input
                type="checkbox"
                checked={prefs.periodTrackingEnabled}
                disabled={profileBusy}
                onChange={(e) =>
                  void handleTogglePref(
                    e.target.checked
                      ? { periodTrackingEnabled: true }
                      : { periodTrackingEnabled: false, sharePeriodWithPartner: false }
                  )
                }
                className="accent-[var(--acc)] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold">Share Period &amp; Cycle with partner</span>
              <input
                type="checkbox"
                checked={prefs.sharePeriodWithPartner}
                disabled={profileBusy}
                onChange={(e) =>
                  void handleTogglePref(
                    e.target.checked
                      ? { periodTrackingEnabled: true, sharePeriodWithPartner: true }
                      : { sharePeriodWithPartner: false }
                  )
                }
                className="accent-[var(--acc)] w-4 h-4"
              />
            </label>
          </div>
        </div>

        {/* 1-to-1 Partner Pairing Section */}
        <div
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              <HeartHandshake className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
              <span>1-to-1 Partner Pairing</span>
            </span>
            {pairStatus?.pairCode && (
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border"
                style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
              >
                {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span className="tabular-nums">{pairStatus.pairCode}</span>
              </button>
            )}
          </div>

          {pairError && (
            <p className="text-xs font-bold text-[#e11d48]">{pairError}</p>
          )}

          {pairStatus?.paired && pairStatus.partner ? (
            <div className="space-y-2.5">
              <div className="text-sm font-bold">
                Paired with <span style={{ color: 'var(--acc)' }}>{pairStatus.partner.displayName}</span>
                <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                  {pairStatus.partner.email}
                </p>
              </div>
              {!confirmUnpair ? (
                <button
                  type="button"
                  data-testid="settings-unpair-btn"
                  onClick={() => setConfirmUnpair(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border"
                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Unpair partner</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="settings-confirm-unpair-btn"
                    disabled={pairBusy}
                    onClick={() => void handleUnpair()}
                    className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[#e11d48] text-white disabled:opacity-60"
                  >
                    {pairBusy ? 'Unpairing…' : 'Confirm Unpair'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnpair(false)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold border"
                    style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handlePair} className="space-y-2">
              <p className="text-xs" style={{ color: 'var(--mut)' }}>
                Enter your partner’s pairing code or email to connect 1-to-1:
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="XXXX-XXXX or email"
                  value={partnerCodeInput}
                  onChange={(e) => setPartnerCodeInput(e.target.value)}
                  disabled={pairBusy}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-full text-xs font-semibold border"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <button
                  type="submit"
                  disabled={pairBusy}
                  className="px-4 py-2 rounded-full text-xs font-extrabold shrink-0 disabled:opacity-60"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  {pairBusy ? 'Pairing…' : 'Pair'}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
            Anniversary start date
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="flex-1 px-4 py-2 rounded-full text-sm border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
            />
            <button
              type="button"
              onClick={() => setAnniversaryDate(dateInput)}
              className="px-4 py-2 rounded-full text-sm font-bold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              Save
            </button>
          </div>
        </div>

        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--line)' }}>
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
            Backup &amp; restore
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-bold"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-bold"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              <Upload className="w-4 h-4" />
              Import JSON
            </button>
          </div>
          <input ref={importRef} type="file" accept="application/json" hidden onChange={handleImportFile} />

          <button
            type="button"
            onClick={() => {
              resetDemoData();
              setSettingsOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-bold border"
            style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear workspace data
          </button>
        </div>
      </div>
    </div>
  );
}
