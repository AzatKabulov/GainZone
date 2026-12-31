import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { ExerciseThumb } from '@/components/kit';
import { Card, Press, Section, Txt } from '@/components/ui';
import { addDays, dateKey, relativeLabel } from '@/lib/date';
import { getExercise, useExName } from '@/lib/exercise';
import { liftText, progressSince, type ExerciseProgress } from '@/lib/progress';
import { fmtKg } from '@/lib/stats';
import { openWorkout } from '@/lib/workoutSheet';
import type { Workout } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';

const GOLD = '#F5C542';
/** Tiles shown before "show all". */
const FIRST = 6;

const sets = (n: number) => `${n} SET${n === 1 ? '' : 'S'}`;

/** What went up: '+2.5 KG', '+2 REPS', 'STRONGER' or '+1 SET'. */
function badge(p: ExerciseProgress): string {
  const r = p.record;
  if (!r) return `+${sets(p.sets!.to - p.sets!.from)}`;
  if (r.kind === 'weight') return `+${fmtKg(Math.round((r.to.weight - r.from.weight) * 100) / 100)} KG`;
  if (r.kind === 'reps') return `+${r.to.reps - r.from.reps} REP${r.to.reps - r.from.reps === 1 ? '' : 'S'}`;
  return 'STRONGER';
}

/** The exercises that went up in the last 7 days, two square tiles in a row. */
export function ProgressSection({ history, today }: { history: Workout[]; today: string }) {
  const { c } = useTheme();
  const [all, setAll] = useState(false);
  const items = useMemo(() => progressSince(history, addDays(today, -6)), [history, today]);
  const shown = all ? items : items.slice(0, FIRST);
  const rows = Array.from({ length: Math.ceil(shown.length / 2) }, (_, r) => shown.slice(r * 2, r * 2 + 2));

  return (
    <>
      <Section
        label="PROGRESS · LAST 7 DAYS"
        count={items.length || undefined}
        action={items.length > FIRST ? (all ? 'SHOW LESS' : 'SHOW ALL') : undefined}
        onAction={() => setAll((v) => !v)}
        style={{ marginBottom: 12 }}
      />
      {items.length === 0 ? (
        <Card>
          <Txt variant="small" color={c.textDim}>
            Nothing new yet. Lift more, do an extra rep or add a set, and the exercise shows up here.
          </Txt>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {rows.map((row) => (
            <View key={row[0].exerciseId} style={{ flexDirection: 'row', gap: 10 }}>
              {row.map((p) => (
                <Tile key={p.exerciseId} p={p} />
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
      )}
    </>
  );
}

function Tile({ p }: { p: ExerciseProgress }) {
  const { c } = useTheme();
  const exName = useExName();
  const ex = getExercise(p.exerciseId);
  const r = p.record;
  const color = r ? GOLD : c.success;
  const now = r ? liftText(r.to, ex.type) : sets(p.sets!.to);
  const was = r ? liftText(r.from, ex.type) : sets(p.sets!.from);
  // the running workout has no page of its own yet: open the workout itself
  const open = () => (p.workout.ended_at ? router.push(`/session/${p.workout.id}`) : openWorkout());

  return (
    <Press
      scaleTo={0.97}
      onPress={open}
      accessibilityLabel={`${exName(ex)}, ${badge(p)}, ${now}, was ${was}, ${p.workout.name}`}
      style={{ flex: 1, minHeight: 184, padding: 12, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: r ? alpha(GOLD, 0.45) : c.border }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <ExerciseThumb ex={ex} size={38} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: alpha(color, 0.16) }}>
          <Ionicons name={r ? 'trophy' : 'arrow-up'} size={11} color={color} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: 10, color: c.text }}>
            {badge(p)}
          </Text>
        </View>
      </View>

      <Txt variant="title" numberOfLines={2} style={{ fontSize: 13.5, lineHeight: 17, marginTop: 10, minHeight: 34 }}>
        {exName(ex)}
      </Txt>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: c.text, marginTop: 6 }}>
        {now.toUpperCase()}
      </Text>
      <Txt variant="label" numberOfLines={1} style={{ fontSize: 9, letterSpacing: 1 }}>
        WAS {was.toUpperCase()}
      </Txt>
      {r && p.sets ? (
        <Txt variant="label" numberOfLines={1} color={c.success} style={{ fontSize: 9, letterSpacing: 1, marginTop: 4 }}>
          ↑ {sets(p.sets.to)} · WAS {p.sets.from}
        </Txt>
      ) : null}

      <View style={{ flex: 1 }} />
      <View style={{ height: 1, backgroundColor: c.border, marginTop: 10 }} />
      <Txt variant="label" numberOfLines={1} color={c.textDim} style={{ fontSize: 9, letterSpacing: 1, marginTop: 8 }}>
        {relativeLabel(dateKey(new Date(p.workout.started_at)))}
      </Txt>
      <Txt variant="small" numberOfLines={1} color={c.textDim} style={{ fontSize: 12 }}>
        {p.workout.name}
      </Txt>
    </Press>
  );
}
