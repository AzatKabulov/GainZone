import { useEffect, useId, useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMenu, type MenuSpec } from '@/store/menu';
import { fonts, useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { Press, Txt } from './ui';

/**
 * Menus and confirmations, drawn in the app's own style instead of the system action sheet.
 * Mount one at the root and one in every sheet screen that opens menus: iOS can only show a modal
 * from the screen that is on top, so the host mounted last is the one that draws it.
 */
export function MenuHost() {
  const id = useId();
  const spec = useMenu((s) => (s.hosts[s.hosts.length - 1] === id ? s.spec : null));
  const close = useMenu((s) => s.close);
  useEffect(() => {
    useMenu.setState((s) => ({ hosts: [...s.hosts, id] }));
    return () => useMenu.setState((s) => ({ hosts: s.hosts.filter((x) => x !== id) }));
  }, [id]);
  return (
    <SheetModal visible={!!spec} onClose={close}>
      {spec ? <Body spec={spec} close={close} /> : null}
    </SheetModal>
  );
}

function Body({ spec, close }: { spec: MenuSpec; close: () => void }) {
  const { c, accent, onAccent } = useTheme();
  const insets = useSafeAreaInsets();
  // a tapped action runs once the sheet is gone, so it can open the next screen or sheet cleanly
  const after = useRef<(() => void) | null>(null);
  const drag = useSheetDrag(() => {
    close();
    if (after.current) setTimeout(after.current, 80);
  });
  const choose = (fn: () => void) => {
    if (after.current) return;
    after.current = fn;
    drag.close();
  };
  const isConfirm = spec.kind === 'confirm';

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '80%', backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border, paddingBottom: insets.bottom + 12 }}
      >
        <SheetGrab drag={drag} style={{ paddingTop: 12, paddingHorizontal: 20 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          {spec.title ? (
            <Txt variant={isConfirm ? 'h2' : 'label'} style={{ marginBottom: 6 }}>
              {spec.title.toUpperCase()}
            </Txt>
          ) : null}
        </SheetGrab>

        {spec.kind === 'menu' ? (
          <>
            <ScrollView alwaysBounceVertical={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
              {spec.actions.map((a, i) => (
                <Press
                  key={`${a.label}-${i}`}
                  scaleTo={0.985}
                  tapHaptic
                  accessibilityRole="button"
                  onPress={() => choose(a.onPress)}
                  style={{ minHeight: 52, justifyContent: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}
                >
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 16.5, color: a.destructive ? c.danger : c.text }}>{a.label}</Text>
                </Press>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', paddingHorizontal: 16, marginTop: 8 }}>
              <BigButton label="Cancel" bg={c.surface2} fg={c.text} onPress={drag.close} />
            </View>
          </>
        ) : (
          <View style={{ paddingHorizontal: 20 }}>
            <Txt variant="body" color={c.textDim}>
              {spec.message}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, marginHorizontal: -4 }}>
              <BigButton label="Cancel" bg={c.surface2} fg={c.text} onPress={drag.close} />
              <BigButton label={spec.yes} bg={spec.destructive ? c.danger : accent} fg={spec.destructive ? '#FFFFFF' : onAccent} onPress={() => choose(spec.onYes)} />
            </View>
          </View>
        )}
      </SheetPanel>
    </View>
  );
}

function BigButton({ label, bg, fg, onPress }: { label: string; bg: string; fg: string; onPress: () => void }) {
  return (
    <Press tapHaptic scaleTo={0.97} accessibilityRole="button" onPress={onPress} style={{ flex: 1, height: 52, borderRadius: 18, paddingHorizontal: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: 18, letterSpacing: 1.2, color: fg, marginTop: 2 }}>
        {label.toUpperCase()}
      </Text>
    </Press>
  );
}
