import { createContext, useContext, useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import * as Notifications from 'expo-notifications';

import { getSettings, updateSettings } from '@/src/db/repository';
import type { AppSettings } from '@/src/db/types';
import {
  cancelExistingReminder,
  requestNotificationAccess,
  syncDailyReviewReminder,
} from '@/src/utils/notifications';

type AppContextValue = {
  ready: boolean;
  settings: AppSettings | null;
  refreshToken: number;
  markNeedsRefresh: () => void;
  reloadSettings: () => Promise<AppSettings | null>;
  saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  setNotificationsEnabled: (enabled: boolean) => Promise<boolean>;
  syncNotifications: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    let isMounted = true;
    getSettings(db)
      .then((loaded) => {
        if (!isMounted) {
          return;
        }
        setSettings(loaded);
        setReady(true);
      })
      .catch((error) => {
        throw error;
      });

    return () => {
      isMounted = false;
    };
  }, [db]);

  const syncNotificationsEvent = useEffectEvent(
    async (nextSettings: AppSettings | null = settings) => {
      if (!nextSettings) {
        return;
      }

      const notificationId = await syncDailyReviewReminder(db, nextSettings);
      if (notificationId !== nextSettings.notificationId) {
        const saved = await updateSettings(db, { notificationId });
        setSettings(saved);
      }
    }
  );

  const reloadSettings = useEffectEvent(async () => {
    const loaded = await getSettings(db);
    setSettings(loaded);
    return loaded;
  });

  useEffect(() => {
    if (!ready || !settings) {
      return;
    }

    syncNotificationsEvent();
  }, [
    ready,
    settings,
    settings?.notificationsEnabled,
    settings?.notificationId,
    settings?.reminderHour,
    settings?.reminderMinute,
    syncNotificationsEvent,
  ]);

  useEffect(() => {
    if (!ready || !settings) {
      return;
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncNotificationsEvent();
      }
    });

    return () => subscription.remove();
  }, [ready, settings, syncNotificationsEvent]);

  async function saveSettings(patch: Partial<AppSettings>) {
    const next = await updateSettings(db, patch);
    setSettings(next);
    return next;
  }

  async function setNotificationsEnabled(enabled: boolean): Promise<boolean> {
    if (!settings) {
      return false;
    }

    if (!enabled) {
      await cancelExistingReminder(settings.notificationId);
      const next = await saveSettings({ notificationsEnabled: false, notificationId: null });
      setRefreshToken((value) => value + 1);
      setSettings(next);
      return true;
    }

    const granted = await requestNotificationAccess();
    if (!granted) {
      return false;
    }

    const next = await saveSettings({ notificationsEnabled: true });
    await syncNotificationsEvent(next);
    setRefreshToken((value) => value + 1);
    return true;
  }

  const value: AppContextValue = {
    ready,
    settings,
    refreshToken,
    markNeedsRefresh: () => setRefreshToken((current) => current + 1),
    reloadSettings: async () => reloadSettings(),
    saveSettings: async (patch) => {
      const next = await saveSettings(patch);
      setRefreshToken((current) => current + 1);
      if ('notificationsEnabled' in patch || 'reminderHour' in patch || 'reminderMinute' in patch) {
        await syncNotificationsEvent(next);
      }
      return next;
    },
    setNotificationsEnabled,
    syncNotifications: async () => {
      await syncNotificationsEvent();
    },
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return context;
}
