import { Ionicons } from '@expo/vector-icons';
import { type ComponentRef, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { MOVE } from '@/lib/motion';
import { noteDate, putNote } from '@/lib/notes';
import type { ExNote } from '@/store/data';
import { alpha, fonts, useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { Button, Press, Txt } from './ui';

/** The one icon used for notes everywhere (pencil on paper). */
export const NOTE_ICON = 'create-outline' as const;

/** Notes under an exercise: date + full text. `earlier` ones (from past sessions) are dimmed. Tap to write. */
export function NoteLines({ earlier = [], notes, onPress }: { earlier?: ExNote[]; notes: ExNote[]; onPress: () => void }) {
  const { c } = useTheme();
  if (!earlier.length && !notes.length) return null;
  return (
    <Press onPress={onPress} scaleTo={0.985} style={{ marginTop: 12, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16, backgroundColor: c.surface2, gap: 7 }}>
      {earlier.map((n) => (
        <Line key={n.id + n.at} n={n} dim />
      ))}
      {notes.map((n) => (
        <Line key={n.id} n={n} />
      ))}
    </Press>
  );
}

function Line({ n, dim }: { n: ExNote; dim?: boolean }) {
  const { c, accent } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ width: 46, fontFamily: fonts.mono, fontSize: 10, lineHeight: 19, letterSpacing: 0.6, color: dim ? c.textFaint : accent }}>{noteDate(n.at)}</Text>
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: dim ? c.textDim : c.text }}>{n.text}</Text>
    </View>
  );
}

interface SheetProps {
  title: string;
  /** notes being written now (this session, or this routine) */
  notes: ExNote[];
  /** what was written before, for reference */
  earlier?: ExNote[];
  onChange: (notes: ExNote[]) => void;
  onClose: () => void;
}

/** Bottom sheet to write notes for an exercise: as many as you like, tap one to change it, × removes it. */
export function NoteSheet({ visible, ...props }: SheetProps & { visible: boolean }) {
  return (
    <SheetModal visible={visible} onClose={props.onClose}>
      {visible ? <Body {...props} /> : null}
    </SheetModal>
  );
}

function Body({ title, notes, earlier = [], onChange, onClose }: SheetProps) {
  const { c, accent, onAccent, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const ready = !!text.trim();

  // what is still in the field is kept too, however the sheet is closed
  const drag = useSheetDrag(() => {
    if (ready) onChange(putNote(notes, text, editing));
    onClose();
  });
  const done = () => {
    input.current?.blur();
    drag.close();
  };

  const commit = () => {
    if (!ready) return;
    onChange(putNote(notes, text, editing));
    setText('');
    setEditing(null);
    haptic.light();
    // stay in the field, ready for the next note
    input.current?.focus();
  };
  const edit = (n: ExNote) => {
    const rest = ready ? putNote(notes, text, editing) : notes;
    if (rest !== notes) onChange(rest);
    setEditing(n.id);
    setText(n.text);
    input.current?.focus();
  };
  const remove = (id: string) => {
    haptic.light();
    onChange(putNote(notes, '', id));
    if (editing === id) {
      setEditing(null);
      setText('');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={done} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '86%', backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border, paddingBottom: insets.bottom + 16 }}
      >
        <SheetGrab drag={drag} style={{ paddingTop: 12, paddingHorizontal: 20 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          <Txt variant="label" color={accent}>
            NOTES
          </Txt>
          <Txt variant="h2" numberOfLines={1} style={{ marginTop: 4 }}>
            {title.toUpperCase()}
          </Txt>
        </SheetGrab>

        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 8 }}>
          {earlier.map((n) => (
            <View key={n.id + n.at} style={{ paddingHorizontal: 14 }}>
              <Line n={n} dim />
            </View>
          ))}
          {notes.map((n) => (
            <Animated.View
              key={n.id}
              entering={FadeIn.duration(160)}
              exiting={FadeOut.duration(120)}
              layout={MOVE}
              style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, backgroundColor: editing === n.id ? alpha(accent, 0.14) : c.surface2 }}
            >
              <Pressable onPress={() => edit(n)} accessibilityLabel={`Edit note: ${n.text}`} style={{ flex: 1, paddingVertical: 11, paddingLeft: 14 }}>
                <Line n={n} />
              </Pressable>
              <Pressable onPress={() => remove(n.id)} accessibilityRole="button" accessibilityLabel="Remove note" style={{ width: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={17} color={c.textDim} />
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginHorizontal: 20, marginTop: 12, padding: 5, borderRadius: 22, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.borderStrong }}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            onSubmitEditing={commit}
            submitBehavior="submit"
            returnKeyType="done"
            autoFocus
            multiline
            placeholder={editing ? 'Change the note' : notes.length ? 'Add another note' : 'Seat 3, grip, how it felt'}
            placeholderTextColor={c.textFaint}
            selectionColor={accent}
            keyboardAppearance={isDark ? 'dark' : 'light'}
            style={{ flex: 1, minHeight: 38, maxHeight: 110, paddingHorizontal: 11, paddingTop: 9, paddingBottom: 9, fontFamily: fonts.body, fontSize: 16, color: c.text }}
          />
          <Press
            disabled={!ready}
            onPress={commit}
            scaleTo={0.92}
            accessibilityRole="button"
            accessibilityLabel={editing ? 'Save note' : 'Add note'}
            style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? accent : c.surface3 }}
          >
            <Ionicons name={editing ? 'checkmark' : 'add'} size={22} color={ready ? onAccent : c.textFaint} />
          </Press>
        </View>
        <Button label="DONE" small onPress={done} style={{ marginTop: 14, marginHorizontal: 20, height: 46 }} />
      </SheetPanel>
    </KeyboardAvoidingView>
  );
}
