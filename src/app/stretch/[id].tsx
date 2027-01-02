import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FxHost } from '@/components/FxHost';
import { SheetHeader, Stat } from '@/components/kit';
import { StretchModel, useMuscleColor, useStage, useStretchLoop } from '@/components/StretchModel';
import { Button, Card, Empty, Txt } from '@/components/ui';
import { STRETCH_BY_ID, STRETCH_ROUTINES, type Stretch } from '@/data/stretches';
import { goBack } from '@/lib/nav';
import { minutesOf, say, stretchName } from '@/lib/stretching';
import { useSettings } from '@/store/settings';
import { fonts, useTheme } from '@/theme';

/** One exercise: the moving model, how much of it, what it is for and how to do it. */
export default function StretchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = STRETCH_BY_ID[id];
  if (s) return <Detail s={s} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated, justifyContent: 'center' }}>
      <Empty icon="leaf-outline" title="NO SUCH EXERCISE" action="BACK" onAction={() => goBack()} />
    </View>
  );
}

function Detail({ s }: { s: Stretch }) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const lang = useSettings((st) => st.exLang);
  // it stands still while the guided timer is open on top of it
  const at = useStretchLoop(s, useIsFocused());
  const stage = useStage();
  const muscle = useMuscleColor();
  const d = s.dose;
  const block = STRETCH_ROUTINES.find((r) => r.moves.includes(s.id));
  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker={(block?.title ?? 'Stretch').toUpperCase()} title={stretchName(s, lang).toUpperCase()} onClose={() => goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}>
        <View style={{ alignItems: 'center', marginTop: 4, marginHorizontal: -10, borderRadius: 24, backgroundColor: stage }}>
          <StretchModel id={s.id} width={Math.min(width - 20, 560)} height={Math.round(height * 0.38)} at={at} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, marginBottom: 18 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: muscle }} />
          <Txt variant="label" style={{ flexShrink: 1 }}>
            {say(s.area, lang).toUpperCase()}
          </Txt>
        </View>

        <Card>
          <View style={{ flexDirection: 'row' }}>
            {'reps' in d ? (
              <Stat label="REPS" value={String(d.reps)} />
            ) : (
              <>
                <Stat label="HOLD" value={String(d.hold)} unit="S" />
                <Stat label="TIMES" value={String(d.sets)} />
              </>
            )}
            {s.sides ? <Stat label="EACH" value={s.sides.each.toUpperCase()} /> : null}
            <Stat label="TAKES" value={String(minutesOf([s.id]))} unit="MIN" />
          </View>
        </Card>

        <Txt variant="title" size={17} style={{ marginTop: 20, marginBottom: 6 }}>
          {say(s.why, lang)}
        </Txt>
        {s.how.map((line, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 14, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
            <Text style={{ width: 14, fontFamily: fonts.display, fontSize: 24, lineHeight: 26, color: accent }}>{i + 1}</Text>
            <Txt variant="body" style={{ flex: 1 }}>
              {say(line, lang)}
            </Txt>
          </View>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button label="START" icon="play" onPress={() => router.push(`/stretch/play?id=single&moves=${s.id}&name=${encodeURIComponent(s.en)}`)} />
      </View>
      <FxHost inSheet />
    </View>
  );
}
