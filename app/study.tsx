import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { EmptyState } from '@/src/components/EmptyState';
import { LoadingState } from '@/src/components/LoadingState';
import { Pill } from '@/src/components/Pill';
import { ProgressBar } from '@/src/components/ProgressBar';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { buildStudySession, gradeCard } from '@/src/db/repository';
import type { GameProgress, ReviewGrade, StudyCard } from '@/src/db/types';
import {
  getAvatarGlyph,
  getCosmeticLabel,
  getSleeveAccentLabel,
  getThemeSkin,
} from '@/src/features/game/cosmetics';
import {
  formatMcqCorrectBack,
  mcqOptionLetter,
  parseMcqTemplate,
} from '@/src/features/mcq/template';
import { buildGameProgress } from '@/src/features/game/progression';
import { applyGrade, shouldRequeueInSession } from '@/src/features/scheduler/scheduler';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { cardTypeLabel, cardTypeTone } from '@/src/utils/cards';
import { displayDeckName } from '@/src/utils/decks';

type SessionStats = {
  reviewed: number;
  again: number;
  sessionXp: number;
};

type FeedbackState = {
  label: string;
  detail: string;
  color: string;
};

const GRADE_OPTIONS: {
  grade: ReviewGrade;
  variant: 'danger' | 'ghost' | 'secondary' | 'primary';
}[] = [
  { grade: 'again', variant: 'danger' },
  { grade: 'hard', variant: 'ghost' },
  { grade: 'good', variant: 'secondary' },
  { grade: 'easy', variant: 'primary' },
];

const FEEDBACK_PARTICLES = [
  { left: 18, travelX: -28, travelY: -44 },
  { left: 74, travelX: -10, travelY: -58 },
  { left: 132, travelX: 8, travelY: -52 },
  { left: 206, travelX: 24, travelY: -48 },
  { left: 274, travelX: 34, travelY: -56 },
];

function nextProgressFromSettings(
  settings: ReturnType<typeof useApp>['settings']
): GameProgress | null {
  if (!settings) {
    return null;
  }

  return buildGameProgress(settings);
}

async function triggerHaptic(grade: ReviewGrade) {
  if (Platform.OS === 'android') {
    if (grade === 'again') {
      await Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject);
      return;
    }

    if (grade === 'hard') {
      await Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick);
      return;
    }

    await Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm);
    return;
  }

  if (grade === 'again') {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    return;
  }

  if (grade === 'hard') {
    await Haptics.selectionAsync();
    return;
  }

  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

function StudyConfetti({
  progress,
  color,
  visible,
}: {
  progress: Animated.Value;
  color: string;
  visible: boolean;
}) {
  if (!visible) {
    return null;
  }

  return (
    <View pointerEvents="none" style={styles.confettiLayer}>
      {FEEDBACK_PARTICLES.map((particle, index) => (
        <Animated.View
          key={`${particle.left}-${index}`}
          style={[
            styles.confettiParticle,
            {
              backgroundColor: color,
              left: particle.left,
              opacity: progress.interpolate({
                inputRange: [0, 0.2, 1],
                outputRange: [0, 1, 0],
              }),
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, particle.travelX],
                  }),
                },
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, particle.travelY],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${(index % 2 === 0 ? 1 : -1) * 38}deg`],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

export default function StudyScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ deckId?: string }>();
  const { t, language } = useTranslation();
  const { markNeedsRefresh, settings, syncNotifications, reloadSettings, saveSettings } = useApp();
  const [queue, setQueue] = useState<StudyCard[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyGrade, setBusyGrade] = useState<ReviewGrade | null>(null);
  const [stats, setStats] = useState<SessionStats>({ reviewed: 0, again: 0, sessionXp: 0 });
  const [progress, setProgress] = useState<GameProgress | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [sessionReward, setSessionReward] = useState<string | null>(null);
  const [showGradingGuide, setShowGradingGuide] = useState(false);
  const [gradingGuideHandled, setGradingGuideHandled] = useState(false);
  const [savingGuide, setSavingGuide] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [mcqWasCorrect, setMcqWasCorrect] = useState<boolean | null>(null);
  const feedbackValue = useRef(new Animated.Value(0)).current;
  const confettiValue = useRef(new Animated.Value(0)).current;
  const mcqPulseValue = useRef(new Animated.Value(0)).current;

  const positivePlayer = useAudioPlayer(require('../assets/sounds/positive.wav'));
  const resetPlayer = useAudioPlayer(require('../assets/sounds/reset.wav'));

  useEffect(() => {
    positivePlayer.volume = 0.35;
    resetPlayer.volume = 0.32;
  }, [positivePlayer, resetPlayer]);

  useEffect(() => {
    setProgress(nextProgressFromSettings(settings));
  }, [settings]);

  useEffect(() => {
    if (!settings) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    buildStudySession(db, settings, params.deckId)
      .then((cards) => {
        if (!cancelled) {
          setQueue(cards);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [db, params.deckId, settings]);

  const currentCard = queue[0];
  const mcqData = useMemo(
    () => (currentCard?.type === 'mcq' ? parseMcqTemplate(currentCard.template) : null),
    [currentCard?.template, currentCard?.type]
  );
  const activeRecallEnabled = Boolean(
    settings?.activeRecallModeEnabled && currentCard && currentCard.type !== 'mcq'
  );
  const requiresTypedBeforeReveal = activeRecallEnabled || currentCard?.type === 'cloze';

  useEffect(() => {
    setTypedAnswer('');
    setSelectedOption(null);
    setMcqWasCorrect(null);
  }, [currentCard?.id]);

  useEffect(() => {
    if (settings?.reviewGradingHelpSeen) {
      setGradingGuideHandled(true);
      setShowGradingGuide(false);
    }
  }, [settings?.reviewGradingHelpSeen]);

  useEffect(() => {
    if (
      !currentCard ||
      !settings ||
      loading ||
      settings.reviewGradingHelpSeen ||
      gradingGuideHandled
    ) {
      return;
    }

    setShowGradingGuide(true);
  }, [currentCard, gradingGuideHandled, loading, settings]);

  const progressLabel = useMemo(() => {
    if (!queue.length) {
      return t('study.sessionCompleteEyebrow');
    }

    return t('study.positionLabel', {
      current: stats.reviewed + 1,
      total: stats.reviewed + queue.length,
    });
  }, [queue.length, stats.reviewed, t]);

  const effectsEnabled = Boolean(settings?.gameModeEnabled && !settings.focusMode);
  const visualEffectsEnabled = Boolean(effectsEnabled && settings?.confettiEnabled);
  const soundEnabled = Boolean(effectsEnabled && settings?.soundEnabled);
  const hapticsEnabled = Boolean(effectsEnabled && settings?.hapticsEnabled);
  const studySkin = getThemeSkin(settings?.equippedTheme ?? 'theme-classic');
  const avatarGlyph = getAvatarGlyph(settings?.equippedAvatar ?? 'avatar-orbit');
  const sleeveLabel = getSleeveAccentLabel(settings?.equippedSleeve ?? 'sleeve-plain', t);

  const playFeedbackSound = async (grade: ReviewGrade) => {
    if (!soundEnabled) {
      return;
    }

    const player = grade === 'again' ? resetPlayer : positivePlayer;
    try {
      await player.seekTo(0);
      player.play();
    } catch {
      // Audio feedback is optional.
    }
  };

  const showFeedback = (grade: ReviewGrade, xpGained: number) => {
    const nextFeedback: FeedbackState =
      grade === 'again'
        ? {
            label: t('study.feedbackAgainLabel'),
            detail: t('study.feedbackAgainDetail', { xp: xpGained }),
            color: theme.colors.warning,
          }
        : grade === 'hard'
          ? {
              label: t('study.feedbackHardLabel'),
              detail: t('study.feedbackHardDetail', { xp: xpGained }),
              color: theme.colors.secondary,
            }
          : grade === 'easy'
            ? {
                label: t('study.feedbackEasyLabel'),
                detail: t('study.feedbackEasyDetail', { xp: xpGained }),
                color: theme.colors.primary,
              }
            : {
                label: t('study.feedbackGoodLabel'),
                detail: t('study.feedbackGoodDetail', { xp: xpGained }),
                color: theme.colors.success,
              };

    setFeedback(nextFeedback);
    feedbackValue.stopAnimation();
    feedbackValue.setValue(0);
    Animated.sequence([
      Animated.timing(feedbackValue, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.delay(520),
      Animated.timing(feedbackValue, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    if (visualEffectsEnabled && grade !== 'again') {
      confettiValue.stopAnimation();
      confettiValue.setValue(0);
      Animated.timing(confettiValue, {
        toValue: 1,
        duration: 620,
        useNativeDriver: true,
      }).start(() => confettiValue.setValue(0));
    }
  };

  const chooseMcqOption = (optionIndex: number) => {
    if (!mcqData || revealed || busyGrade) {
      return;
    }

    const isCorrect = optionIndex === mcqData.correct;
    setSelectedOption(optionIndex);
    setMcqWasCorrect(isCorrect);
    setRevealed(true);

    mcqPulseValue.stopAnimation();
    mcqPulseValue.setValue(0);
    Animated.sequence([
      Animated.timing(mcqPulseValue, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(mcqPulseValue, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const submitGrade = async (grade: ReviewGrade) => {
    if (!currentCard || !settings) {
      return;
    }

    const effectiveGrade: ReviewGrade =
      currentCard.type === 'mcq' &&
      mcqWasCorrect === false &&
      (grade === 'good' || grade === 'easy')
        ? 'hard'
        : grade;

    const reviewedAt = new Date();
    const projected = applyGrade(
      {
        status: currentCard.status,
        dueAt: currentCard.dueAt,
        intervalDays: currentCard.intervalDays,
        easeFactor: currentCard.easeFactor,
        lapses: currentCard.lapses,
        learningStep: currentCard.learningStep,
      },
      effectiveGrade,
      reviewedAt
    );
    const queueCompleted = queue.length === 1 && !shouldRequeueInSession(projected, reviewedAt);
    setBusyGrade(grade);
    try {
      const result = await gradeCard(db, currentCard.id, effectiveGrade, {
        queueCompleted,
        reviewedAt,
      });
      const nextCard: StudyCard = {
        ...currentCard,
        ...result.card,
      };
      setProgress(result.progress);
      setStats((current) => ({
        reviewed: current.reviewed + 1,
        again: current.again + (effectiveGrade === 'again' ? 1 : 0),
        sessionXp: current.sessionXp + result.progress.xpGained,
      }));
      setQueue((current) => {
        const [, ...rest] = current;
        if (result.requeueAfter) {
          const insertionIndex = Math.min(result.requeueAfter, rest.length);
          const nextQueue = [...rest];
          nextQueue.splice(insertionIndex, 0, nextCard);
          return nextQueue;
        }
        return rest;
      });
      setRevealed(false);
      if (result.reward) {
        setSessionReward(
          t('study.rewardUnlocked', { label: getCosmeticLabel(result.reward.cosmeticId, t) })
        );
      }
      if (effectsEnabled) {
        showFeedback(effectiveGrade, result.progress.xpGained);
      }
      if (hapticsEnabled) {
        await triggerHaptic(effectiveGrade);
      }
      await playFeedbackSound(effectiveGrade);
      markNeedsRefresh();
      await reloadSettings();
      await syncNotifications();
    } catch {
      Alert.alert(t('errors.gradeFailedTitle'), t('errors.genericTryAgain'));
    } finally {
      setBusyGrade(null);
    }
  };

  const dismissGradingGuide = async () => {
    setShowGradingGuide(false);
    setGradingGuideHandled(true);
    if (!settings || settings.reviewGradingHelpSeen) {
      return;
    }

    setSavingGuide(true);
    try {
      await saveSettings({ reviewGradingHelpSeen: true });
    } finally {
      setSavingGuide(false);
    }
  };

  const sessionHeaderAside =
    effectsEnabled && progress ? (
      <Pill label={t('study.levelCard', { level: progress.level })} tone="accent" />
    ) : settings?.focusMode ? (
      <Pill label={t('today.focusModePill')} tone="secondary" />
    ) : null;

  const cardStyle: ViewStyle[] = [
    styles.studyCard,
    {
      backgroundColor: studySkin.card,
      borderColor: studySkin.border,
    },
  ];
  if (settings?.equippedSleeve === 'sleeve-grid') {
    cardStyle.push(styles.gridSleeve);
  }
  if (settings?.equippedSleeve === 'sleeve-stars') {
    cardStyle.push(styles.starSleeve);
  }
  const mcqGradeLocked = currentCard?.type === 'mcq' && mcqWasCorrect === false;

  return (
    <Screen
      title={t('study.title')}
      subtitle={t('study.subtitle')}
      headerAside={sessionHeaderAside}
    >
      <Modal
        animationType="fade"
        onRequestClose={dismissGradingGuide}
        transparent
        visible={showGradingGuide}
      >
        <View style={styles.guideBackdrop}>
          <SurfaceCard style={styles.guideCard}>
            <AppText variant="title">{t('study.gradingGuideTitle')}</AppText>
            <View style={styles.guideList}>
              {GRADE_OPTIONS.map((option) => (
                <View key={`guide-${option.grade}`} style={styles.guideRow}>
                  <AppText variant="label">{t(`grades.${option.grade}`)}</AppText>
                  <AppText tone="muted">{t(`study.gradingGuide.${option.grade}`)}</AppText>
                </View>
              ))}
            </View>
            <ActionButton
              label={t('study.gradingGuideConfirm')}
              loading={savingGuide}
              onPress={dismissGradingGuide}
              fullWidth
            />
          </SurfaceCard>
        </View>
      </Modal>

      {loading ? (
        <LoadingState label={t('study.loading')} />
      ) : !currentCard ? (
        <>
          {effectsEnabled && progress ? (
            <SurfaceCard
              style={[
                styles.summaryCard,
                { backgroundColor: studySkin.highlight, borderColor: studySkin.border },
              ]}
            >
              <View style={styles.summaryRow}>
                <View style={[styles.avatarCircle, { backgroundColor: studySkin.accentSoft }]}>
                  <AppText variant="title">{avatarGlyph}</AppText>
                </View>
                <View style={styles.summaryCopy}>
                  <AppText variant="title">{t('study.sessionWrappedTitle')}</AppText>
                  <AppText tone="muted">
                    {t('study.sessionWrappedBody', {
                      xp: stats.sessionXp,
                      streak: progress.reviewStreak,
                      daysWord:
                        progress.reviewStreak === 1
                          ? t('common.dayUnit_one')
                          : t('common.dayUnit_other'),
                    })}
                  </AppText>
                  <ProgressBar
                    color={studySkin.accent}
                    max={progress.xpForNextLevel}
                    trackColor={studySkin.accentSoft}
                    value={progress.xpInLevel}
                  />
                </View>
              </View>
              {sessionReward ? <Pill label={sessionReward} tone="warning" /> : null}
            </SurfaceCard>
          ) : null}
          <EmptyState
            eyebrow={t('study.sessionCompleteEyebrow')}
            title={t('study.sessionCompleteTitle')}
            body={
              stats.again
                ? t('study.sessionCompleteBodyWithAgain', {
                    reviewed: stats.reviewed,
                    cardsWord:
                      stats.reviewed === 1
                        ? t('common.cardsUnit_one')
                        : t('common.cardsUnit_other'),
                    again: stats.again,
                    resetsWord: stats.again === 1 ? t('study.resetsOne') : t('study.resetsOther'),
                  })
                : t('study.sessionCompleteBodyNoAgain', {
                    reviewed: stats.reviewed,
                    cardsWord:
                      stats.reviewed === 1
                        ? t('common.cardsUnit_one')
                        : t('common.cardsUnit_other'),
                  })
            }
            ctaLabel={t('study.backToToday')}
            onCtaPress={() => router.replace('/(tabs)')}
          />
        </>
      ) : (
        <>
          {effectsEnabled && progress ? (
            <SurfaceCard
              muted
              style={[
                styles.summaryCard,
                { backgroundColor: studySkin.highlight, borderColor: studySkin.border },
              ]}
            >
              <View style={styles.summaryRow}>
                <View style={[styles.avatarCircle, { backgroundColor: studySkin.accentSoft }]}>
                  <AppText variant="title">{avatarGlyph}</AppText>
                </View>
                <View style={styles.summaryCopy}>
                  <View style={styles.summaryTopline}>
                    <AppText variant="title">
                      {t('study.levelCard', { level: progress.level })}
                    </AppText>
                    <Pill
                      label={t(
                        progress.reviewStreak === 1
                          ? 'today.streakPill_one'
                          : 'today.streakPill_other',
                        { count: progress.reviewStreak }
                      )}
                      tone="secondary"
                    />
                  </View>
                  <AppText tone="muted">
                    {t('study.sessionXpAndSleeve', { xp: stats.sessionXp, sleeve: sleeveLabel })}
                  </AppText>
                  <ProgressBar
                    color={studySkin.accent}
                    max={progress.xpForNextLevel}
                    trackColor={studySkin.accentSoft}
                    value={progress.xpInLevel}
                  />
                </View>
              </View>
            </SurfaceCard>
          ) : null}

          {feedback ? (
            <Animated.View
              style={[
                styles.feedbackBanner,
                {
                  opacity: feedbackValue,
                  transform: [
                    {
                      translateY: feedbackValue.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-8, 0],
                      }),
                    },
                  ],
                  borderColor: feedback.color,
                },
              ]}
            >
              <AppText variant="label" tone="accent">
                {feedback.label}
              </AppText>
              <AppText tone="muted">{feedback.detail}</AppText>
            </Animated.View>
          ) : null}

          <SurfaceCard style={cardStyle}>
            <StudyConfetti
              color={studySkin.accent}
              progress={confettiValue}
              visible={visualEffectsEnabled}
            />
            <View style={styles.headerRow}>
              <View style={styles.inlineRow}>
                <Pill label={progressLabel} tone="secondary" />
                <Pill label={displayDeckName(currentCard.deckName, t)} tone="accent" />
                <Pill
                  label={cardTypeLabel(currentCard.type, t)}
                  tone={cardTypeTone(currentCard.type)}
                />
              </View>
              <AppText variant="caption" tone="muted">
                {t('study.queuedRemaining', { count: queue.length - 1 })}
              </AppText>
            </View>
            <View style={styles.progressBlock}>
              <ProgressBar
                color={studySkin.accent}
                max={Math.max(1, stats.reviewed + queue.length)}
                trackColor={studySkin.accentSoft}
                value={stats.reviewed + 1}
              />
            </View>
            <View style={styles.promptBlock}>
              <AppText variant="label">{t('study.frontLabel')}</AppText>
              <AppText variant="headline">{currentCard.front}</AppText>
            </View>
            {currentCard.type === 'mcq' && mcqData && !revealed ? (
              <View style={styles.mcqOptionsStack}>
                {mcqData.options.map((option, optionIndex) => (
                  <Pressable
                    key={`${currentCard.id}-mcq-${optionIndex}`}
                    onPress={() => chooseMcqOption(optionIndex)}
                    style={({ pressed }) => [styles.mcqOption, pressed && styles.mcqOptionPressed]}
                  >
                    <AppText variant="label">{mcqOptionLetter(optionIndex)}</AppText>
                    <AppText style={styles.mcqOptionText}>{option}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : revealed ? (
              <View style={styles.answerBlock}>
                {currentCard.type === 'mcq' && mcqData ? (
                  <>
                    {selectedOption !== null ? (
                      <View style={styles.answerSubBlock}>
                        <AppText variant="label">{t('study.yourAnswerLabel')}</AppText>
                        <AppText>
                          {mcqOptionLetter(selectedOption)}) {mcqData.options[selectedOption]}
                        </AppText>
                      </View>
                    ) : null}
                    <Animated.View
                      style={[
                        styles.mcqFeedbackCard,
                        {
                          borderColor: mcqWasCorrect ? theme.colors.success : theme.colors.danger,
                          transform: [
                            {
                              scale: mcqPulseValue.interpolate({
                                inputRange: [0, 1],
                                outputRange: [1, 1.03],
                              }),
                            },
                          ],
                        },
                      ]}
                    >
                      <AppText
                        variant="label"
                        tone={mcqWasCorrect ? 'accent' : 'default'}
                        style={{
                          color: mcqWasCorrect ? theme.colors.success : theme.colors.danger,
                        }}
                      >
                        {mcqWasCorrect ? t('study.mcqCorrect') : t('study.mcqIncorrect')}
                      </AppText>
                    </Animated.View>
                    <View style={styles.answerSubBlock}>
                      <AppText variant="label">{t('study.backLabel')}</AppText>
                      <AppText>{formatMcqCorrectBack(mcqData, language)}</AppText>
                    </View>
                    {mcqData.explanation ? (
                      <View style={styles.answerSubBlock}>
                        <AppText variant="label">{t('study.mcqExplanationLabel')}</AppText>
                        <AppText tone="muted">{mcqData.explanation}</AppText>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <>
                    {requiresTypedBeforeReveal ? (
                      <View style={styles.answerSubBlock}>
                        <AppText variant="label">{t('study.yourAnswerLabel')}</AppText>
                        <AppText>
                          {typedAnswer.trim().length
                            ? typedAnswer.trim()
                            : t('study.noTypedAnswerPlaceholder')}
                        </AppText>
                      </View>
                    ) : null}
                    <View style={styles.answerSubBlock}>
                      <AppText variant="label">{t('study.backLabel')}</AppText>
                      <AppText>{currentCard.back}</AppText>
                    </View>
                  </>
                )}
              </View>
            ) : (
              <>
                {requiresTypedBeforeReveal ? (
                  <View style={styles.recallInputStack}>
                    <AppText variant="label">{t('study.yourAnswerLabel')}</AppText>
                    <TextInput
                      multiline
                      onChangeText={setTypedAnswer}
                      placeholder={t('study.yourAnswerPlaceholder')}
                      placeholderTextColor={theme.colors.textMuted}
                      style={styles.recallInput}
                      value={typedAnswer}
                    />
                    <ActionButton
                      fullWidth
                      label={t('study.compareWithAnswer')}
                      onPress={() => setRevealed(true)}
                      variant="secondary"
                    />
                  </View>
                ) : (
                  <ActionButton
                    label={t('study.revealAnswer')}
                    onPress={() => setRevealed(true)}
                    variant="ghost"
                  />
                )}
              </>
            )}
          </SurfaceCard>

          {revealed ? (
            <View style={styles.gradeStack}>
              {GRADE_OPTIONS.map((option) => (
                <View key={option.grade} style={styles.gradeOption}>
                  <ActionButton
                    label={t(`grades.${option.grade}`)}
                    disabled={
                      mcqGradeLocked && (option.grade === 'good' || option.grade === 'easy')
                    }
                    loading={busyGrade === option.grade}
                    onPress={() => submitGrade(option.grade)}
                    variant={option.variant}
                    fullWidth
                  />
                  <AppText style={styles.gradeHint} tone="muted" variant="caption">
                    {t(`study.gradeHints.${option.grade}`)}
                  </AppText>
                </View>
              ))}
              {mcqGradeLocked ? (
                <AppText tone="muted" variant="caption">
                  {t('study.mcqGradeLockHint')}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    gap: theme.spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
    gap: theme.spacing.sm,
  },
  summaryTopline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  feedbackBanner: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  guideBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 26, 22, 0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  guideCard: {
    gap: theme.spacing.md,
  },
  guideList: {
    gap: theme.spacing.sm,
  },
  guideRow: {
    gap: theme.spacing.xs,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  studyCard: {
    gap: theme.spacing.md,
    overflow: 'hidden',
  },
  gridSleeve: {
    borderStyle: 'dashed',
    borderWidth: 2,
  },
  starSleeve: {
    borderWidth: 2,
    shadowOpacity: 1,
  },
  confettiLayer: {
    ...StyleSheet.absoluteFillObject,
    top: 16,
    left: 0,
    right: 0,
    height: 72,
  },
  confettiParticle: {
    position: 'absolute',
    top: 12,
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    flex: 1,
  },
  progressBlock: {
    gap: theme.spacing.sm,
  },
  promptBlock: {
    marginTop: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  answerBlock: {
    marginTop: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    gap: theme.spacing.sm,
  },
  answerSubBlock: {
    gap: theme.spacing.xs,
  },
  recallInputStack: {
    gap: theme.spacing.sm,
  },
  recallInput: {
    minHeight: 96,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    color: theme.colors.text,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 12,
    fontFamily: 'Manrope_500Medium',
    textAlignVertical: 'top',
  },
  mcqOptionsStack: {
    gap: theme.spacing.sm,
  },
  mcqOption: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.card,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    gap: theme.spacing.sm,
    alignItems: 'center',
  },
  mcqOptionPressed: {
    opacity: 0.85,
  },
  mcqOptionText: {
    flex: 1,
  },
  mcqFeedbackCard: {
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    backgroundColor: theme.colors.card,
  },
  gradeStack: {
    gap: theme.spacing.md,
  },
  gradeOption: {
    gap: theme.spacing.xs,
  },
  gradeHint: {
    paddingHorizontal: theme.spacing.sm,
  },
});
