import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MuscleBody3D } from '@/components/MuscleBody3D';
import { MusclePicture } from '@/components/MusclePicture';
import { Divider, SheetHeader, Stat, Tag } from '@/components/kit';
import { Card, Press, ProgressBar, Section, Txt } from '@/components/ui';
import { MUSCLE_ICONS, type MuscleArt } from '@/data/muscleIcons';
import { dateKey, diffDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { MOVE } from '@/lib/motion';
import {
  ACTIVITY_GROUP_BY_ID,
  ACTIVITY_GROUP_IDS,
  activityColorHex,
  computeMuscleActivity,
  fmtSets,
  LEVEL_LABEL,
  type ActivityGroupId,
  type ActivityGroupStat,
  type ActivityPeriod,
  type ActivitySubMuscleStat,
} from '@/lib/muscleActivity';
import { goBack } from '@/lib/nav';
import { useStartedWorkouts } from '@/lib/started';
import { fmtVolume } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';

const LEGEND_STEPS = [0, 0.25, 0.5, 0.75, 1];

const TILE_PICTURE: Record<ActivityGroupId, MuscleArt> = {
  chest: MUSCLE_ICONS.chest,
  back: MUSCLE_ICONS.upper_back,
  shoulders: MUSCLE_ICONS.shoulders,
  biceps: MUSCLE_ICONS.biceps,
  triceps: MUSCLE_ICONS.triceps,
  quads: MUSCLE_ICONS.quads,
  hamstrings: MUSCLE_ICONS.hamstrings,
  glutes: MUSCLE_ICONS.glutes,
  calves: MUSCLE_ICONS.calves,
  abs: MUSCLE_ICONS.abs,
  traps: MUSCLE_ICONS.traps,
  forearms: MUSCLE_ICONS.forearms,
  adductors: MUSCLE_ICONS.adductors,
};

/**
 * Dedicated Muscle Activity screen: interactive 3D anatomical body heatmap,
 * Weekly / Monthly period selector, accurate muscle selection details, and
 * a two-column grid of tiles with the completed working sets of each muscle group.
 */
export default function MuscleActivityScreen() {
  const { c, accent, onAccent, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [period, setPeriod] = useState<ActivityPeriod>('week');
  const [selected, setSelected] = useState<ActivityGroupId | null>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [rotationCmd, setRotationCmd] = useState<{ yaw: number | null; nonce: number }>({ yaw: null, nonce: 0 });

  const now = useNow(60000);
  const today = dateKey(new Date(now));
  const history = useStartedWorkouts();

  const exLang = useSettings((s) => s.exLang);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the summary holds exercise names in the chosen language
  const summary = useMemo(() => computeMuscleActivity(history, period, today), [history, period, today, exLang]);

  const intensities = useMemo(() => {
    const map = {} as Record<ActivityGroupId, number>;
    for (const id of ACTIVITY_GROUP_IDS) {
      map[id] = summary.byGroup[id].intensity;
    }
    return map;
  }, [summary]);

  const selectedStat = selected ? summary.byGroup[selected] : null;
  const stageHeight = Math.round(Math.min(440, Math.max(330, winH * 0.45)));

  const rotateTo = useCallback((yaw: number, side: 'front' | 'back') => {
    setFacing(side);
    setRotationCmd((prev) => ({ yaw, nonce: prev.nonce + 1 }));
  }, []);

  const handlePeriod = useCallback((next: ActivityPeriod) => {
    if (next === period) return;
    haptic.tap();
    setPeriod(next);
  }, [period]);

  const openGroup = useCallback(
    (id: ActivityGroupId) => {
      haptic.tap();
      setSelected(id);
      const def = ACTIVITY_GROUP_BY_ID[id];
      rotateTo(def.cameraYaw, def.side);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
    [rotateTo],
  );

  const maxBar = Math.max(1, summary.maxGroupSets);
  // two tiles per row
  const tileRows = summary.groups.reduce<ActivityGroupStat[][]>((rows, item, i) => {
    if (i % 2) rows[rows.length - 1].push(item);
    else rows.push([item]);
    return rows;
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={summary.kicker} title="MUSCLE ACTIVITY" onClose={() => goBack()} />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 36 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Period selector: Weekly / Monthly */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: c.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: c.border,
            padding: 3,
            marginBottom: 14,
          }}
        >
          {(
            [
              { id: 'week', label: 'WEEKLY' },
              { id: 'month', label: 'MONTHLY' },
            ] as const
          ).map((opt) => {
            const active = period === opt.id;
            return (
              <Press
                key={opt.id}
                scaleTo={0.98}
                onPress={() => handlePeriod(opt.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active ? accent : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.monoBold,
                    fontSize: 11,
                    letterSpacing: 1.5,
                    color: active ? onAccent : c.textDim,
                  }}
                >
                  {opt.label}
                </Text>
              </Press>
            );
          })}
        </View>

        {/* Interactive 3D anatomical showcase */}
        <View
          style={{
            backgroundColor: c.surface,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: c.border,
            overflow: 'hidden',
          }}
        >
          <MuscleBody3D
            intensities={intensities}
            selected={selected}
            onSelect={setSelected}
            targetYaw={rotationCmd.yaw}
            targetNonce={rotationCmd.nonce}
            onFacingChange={setFacing}
            height={stageHeight}
          />

          {/* Top overlay: active muscle indicator / gesture hint + Anterior/Posterior switcher */}
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              right: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            {selectedStat ? (
              <Press
                tapHaptic
                scaleTo={0.95}
                onPress={() => setSelected(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${selectedStat.def.name} selection`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  height: 30,
                  paddingLeft: 10,
                  paddingRight: 8,
                  borderRadius: 999,
                  backgroundColor: alpha(accent, 0.16),
                  borderWidth: 1,
                  borderColor: alpha(accent, 0.5),
                }}
              >
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent }} />
                <Text style={{ fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 1.2, color: accent }}>
                  {selectedStat.def.name.toUpperCase()}
                </Text>
                <Ionicons name="close" size={13} color={accent} />
              </Press>
            ) : (
              <View
                pointerEvents="none"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  height: 28,
                  paddingHorizontal: 10,
                  borderRadius: 999,
                  backgroundColor: alpha(c.bg, isDark ? 0.65 : 0.8),
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <Ionicons name="sync-outline" size={11} color={c.textDim} />
                <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1.1, color: c.textDim }}>
                  DRAG 360° · TAP MUSCLE
                </Text>
              </View>
            )}

            {/* Anterior / Posterior quick toggle */}
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: alpha(c.bg, isDark ? 0.72 : 0.86),
                borderRadius: 999,
                borderWidth: 1,
                borderColor: c.border,
                padding: 2,
              }}
            >
              {(
                [
                  { id: 'front', label: 'FRONT', yaw: 0 },
                  { id: 'back', label: 'BACK', yaw: Math.PI },
                ] as const
              ).map((v) => {
                const active = facing === v.id;
                return (
                  <Press
                    key={v.id}
                    tapHaptic
                    scaleTo={0.94}
                    onPress={() => rotateTo(v.yaw, v.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={{
                      height: 26,
                      paddingHorizontal: 10,
                      borderRadius: 999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: active ? c.surface3 : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.monoBold,
                        fontSize: 9.5,
                        letterSpacing: 1.2,
                        color: active ? c.text : c.textFaint,
                      }}
                    >
                      {v.label}
                    </Text>
                  </Press>
                );
              })}
            </View>
          </View>

          {/* Bottom intensity legend bar */}
          <View
            pointerEvents="none"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingBottom: 14,
              paddingTop: 2,
            }}
          >
            <Txt variant="label" color={c.textFaint} style={{ fontSize: 9, letterSpacing: 1.3 }}>
              VOLUME INTENSITY
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Txt variant="label" color={c.textFaint} style={{ fontSize: 9, letterSpacing: 1.1 }}>
                NONE
              </Txt>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {LEGEND_STEPS.map((step) => (
                  <View
                    key={step}
                    style={{
                      width: 14,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: activityColorHex(step, accent, isDark),
                      borderWidth: step === 0 ? 1 : 0,
                      borderColor: c.borderStrong,
                    }}
                  />
                ))}
              </View>
              <Txt variant="label" color={accent} style={{ fontSize: 9, letterSpacing: 1.1 }}>
                PEAK
              </Txt>
            </View>
          </View>
        </View>

        {/* Selected muscle details OR overall period summary */}
        <Animated.View layout={MOVE} style={{ marginTop: 14 }}>
          {selectedStat ? (
            <SelectedMusclePanel
              key={selectedStat.id}
              stat={selectedStat}
              period={period}
              today={today}
              onClose={() => setSelected(null)}
            />
          ) : (
            <OverallSummaryPanel
              workouts={summary.workouts}
              totalSets={summary.totalSets}
              activeGroups={summary.activeGroups}
              totalGroups={summary.totalGroups}
              totalVolume={summary.totalVolume}
              period={period}
            />
          )}
        </Animated.View>

        {/* Muscle group statistics breakdown */}
        <Section
          label="MUSCLE GROUPS"
          count={summary.groups.length}
          style={{ marginTop: 24, marginBottom: 12 }}
        />

        <View style={{ gap: 10 }}>
          {tileRows.map((row) => (
            <View key={row[0].id} style={{ flexDirection: 'row', gap: 10 }}>
              {row.map((item) => (
                <MuscleTile
                  key={item.id}
                  item={item}
                  selected={selected === item.id}
                  ratio={item.sets > 0 ? Math.max(0.06, item.sets / maxBar) : 0}
                  onPress={openGroup}
                />
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>

        <Txt
          variant="label"
          color={c.textFaint}
          style={{ textAlign: 'center', fontSize: 9.5, letterSpacing: 1.2, marginTop: 14 }}
        >
          WORKING SETS ONLY · WARM-UPS EXCLUDED
        </Txt>
      </ScrollView>
    </View>
  );
}

/* ─────────────────────────── Muscle group tile ─────────────────────────── */

function MuscleTile({
  item,
  selected,
  ratio,
  onPress,
}: {
  item: ActivityGroupStat;
  selected: boolean;
  ratio: number;
  onPress: (id: ActivityGroupId) => void;
}) {
  const { c, accent, isDark } = useTheme();
  const hasSets = item.sets > 0;
  return (
    <Press
      scaleTo={0.97}
      onPress={() => onPress(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`${item.def.name}, ${fmtSets(item.sets)} sets`}
      accessibilityState={{ selected }}
      style={{
        flex: 1,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: selected ? alpha(accent, 0.1) : c.surface,
        borderWidth: 1,
        borderColor: selected ? alpha(accent, 0.7) : c.border,
      }}
    >
      {/* the pictures are drawn on this near-black */}
      <View style={{ aspectRatio: 1.42, backgroundColor: '#090909' }}>
        <MusclePicture art={TILE_PICTURE[item.id]} style={{ flex: 1 }} />
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt
            variant="title"
            color={selected ? accent : hasSets ? c.text : c.textDim}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={{ flex: 1, fontSize: 14.5 }}
          >
            {item.def.name}
          </Txt>
          <SetCount sets={item.sets} />
        </View>
        <ProgressBar
          value={ratio}
          height={4}
          color={hasSets ? activityColorHex(item.intensity, accent, isDark) : c.surface3}
          track={isDark ? c.surface3 : c.surface2}
        />
      </View>
    </Press>
  );
}

function SetCount({ sets }: { sets: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
      <Text
        style={{
          fontFamily: fonts.monoBold,
          fontSize: 13.5,
          color: sets > 0 ? c.text : c.textFaint,
          fontVariant: ['tabular-nums'],
        }}
      >
        {fmtSets(sets)}
      </Text>
      <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1, color: sets > 0 ? c.textDim : c.textFaint }}>
        {sets === 1 ? 'SET' : 'SETS'}
      </Text>
    </View>
  );
}

/* ─────────────────────────── Upper / mid / lower (and other parts) ─────────────────────────── */

function PartBreakdown({ parts }: { parts: ActivitySubMuscleStat[] }) {
  const { c, accent, isDark } = useTheme();
  const max = Math.max(1, ...parts.map((p) => p.sets));
  return (
    <View style={{ marginTop: 14, gap: 12 }}>
      {parts.map((part) => (
        <View key={part.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Txt variant="title" color={part.sets > 0 ? c.text : c.textDim} style={{ flex: 1, fontSize: 14.5 }}>
              {part.name}
            </Txt>
            <SetCount sets={part.sets} />
          </View>
          <ProgressBar
            value={part.sets > 0 ? Math.max(0.06, part.sets / max) : 0}
            height={5}
            color={accent}
            track={isDark ? c.surface3 : c.surface2}
          />
          {part.exercises.length > 0 ? (
            <Txt variant="small" color={c.textDim} numberOfLines={2} style={{ fontSize: 12, marginTop: 5 }}>
              {part.exercises.map((e) => e.name).join(' · ')}
            </Txt>
          ) : null}
        </View>
      ))}
      <Txt variant="label" color={c.textFaint} style={{ fontSize: 9 }}>
        A SET COUNTS ½ FOR A PART THAT ONLY HELPS
      </Txt>
    </View>
  );
}

/* ─────────────────────────── Period summary card ─────────────────────────── */

function OverallSummaryPanel({
  workouts,
  totalSets,
  activeGroups,
  totalGroups,
  totalVolume,
  period,
}: {
  workouts: number;
  totalSets: number;
  activeGroups: number;
  totalGroups: number;
  totalVolume: number;
  period: ActivityPeriod;
}) {
  const { c, accent } = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: 'row' }}>
        <Stat label="WORKING SETS" value={String(totalSets)} color={totalSets ? accent : c.textFaint} />
        <Stat label="WORKOUTS" value={String(workouts)} color={workouts ? c.text : c.textFaint} />
        <Stat label="ACTIVE GROUPS" value={`${activeGroups}/${totalGroups}`} color={activeGroups ? c.text : c.textFaint} />
      </View>

      <Divider style={{ marginTop: 14, marginBottom: 12 }} />

      {totalSets > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Txt variant="label" color={c.textDim} style={{ fontSize: 9.5 }} numberOfLines={1}>
            {totalVolume > 0 ? `${fmtVolume(totalVolume)} KG VOLUME` : 'COMPLETED VOLUME'}
          </Txt>
          <Txt variant="label" color={c.textFaint} style={{ fontSize: 9.5 }} numberOfLines={1}>
            TAP A MUSCLE
          </Txt>
        </View>
      ) : (
        <Press
          tapHaptic
          scaleTo={0.98}
          onPress={() => {
            goBack();
            router.navigate('/train');
          }}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Txt variant="label" color={c.textDim} style={{ fontSize: 10 }}>
            {period === 'week' ? 'NO WORKING SETS LOGGED THIS WEEK' : 'NO WORKING SETS LOGGED THIS MONTH'}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Txt variant="label" color={accent} style={{ fontSize: 10 }}>
              START
            </Txt>
            <Ionicons name="chevron-forward" size={12} color={accent} />
          </View>
        </Press>
      )}
    </Card>
  );
}

/* ─────────────────────────── Selected muscle details ─────────────────────────── */

function SelectedMusclePanel({
  stat,
  period,
  today,
  onClose,
}: {
  stat: ActivityGroupStat;
  period: ActivityPeriod;
  today: string;
  onClose: () => void;
}) {
  const { c, accent, isDark } = useTheme();
  const levelColor = stat.sets > 0 ? activityColorHex(Math.max(0.45, stat.intensity), accent, isDark) : c.textFaint;

  const lastLabel = useMemo(() => {
    if (!stat.lastAt) return '—';
    const key = dateKey(new Date(stat.lastAt));
    const diff = diffDays(key, today);
    if (diff <= 0) return 'TODAY';
    if (diff === 1) return '1D AGO';
    return `${diff}D AGO`;
  }, [stat.lastAt, today]);

  const roleBreakdown =
    stat.primarySets > 0 && stat.secondarySets > 0
      ? `${stat.primarySets} PRIMARY · ${stat.secondarySets} SECONDARY`
      : stat.primarySets > 0
        ? `${stat.primarySets} PRIMARY WORKING ${stat.primarySets === 1 ? 'SET' : 'SETS'}`
        : stat.secondarySets > 0
          ? `${stat.secondarySets} SECONDARY ${stat.secondarySets === 1 ? 'SET' : 'SETS'} (0.5×)`
          : period === 'week'
            ? 'NOT TRAINED THIS WEEK'
            : 'NOT TRAINED THIS MONTH';

  return (
    <Animated.View entering={FadeIn.duration(180)}>
      <Card style={{ borderColor: alpha(accent, 0.45) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt variant="h2" style={{ flex: 1, fontSize: 28, lineHeight: 30 }}>
            {stat.def.name.toUpperCase()}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Tag label={LEVEL_LABEL[stat.level]} color={levelColor} />
            <Press
              tapHaptic
              scaleTo={0.9}
              hitSlop={8}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Clear selection"
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: c.surface2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={14} color={c.textDim} />
            </Press>
          </View>
        </View>
        <Txt variant="small" color={c.textDim} style={{ marginTop: 2 }} numberOfLines={1}>
          {stat.def.latin}
        </Txt>

        {/* how much each part got (e.g. Upper / Mid / Lower Chest): first, so it shows without scrolling */}
        {stat.subMuscles.length > 0 ? <PartBreakdown parts={stat.subMuscles} /> : null}
        {stat.subMuscles.length > 0 ? <Divider style={{ marginTop: 12 }} /> : null}

        <View style={{ flexDirection: 'row', marginTop: 16 }}>
          <Stat
            label="WORKING SETS"
            value={fmtSets(stat.sets)}
            color={stat.sets > 0 ? accent : c.textFaint}
          />
          <Stat
            label="VOLUME"
            value={stat.volume > 0 ? fmtVolume(stat.volume) : '—'}
            unit={stat.volume > 0 ? 'KG' : undefined}
          />
          <Stat label="LAST TRAINED" value={lastLabel} />
        </View>

        <Txt variant="label" color={c.textDim} style={{ fontSize: 9.5, marginTop: 10 }}>
          {roleBreakdown}
          {stat.sessions > 0 ? ` · ${stat.sessions} ${stat.sessions === 1 ? 'SESSION' : 'SESSIONS'}` : ''}
        </Txt>

        {/* Exercises contributing to this muscle group during the period */}
        {stat.exercises.length > 0 ? (
          <>
            <Divider style={{ marginTop: 14, marginBottom: 10 }} />
            <Txt variant="label" style={{ fontSize: 9.5, marginBottom: 6 }}>
              EXERCISES THIS {period === 'week' ? 'WEEK' : 'MONTH'}
            </Txt>
            {stat.exercises.slice(0, 4).map((ex, i) => (
              <Press
                key={ex.exerciseId}
                tapHaptic
                scaleTo={0.985}
                onPress={() => router.push(`/exercise/${ex.exerciseId}`)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 8,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: c.border,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Txt variant="body" style={{ fontSize: 14 }} numberOfLines={1}>
                    {ex.name}
                  </Txt>
                </View>
                <Text
                  style={{
                    fontFamily: fonts.mono,
                    fontSize: 9.5,
                    letterSpacing: 1,
                    color: ex.role === 'primary' ? accent : c.textFaint,
                  }}
                >
                  {ex.role === 'primary' ? 'PRI' : 'SEC'}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.monoBold,
                    fontSize: 12,
                    color: c.text,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {ex.workingSets} {ex.workingSets === 1 ? 'SET' : 'SETS'}
                </Text>
              </Press>
            ))}
          </>
        ) : null}

        <Divider style={{ marginTop: 12, marginBottom: 10 }} />
        <Press
          tapHaptic
          scaleTo={0.98}
          onPress={() => router.push(`/muscle/${stat.def.groupLink}`)}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Txt variant="label" color={c.textDim} style={{ fontSize: 9.5 }}>
            12-WEEK HISTORY & CHART
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Txt variant="label" color={accent} style={{ fontSize: 9.5 }}>
              OPEN
            </Txt>
            <Ionicons name="chevron-forward" size={12} color={accent} />
          </View>
        </Press>
      </Card>
    </Animated.View>
  );
}
