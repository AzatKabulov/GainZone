import { useState } from 'react';
import { View } from 'react-native';

import { MUSCLES, type MuscleId } from '@/data/muscles';
import { SheetModal } from './Backdrop';
import { Sheet } from './ExerciseFilters';
import { PickCell, PickGrid } from './PickGrid';
import { Txt } from './ui';

const AREAS: { label: string; muscles: MuscleId[] }[] = [
  { label: 'CHEST', muscles: ['chest_upper', 'chest_mid', 'chest_lower'] },
  { label: 'BACK', muscles: ['lats', 'upper_back', 'lower_back', 'traps'] },
  { label: 'SHOULDERS', muscles: ['delts_front', 'delts_side', 'delts_rear'] },
  { label: 'ARMS', muscles: ['biceps', 'triceps', 'forearms'] },
  { label: 'CORE', muscles: ['abs', 'obliques'] },
  { label: 'LEGS', muscles: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
];

/** Choose the muscles that help in an exercise. The main ones are left out: they are chosen on the form. */
export function HelperSheet({
  visible,
  title,
  value,
  main,
  onApply,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: MuscleId[];
  main: MuscleId[];
  onApply: (m: MuscleId[]) => void;
  onClose: () => void;
}) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      {visible ? <Body title={title} value={value} main={main} onApply={onApply} onClose={onClose} /> : null}
    </SheetModal>
  );
}

function Body({ title, value, main, onApply, onClose }: { title: string; value: MuscleId[]; main: MuscleId[]; onApply: (m: MuscleId[]) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(value);
  const toggle = (m: MuscleId) => setDraft((d) => (d.includes(m) ? d.filter((x) => x !== m) : [...d, m]));
  return (
    <Sheet title={title} onClose={onClose} doneLabel={draft.length ? `DONE · ${draft.length}` : 'DONE'} onClear={() => setDraft([])} onDone={() => onApply(draft)}>
      {AREAS.map((a) => {
        const list = a.muscles.filter((m) => !main.includes(m));
        if (!list.length) return null;
        return (
          <View key={a.label}>
            <Txt variant="label" style={{ marginTop: 18, marginBottom: 10 }}>
              {a.label}
            </Txt>
            <PickGrid items={list} cols={3} render={(m) => <PickCell label={MUSCLES[m].en} on={draft.includes(m)} onPress={() => toggle(m)} />} />
          </View>
        );
      })}
    </Sheet>
  );
}
