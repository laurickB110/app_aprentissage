import {
  addDays,
  addMinutes,
  differenceInCalendarDays,
  endOfDay,
  format,
  isAfter,
  isBefore,
  isSameDay,
  startOfDay,
} from 'date-fns';
import { enUS, fr } from 'date-fns/locale';

import type { AppLanguage } from '@/src/db/types';

export function nowIso(): string {
  return new Date().toISOString();
}

export function toIso(date: Date): string {
  return date.toISOString();
}

export function fromIso(input: string): Date {
  return new Date(input);
}

export function addMinutesIso(input: string, minutes: number): string {
  return toIso(addMinutes(fromIso(input), minutes));
}

export function addDaysIso(input: string, days: number): string {
  return toIso(addDays(fromIso(input), days));
}

export function startOfLocalDay(date: Date): Date {
  return startOfDay(date);
}

export function endOfLocalDay(date: Date): Date {
  return endOfDay(date);
}

function getDateLocale(language: AppLanguage) {
  return language === 'fr' ? fr : enUS;
}

export function formatRelativeStudyDate(
  iso: string,
  translate: (key: string, params?: Record<string, string | number>) => string,
  language: AppLanguage,
  now = new Date()
): string {
  const due = fromIso(iso);
  const dueTime = format(due, 'HH:mm', { locale: getDateLocale(language) });

  if (isSameDay(due, now)) {
    return translate('time.todayAt', { time: dueTime });
  }

  const dayDelta = differenceInCalendarDays(due, now);
  if (dayDelta === 1) {
    return translate('time.tomorrowAt', { time: dueTime });
  }

  return format(due, 'EEE d MMM, HH:mm', { locale: getDateLocale(language) });
}

export function dueWindowLabel(reviewWindow: string, translate: (key: string) => string): string {
  switch (reviewWindow) {
    case 'morning':
      return translate('reviewWindow.morningFocus');
    case 'afternoon':
      return translate('reviewWindow.afternoonFocus');
    case 'evening':
    default:
      return translate('reviewWindow.eveningFocus');
  }
}

export function buildReminderDate(baseDate: Date, hour: number, minute: number): Date {
  const reminderDate = new Date(baseDate);
  reminderDate.setHours(hour, minute, 0, 0);
  return reminderDate;
}

export function firstUpcomingReminderDate(
  candidateDates: Date[],
  hour: number,
  minute: number,
  now = new Date()
): Date | null {
  for (const candidate of candidateDates) {
    const reminderDate = buildReminderDate(candidate, hour, minute);
    if (isAfter(reminderDate, now)) {
      return reminderDate;
    }
  }

  return null;
}

export function isWithinToday(date: Date, now = new Date()): boolean {
  return !isBefore(date, startOfLocalDay(now)) && !isAfter(date, endOfLocalDay(now));
}
