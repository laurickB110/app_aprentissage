import { isSameDay, startOfDay } from 'date-fns';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  countDueOnDate,
  getDashboardSummary,
  getUpcomingReminderCandidates,
} from '@/src/db/repository';
import type { AppLanguage, AppSettings } from '@/src/db/types';
import { normalizeLanguage, translate } from '@/src/i18n';
import { firstUpcomingReminderDate } from '@/src/utils/time';

export const DAILY_REVIEW_CHANNEL_ID = 'daily-review';

export async function ensureNotificationChannel(language: AppLanguage): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(DAILY_REVIEW_CHANNEL_ID, {
    name: translate('notifications.channelName', {}, language),
    description: translate('notifications.channelDescription', {}, language),
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 140],
    lightColor: '#cf5a44',
  });
}

export async function requestNotificationAccess(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }

  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export async function cancelExistingReminder(notificationId: string | null): Promise<void> {
  if (!notificationId) {
    return;
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore stale identifiers.
  }
}

export async function syncDailyReviewReminder(
  db: SQLiteDatabase,
  settings: AppSettings
): Promise<string | null> {
  const language = normalizeLanguage(settings.language);
  await ensureNotificationChannel(language);
  await cancelExistingReminder(settings.notificationId);

  if (!settings.notificationsEnabled) {
    return null;
  }

  const summary = await getDashboardSummary(db, settings);
  const now = new Date();
  const candidateDates = await getUpcomingReminderCandidates(db);
  const withToday =
    summary.dueNowCount + summary.dueLaterTodayCount > 0
      ? [startOfDay(now), ...candidateDates]
      : candidateDates;
  const uniqueCandidates = withToday.filter(
    (candidate, index) =>
      withToday.findIndex((entry) => entry.toDateString() === candidate.toDateString()) === index
  );
  const reminderDate = firstUpcomingReminderDate(
    uniqueCandidates,
    settings.reminderHour,
    settings.reminderMinute,
    now
  );

  if (!reminderDate) {
    return null;
  }

  const dueCount = isSameDay(reminderDate, now)
    ? summary.dueNowCount + summary.dueLaterTodayCount
    : await countDueOnDate(db, reminderDate);

  if (dueCount <= 0) {
    return null;
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: translate(
        dueCount === 1 ? 'notifications.readyTitleOne' : 'notifications.readyTitleOther',
        { count: dueCount },
        language
      ),
      body: translate('notifications.readyBody', {}, language),
      data: {
        href: '/(tabs)/today',
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderDate,
      channelId: DAILY_REVIEW_CHANNEL_ID,
    },
  });
}
