import { MUSCLES, setMuscle, type GroupId, type MuscleId } from '@/data/muscles';
import { weekRangeLabel } from '@/lib/dashboard';
import { addDays, dateKey, monthLong, parseKey, startOfWeek, todayKey } from '@/lib/date';
import { exName, getExercise } from '@/lib/exercise';
import { isWorking, setReps, setVolume } from '@/lib/stats';
import type { Workout } from '@/store/data';

export type ActivityPeriod = 'week' | 'month';

export type ActivityGroupId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs'
  | 'traps'
  | 'forearms'
  | 'adductors';

export type ActivityLevel = 'none' | 'low' | 'moderate' | 'high' | 'peak';

export interface ActivityGroupDef {
  id: ActivityGroupId;
  name: string;
  short: string;
  latin: string;
  /** Primary viewing side for this muscle group on the 3D body. */
  side: 'front' | 'back';
  /** Ideal yaw angle (radians) to inspect this muscle group on the 3D model. */
  cameraYaw: number;
  /** GainZone anatomical MuscleIds aggregated into this group. */
  muscles: MuscleId[];
  /** Existing GainZone group detail route id (/muscle/[group]). */
  groupLink: GroupId;
  /** Recommended weekly working sets [min, max]. */
  weeklyTarget: [number, number];
}

/**
 * Canonical muscle groups rendered on the 3D anatomical model and in the volume breakdown.
 * Covers all 20 GainZone MuscleIds with zero unmapped muscles.
 */
export const ACTIVITY_GROUPS: ActivityGroupDef[] = [
  {
    id: 'chest',
    name: 'Chest',
    short: 'Chest',
    latin: 'Pectoralis major',
    side: 'front',
    cameraYaw: 0,
    muscles: ['chest_upper', 'chest_mid', 'chest_lower'],
    groupLink: 'chest',
    weeklyTarget: [10, 20],
  },
  {
    id: 'back',
    name: 'Back',
    short: 'Back',
    latin: 'Lats · Rhomboids · Erector spinae',
    side: 'back',
    cameraYaw: Math.PI,
    muscles: ['lats', 'upper_back', 'lower_back'],
    groupLink: 'back',
    weeklyTarget: [12, 22],
  },
  {
    id: 'shoulders',
    name: 'Shoulders',
    short: 'Shoulders',
    latin: 'Anterior · Lateral · Posterior deltoid',
    side: 'front',
    cameraYaw: 0.42,
    muscles: ['delts_front', 'delts_side', 'delts_rear'],
    groupLink: 'shoulders',
    weeklyTarget: [10, 20],
  },
  {
    id: 'biceps',
    name: 'Biceps',
    short: 'Biceps',
    latin: 'Biceps brachii · Brachialis',
    side: 'front',
    cameraYaw: 0.35,
    muscles: ['biceps'],
    groupLink: 'biceps',
    weeklyTarget: [8, 18],
  },
  {
    id: 'triceps',
    name: 'Triceps',
    short: 'Triceps',
    latin: 'Triceps brachii',
    side: 'back',
    cameraYaw: Math.PI - 0.38,
    muscles: ['triceps'],
    groupLink: 'triceps',
    weeklyTarget: [8, 16],
  },
  {
    id: 'quads',
    name: 'Quadriceps',
    short: 'Quads',
    latin: 'Quadriceps femoris',
    side: 'front',
    cameraYaw: 0.12,
    muscles: ['quads'],
    groupLink: 'legs',
    weeklyTarget: [8, 18],
  },
  {
    id: 'hamstrings',
    name: 'Hamstrings',
    short: 'Hamstrings',
    latin: 'Biceps femoris · Semitendinosus',
    side: 'back',
    cameraYaw: Math.PI,
    muscles: ['hamstrings'],
    groupLink: 'legs',
    weeklyTarget: [6, 16],
  },
  {
    id: 'glutes',
    name: 'Glutes',
    short: 'Glutes',
    latin: 'Gluteus maximus · Gluteus medius',
    side: 'back',
    cameraYaw: Math.PI,
    muscles: ['glutes'],
    groupLink: 'legs',
    weeklyTarget: [6, 16],
  },
  {
    id: 'calves',
    name: 'Calves',
    short: 'Calves',
    latin: 'Gastrocnemius · Soleus',
    side: 'back',
    cameraYaw: Math.PI,
    muscles: ['calves'],
    groupLink: 'legs',
    weeklyTarget: [6, 16],
  },
  {
    id: 'abs',
    name: 'Abs',
    short: 'Abs',
    latin: 'Rectus abdominis · Obliques',
    side: 'front',
    cameraYaw: 0,
    muscles: ['abs', 'obliques'],
    groupLink: 'abs',
    weeklyTarget: [6, 16],
  },
  {
    id: 'traps',
    name: 'Traps',
    short: 'Traps',
    latin: 'Trapezius (upper fibres)',
    side: 'back',
    cameraYaw: Math.PI,
    muscles: ['traps'],
    groupLink: 'traps',
    weeklyTarget: [4, 14],
  },
  {
    id: 'forearms',
    name: 'Forearms',
    short: 'Forearms',
    latin: 'Brachioradialis · Flexors · Extensors',
    side: 'front',
    cameraYaw: 0.48,
    muscles: ['forearms'],
    groupLink: 'forearms',
    weeklyTarget: [4, 12],
  },
  {
    id: 'adductors',
    name: 'Adductors',
    short: 'Adductors',
    latin: 'Adductor magnus · Longus · Gracilis',
    side: 'front',
    cameraYaw: 0,
    muscles: ['adductors'],
    groupLink: 'legs',
    weeklyTarget: [3, 10],
  },
];

export const ACTIVITY_GROUP_IDS = ACTIVITY_GROUPS.map((g) => g.id);

export const ACTIVITY_GROUP_BY_ID: Record<ActivityGroupId, ActivityGroupDef> = Object.fromEntries(
  ACTIVITY_GROUPS.map((g) => [g.id, g]),
) as Record<ActivityGroupId, ActivityGroupDef>;

export interface ActivityExerciseContribution {
  exerciseId: string;
  name: string;
  /** The part of the group its sets count for. */
  part: MuscleId;
  /** Completed working sets of this exercise in the period. */
  workingSets: number;
  volume: number;
}

export interface ActivitySubMuscleStat {
  id: MuscleId;
  name: string;
  sets: number;
}

export interface ActivityGroupStat {
  id: ActivityGroupId;
  def: ActivityGroupDef;
  /** Completed working sets of the exercises that belong to this group. */
  sets: number;
  reps: number;
  /** Volume (kg) of those sets, so all groups together never exceed the workout volume. */
  volume: number;
  /** Distinct workout sessions hitting this group during the selected period. */
  sessions: number;
  lastAt: string | null;
  /** Normalized 0..1 visual intensity for the 3D anatomical heat visualization. */
  intensity: number;
  level: ActivityLevel;
  exercises: ActivityExerciseContribution[];
  /** Every part of a multi-part group (upper / mid / lower chest), trained or not; empty otherwise. */
  subMuscles: ActivitySubMuscleStat[];
}

export interface MuscleActivitySummary {
  period: ActivityPeriod;
  rangeLabel: string;
  kicker: string;
  /** Number of workouts with at least one completed working set in this period. */
  workouts: number;
  /** Exact total completed working sets across all exercises (zero double-counting). */
  totalSets: number;
  totalReps: number;
  totalVolume: number;
  activeGroups: number;
  totalGroups: number;
  maxGroupSets: number;
  byGroup: Record<ActivityGroupId, ActivityGroupStat>;
  groups: ActivityGroupStat[];
}

export const LEVEL_LABEL: Record<ActivityLevel, string> = {
  none: 'NOT TRAINED',
  low: 'LOW VOLUME',
  moderate: 'MODERATE',
  high: 'HIGH VOLUME',
  peak: 'PEAK VOLUME',
};

/** Working set counts: 12 → "12". */
export function fmtSets(n: number): string {
  return String(Math.round(n));
}

/** Period range bounds [startKey, endKey] inclusive, matching GainZone's local YYYY-MM-DD conventions. */
export function periodBounds(period: ActivityPeriod, today = todayKey()): {
  start: string;
  end: string;
  rangeLabel: string;
  kicker: string;
} {
  if (period === 'week') {
    const start = startOfWeek(today);
    const end = addDays(start, 6);
    const rangeLabel = weekRangeLabel(today);
    return {
      start,
      end,
      rangeLabel,
      kicker: `THIS WEEK · ${rangeLabel}`,
    };
  }
  const d = parseKey(today);
  const year = d.getFullYear();
  const monthIdx = d.getMonth();
  const start = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(year, monthIdx + 1, 0).getDate();
  const end = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const rangeLabel = `${monthLong(d)} ${year}`;
  return {
    start,
    end,
    rangeLabel,
    kicker: `THIS MONTH · ${rangeLabel}`,
  };
}

function classifyLevel(sets: number, period: ActivityPeriod): ActivityLevel {
  if (sets <= 0.01) return 'none';
  const weeklyEq = period === 'week' ? sets : sets / 4;
  if (weeklyEq < 4) return 'low';
  if (weeklyEq < 9) return 'moderate';
  if (weeklyEq < 15) return 'high';
  return 'peak';
}

/** The model's group each muscle belongs to. */
const GROUP_OF_MUSCLE = Object.fromEntries(ACTIVITY_GROUPS.flatMap((g) => g.muscles.map((m) => [m, g.id]))) as Record<MuscleId, ActivityGroupId>;

/**
 * Compute per-muscle-group and overall training activity from actual completed working sets
 * (warm-up sets and unticked sets are strictly excluded).
 *
 * A set counts once, for the muscle setMuscle() names: the sets of all groups add up to the sets
 * you did (cardio counts for no muscle).
 */
export function computeMuscleActivity(
  list: Workout[],
  period: ActivityPeriod,
  today = todayKey(),
): MuscleActivitySummary {
  const bounds = periodBounds(period, today);

  interface GroupAcc {
    sets: number;
    reps: number;
    volume: number;
    sessionIds: Set<string>;
    lastAt: string | null;
    exMap: Map<string, ActivityExerciseContribution>;
    subMap: Map<MuscleId, ActivitySubMuscleStat>;
  }

  const accByGroup = new Map<ActivityGroupId, GroupAcc>();
  for (const def of ACTIVITY_GROUPS) {
    const subMap = new Map<MuscleId, ActivitySubMuscleStat>();
    for (const mid of def.muscles) subMap.set(mid, { id: mid, name: MUSCLES[mid].en, sets: 0 });
    accByGroup.set(def.id, { sets: 0, reps: 0, volume: 0, sessionIds: new Set(), lastAt: null, exMap: new Map(), subMap });
  }

  let workouts = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalVolume = 0;

  for (const w of list) {
    if (w.deleted) continue;
    const day = dateKey(new Date(w.started_at));
    if (day < bounds.start || day > bounds.end) continue;

    let workoutHasWorking = false;

    for (const we of w.exercises) {
      const working = we.sets.filter(isWorking);
      if (!working.length) continue;

      workoutHasWorking = true;
      const ex = getExercise(we.exercise_id);
      const workingCount = working.length;

      let weReps = 0;
      let weVol = 0;
      for (const s of working) {
        weReps += setReps(s);
        weVol += setVolume(s, ex.type);
      }

      totalSets += workingCount;
      totalReps += weReps;
      totalVolume += weVol;

      const mid = setMuscle(ex);
      if (!mid) continue;

      const acc = accByGroup.get(GROUP_OF_MUSCLE[mid])!;
      acc.sets += workingCount;
      acc.reps += weReps;
      acc.volume += weVol;
      acc.sessionIds.add(w.id);
      if (!acc.lastAt || w.started_at > acc.lastAt) acc.lastAt = w.started_at;
      acc.subMap.get(mid)!.sets += workingCount;

      const prevEx = acc.exMap.get(we.exercise_id);
      if (prevEx) {
        prevEx.workingSets += workingCount;
        prevEx.volume += Math.round(weVol);
      } else {
        acc.exMap.set(we.exercise_id, { exerciseId: we.exercise_id, name: exName(ex), part: mid, workingSets: workingCount, volume: Math.round(weVol) });
      }
    }

    if (workoutHasWorking) workouts++;
  }

  let maxGroupSets = 0;
  for (const acc of accByGroup.values()) {
    if (acc.sets > maxGroupSets) maxGroupSets = acc.sets;
  }

  // Smooth hybrid normalization: anchored to healthy training benchmarks while adapting smoothly
  // upward for high-volume athletes so peak groups always remain visually distinct.
  const baseCap = period === 'week' ? 14 : 56;
  const normPeak = Math.max(baseCap, maxGroupSets);

  const byGroup = {} as Record<ActivityGroupId, ActivityGroupStat>;
  const groups: ActivityGroupStat[] = [];
  let activeGroups = 0;

  for (const def of ACTIVITY_GROUPS) {
    const acc = accByGroup.get(def.id)!;
    const sets = acc.sets;
    if (sets > 0) activeGroups++;

    const intensity =
      sets <= 0
        ? 0
        : Math.min(1, 0.08 + 0.92 * Math.pow(Math.min(1, sets / normPeak), 0.92));

    const exercises = [...acc.exMap.values()].sort((a, b) => b.workingSets - a.workingSets);

    // kept in anatomical order (upper → mid → lower) so the parts don't jump around
    const subMuscles = def.muscles.length > 1 ? [...acc.subMap.values()] : [];

    const stat: ActivityGroupStat = {
      id: def.id,
      def,
      sets,
      reps: Math.round(acc.reps),
      volume: Math.round(acc.volume),
      sessions: acc.sessionIds.size,
      lastAt: acc.lastAt,
      intensity,
      level: classifyLevel(sets, period),
      exercises,
      subMuscles,
    };
    byGroup[def.id] = stat;
    groups.push(stat);
  }

  return {
    period,
    rangeLabel: bounds.rangeLabel,
    kicker: bounds.kicker,
    workouts,
    totalSets,
    totalReps: Math.round(totalReps),
    totalVolume: Math.round(totalVolume),
    activeGroups,
    totalGroups: ACTIVITY_GROUPS.length,
    maxGroupSets,
    byGroup,
    groups,
  };
}

/* ─────────────────────────── shared intensity colour ramp ─────────────────────────── */

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Cohesive color-intensity ramp anchored to the active GainZone theme accent.
 * - intensity = 0: neutral sculptural slate matching the untrained anatomy base
 * - low intensity (0.1–0.35): muted, subtly tinted muscle tone
 * - moderate intensity (0.35–0.68): warm, clearly distinguishable mid-saturation
 * - high/peak intensity (0.68–1.0): vivid, saturated accent highlight
 */
export function activityColorHex(intensity: number, accentHex: string, isDark: boolean): string {
  const t = Math.max(0, Math.min(1, intensity));
  const neutral: [number, number, number] = isDark ? [66, 70, 78] : [188, 184, 176];
  if (t <= 0.001) return toHex(neutral[0], neutral[1], neutral[2]);

  const [ar, ag, ab] = parseHex(accentHex);

  // Darkened muted anchor for very low volume (subtle tint without blowing out saturation)
  const mutedTarget: [number, number, number] = isDark
    ? [
        neutral[0] + (ar - neutral[0]) * 0.26,
        neutral[1] + (ag - neutral[1]) * 0.26,
        neutral[2] + (ab - neutral[2]) * 0.26,
      ]
    : [
        neutral[0] + (ar - neutral[0]) * 0.24,
        neutral[1] + (ag - neutral[1]) * 0.24,
        neutral[2] + (ab - neutral[2]) * 0.24,
      ];

  // Slightly deeper mid-tone before reaching full vibrant accent at ~0.82
  const midTarget: [number, number, number] = isDark
    ? [
        neutral[0] * 0.32 + ar * 0.68,
        neutral[1] * 0.32 + ag * 0.68,
        neutral[2] * 0.32 + ab * 0.68,
      ]
    : [
        neutral[0] * 0.3 + ar * 0.7,
        neutral[1] * 0.3 + ag * 0.7,
        neutral[2] * 0.3 + ab * 0.7,
      ];

  const peakTarget: [number, number, number] = isDark
    ? [Math.min(255, ar + 26), Math.min(255, ag + 34), Math.min(255, ab + 18)]
    : [Math.max(0, ar - 26), Math.max(0, ag - 16), Math.max(0, ab - 12)];

  if (t < 0.42) {
    const k = t / 0.42;
    return toHex(
      mutedTarget[0] + (midTarget[0] - mutedTarget[0]) * k,
      mutedTarget[1] + (midTarget[1] - mutedTarget[1]) * k,
      mutedTarget[2] + (midTarget[2] - mutedTarget[2]) * k,
    );
  }
  if (t < 0.82) {
    const k = (t - 0.42) / 0.4;
    return toHex(
      midTarget[0] + (ar - midTarget[0]) * k,
      midTarget[1] + (ag - midTarget[1]) * k,
      midTarget[2] + (ab - midTarget[2]) * k,
    );
  }
  const k = (t - 0.82) / 0.18;
  return toHex(
    ar + (peakTarget[0] - ar) * k,
    ag + (peakTarget[1] - ag) * k,
    ab + (peakTarget[2] - ab) * k,
  );
}
