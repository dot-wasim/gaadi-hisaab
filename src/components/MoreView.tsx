import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderSync,
  HelpCircle,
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
  GaadiBackupPayload,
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
import {
  downloadBackupFromDrive,
  fetchGoogleUserEmail,
  findBackupFile,
  findOrCreateDriveFolder,
  getValidCachedToken,
  mergeBackupIntoLocal,
  requestDriveAccessToken,
  uploadBackupToDrive
} from '../services/googleDriveService';
import { buildWhatsAppLink } from '../services/whatsappService';
import { QrShareCard } from './QrShareCard';

interface MoreViewProps {
  trips: Trip[];
  costs: Cost[];
  docs: DocReminder[];
  settings: AppSettings;
  syncStatus: DriveSyncStatus;
  syncError: string;
  onSyncNow: () => Promise<boolean>;
  onSetSyncStatus: (status: DriveSyncStatus) => void;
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
  syncError,
  onSyncNow,
  onSetSyncStatus,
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

  const [driveBusy, setDriveBusy] = useState(false);
  const [driveMsg, setDriveMsg] = useState('');
  const [showDriveHelp, setShowDriveHelp] = useState(false);
  const [showAdvancedClientId, setShowAdvancedClientId] = useState(!settings.googleClientId);
  const [pendingCloudBackup, setPendingCloudBackup] = useState<{
    payload: GaadiBackupPayload;
    folderId: string;
    fileId: string;
    modifiedTime?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3130';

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

  const handleConnectDrive = async () => {
    const clientId = (settings.googleClientId || '').trim();
    if (!clientId) {
      setShowDriveHelp(true);
      setDriveMsg('Paste your free Google OAuth Client ID first (steps below).');
      return;
    }

    try {
      setDriveBusy(true);
      setDriveMsg('Opening Google sign-in...');
      onSetSyncStatus('syncing');

      const token = await requestDriveAccessToken(clientId, true);
      const email = await fetchGoogleUserEmail(token);
      const folderId = await findOrCreateDriveFolder(token, settings.driveFolderId);
      const existingFile = await findBackupFile(token, folderId);

      const localCount = trips.length + costs.length + docs.length;

      if (existingFile) {
        const cloudPayload = await downloadBackupFromDrive(token, existingFile.id);
        const cloudCount =
          (cloudPayload.trips?.length || 0) +
          (cloudPayload.costs?.length || 0) +
          (cloudPayload.docs?.length || 0);

        if (localCount === 0 && cloudCount > 0) {
          const restored = await restoreFromBackupText(JSON.stringify(cloudPayload));
          await onUpdateSettings({
            driveAutoSync: true,
            driveEmail: email,
            driveFolderId: folderId,
            driveFileId: existingFile.id,
            lastDriveSyncAt: existingFile.modifiedTime || new Date().toISOString()
          });
          onSetSyncStatus('synced');
          setDriveMsg(`Connected${email ? ` (${email})` : ''}! ${restored.message}`);
          return;
        }

        if (localCount > 0 && cloudCount > 0) {
          await onUpdateSettings({
            driveAutoSync: true,
            driveEmail: email,
            driveFolderId: folderId,
            driveFileId: existingFile.id
          });
          setPendingCloudBackup({
            payload: cloudPayload,
            folderId,
            fileId: existingFile.id,
            modifiedTime: existingFile.modifiedTime
          });
          setDriveMsg(
            `Found existing Drive backup (${cloudPayload.trips?.length || 0} trips). Choose how to sync below.`
          );
          onSetSyncStatus('synced');
          return;
        }
      }

      // Otherwise upload current local data immediately
      const payload = await buildBackupPayload();
      const uploaded = await uploadBackupToDrive(token, payload, folderId, existingFile?.id);
      await onUpdateSettings({
        driveAutoSync: true,
        driveEmail: email,
        driveFolderId: uploaded.folderId,
        driveFileId: uploaded.fileId,
        lastDriveSyncAt: uploaded.modifiedTime,
        lastBackupAt: uploaded.modifiedTime
      });
      onSetSyncStatus('synced');
      setDriveMsg(
        `Connected${email ? ` (${email})` : ''} & auto-sync is ON! Saved to Drive folder "Gaadi Hisaab".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onSetSyncStatus('error');
      setDriveMsg(msg);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleResolveConflict = async (choice: 'merge' | 'restore_cloud' | 'push_local') => {
    if (!pendingCloudBackup) return;
    try {
      setDriveBusy(true);
      let token = getValidCachedToken();
      if (!token && settings.googleClientId) {
        token = await requestDriveAccessToken(settings.googleClientId, true);
      }
      if (!token) throw new Error('Reconnect Google Drive to complete.');

      if (choice === 'merge') {
        const res = await mergeBackupIntoLocal(pendingCloudBackup.payload);
        const mergedPayload = await buildBackupPayload();
        const uploaded = await uploadBackupToDrive(
          token,
          mergedPayload,
          pendingCloudBackup.folderId,
          pendingCloudBackup.fileId
        );
        await onUpdateSettings({
          lastDriveSyncAt: uploaded.modifiedTime,
          lastBackupAt: uploaded.modifiedTime
        });
        setDriveMsg(
          `Merged! Added ${res.addedTrips} trips, ${res.addedCosts} expenses, ${res.addedDocs} docs and synced back to Drive.`
        );
      } else if (choice === 'restore_cloud') {
        const res = await restoreFromBackupText(JSON.stringify(pendingCloudBackup.payload));
        await onUpdateSettings({
          lastDriveSyncAt: pendingCloudBackup.modifiedTime || new Date().toISOString()
        });
        setDriveMsg(`Restored from Drive: ${res.message}`);
      } else {
        const localPayload = await buildBackupPayload();
        const uploaded = await uploadBackupToDrive(
          token,
          localPayload,
          pendingCloudBackup.folderId,
          pendingCloudBackup.fileId
        );
        await onUpdateSettings({
          lastDriveSyncAt: uploaded.modifiedTime,
          lastBackupAt: uploaded.modifiedTime
        });
        setDriveMsg('Uploaded this phone’s data to Google Drive.');
      }

      setPendingCloudBackup(null);
      onSetSyncStatus('synced');
    } catch (err) {
      setDriveMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreFromDriveNow = async () => {
    const clientId = (settings.googleClientId || '').trim();
    if (!clientId) {
      setDriveMsg('Enter your Google OAuth Client ID first.');
      return;
    }
    try {
      setDriveBusy(true);
      const token = getValidCachedToken() || (await requestDriveAccessToken(clientId, true));
      const folderId = await findOrCreateDriveFolder(token, settings.driveFolderId);
      const file = await findBackupFile(token, folderId);
      if (!file) {
        setDriveMsg('No backup file found in your "Gaadi Hisaab" Google Drive folder yet.');
        return;
      }
      const cloudPayload = await downloadBackupFromDrive(token, file.id);
      setPendingCloudBackup({
        payload: cloudPayload,
        folderId,
        fileId: file.id,
        modifiedTime: file.modifiedTime
      });
      setDriveMsg(
        `Downloaded Drive backup (${cloudPayload.trips?.length || 0} trips). Choose Merge or Replace below.`
      );
    } catch (err) {
      setDriveMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setDriveBusy(false);
    }
  };

  const handleSaveToDrive = async () => {
    const res = await saveBackupToDriveOrDownload();
    if (res.mode === 'cancelled') return;
    setBackupStatus(
      res.mode === 'picker'
        ? `Saved ${res.filename} to your chosen folder/Drive.`
        : `Downloaded ${res.filename} — upload or move it into your Google Drive folder.`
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
      {/* Google Drive Auto-Sync (100% Free) */}
      <h2 className="section-heading">Google Drive Auto-Sync (Free)</h2>
      <div className="card-box space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display font-bold text-base flex items-center gap-1.5">
              {settings.driveAutoSync ? (
                <Cloud size={18} style={{ color: 'var(--good)' }} />
              ) : (
                <CloudOff size={18} style={{ color: 'var(--mut)' }} />
              )}
              {settings.driveAutoSync
                ? settings.driveEmail
                  ? `Connected: ${settings.driveEmail}`
                  : 'Google Drive Connected'
                : 'Auto-Sync Not Connected'}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
              Automatically saves every trip, kharch, and reminder to your own 15 GB Google Drive
              (folder: <code>Gaadi Hisaab</code>). Works offline and syncs when internet returns.
            </div>
            {settings.lastDriveSyncAt ? (
              <div className="text-xs font-semibold mt-1" style={{ color: 'var(--good)' }}>
                Last synced: {new Date(settings.lastDriveSyncAt).toLocaleString('en-IN')}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={driveBusy}
            className="gh-btn gh-btn-main"
            onClick={() => void handleConnectDrive()}
          >
            <Cloud size={15} />
            {driveBusy
              ? 'Connecting...'
              : settings.driveAutoSync
                ? syncStatus === 'needs_reconnect'
                  ? 'Reconnect Google Drive'
                  : 'Switch Google Account'
                : 'Sign in with Google'}
          </button>

          {settings.driveAutoSync && (
            <>
              <button
                type="button"
                disabled={driveBusy}
                className="gh-btn"
                onClick={async () => {
                  setDriveBusy(true);
                  const ok = await onSyncNow();
                  setDriveBusy(false);
                  setDriveMsg(ok ? 'Synced latest data to Google Drive.' : 'Could not sync yet.');
                }}
              >
                <RefreshCw size={14} /> Sync Now
              </button>
              <button
                type="button"
                disabled={driveBusy}
                className="gh-btn"
                onClick={() => void handleRestoreFromDriveNow()}
              >
                <Download size={14} /> Restore from Drive
              </button>
              <button
                type="button"
                disabled={driveBusy}
                className="gh-btn"
                onClick={() => void onDisconnectDrive()}
              >
                Sign out
              </button>
            </>
          )}
        </div>

        {pendingCloudBackup && (
          <div className="p-3 rounded-xl border space-y-2" style={{ borderColor: 'var(--plate)' }}>
            <div className="text-sm font-bold">
              Choose how to handle existing Google Drive backup (
              {pendingCloudBackup.payload.trips?.length || 0} trips):
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="gh-btn gh-btn-main text-xs"
                onClick={() => void handleResolveConflict('merge')}
              >
                Merge Both (Recommended)
              </button>
              <button
                type="button"
                className="gh-btn text-xs"
                onClick={() => void handleResolveConflict('restore_cloud')}
              >
                Use Drive Backup (Replace Phone)
              </button>
              <button
                type="button"
                className="gh-btn text-xs"
                onClick={() => void handleResolveConflict('push_local')}
              >
                Overwrite Drive with Phone
              </button>
            </div>
          </div>
        )}

        {(driveMsg || syncError) && (
          <p
            className="text-xs font-semibold m-0"
            style={{ color: syncStatus === 'error' ? 'var(--bad)' : 'var(--good)' }}
            role="status"
          >
            {driveMsg || syncError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="gh-btn text-xs py-1 px-3"
            onClick={() => setShowAdvancedClientId((v) => !v)}
          >
            Advanced: Client ID
            {showAdvancedClientId ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          <button
            type="button"
            className="gh-btn text-xs py-1 px-3"
            onClick={() => setShowDriveHelp((v) => !v)}
          >
            <HelpCircle size={13} /> Setup guide
            {showDriveHelp ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        {showAdvancedClientId && (
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="g-cid">
              Google OAuth Client ID
            </label>
            <input
              id="g-cid"
              type="text"
              className="gh-input text-xs font-mono"
              placeholder="1234567890-abc....apps.googleusercontent.com"
              value={settings.googleClientId || ''}
              onChange={(e) => void onUpdateSettings({ googleClientId: e.target.value.trim() })}
            />
          </div>
        )}

        {showDriveHelp && (
          <ol className="text-xs space-y-1.5 pl-4 m-0" style={{ color: 'var(--mut)' }}>
            <li>
              Open <strong>console.cloud.google.com</strong> (free, no card needed) → create a
              project named <strong>Gaadi Hisaab</strong>.
            </li>
            <li>
              Go to <strong>APIs &amp; Services → Library</strong> → search{' '}
              <strong>Google Drive API</strong> → click <strong>Enable</strong>.
            </li>
            <li>
              Go to <strong>Google Auth Platform / OAuth consent screen</strong> → choose{' '}
              <strong>External</strong> → add your Gmail as a <strong>Test user</strong>.
            </li>
            <li>
              Go to <strong>Credentials → Create Credentials → OAuth client ID → Web application</strong>.
              Under <strong>Authorized JavaScript origins</strong>, add:
              <code className="block mt-1 p-1.5 rounded bg-black/5 dark:bg-white/10 select-all">
                {currentOrigin}
              </code>
              (and your GitHub Pages / live URL later if hosted).
            </li>
            <li>
              Copy the <strong>Client ID</strong> (<code>...apps.googleusercontent.com</code>), paste
              it above, and tap <strong>Connect Google Drive</strong>!
            </li>
          </ol>
        )}
      </div>

      {/* QR Code Scanner / App Download */}
      <h2 className="section-heading">Download &amp; QR Code</h2>
      <QrShareCard />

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
          Export a <code>.json</code> file directly to a folder or send a backup text to yourself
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

      {/* Vehicle & Theme Settings */}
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
