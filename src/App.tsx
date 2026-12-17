import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, CloudOff, RefreshCw, Smartphone } from 'lucide-react';
import { db, DEFAULT_SETTINGS, initializeDatabase } from './db/database';
import { clearAllData, loadSampleData } from './db/seedData';
import { buildBackupPayload } from './services/backupService';
import {
  clearCachedToken,
  getValidCachedToken,
  requestDriveAccessToken,
  uploadBackupToDrive
} from './services/googleDriveService';
import { AppSettings, Cost, DocReminder, TabId, Trip } from './types';
import { HomeView } from './components/HomeView';
import { TripView } from './components/TripView';
import { KharchView } from './components/KharchView';
import { MonthsView } from './components/MonthsView';
import { MoreView } from './components/MoreView';
import { LoginView } from './components/LoginView';
import { BrandLogo } from './components/BrandLogo';

export type DriveSyncStatus =
  | 'off'
  | 'synced'
  | 'syncing'
  | 'needs_reconnect'
  | 'offline'
  | 'error';

const NAV_ITEMS: { id: TabId; icon: string; label: string }[] = [
  { id: 'Home', icon: '🏠', label: 'Home' },
  { id: 'Trip', icon: '🚕', label: 'Trip' },
  { id: 'Kharch', icon: '⛽', label: 'Kharch' },
  { id: 'Months', icon: '📊', label: 'Months' },
  { id: 'More', icon: '🔔', label: 'More' }
];

export function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabId>('Home');
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [phonePreview, setPhonePreview] = useState(false);
  const [syncStatus, setSyncStatus] = useState<DriveSyncStatus>('off');
  const [syncError, setSyncError] = useState('');

  const syncTimerRef = useRef<number | null>(null);
  const hasMountedDataRef = useRef(false);

  useEffect(() => {
    void initializeDatabase().then(() => setReady(true));
  }, []);

  const trips = useLiveQuery(() => db.trips.toArray(), [], [] as Trip[]);
  const costs = useLiveQuery(() => db.costs.toArray(), [], [] as Cost[]);
  const docs = useLiveQuery(() => db.docs.toArray(), [], [] as DocReminder[]);
  const settings = useLiveQuery(() => db.settings.get('default'), [], DEFAULT_SETTINGS);

  useEffect(() => {
    const mode = settings?.theme ?? 'auto';
    const root = document.documentElement;
    if (mode === 'auto') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', mode);
    }
  }, [settings?.theme]);

  const performDriveUpload = useCallback(async (interactiveIfExpired = false): Promise<boolean> => {
    const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
    if (!current.driveAutoSync && !interactiveIfExpired) {
      setSyncStatus('off');
      return false;
    }

    if (!navigator.onLine) {
      setSyncStatus('offline');
      return false;
    }

    let token = getValidCachedToken();
    if (!token && interactiveIfExpired && current.googleClientId) {
      try {
        token = await requestDriveAccessToken(current.googleClientId, false);
      } catch {
        token = await requestDriveAccessToken(current.googleClientId, true);
      }
    }

    if (!token) {
      setSyncStatus('needs_reconnect');
      return false;
    }

    try {
      setSyncStatus('syncing');
      setSyncError('');
      const payload = await buildBackupPayload();
      const res = await uploadBackupToDrive(
        token,
        payload,
        current.driveFolderId,
        current.driveFileId
      );
      await db.settings.put({
        ...current,
        id: 'default',
        driveFolderId: res.folderId,
        driveFileId: res.fileId,
        lastDriveSyncAt: res.modifiedTime,
        lastBackupAt: res.modifiedTime
      });
      setSyncStatus('synced');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'AUTH_EXPIRED') {
        setSyncStatus('needs_reconnect');
      } else {
        setSyncStatus('error');
        setSyncError(msg);
      }
      return false;
    }
  }, []);

  // Debounced background auto-sync whenever trips, costs, or docs change
  const dataFingerprint = JSON.stringify({
    t: trips.length,
    c: costs.length,
    d: docs.length,
    ts: trips.map((x) => `${x.id}:${x.status}:${x.received}:${x.charge}`).join(','),
    cs: costs.map((x) => `${x.id}:${x.amount}`).join(','),
    ds: docs.map((x) => `${x.id}:${x.date}`).join(',')
  });

  useEffect(() => {
    if (!ready) return;
    if (!hasMountedDataRef.current) {
      hasMountedDataRef.current = true;
      if (settings?.driveAutoSync) {
        setSyncStatus(getValidCachedToken() ? 'synced' : 'needs_reconnect');
      } else {
        setSyncStatus('off');
      }
      return;
    }

    if (!settings?.driveAutoSync) {
      setSyncStatus('off');
      return;
    }

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(() => {
      void performDriveUpload(false);
    }, 1800);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [ready, dataFingerprint, settings?.driveAutoSync, performDriveUpload]);

  // Retry sync automatically when internet returns
  useEffect(() => {
    const onOnline = () => {
      if (settings?.driveAutoSync) {
        void performDriveUpload(false);
      }
    };
    const onOffline = () => {
      if (settings?.driveAutoSync) {
        setSyncStatus('offline');
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [settings?.driveAutoSync, performDriveUpload]);

  const navigateTo = (nextTab: TabId) => {
    setTab(nextTab);
    if (nextTab !== 'Trip') setEditingTrip(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSaveTrip = async (trip: Trip) => {
    await db.trips.put(trip);
    setEditingTrip(null);
    navigateTo('Home');
  };

  const handleEditTrip = (trip: Trip) => {
    setEditingTrip(trip);
    setTab('Trip');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleMarkTripDone = async (id: string) => {
    await db.trips.update(id, { status: 'Done' });
  };

  const handleMarkTripPaid = async (id: string) => {
    const trip = await db.trips.get(id);
    if (trip) {
      await db.trips.update(id, { received: trip.charge });
    }
  };

  const handleDeleteTrip = async (id: string) => {
    await db.trips.delete(id);
  };

  const handleAddCost = async (cost: Cost) => {
    await db.costs.put(cost);
  };

  const handleDeleteCost = async (id: string) => {
    await db.costs.delete(id);
  };

  const handleAddDoc = async (doc: DocReminder) => {
    await db.docs.put(doc);
  };

  const handleDeleteDoc = async (id: string) => {
    await db.docs.delete(id);
  };

  const handleRenewDoc = async (doc: DocReminder) => {
    const d = new Date(`${doc.date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return;
    if (doc.type === 'EMI') {
      d.setMonth(d.getMonth() + 1);
    } else if (doc.type === 'PUC' || doc.type === 'Service') {
      d.setMonth(d.getMonth() + 6);
    } else {
      d.setFullYear(d.getFullYear() + 1);
    }
    const nextIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    await db.docs.update(doc.id, { date: nextIso });
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
    await db.settings.put({ ...current, ...patch, id: 'default' });
  };

  const handleDisconnectDrive = async () => {
    clearCachedToken();
    await handleUpdateSettings({
      driveAutoSync: false,
      skippedLogin: false,
      driveEmail: '',
      driveFileId: '',
      driveFolderId: ''
    });
    setSyncStatus('off');
    setSyncError('');
  };

  if (!ready) {
    return (
      <main className="max-w-[540px] mx-auto px-3.5 py-8 text-center">
        <div className="plate">
          <span className="plate-amount text-2xl">Gaadi Hisaab</span>
        </div>
        <p className="mt-4 text-sm" style={{ color: 'var(--mut)' }}>
          Loading your ledger...
        </p>
      </main>
    );
  }

  const showLoginScreen = Boolean(
    settings && !settings.driveAutoSync && !settings.skippedLogin
  );

  const renderSyncPill = () => {
    if (!settings?.driveAutoSync) {
      return (
        <button
          type="button"
          className="gh-btn text-xs py-1 px-2.5"
          onClick={() => void handleUpdateSettings({ skippedLogin: false })}
        >
          <Cloud size={13} /> Sign in with Google
        </button>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="gh-btn text-xs py-1 px-2.5" style={{ color: 'var(--mut)' }}>
          <RefreshCw size={12} className="animate-spin" /> Syncing Drive...
        </span>
      );
    }
    if (syncStatus === 'synced') {
      return (
        <button
          type="button"
          className="gh-btn text-xs py-1 px-2.5"
          style={{ color: 'var(--good)' }}
          onClick={() => void performDriveUpload(true)}
          title="Synced to Google Drive — click to sync again"
        >
          <Cloud size={13} /> Drive synced
        </button>
      );
    }
    if (syncStatus === 'offline') {
      return (
        <span className="gh-btn text-xs py-1 px-2.5" style={{ color: 'var(--mut)' }}>
          <CloudOff size={13} /> Offline (will sync online)
        </span>
      );
    }
    return (
      <button
        type="button"
        className="gh-btn text-xs py-1 px-2.5"
        style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }}
        onClick={() => void performDriveUpload(true)}
        title={syncError || 'Tap to reconnect Google Drive'}
      >
        <Cloud size={13} /> {syncStatus === 'error' ? 'Drive sync retry' : 'Reconnect Drive'}
      </button>
    );
  };

  const content = (
    <>
      {tab === 'Home' && (
        <HomeView
          trips={trips}
          costs={costs}
          docs={docs}
          settings={settings}
          onNavigate={navigateTo}
          onEditTrip={handleEditTrip}
          onMarkTripDone={handleMarkTripDone}
          onMarkTripPaid={handleMarkTripPaid}
          onDeleteTrip={handleDeleteTrip}
          onRenewDoc={handleRenewDoc}
          onLoadSample={loadSampleData}
        />
      )}

      {tab === 'Trip' && (
        <TripView
          trips={trips}
          editingTrip={editingTrip}
          settings={settings}
          onSaveTrip={handleSaveTrip}
          onCancelEdit={() => setEditingTrip(null)}
          onEditTrip={handleEditTrip}
          onMarkTripDone={handleMarkTripDone}
          onMarkTripPaid={handleMarkTripPaid}
          onDeleteTrip={handleDeleteTrip}
        />
      )}

      {tab === 'Kharch' && (
        <KharchView
          costs={costs}
          onAddCost={handleAddCost}
          onDeleteCost={handleDeleteCost}
        />
      )}

      {tab === 'Months' && (
        <MonthsView trips={trips} costs={costs} settings={settings} />
      )}

      {tab === 'More' && (
        <MoreView
          trips={trips}
          costs={costs}
          docs={docs}
          settings={settings ?? DEFAULT_SETTINGS}
          syncStatus={syncStatus}
          onSyncNow={() => performDriveUpload(true)}
          onOpenLogin={async () => {
            await handleUpdateSettings({ skippedLogin: false });
          }}
          onDisconnectDrive={handleDisconnectDrive}
          onAddDoc={handleAddDoc}
          onDeleteDoc={handleDeleteDoc}
          onRenewDoc={handleRenewDoc}
          onUpdateSettings={handleUpdateSettings}
          onLoadSample={loadSampleData}
          onClearAll={clearAllData}
        />
      )}
    </>
  );

  const navBar = (isFramed: boolean) => (
    <nav
      aria-label="Primary navigation"
      className={`${
        isFramed ? 'shrink-0' : 'fixed bottom-0 left-0 right-0'
      } flex border-t z-30`}
      style={{
        background: 'var(--card)',
        borderColor: 'var(--line)',
        borderRadius: '20px 20px 0 0',
        padding: isFramed
          ? '6px 4px 8px'
          : '6px 4px calc(6px + env(safe-area-inset-bottom, 0px))'
      }}
    >
      {NAV_ITEMS.map((item) => {
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateTo(item.id)}
            className="flex-1 mx-0.5 py-2 border-0 rounded-[14px] text-[0.85rem] leading-tight cursor-pointer transition-colors"
            style={
              active
                ? { background: 'var(--plate)', color: 'var(--on)', fontWeight: 700 }
                : { background: 'transparent', color: 'var(--ink)' }
            }
          >
            <i className="block not-italic text-[1.25rem]" aria-hidden="true">
              {item.icon}
            </i>
            {item.label}
          </button>
        );
      })}
    </nav>
  );

  const mainArea = showLoginScreen ? (
    <LoginView
      settings={settings ?? DEFAULT_SETTINGS}
      localCounts={{ trips: trips.length, costs: costs.length, docs: docs.length }}
      onCompleteLogin={async (patch) => {
        await handleUpdateSettings(patch);
        setSyncStatus('synced');
        setTab('Home');
      }}
      onSkipOffline={async () => {
        await handleUpdateSettings({ skippedLogin: true });
      }}
    />
  ) : (
    <>
      {phonePreview ? (
        <div className="flex-1 overflow-y-auto px-3.5 pt-3 pb-6">{content}</div>
      ) : (
        <main className="max-w-[540px] mx-auto px-3.5 pt-3 pb-28">{content}</main>
      )}
      {navBar(phonePreview)}
    </>
  );

  return (
    <div className="min-h-screen">
      {/* Top Brand Header + Drive Sync + Desktop Android Phone View toggle */}
      {!showLoginScreen && (
        <header className="flex items-center justify-between gap-2 max-w-[540px] mx-auto px-3.5 pt-2.5 pb-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={38} className="rounded-xl shrink-0 shadow-sm" />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-[1.08rem] leading-none truncate">
                Gaadi Hisaab
              </div>
              <div className="text-[0.72rem] truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                {settings?.vehicleNumber || 'Cab & Rental Ledger'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {renderSyncPill()}
            <button
              type="button"
              className={`hidden md:inline-flex gh-btn text-xs py-1 px-2.5 ${phonePreview ? 'gh-btn-main' : ''}`}
              onClick={() => setPhonePreview((v) => !v)}
            >
              <Smartphone size={14} /> {phonePreview ? 'Exit Phone' : 'Phone View'}
            </button>
          </div>
        </header>
      )}

      {showLoginScreen && (
        <div className="hidden md:flex justify-end max-w-[540px] mx-auto px-3.5 pt-2">
          <button
            type="button"
            className={`gh-btn text-xs py-1 px-3 ${phonePreview ? 'gh-btn-main' : ''}`}
            onClick={() => setPhonePreview((v) => !v)}
          >
            <Smartphone size={14} /> {phonePreview ? 'Exit Android Phone View' : 'Android Phone View'}
          </button>
        </div>
      )}

      {phonePreview ? (
        <div className="hidden md:flex justify-center py-4 px-4">
          <div
            className="w-[400px] h-[800px] rounded-[40px] border-[10px] shadow-2xl overflow-hidden flex flex-col"
            style={{ borderColor: '#17211f', background: 'var(--bg)' }}
          >
            <div className="bg-[#17211f] text-white text-[11px] px-5 py-1.5 flex items-center justify-between shrink-0">
              <span>Gaadi Hisaab • Android</span>
              <span className="w-3 h-3 rounded-full bg-[#31403d]" aria-hidden="true" />
              <span>5G • 100%</span>
            </div>
            {showLoginScreen ? (
              <div className="flex-1 overflow-y-auto">{mainArea}</div>
            ) : (
              mainArea
            )}
          </div>
        </div>
      ) : (
        mainArea
      )}
    </div>
  );
}

export default App;
