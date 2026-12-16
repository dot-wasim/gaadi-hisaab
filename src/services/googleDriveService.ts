import { db, normalizeCost, normalizeDoc, normalizeTrip } from '../db/database';
import { GaadiBackupPayload } from '../types';

const DRIVE_SCOPES =
  'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
const FOLDER_NAME = 'Gaadi Hisaab';
const BACKUP_FILENAME = 'gaadi-hisaab-backup.json';

const TOKEN_STORAGE_KEY = 'gaadi-hisaab-drive-token';
const TOKEN_EXPIRY_KEY = 'gaadi-hisaab-drive-token-exp';

function setCachedToken(token: string, expiresInSec: number): void {
  const expiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(expiresAt));
  } catch {
    // Ignore sessionStorage restriction
  }
}

export function getValidCachedToken(): string | null {
  try {
    const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    const exp = Number(sessionStorage.getItem(TOKEN_EXPIRY_KEY) || 0);
    if (token && exp > Date.now()) {
      return token;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function clearCachedToken(): void {
  try {
    const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (token && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(token);
    }
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_EXPIRY_KEY);
  } catch {
    // Ignore
  }
}

async function ensureGisLoaded(): Promise<void> {
  if (window.google?.accounts?.oauth2) return;

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    let tries = 0;

    const checkReady = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      tries += 1;
      if (tries > 40) {
        reject(new Error('Google Sign-In could not load. Check your internet connection.'));
        return;
      }
      setTimeout(checkReady, 150);
    };

    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onerror = () => reject(new Error('Failed to load Google Sign-In script.'));
      document.head.appendChild(s);
    }

    checkReady();
  });
}

export async function requestDriveAccessToken(
  clientId: string,
  interactive = true
): Promise<string> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Enter your Google OAuth Client ID first.');
  }

  await ensureGisLoaded();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Sign-In is unavailable right now.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: cleanId,
      scope: DRIVE_SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google sign-in cancelled.'));
          return;
        }
        setCachedToken(resp.access_token, resp.expires_in ?? 3500);
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google popup could not open.'));
      }
    });

    client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}

async function driveFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {})
    }
  });

  if (res.status === 401) {
    clearCachedToken();
    throw new Error('AUTH_EXPIRED');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive error (${res.status}): ${errText.slice(0, 140)}`);
  }

  return (await res.json()) as T;
}

export async function fetchGoogleUserEmail(token: string): Promise<string> {
  try {
    const data = await driveFetch<{ email?: string }>(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      token
    );
    return data.email || '';
  } catch {
    return '';
  }
}

export async function findOrCreateDriveFolder(
  token: string,
  knownFolderId?: string
): Promise<string> {
  if (knownFolderId) {
    try {
      const existing = await driveFetch<{ id: string; trashed?: boolean }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(knownFolderId)}?fields=id,trashed`,
        token
      );
      if (existing.id && !existing.trashed) return existing.id;
    } catch {
      // Folder missing/trashed — search or recreate below
    }
  }

  const q = encodeURIComponent(
    `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const list = await driveFetch<{ files: { id: string }[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    token
  );

  if (list.files?.length > 0) {
    return list.files[0].id;
  }

  const created = await driveFetch<{ id: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    }
  );

  return created.id;
}

export async function findBackupFile(
  token: string,
  folderId?: string
): Promise<{ id: string; modifiedTime?: string } | null> {
  const parentClause = folderId ? ` and '${folderId}' in parents` : '';
  const q = encodeURIComponent(
    `name = '${BACKUP_FILENAME}' and trashed = false${parentClause}`
  );
  const list = await driveFetch<{ files: { id: string; modifiedTime?: string }[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,modifiedTime)&spaces=drive`,
    token
  );
  return list.files?.[0] ?? null;
}

export async function uploadBackupToDrive(
  token: string,
  payload: GaadiBackupPayload,
  knownFolderId?: string,
  knownFileId?: string
): Promise<{ folderId: string; fileId: string; modifiedTime: string }> {
  const folderId = await findOrCreateDriveFolder(token, knownFolderId);
  let targetFileId = knownFileId;

  if (!targetFileId) {
    const found = await findBackupFile(token, folderId);
    targetFileId = found?.id;
  }

  const boundary = '-------gaadi_hisaab_sync_boundary';
  const metadata: Record<string, unknown> = {
    name: BACKUP_FILENAME,
    mimeType: 'application/json'
  };
  if (!targetFileId) {
    metadata.parents = [folderId];
  }

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const uploadUrl = targetFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(targetFileId)}?uploadType=multipart&fields=id,modifiedTime`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime`;

  try {
    const saved = await driveFetch<{ id: string; modifiedTime?: string }>(uploadUrl, token, {
      method: targetFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body
    });

    return {
      folderId,
      fileId: saved.id,
      modifiedTime: saved.modifiedTime || new Date().toISOString()
    };
  } catch (err) {
    // If cached fileId was deleted in Drive, retry once creating a fresh file
    if (targetFileId && String(err).includes('404')) {
      return uploadBackupToDrive(token, payload, folderId, undefined);
    }
    throw err;
  }
}

export async function downloadBackupFromDrive(
  token: string,
  fileId: string
): Promise<GaadiBackupPayload> {
  return driveFetch<GaadiBackupPayload>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    token
  );
}

export async function mergeBackupIntoLocal(
  cloudPayload: GaadiBackupPayload
): Promise<{ addedTrips: number; addedCosts: number; addedDocs: number }> {
  const cloudTrips = Array.isArray(cloudPayload.trips) ? cloudPayload.trips.map(normalizeTrip) : [];
  const cloudCosts = Array.isArray(cloudPayload.costs) ? cloudPayload.costs.map(normalizeCost) : [];
  const cloudDocs = Array.isArray(cloudPayload.docs) ? cloudPayload.docs.map(normalizeDoc) : [];

  let addedTrips = 0;
  let addedCosts = 0;
  let addedDocs = 0;

  await db.transaction('rw', db.trips, db.costs, db.docs, async () => {
    const [existingTripIds, existingCostIds, existingDocIds] = await Promise.all([
      db.trips.toCollection().primaryKeys(),
      db.costs.toCollection().primaryKeys(),
      db.docs.toCollection().primaryKeys()
    ]);

    const tripSet = new Set(existingTripIds);
    const costSet = new Set(existingCostIds);
    const docSet = new Set(existingDocIds);

    const newTrips = cloudTrips.filter((t) => !tripSet.has(t.id));
    const newCosts = cloudCosts.filter((c) => !costSet.has(c.id));
    const newDocs = cloudDocs.filter((d) => !docSet.has(d.id));

    if (newTrips.length) await db.trips.bulkPut(newTrips);
    if (newCosts.length) await db.costs.bulkPut(newCosts);
    if (newDocs.length) await db.docs.bulkPut(newDocs);

    addedTrips = newTrips.length;
    addedCosts = newCosts.length;
    addedDocs = newDocs.length;
  });

  return { addedTrips, addedCosts, addedDocs };
}
