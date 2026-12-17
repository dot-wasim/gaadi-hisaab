import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderSync,
  LogOut,
  MessageCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload
} from 'lucide-react';
import type { DriveSyncStatus } from '../App';
import {
  AppSettings,
  Cost,
  DOC_TYPES,
  DocReminder,
  DocType,
  ThemeMode,
  Trip
} from '../types';
import { currentMonthISO, daysUntilDate, formatNiceDate, makeUid } from '../utils/format';
import {
  buildBackupPayload,
  exportCostsCSV,
  exportTripsCSV,
  markLastBackupNow,
  openPrintableStatement,
  restoreFromBackupText,
  saveBackupToDriveOrDownload
} from '../services/backupService';
import { buildWhatsAppLink } from '../services/whatsappService';

interface MoreViewProps {
  trips: Trip[];
  costs: Cost[];
  docs: DocReminder[];
  settings: AppSettings;
  syncStatus: DriveSyncStatus;
  onSyncNow: () => Promise<boolean>;
  onOpenLogin: () => Promise<void>;
  onDisconnectDrive: () => Promise<void>;
  onAddDoc: (doc: DocReminder) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
  onRenewDoc: (doc: DocReminder) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onClearAll: () => Promise<void>;
}

export const MoreView: React.FC<MoreViewProps> = ({
  trips,
  costs,
  docs,
  settings,
  syncStatus,
  onSyncNow,
  onOpenLogin,
  onDisconnectDrive,
  onAddDoc,
  onDeleteDoc,
  onRenewDoc,
  onUpdateSettings,
  onLoadSample,
  onClearAll
}) => {
  const [dtype, setDtype] = useState<DocType>('Insurance');
  const [ddate, setDdate] = useState('');
  const [dnote, setDnote] = useState('');
  const [docError, setDocError] = useState('');

  const [backupText, setBackupText] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDocId, setConfirmDocId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ddate) {
      setDocError('Choose a due date');
      setTimeout(() => setDocError(''), 2000);
      return;
    }
    await onAddDoc({
      id: makeUid(),
      type: dtype,
      date: ddate,
      note: dnote.trim()
    });
    setDdate('');
    setDnote('');
  };

  const handleSaveToDrive = async () => {
    const res = await saveBackupToDriveOrDownload();
    if (res.mode === 'cancelled') return;
    setBackupStatus(
      res.mode === 'picker'
        ? `Saved ${res.filename} to your chosen folder.`
        : `Downloaded ${res.filename} to your device.`
    );
  };

  const handleCopyBackup = async () => {
    const payload = await buildBackupPayload();
    const json = JSON.stringify(payload);
    setBackupText(json);

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(json);
        await markLastBackupNow();
        setCopied(true);
        setBackupStatus('Backup copied to clipboard — paste it to yourself on WhatsApp or Notes.');
        setTimeout(() => setCopied(false), 2500);
        return;
      } catch {
        // Fallback below
      }
    }
    setBackupStatus('Backup text filled below — select and copy it.');
  };

  const handleWhatsAppSelfBackup = async () => {
    const payload = await buildBackupPayload();
    const summary = [
      `Gaadi Hisaab Backup (${new Date().toLocaleDateString('en-IN')})`,
      `Vehicle: ${settings.vehicleNumber || 'My Cab'}`,
      `Trips: ${payload.trips.length} | Kharch: ${payload.costs.length} | Docs: ${payload.docs.length}`,
      '',
      JSON.stringify(payload)
    ].join('\n');
    const url = buildWhatsAppLink('', summary);
    window.open(url, '_blank', 'noopener,noreferrer');
    await markLastBackupNow();
  };

  const handleRestoreText = async () => {
    if (!confirmRestore) {
      setConfirmRestore(true);
      setTimeout(() => setConfirmRestore(false), 3000);
      return;
    }
    setConfirmRestore(false);
    const res = await restoreFromBackupText(backupText.trim());
    setBackupStatus(res.message);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBackupText(text);
    const res = await restoreFromBackupText(text);
    setBackupStatus(res.message);
    e.target.value = '';
  };

  const sortedDocs = [...docs].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div>
      {/* Due date reminders */}
      <h2 className="section-heading">Due date reminders</h2>
      <form onSubmit={handleAddDoc} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="d-type">
              What is due
            </label>
            <select
              id="d-type"
              className="gh-input"
              value={dtype}
              onChange={(e) => setDtype(e.target.value as DocType)}
            >
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="d-date">
              Due date
            </label>
            <input
              id="d-date"
              type="date"
              className="gh-input"
              value={ddate}
              onChange={(e) => setDdate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="d-note">
            Note (optional)
          </label>
          <input
            id="d-note"
            type="text"
            placeholder="e.g. Policy no. or service centre"
            className="gh-input"
            value={dnote}
            onChange={(e) => setDnote(e.target.value)}
          />
        </div>

        <button type="submit" className="gh-btn gh-btn-main">
          {docError || 'Save due date'}
        </button>
      </form>

      <div className="mt-3">
        {sortedDocs.map((d) => {
          const days = daysUntilDate(d.date);
          const confirming = confirmDocId === d.id;
          return (
            <div key={d.id} className="card-box">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">{d.type}</span>
                <span
                  className="tabular-nums font-bold"
                  style={{ color: days <= 0 ? 'var(--bad)' : 'var(--ink)' }}
                >
                  {formatNiceDate(d.date)}
                </span>
              </div>
              {d.note ? (
                <div className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                  {d.note}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  type="button"
                  className="gh-btn text-xs py-1 px-3"
                  onClick={() => void onRenewDoc(d)}
                >
                  <RotateCcw size={13} /> Renew next cycle
                </button>
                <button
                  type="button"
                  className="gh-btn text-xs py-1 px-3"
                  style={confirming ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined}
                  onClick={() => {
                    if (!confirming) {
                      setConfirmDocId(d.id);
                      setTimeout(() => setConfirmDocId((prev) => (prev === d.id ? null : prev)), 3000);
                      return;
                    }
                    setConfirmDocId(null);
                    void onDeleteDoc(d.id);
                  }}
                >
                  <Trash2 size={13} /> {confirming ? 'Tap again to delete' : 'Delete'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Offline File & WhatsApp Backup */}
      <h2 className="section-heading">Manual File &amp; WhatsApp Backup</h2>
      <div className="card-box space-y-2.5">
        <p className="text-sm m-0" style={{ color: 'var(--mut)' }}>
          Export a <code>.json</code> file directly to your phone or send a backup text to yourself
          on WhatsApp anytime.
          {settings.lastBackupAt ? (
            <span className="block mt-1 font-semibold" style={{ color: 'var(--good)' }}>
              Last backup: {new Date(settings.lastBackupAt).toLocaleString('en-IN')}
            </span>
          ) : null}
        </p>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="gh-btn gh-btn-main" onClick={() => void handleSaveToDrive()}>
            <FolderSync size={15} /> Save .json File
          </button>
          <button
            type="button"
            className="gh-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} /> Import .json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFileImport(e)}
          />
          <button type="button" className="gh-btn" onClick={() => void handleCopyBackup()}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Backup copied' : 'Copy backup'}
          </button>
          <button type="button" className="gh-btn" onClick={() => void handleWhatsAppSelfBackup()}>
            <MessageCircle size={15} /> WhatsApp backup
          </button>
        </div>

        <div>
          <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="bk-text">
            Backup text (for paste restore)
          </label>
          <textarea
            id="bk-text"
            rows={4}
            className="gh-input text-xs font-mono"
            placeholder="Paste backup JSON here..."
            value={backupText}
            onChange={(e) => setBackupText(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="gh-btn"
          style={confirmRestore ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined}
          onClick={() => void handleRestoreText()}
        >
          {confirmRestore ? 'Tap again to replace all data' : 'Restore from text'}
        </button>

        {backupStatus && (
          <p className="text-sm font-semibold m-0" style={{ color: 'var(--good)' }} role="status">
            {backupStatus}
          </p>
        )}
      </div>

      {/* Outputs: Statements & CSV */}
      <h2 className="section-heading">Reports &amp; Outputs</h2>
      <div className="card-box flex flex-wrap gap-2">
        <button
          type="button"
          className="gh-btn gh-btn-main"
          onClick={() =>
            openPrintableStatement({
              month: currentMonthISO(),
              trips,
              costs,
              settings
            })
          }
        >
          <Printer size={15} /> Print / PDF This Month
        </button>
        <button type="button" className="gh-btn" onClick={() => exportTripsCSV(trips)}>
          <FileSpreadsheet size={15} /> All Trips CSV
        </button>
        <button type="button" className="gh-btn" onClick={() => exportCostsCSV(costs)}>
          <Download size={15} /> All Kharch CSV
        </button>
      </div>

      {/* Vehicle, Account & Display */}
      <h2 className="section-heading">Vehicle &amp; Display</h2>
      <div className="card-box space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="s-plate">
              Gaadi number plate
            </label>
            <input
              id="s-plate"
              type="text"
              placeholder="e.g. JH 01 AB 4821"
              className="gh-input uppercase"
              value={settings.vehicleNumber}
              onChange={(e) => void onUpdateSettings({ vehicleNumber: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="s-model">
              Car model
            </label>
            <input
              id="s-model"
              type="text"
              placeholder="e.g. Swift Dzire / Ertiga"
              className="gh-input"
              value={settings.vehicleName}
              onChange={(e) => void onUpdateSettings({ vehicleName: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="s-owner">
              Owner / Driver name
            </label>
            <input
              id="s-owner"
              type="text"
              placeholder="Shown on printed statements"
              className="gh-input"
              value={settings.ownerName}
              onChange={(e) => void onUpdateSettings({ ownerName: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="s-theme">
              Theme
            </label>
            <select
              id="s-theme"
              className="gh-input"
              value={settings.theme}
              onChange={(e) => void onUpdateSettings({ theme: e.target.value as ThemeMode })}
            >
              <option value="auto">Auto (phone setting)</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        {/* Simple account status row (no technical Client ID or setup guide) */}
        <div
          className="pt-2.5 mt-1 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="text-xs" style={{ color: 'var(--mut)' }}>
            {settings.driveAutoSync
              ? settings.driveEmail
                ? `Signed in: ${settings.driveEmail}`
                : 'Signed in with Google'
              : 'Using offline mode'}
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.driveAutoSync ? (
              <>
                <button
                  type="button"
                  disabled={syncingNow}
                  className="gh-btn text-xs py-1 px-3"
                  onClick={async () => {
                    setSyncingNow(true);
                    await onSyncNow();
                    setSyncingNow(false);
                  }}
                >
                  <RefreshCw size={13} className={syncingNow ? 'animate-spin' : ''} />
                  {syncStatus === 'syncing' || syncingNow ? 'Syncing...' : 'Sync now'}
                </button>
                <button
                  type="button"
                  className="gh-btn text-xs py-1 px-3"
                  onClick={() => void onDisconnectDrive()}
                >
                  <LogOut size={13} /> Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                className="gh-btn text-xs py-1 px-3"
                onClick={() => void onOpenLogin()}
              >
                <Cloud size={13} /> Sign in with Google
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Demo & Reset */}
      <h2 className="section-heading">Sample Data &amp; Reset</h2>
      <div className="card-box flex flex-wrap gap-2">
        <button type="button" className="gh-btn" onClick={() => void onLoadSample()}>
          <Database size={15} /> Load sample data
        </button>
        <button
          type="button"
          className="gh-btn"
          style={confirmClear ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined}
          onClick={() => {
            if (!confirmClear) {
              setConfirmClear(true);
              setTimeout(() => setConfirmClear(false), 3000);
              return;
            }
            setConfirmClear(false);
            void onClearAll();
          }}
        >
          <Trash2 size={15} /> {confirmClear ? 'Tap again to erase everything' : 'Clear all data'}
        </button>
      </div>
    </div>
  );
};
