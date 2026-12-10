import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHeader } from '@/components/kit';
import { GroupTile } from '@/components/GroupTile';
import { Section } from '@/components/ui';
import { LOWER_GROUPS, UPPER_GROUPS } from '@/lib/dashboard';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme';

/** All muscle groups, Upper and Lower. Tap a tile for its page, the pin puts it on the dashboard. */
export default function MusclesScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="LAST 7 DAYS" title="MUSCLE GROUPS" onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
        <Section label="UPPER" style={{ marginBottom: 12 }} />
        <Grid ids={UPPER_GROUPS} />
        <Section label="LOWER" style={{ marginTop: 24, marginBottom: 12 }} />
        <Grid ids={LOWER_GROUPS} />
      </ScrollView>
    </View>
  );
}

function Grid({ ids }: { ids: string[] }) {
  const rows: string[][] = [];
  for (let i = 0; i < ids.length; i += 2) rows.push(ids.slice(i, i + 2));
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r) => (
        <View key={r[0]} style={{ flexDirection: 'row', gap: 10 }}>
          {r.map((id) => (
            <GroupTile key={id} id={id} pin />
          ))}
          {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}
