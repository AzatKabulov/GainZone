import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, type TextInputInstance, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EquipIcon } from '@/components/EquipIcon';
import { HelperSheet } from '@/components/HelperSheet';
import { FxHost } from '@/components/FxHost';
import { FieldLabel, SheetHeader } from '@/components/kit';
import { MusclePicture } from '@/components/MusclePicture';
import { PhotoField } from '@/components/PhotoField';
import { PickCell, PickGrid, PickTile } from '@/components/PickGrid';
import { Button, EdgeFade, Input, Press, Txt } from '@/components/ui';
import { EQUIP_NAME, type Equip, type LogType } from '@/data/exerciseTypes';
import { MUSCLE_ICONS, type MuscleArt } from '@/data/muscleIcons';
import { GROUPS, MUSCLES, type GroupId, type MuscleId } from '@/data/muscles';
import { haptic } from '@/lib/haptics';
import { MOVE } from '@/lib/motion';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { useFx } from '@/store/fx';
import { useTheme } from '@/theme';

/** Groups that have no picture of their own borrow the one of a muscle in them. */
const GROUP_PICTURE: Partial<Record<GroupId, MuscleArt>> = { ...MUSCLE_ICONS, back: MUSCLE_ICONS.upper_back, legs: MUSCLE_ICONS.quads };

const EQUIPMENT: Equip[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith', 'ezbar', 'kettlebell', 'band', 'bodyweight', 'other'];

type LogOption = { id: LogType; label: string; hint: string };
const STRENGTH_LOGS: LogOption[] = [
  { id: 'weight_reps', label: 'Weight × reps', hint: '60 kg × 10' },
  { id: 'bw_reps', label: 'Bodyweight', hint: '+10 kg × 8' },
  { id: 'assisted', label: 'Assisted', hint: '−20 kg × 8' },
  { id: 'time', label: 'Time', hint: '45 sec' },
];
const CARDIO_LOGS: LogOption[] = [
  { id: 'cardio', label: 'Distance', hint: '20 min · 3 km' },
  { id: 'time', label: 'Time', hint: '60 sec' },
];

export default function NewExercise() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ name?: string }>();
  const nameRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [name, setName] = useState(params.name ?? '');
  const [photo, setPhoto] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<GroupId | null>(null);
  const [parts, setParts] = useState<MuscleId[]>([]);
  const [helperPick, setHelperPick] = useState<MuscleId[]>([]);
  const [helpersOpen, setHelpersOpen] = useState(false);
  const [equipPick, setEquipPick] = useState<Equip>('machine');
  const [logPick, setLogPick] = useState<LogType | null>(null);

  const group = GROUPS.find((g) => g.id === groupId);
  const cardio = groupId === 'cardio';
  const hasParts = (group?.muscles.length ?? 0) > 1;
  const main = hasParts ? parts : (group?.muscles ?? []);
  const helpers = helperPick.filter((m) => !main.includes(m));
  const equip: Equip = cardio ? 'cardio' : equipPick;

  // follows the equipment until you choose one yourself
  const logs = cardio ? CARDIO_LOGS : STRENGTH_LOGS;
  const usual: LogType = cardio ? 'cardio' : equip === 'bodyweight' ? 'bw_reps' : 'weight_reps';
  const log = logs.find((l) => l.id === logPick)?.id ?? usual;

  const missing = !name.trim() ? 'ADD A NAME' : !group ? 'CHOOSE A MUSCLE GROUP' : !main.length && !cardio ? `WHICH PART OF ${group.name.toUpperCase()}?` : null;

  const pickGroup = (id: GroupId) => {
    if (id === groupId) return;
    setGroupId(id);
    setParts([]);
  };

  const showMissing = () => {
    if (!name.trim()) nameRef.current?.focus();
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const save = () => {
    if (missing || !group) return;
    const muscles: Partial<Record<MuscleId, number>> = {};
    const mainShare = helpers.length ? 70 : 100;
    main.forEach((m) => (muscles[m] = Math.round(mainShare / main.length)));
    helpers.forEach((m) => (muscles[m] = Math.round((100 - (main.length ? mainShare : 0)) / helpers.length)));
    const row = useData.getState().create('exercises', {
      name: name.trim(),
      name_ru: '',
      grp: group.id,
      equip,
      log_type: log,
      muscles,
      rest: main.length > 1 ? 150 : 90,
      notes: '',
      photo,
    });
    haptic.success();
    useFx.getState().info('EXERCISE CREATED', row.name);
    goBack();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgElevated }}>
      <SheetHeader kicker="NEW" title="EXERCISE" onClose={() => goBack()} />
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 }}
        >
          <FieldLabel>NAME</FieldLabel>
          <Input ref={nameRef} value={name} onChangeText={setName} placeholder="Hammer Strength Row" autoFocus={!params.name} returnKeyType="done" />
          <View style={{ marginTop: 12 }}>
            <PhotoField value={photo} onChange={setPhoto} />
          </View>

          <FieldLabel style={{ marginTop: 24 }}>MUSCLE GROUP</FieldLabel>
          <PickGrid
            items={GROUPS}
            cols={5}
            gap={7}
            render={(g) => (
              <PickTile label={g.name} on={groupId === g.id} onPress={() => pickGroup(g.id)}>
                <View style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                  {GROUP_PICTURE[g.id] ? (
                    <MusclePicture art={GROUP_PICTURE[g.id]!} style={{ width: 48, height: 48 }} />
                  ) : (
                    <Ionicons name="heart" size={22} color={accent} />
                  )}
                </View>
              </PickTile>
            )}
          />

          {group && hasParts ? (
            <Animated.View key={group.id} entering={FadeIn.duration(180)}>
              <FieldLabel style={{ marginTop: 18 }}>{`WHICH PART OF ${group.name.toUpperCase()}`}</FieldLabel>
              <PickGrid
                items={group.muscles}
                cols={3}
                render={(m) => (
                  <PickCell label={MUSCLES[m].en} on={parts.includes(m)} onPress={() => setParts((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]))} />
                )}
              />
            </Animated.View>
          ) : null}

          <Animated.View layout={MOVE}>
            {group ? (
              <Press
                tapHaptic
                scaleTo={0.985}
                onPress={() => setHelpersOpen(true)}
                accessibilityRole="button"
                style={{ marginTop: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="title" size={14.5}>
                    {cardio ? 'Muscles it works' : 'Also works'}
                  </Txt>
                  <Txt variant="small" color={helpers.length ? accent : c.textDim}>
                    {helpers.length ? helpers.map((m) => MUSCLES[m].en).join(', ') : 'Optional'}
                  </Txt>
                </View>
                <Ionicons name={helpers.length ? 'chevron-forward' : 'add'} size={18} color={c.textDim} />
              </Press>
            ) : null}

            {cardio ? null : (
              <>
                <FieldLabel style={{ marginTop: 24 }}>EQUIPMENT</FieldLabel>
                <PickGrid
                  items={EQUIPMENT}
                  cols={5}
                  gap={7}
                  render={(e) => (
                    <PickTile label={EQUIP_NAME[e]} on={equip === e} onPress={() => setEquipPick(e)}>
                      <View style={{ height: 34, justifyContent: 'center' }}>
                        <EquipIcon equip={e} size={30} color={equip === e ? accent : c.textDim} />
                      </View>
                    </PickTile>
                  )}
                />
              </>
            )}

            <FieldLabel style={{ marginTop: 24 }}>LOG EACH SET AS</FieldLabel>
            <PickGrid items={logs} cols={2} render={(l) => <PickCell label={l.label} hint={l.hint} on={log === l.id} onPress={() => setLogPick(l.id)} />} />
          </Animated.View>
        </ScrollView>
        <EdgeFade edge="top" color={c.bgElevated} size={12} />
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.border }}>
        {missing ? <Button label={missing} variant="outline" onPress={showMissing} /> : <Button label="CREATE EXERCISE" icon="checkmark" onPress={save} />}
      </View>

      <HelperSheet
        visible={helpersOpen}
        title={cardio ? 'MUSCLES IT WORKS' : 'ALSO WORKS'}
        value={helpers}
        main={main}
        onApply={(m) => {
          setHelperPick(m);
          setHelpersOpen(false);
        }}
        onClose={() => setHelpersOpen(false)}
      />
      <FxHost inSheet />
    </View>
  );
}
