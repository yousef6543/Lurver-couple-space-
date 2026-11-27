import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';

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

  const [dateInput, setDateInput] = useState(state.anniversaryDate);
  const importRef = useRef<HTMLInputElement | null>(null);

  if (!settingsOpen) return null;

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syasya-yousef-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
        className="surface-card max-w-md w-full p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Space settings & backup</h2>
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
            Backup & restore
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
            Reset local demo data
          </button>
        </div>
      </div>
    </div>
  );
}
