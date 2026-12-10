import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';

import { MetricTile, MiniBars } from '@/components/MetricTile';
import { Press } from '@/components/ui';
import { groupDaily, groupInfo, sumDays } from '@/lib/dashboard';
import { addDays, todayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { finishedWorkouts } from '@/lib/stats';
import { useData } from '@/store/data';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme';

/** Tile of one muscle group: sets per day for the last 7 days and their total. */
export function GroupTile({ id, pin }: { id: string; pin?: boolean }) {
  const { c, accent } = useTheme();
  const workouts = useData((s) => s.workouts);
  const pinned = useSettings((s) => s.dashMuscles.includes(id));
  const set = useSettings((s) => s.set);
  const daily = useMemo(() => groupDaily(finishedWorkouts(workouts), id as never), [workouts, id]);
  const today = todayKey();
  const bars = Array.from({ length: 7 }, (_, i) => daily[addDays(today, -(6 - i))] ?? 0);
  const total = sumDays(daily, 7, today);
  const toggle = () => {
    haptic.tap();
    const cur = useSettings.getState().dashMuscles;
    set({ dashMuscles: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  };
  return (
    <MetricTile
      title={groupInfo(id)?.name ?? id}
      subtitle="Last 7 days"
      value={total ? String(total) : null}
      unit="SETS"
      onPress={() => router.push(`/muscle/${id}`)}
      corner={
        pin ? (
          <Press hitSlop={10} onPress={toggle} scaleTo={0.85}>
            <Ionicons name={pinned ? 'pin' : 'pin-outline'} size={16} color={pinned ? accent : c.textFaint} />
          </Press>
        ) : undefined
      }
    >
      <MiniBars values={bars} />
    </MetricTile>
  );
}
