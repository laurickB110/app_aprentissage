import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { LoadingState } from '@/src/components/LoadingState';
import { Pill } from '@/src/components/Pill';
import { ProgressBar } from '@/src/components/ProgressBar';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import type { AppLanguage, AppSettings, CosmeticCategory, CosmeticId, ReviewWindow } from '@/src/db/types';
import {
  getAvatarGlyph,
  getCosmeticLabel,
  getCosmeticsByCategory,
  getThemeSkin,
  normalizeUnlockedCosmetics,
} from '@/src/features/game/cosmetics';
import { buildGameProgress } from '@/src/features/game/progression';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';

const LIMITS = [5, 10, 12, 15, 20];
const REVIEW_WINDOWS: ReviewWindow[] = ['morning', 'afternoon', 'evening'];
const LANGUAGES: AppLanguage[] = ['en', 'fr'];

function reviewWindowLabel(window: ReviewWindow, t: (key: string) => string): string {
  if (window === 'morning') {
    return t('reviewWindow.morning');
  }
  if (window === 'afternoon') {
    return t('reviewWindow.afternoon');
  }
  return t('reviewWindow.evening');
}

function languageLabel(language: AppLanguage, t: (key: string) => string): string {
  return language === 'fr' ? t('common.french') : t('common.english');
}

export default function SettingsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { ready, settings, saveSettings, setNotificationsEnabled } = useApp();
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [busy, setBusy] = useState(false);

  const reminderDate = useMemo(() => {
    const base = new Date();
    base.setHours(settings?.reminderHour ?? 19, settings?.reminderMinute ?? 30, 0, 0);
    return base;
  }, [settings]);

  const progress = settings ? buildGameProgress(settings) : null;
  const unlockedCosmetics = normalizeUnlockedCosmetics(settings?.unlockedCosmetics);
  const equippedSkin = getThemeSkin(settings?.equippedTheme ?? 'theme-classic');
  const avatarGlyph = getAvatarGlyph(settings?.equippedAvatar ?? 'avatar-orbit');

  const updatePatch = async (patch: Partial<AppSettings>) => {
    setBusy(true);
    try {
      await saveSettings(patch);
    } finally {
      setBusy(false);
    }
  };

  const onReminderChange = async (_event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowTimePicker(false);
    if (!selectedDate) {
      return;
    }

    await updatePatch({
      reminderHour: selectedDate.getHours(),
      reminderMinute: selectedDate.getMinutes(),
    });
  };

  const equipCosmetic = async (
    category: CosmeticCategory,
    selectedId: CosmeticId,
    currentlyUnlocked: CosmeticId[]
  ) => {
    if (!currentlyUnlocked.includes(selectedId)) {
      return;
    }

    if (category === 'theme') {
      await updatePatch({ equippedTheme: selectedId });
      return;
    }

    if (category === 'sleeve') {
      await updatePatch({ equippedSleeve: selectedId });
      return;
    }

    await updatePatch({ equippedAvatar: selectedId });
  };

  if (!ready || !settings) {
    return (
      <Screen title={t('settings.title')} subtitle={t('settings.subtitle')}>
        <LoadingState label={t('settings.loading')} />
      </Screen>
    );
  }

  return (
    <Screen title={t('settings.title')} subtitle={t('settings.subtitle')}>
      <SurfaceCard>
        <View style={styles.rowBetween}>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.dailyLimitTitle')}</AppText>
            <AppText tone="muted">{t('settings.dailyLimitBody')}</AppText>
          </View>
          <Pill label={t('settings.dailyLimitPill', { count: settings.dailyNewCardLimit })} tone="accent" />
        </View>
        <View style={styles.pillWrap}>
          {LIMITS.map((limit) => (
            <Pill
              key={limit}
              label={String(limit)}
              onPress={() => updatePatch({ dailyNewCardLimit: limit })}
              selected={settings.dailyNewCardLimit === limit}
            />
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard muted>
        <View style={styles.rowBetween}>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.reviewWindowTitle')}</AppText>
            <AppText tone="muted">{t('settings.reviewWindowBody')}</AppText>
          </View>
        </View>
        <View style={styles.pillWrap}>
          {REVIEW_WINDOWS.map((window) => (
            <Pill
              key={window}
              label={reviewWindowLabel(window, t)}
              onPress={() => updatePatch({ reviewWindow: window })}
              selected={settings.reviewWindow === window}
              tone="secondary"
            />
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard>
        <View style={styles.rowBetween}>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.languageTitle')}</AppText>
            <AppText tone="muted">{t('settings.languageBody')}</AppText>
          </View>
          <Pill label={languageLabel(settings.language, t)} tone="accent" />
        </View>
        <View style={styles.pillWrap}>
          {LANGUAGES.map((language) => (
            <Pill
              key={language}
              label={languageLabel(language, t)}
              onPress={() => updatePatch({ language })}
              selected={settings.language === language}
              tone="secondary"
            />
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard muted>
        <View style={styles.rowBetween}>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.activeRecallTitle')}</AppText>
            <AppText tone="muted">{t('settings.activeRecallBody')}</AppText>
          </View>
          <Switch
            onValueChange={(enabled) => updatePatch({ activeRecallModeEnabled: enabled })}
            trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
            value={settings.activeRecallModeEnabled}
          />
        </View>
      </SurfaceCard>

      <SurfaceCard>
        <View style={styles.rowBetween}>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.dailyReminderTitle')}</AppText>
            <AppText tone="muted">{t('settings.dailyReminderBody')}</AppText>
          </View>
          <Switch
            onValueChange={async (enabled) => {
              setBusy(true);
              try {
                const success = await setNotificationsEnabled(enabled);
                if (!success && enabled) {
                  Alert.alert(t('errors.notificationsStayedOffTitle'), t('errors.notificationsStayedOffBody'));
                }
              } finally {
                setBusy(false);
              }
            }}
            trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
            value={settings.notificationsEnabled}
          />
        </View>

        <Pressable
          disabled={!settings.notificationsEnabled}
          onPress={() => setShowTimePicker(true)}
          style={[styles.timeButton, !settings.notificationsEnabled && styles.disabledRow]}
        >
          <View style={styles.copyBlock}>
            <AppText variant="label">{t('settings.reminderTimeTitle')}</AppText>
            <AppText tone="muted">
              {reminderDate.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </AppText>
          </View>
          <Pill label={t('common.change')} />
        </Pressable>

        {showTimePicker ? (
          <DateTimePicker
            display="default"
            mode="time"
            onChange={onReminderChange}
            value={reminderDate}
          />
        ) : null}
      </SurfaceCard>

      <SurfaceCard
        style={[
          styles.collectionCard,
          { backgroundColor: equippedSkin.highlight, borderColor: equippedSkin.border },
        ]}
      >
        <View style={styles.collectionHeader}>
          <View style={[styles.avatar, { backgroundColor: equippedSkin.accentSoft }]}>
            <AppText variant="title">{avatarGlyph}</AppText>
          </View>
          <View style={styles.copyBlock}>
            <AppText variant="title">{t('settings.gameLayerTitle')}</AppText>
            <AppText tone="muted">{t('settings.gameLayerBody')}</AppText>
          </View>
          <Switch
            onValueChange={(enabled) => updatePatch({ gameModeEnabled: enabled })}
            trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
            value={settings.gameModeEnabled}
          />
        </View>

        {progress ? (
          <View style={styles.levelBlock}>
            <View style={styles.rowBetween}>
              <AppText variant="label">{t('settings.levelCaption', { level: progress.level })}</AppText>
              <AppText tone="muted" variant="caption">
                {t('settings.streakAndReviews', {
                  streak: settings.reviewStreak,
                  reviews: settings.totalReviews,
                })}
              </AppText>
            </View>
            <ProgressBar
              color={equippedSkin.accent}
              max={progress.xpForNextLevel}
              trackColor={equippedSkin.accentSoft}
              value={progress.xpInLevel}
            />
            <AppText tone="muted" variant="caption">
              {t('settings.xpToNextLevel', { xp: progress.xpForNextLevel - progress.xpInLevel })}
            </AppText>
          </View>
        ) : null}

        <View style={styles.toggleList}>
          <View style={styles.toggleRow}>
            <View style={styles.copyBlock}>
              <AppText variant="label">{t('settings.focusModeTitle')}</AppText>
              <AppText tone="muted">{t('settings.focusModeBody')}</AppText>
            </View>
            <Switch
              onValueChange={(enabled) =>
                updatePatch({
                  focusMode: enabled,
                })
              }
              trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
              value={settings.focusMode}
            />
          </View>
          <View style={styles.toggleRow}>
            <View style={styles.copyBlock}>
              <AppText variant="label">{t('settings.soundTitle')}</AppText>
              <AppText tone="muted">{t('settings.soundBody')}</AppText>
            </View>
            <Switch
              disabled={!settings.gameModeEnabled || settings.focusMode}
              onValueChange={(enabled) => updatePatch({ soundEnabled: enabled })}
              trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
              value={settings.soundEnabled}
            />
          </View>
          <View style={styles.toggleRow}>
            <View style={styles.copyBlock}>
              <AppText variant="label">{t('settings.hapticsTitle')}</AppText>
              <AppText tone="muted">{t('settings.hapticsBody')}</AppText>
            </View>
            <Switch
              disabled={!settings.gameModeEnabled || settings.focusMode}
              onValueChange={(enabled) => updatePatch({ hapticsEnabled: enabled })}
              trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
              value={settings.hapticsEnabled}
            />
          </View>
          <View style={styles.toggleRow}>
            <View style={styles.copyBlock}>
              <AppText variant="label">{t('settings.confettiTitle')}</AppText>
              <AppText tone="muted">{t('settings.confettiBody')}</AppText>
            </View>
            <Switch
              disabled={!settings.gameModeEnabled || settings.focusMode}
              onValueChange={(enabled) => updatePatch({ confettiEnabled: enabled })}
              trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
              value={settings.confettiEnabled}
            />
          </View>
          <View style={styles.toggleRow}>
            <View style={styles.copyBlock}>
              <AppText variant="label">{t('settings.rewardsTitle')}</AppText>
              <AppText tone="muted">{t('settings.rewardsBody')}</AppText>
            </View>
            <Switch
              disabled={!settings.gameModeEnabled}
              onValueChange={(enabled) => updatePatch({ rewardsEnabled: enabled })}
              trackColor={{ false: '#d8c4b0', true: '#f0b49c' }}
              value={settings.rewardsEnabled}
            />
          </View>
        </View>
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('settings.collectionTitle')}</AppText>
        <AppText tone="muted">{t('settings.collectionBody')}</AppText>
        <View style={styles.collectionSection}>
          <AppText variant="label">{t('settings.themesTitle')}</AppText>
          <View style={styles.pillWrap}>
            {getCosmeticsByCategory('theme').map((entry) => {
              const unlocked = unlockedCosmetics.includes(entry.id);
              const label = getCosmeticLabel(entry.id, t);
              return (
                <Pill
                  key={entry.id}
                  label={unlocked ? label : `${label} ${t('common.lockedSuffix')}`}
                  onPress={
                    unlocked ? () => equipCosmetic('theme', entry.id, unlockedCosmetics) : undefined
                  }
                  selected={settings.equippedTheme === entry.id}
                  tone={unlocked ? 'accent' : 'warning'}
                />
              );
            })}
          </View>
        </View>
        <View style={styles.collectionSection}>
          <AppText variant="label">{t('settings.sleevesTitle')}</AppText>
          <View style={styles.pillWrap}>
            {getCosmeticsByCategory('sleeve').map((entry) => {
              const unlocked = unlockedCosmetics.includes(entry.id);
              const label = getCosmeticLabel(entry.id, t);
              return (
                <Pill
                  key={entry.id}
                  label={unlocked ? label : `${label} ${t('common.lockedSuffix')}`}
                  onPress={
                    unlocked
                      ? () => equipCosmetic('sleeve', entry.id, unlockedCosmetics)
                      : undefined
                  }
                  selected={settings.equippedSleeve === entry.id}
                  tone={unlocked ? 'secondary' : 'warning'}
                />
              );
            })}
          </View>
        </View>
        <View style={styles.collectionSection}>
          <AppText variant="label">{t('settings.avatarsTitle')}</AppText>
          <View style={styles.pillWrap}>
            {getCosmeticsByCategory('avatar').map((entry) => {
              const unlocked = unlockedCosmetics.includes(entry.id);
              const label = getCosmeticLabel(entry.id, t);
              return (
                <Pill
                  key={entry.id}
                  label={unlocked ? `${getAvatarGlyph(entry.id)} ${label}` : `${label} ${t('common.lockedSuffix')}`}
                  onPress={
                    unlocked
                      ? () => equipCosmetic('avatar', entry.id, unlockedCosmetics)
                      : undefined
                  }
                  selected={settings.equippedAvatar === entry.id}
                  tone={unlocked ? 'default' : 'warning'}
                />
              );
            })}
          </View>
        </View>
        {settings.lastReward ? (
          <AppText tone="muted" variant="caption">
            {t('settings.lastDrop', {
              label: getCosmeticLabel(settings.lastReward.cosmeticId, t),
              day: settings.lastRewardDay ?? '',
            })}
          </AppText>
        ) : null}
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('settings.helpPolicyTitle')}</AppText>
        <AppText tone="muted">{t('settings.helpPolicyBody')}</AppText>
        <View style={styles.actionStack}>
          <ActionButton
            label={t('settings.openGuide')}
            onPress={() => router.push('/help')}
            variant="ghost"
          />
        </View>
      </SurfaceCard>

      <SurfaceCard muted>
        <AppText variant="label">{t('settings.privacySnapshotTitle')}</AppText>
        <AppText tone="muted">{t('settings.privacySnapshotBody')}</AppText>
      </SurfaceCard>

      {busy ? <LoadingState label={t('settings.saving')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'flex-start',
  },
  copyBlock: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  timeButton: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.md,
    marginTop: theme.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  disabledRow: {
    opacity: 0.45,
  },
  collectionCard: {
    gap: theme.spacing.md,
  },
  collectionHeader: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBlock: {
    gap: theme.spacing.sm,
  },
  toggleList: {
    gap: theme.spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    justifyContent: 'space-between',
  },
  collectionSection: {
    gap: theme.spacing.xs,
  },
  actionStack: {
    marginTop: theme.spacing.md,
    gap: theme.spacing.sm,
  },
});
