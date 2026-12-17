import React, { useState } from 'react';
import { BUILTIN_GOOGLE_CLIENT_ID } from '../db/database';
import { buildBackupPayload, restoreFromBackupText } from '../services/backupService';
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
import { AppSettings, GaadiBackupPayload } from '../types';
import { formatNiceDate } from '../utils/format';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  settings: AppSettings;
  localCounts: { trips: number; costs: number; docs: number };
  onCompleteLogin: (patch: Partial<AppSettings>) => Promise<void>;
  onSkipOffline: () => Promise<void>;
}

interface CloudFoundState {
  email: string;
  folderId: string;
  fileId: string;
  modifiedTime?: string;
  payload: GaadiBackupPayload;
}

export const LoginView: React.FC<LoginViewProps> = ({
  settings,
  localCounts,
  onCompleteLogin,
  onSkipOffline
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cloudFound, setCloudFound] = useState<CloudFoundState | null>(null);

  const clientId = (settings.googleClientId || BUILTIN_GOOGLE_CLIENT_ID).trim();
  const hasLocalData = localCounts.trips + localCounts.costs + localCounts.docs > 0;

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    if (!navigator.onLine) {
      setErrorMsg('You are offline. Connect to the internet or tap "Use offline for now".');
      return;
    }

    try {
      setBusy(true);
      const token = await requestDriveAccessToken(clientId, true);
      const email = await fetchGoogleUserEmail(token);
      const folderId = await findOrCreateDriveFolder(token, settings.driveFolderId);
      const existingFile = await findBackupFile(token, folderId);

      if (existingFile) {
        const cloudPayload = await downloadBackupFromDrive(token, existingFile.id);
        const cloudTotal =
          (cloudPayload.trips?.length || 0) +
          (cloudPayload.costs?.length || 0) +
          (cloudPayload.docs?.length || 0);

        if (cloudTotal > 0) {
          setCloudFound({
            email,
            folderId,
            fileId: existingFile.id,
            modifiedTime: existingFile.modifiedTime,
            payload: cloudPayload
          });
          setBusy(false);
          return;
        }
      }

      // Fresh Drive account (or empty cloud backup): save current local state & open app
      const payload = await buildBackupPayload();
      const uploaded = await uploadBackupToDrive(token, payload, folderId, existingFile?.id);
      await onCompleteLogin({
        googleClientId: clientId,
        driveAutoSync: true,
        skippedLogin: false,
        driveEmail: email,
        driveFolderId: uploaded.folderId,
        driveFileId: uploaded.fileId,
        lastDriveSyncAt: uploaded.modifiedTime,
        lastBackupAt: uploaded.modifiedTime
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyChoice = async (choice: 'restore' | 'merge' | 'fresh') => {
    if (!cloudFound) return;
    setErrorMsg('');
    try {
      setBusy(true);
      const token = getValidCachedToken() || (await requestDriveAccessToken(clientId, true));

      if (choice === 'restore') {
        await restoreFromBackupText(JSON.stringify(cloudFound.payload));
        await onCompleteLogin({
          googleClientId: clientId,
          driveAutoSync: true,
          skippedLogin: false,
          driveEmail: cloudFound.email,
          driveFolderId: cloudFound.folderId,
          driveFileId: cloudFound.fileId,
          lastDriveSyncAt: cloudFound.modifiedTime || new Date().toISOString(),
          lastBackupAt: cloudFound.modifiedTime || new Date().toISOString()
        });
        return;
      }

      if (choice === 'merge') {
        await mergeBackupIntoLocal(cloudFound.payload);
      }

      // For 'merge' or 'fresh', upload resulting local state to Drive
      const payload = await buildBackupPayload();
      const uploaded = await uploadBackupToDrive(
        token,
        payload,
        cloudFound.folderId,
        cloudFound.fileId
      );
      await onCompleteLogin({
        googleClientId: clientId,
        driveAutoSync: true,
        skippedLogin: false,
        driveEmail: cloudFound.email,
        driveFolderId: uploaded.folderId,
        driveFileId: uploaded.fileId,
        lastDriveSyncAt: uploaded.modifiedTime,
        lastBackupAt: uploaded.modifiedTime
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (cloudFound) {
    const cloudTrips = cloudFound.payload.trips?.length || 0;
    const cloudCosts = cloudFound.payload.costs?.length || 0;
    const cloudDocs = cloudFound.payload.docs?.length || 0;
    const backupDate = cloudFound.modifiedTime
      ? formatNiceDate(cloudFound.modifiedTime.slice(0, 10))
      : 'Recent';

    return (
      <div className="min-h-screen flex flex-col justify-between max-w-[460px] mx-auto px-4 py-6">
        <div className="space-y-4">
          <div className="card-box flex items-center justify-between py-2.5 px-3.5 rounded-full">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                style={{ background: 'var(--good)' }}
              >
                {(cloudFound.email || 'G')[0].toUpperCase()}
              </span>
              <span className="text-sm font-semibold truncate">
                {cloudFound.email || 'Google Account'}
              </span>
            </div>
            <span className="text-xs font-bold shrink-0" style={{ color: 'var(--good)' }}>
              Verified
            </span>
          </div>

          <div className="card-box space-y-3" style={{ borderColor: 'var(--plate)', borderWidth: 2 }}>
            <div
              className="inline-block text-xs font-bold px-3 py-1 rounded-full"
              style={{ background: 'rgba(245, 196, 0, 0.25)', color: 'var(--ink)' }}
            >
              Google Drive Backup Found
            </div>

            <h1 className="text-xl font-extrabold m-0 leading-snug">
              Welcome back! Restore your saved data?
            </h1>
            <p className="text-sm m-0" style={{ color: 'var(--mut)' }}>
              Found <strong>Gaadi Hisaab/gaadi-hisaab-backup.json</strong> ({backupDate}):
            </p>

            <div
              className="grid grid-cols-3 gap-2 text-center rounded-xl p-3"
              style={{ background: 'var(--bg)' }}
            >
              <div>
                <div className="font-display text-xl font-extrabold tabular-nums">{cloudTrips}</div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Trips
                </div>
              </div>
              <div>
                <div className="font-display text-xl font-extrabold tabular-nums">{cloudCosts}</div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Kharch
                </div>
              </div>
              <div>
                <div className="font-display text-xl font-extrabold tabular-nums">{cloudDocs}</div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Docs
                </div>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-semibold m-0" style={{ color: 'var(--bad)' }}>
                {errorMsg}
              </p>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={busy}
                className="gh-btn gh-btn-main w-full py-3"
                onClick={() => void handleApplyChoice('restore')}
              >
                {busy ? 'Restoring...' : 'Restore Everything & Open App'}
              </button>

              {hasLocalData && (
                <button
                  type="button"
                  disabled={busy}
                  className="gh-btn w-full py-2.5"
                  onClick={() => void handleApplyChoice('merge')}
                >
                  Merge Both (Keep Phone + Drive)
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                className="gh-btn w-full py-2 text-xs"
                style={{ color: 'var(--mut)' }}
                onClick={() => void handleApplyChoice('fresh')}
              >
                {hasLocalData ? 'Keep Phone Data & Overwrite Drive' : 'Start Fresh Instead'}
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-xs mt-6" style={{ color: 'var(--mut)' }}>
          100% Free • Auto-synced to your own Google Drive
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between max-w-[460px] mx-auto px-4 py-6">
      <div>
        {/* Taxi Hero */}
        <div className="hero">
          <div className="flex items-center justify-center gap-2 mb-1">
            <BrandLogo size={36} className="rounded-xl shadow" />
            <span className="text-xs uppercase tracking-wider opacity-85">
              Cab &amp; Rental Ledger
            </span>
          </div>
          <div className="plate">
            <span className="plate-amount" style={{ fontSize: '1.85rem' }}>
              GAADI HISAAB
            </span>
            <span className="text-xs font-bold tracking-wide opacity-85">
              TRIP • KHARCH • BOOKINGS
            </span>
          </div>

          <div className="road mt-3">
            <svg viewBox="0 0 90 42" aria-hidden="true">
              <path
                fill="#f5c400"
                d="M4 32V23q1-5 9-6l12-12q3-3 8-3h23q5 0 9 4l10 11q11 2 11 9v6z"
              />
              <path fill="#202a30" d="M24 17l8-9h12v9zM49 8h8l9 9H49z" />
              <g fill="#111" stroke="#fff" strokeWidth="3">
                <circle cx="23" cy="32" r="7" />
                <circle cx="68" cy="32" r="7" />
              </g>
            </svg>
          </div>
        </div>

        {/* Sign-In Card */}
        <div className="card-box mt-4 space-y-3.5 p-4">
          <div>
            <h1 className="text-lg font-extrabold m-0">Keep every trip safe</h1>
            <p className="text-sm mt-1 mb-0" style={{ color: 'var(--mut)' }}>
              Sign in with Google so all trips, pending payments, and expenses auto-save to your
              Google Drive. Even if you change phones, nothing is lost.
            </p>
          </div>

          {errorMsg && (
            <div
              className="text-xs font-semibold p-2.5 rounded-xl border"
              style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }}
              role="alert"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            className="gh-btn gh-btn-main w-full py-3 text-base"
            onClick={() => void handleGoogleSignIn()}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#17211f"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {busy ? 'Connecting to Google...' : 'Continue with Google'}
          </button>

          <button
            type="button"
            disabled={busy}
            className="gh-btn w-full py-2.5 text-sm"
            style={{ color: 'var(--mut)' }}
            onClick={() => void onSkipOffline()}
          >
            Use offline for now (skip sign-in)
          </button>
        </div>
      </div>

      <p className="text-center text-xs mt-6" style={{ color: 'var(--mut)' }}>
        100% Free • Saves to your own 15 GB Google Drive • Works offline
      </p>
    </div>
  );
};
