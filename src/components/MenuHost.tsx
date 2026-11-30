import { useRef } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMenu, type MenuSpec } from '@/store/menu';
import { fonts, useTheme } from '@/theme';
import { Backdrop, SheetGrab, SheetModal, SheetPanel, useSheetDrag } from './Backdrop';
import { Press, Txt } from './ui';

/**
 * Menus and confirmations, drawn in the app's own style instead of the system action sheet.
 * Lives in a Modal so it shows above native sheets too. A tapped action runs after the sheet
 * has slid away, so it can open the next screen or sheet cleanly.
 */
export function MenuHost() {
  const spec = useMenu((s) => s.spec);
  const close = useMenu((s) => s.close);
  return (
    <SheetModal visible={!!spec} onClose={close}>
      {spec ? <Body spec={spec} close={close} /> : null}
    </SheetModal>
  );
}

function Body({ spec, close }: { spec: MenuSpec; close: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const after = useRef<(() => void) | null>(null);
  const drag = useSheetDrag(() => {
    close();
    const f = after.current;
    if (f) setTimeout(f, 80);
  });
  const choose = (fn: () => void) => {
    after.current = fn;
    drag.close();
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Backdrop onPress={drag.close} drag={drag} />
      <SheetPanel
        drag={drag}
        style={{ maxHeight: '80%', backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: c.border, paddingTop: 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}
      >
        <SheetGrab drag={drag} style={{ marginHorizontal: -16, marginTop: -12, paddingTop: 12, paddingHorizontal: 16 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 }} />
          {spec.title ? (
            <Txt variant={spec.kind === 'confirm' ? 'h2' : 'label'} style={{ marginBottom: spec.kind === 'confirm' ? 6 : 8 }}>
              {spec.kind === 'confirm' ? spec.title : spec.title.toUpperCase()}
            </Txt>
          ) : null}
        </SheetGrab>

        {spec.kind === 'menu' ? (
          <View>
            {spec.actions.map((a, i) => (
              <Press
                key={`${a.label}-${i}`}
                scaleTo={0.985}
                tapHaptic
                onPress={() => choose(a.onPress)}
                style={{ height: 52, justifyContent: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}
              >
                <Text style={{ fontFamily: fonts.semibold, fontSize: 16.5, color: a.destructive ? c.danger : c.text }}>{a.label}</Text>
              </Press>
            ))}
            <Press tapHaptic scaleTo={0.98} onPress={drag.close} style={{ height: 50, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 18, letterSpacing: 1.2, color: c.text, marginTop: 2 }}>CANCEL</Text>
            </Press>
          </View>
        ) : (
          <View>
            <Txt variant="body" color={c.textDim}>
              {spec.message}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <Press tapHaptic scaleTo={0.97} onPress={drag.close} style={{ flex: 1, height: 52, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 18, letterSpacing: 1.2, color: c.text, marginTop: 2 }}>CANCEL</Text>
              </Press>
              <Press
                tapHaptic
                scaleTo={0.97}
                onPress={() => choose(spec.onYes)}
                style={{ flex: 1.3, height: 52, borderRadius: 14, backgroundColor: spec.destructive ? c.danger : undefined, alignItems: 'center', justifyContent: 'center' }}
              >
                <ConfirmLabel destructive={spec.destructive} label={spec.yes} />
              </Press>
            </View>
          </View>
        )}
      </SheetPanel>
    </View>
  );
}

function ConfirmLabel({ destructive, label }: { destructive: boolean; label: string }) {
  const { accent, onAccent } = useTheme();
  return (
    <>
      {!destructive ? <View style={{ position: 'absolute', inset: 0, borderRadius: 14, backgroundColor: accent }} /> : null}
      <Text style={{ fontFamily: fonts.display, fontSize: 18, letterSpacing: 1.2, color: destructive ? '#FFFFFF' : onAccent, marginTop: 2 }}>{label.toUpperCase()}</Text>
    </>
  );
}
