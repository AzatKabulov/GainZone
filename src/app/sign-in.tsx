import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Input, Press, Txt, type IconName } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { resetPassword, sendResetEmail } from '@/store/passwordReset';
import { useSettings } from '@/store/settings';
import { alpha, fonts, useTheme } from '@/theme';

/** `forgot` asks for the email address, `reset` for what's in the email and a new password. */
type Mode = 'signin' | 'signup' | 'forgot' | 'reset';

const SUBMIT: Record<Mode, { label: string; icon: IconName }> = {
  signin: { label: 'ENTER THE ZONE', icon: 'flash' },
  signup: { label: 'START LIFTING', icon: 'shield-checkmark' },
  forgot: { label: 'SEND THE EMAIL', icon: 'mail' },
  reset: { label: 'SAVE NEW PASSWORD', icon: 'key' },
};

function friendly(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first — check your inbox for the link, then sign in.';
  if (/already registered|already exists/i.test(msg)) return 'This email already has an account. Sign in instead.';
  if (/expired|invalid.*(token|otp|link)|token.*invalid/i.test(msg)) return 'That code or link has expired or was already used. Send a new email.';
  if (/rate limit|for security purposes/i.test(msg)) return 'Too many attempts. Wait a minute and try again.';
  if (/network|fetch/i.test(msg)) return 'No connection. Check your internet, or continue offline.';
  return msg;
}

export default function SignInScreen() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const setSettings = useSettings((s) => s.set);
  const localName = useSettings((s) => s.name);

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(localName);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [proof, setProof] = useState('');
  const recovering = mode === 'forgot' || mode === 'reset';

  const valid = /\S+@\S+\.\S+/.test(email.trim()) && (mode === 'forgot' || password.length >= 6) && (mode !== 'reset' || !!proof.trim());

  const go = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
    if (m === 'forgot' || m === 'reset') {
      setPassword('');
      setProof('');
    }
  };

  const submit = async () => {
    if (!valid || busy) {
      haptic.warning();
      if (mode !== 'forgot' && password && password.length < 6) setError('Password needs at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'forgot') {
        await sendResetEmail(email.trim());
        haptic.success();
        go('reset');
        return;
      }
      if (mode === 'reset') {
        await resetPassword(email.trim(), proof.trim(), password);
        haptic.success();
        return;
      }
      if (mode === 'signup') {
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() } },
        });
        if (e) throw e;
        if (name.trim()) setSettings({ name: name.trim() });
        if (!data.session) {
          haptic.success();
          setInfo('Account created. Confirm your email via the link we sent, then sign in here.');
          setMode('signin');
        } else {
          haptic.celebrate();
        }
      } else {
        const { data, error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
        const metaName = (data.user?.user_metadata?.name as string | undefined)?.trim();
        if (metaName && !useSettings.getState().name) setSettings({ name: metaName });
        haptic.success();
      }
    } catch (e) {
      haptic.warning();
      setError(friendly(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LinearGradient
        colors={[alpha(accent, 0.26), alpha(accent, 0.05), alpha(accent, 0)]}
        locations={[0, 0.35, 0.7]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 520 }}
      />
      <View style={{ flex: 1 }}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: insets.top + 36, paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={FadeInDown.duration(600)}>
            <Txt variant="label" color={accent}>
              {'// TRAINING LOG · *ZONE FAMILY'}
            </Txt>
            <Text style={{ fontFamily: fonts.display, fontSize: 116, lineHeight: 104, color: c.text, marginTop: 18, letterSpacing: 1 }}>
              GAIN
            </Text>
            <Text style={{ fontFamily: fonts.display, fontSize: 116, lineHeight: 104, color: accent, letterSpacing: 1 }}>
              ZONE<Text style={{ color: c.text }}>.</Text>
            </Text>
            <Txt variant="body" color={c.textDim} style={{ marginTop: 14, maxWidth: 300 }}>
              Log every set. Beat last time. Watch the body change.
            </Txt>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(150).duration(600)} style={{ marginTop: 36, gap: 14 }}>
            {recovering ? (
              <View style={{ gap: 6 }}>
                <Txt variant="h2">{mode === 'forgot' ? 'FORGOT YOUR PASSWORD?' : 'CHECK YOUR EMAIL'}</Txt>
                <Txt variant="small" color={c.textDim}>
                  {mode === 'forgot'
                    ? "Enter your account's email address and we'll send you what you need to choose a new one. It changes for GrindZone too: both apps share one account."
                    : 'If that address has an account, an email is on its way. Press and hold the link in it, copy it and paste it below. Don’t tap it: it only works once. If the email shows a code, type that instead.'}
                </Txt>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: c.border }}>
                {(['signin', 'signup'] as Mode[]).map((m) => {
                  const on = mode === m;
                  return (
                    <Press
                      key={m}
                      tapHaptic
                      scaleTo={0.97}
                      onPress={() => go(m)}
                      style={{
                        flex: 1,
                        height: 40,
                        borderRadius: 9,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: on ? c.surface3 : 'transparent',
                      }}
                    >
                      <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: on ? c.text : c.textDim }}>
                        {m === 'signin' ? 'SIGN IN' : 'CREATE ACCOUNT'}
                      </Text>
                    </Press>
                  );
                })}
              </View>
            )}

            {mode === 'signup' ? (
              <Animated.View entering={FadeIn.duration(200)}>
                <Txt variant="label" style={{ marginBottom: 8 }}>
                  NAME
                </Txt>
                <Input value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" textContentType="nickname" />
              </Animated.View>
            ) : null}

            <View>
              <Txt variant="label" style={{ marginBottom: 8 }}>
                EMAIL
              </Txt>
              <Input
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
              />
            </View>
            {mode === 'reset' ? (
              <View>
                <Txt variant="label" style={{ marginBottom: 8 }}>
                  LINK OR CODE FROM THE EMAIL
                </Txt>
                <Input value={proof} onChangeText={setProof} placeholder="Paste it here" autoCapitalize="none" autoCorrect={false} textContentType="oneTimeCode" />
              </View>
            ) : null}
            {mode === 'forgot' ? null : (
              <View>
                <Txt variant="label" style={{ marginBottom: 8 }}>
                  {mode === 'reset' ? 'NEW PASSWORD' : 'PASSWORD'}
                </Txt>
                <View>
                  <Input
                    value={password}
                    onChangeText={setPassword}
                    placeholder="At least 6 characters"
                    secureTextEntry={!showPw}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType={mode === 'signin' ? 'password' : 'newPassword'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    onSubmitEditing={submit}
                    returnKeyType="go"
                    style={{ paddingRight: 48 }}
                  />
                  <Press
                    onPress={() => setShowPw((v) => !v)}
                    hitSlop={8}
                    style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}
                  >
                    <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={c.textFaint} />
                  </Press>
                </View>
                {mode === 'signin' ? (
                  <Press onPress={() => go('forgot')} tapHaptic hitSlop={8} style={{ alignSelf: 'flex-end', marginTop: 10 }}>
                    <Txt variant="small" color={c.textDim}>
                      Forgot password?
                    </Txt>
                  </Press>
                ) : null}
              </View>
            )}

            {error ? (
              <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Ionicons name="alert-circle" size={16} color={c.danger} style={{ marginTop: 1 }} />
                <Txt variant="small" color={c.danger} style={{ flex: 1 }}>
                  {error}
                </Txt>
              </Animated.View>
            ) : null}
            {info ? (
              <Animated.View
                entering={FadeIn}
                style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: alpha(accent, 0.1), borderWidth: 1, borderColor: alpha(accent, 0.3) }}
              >
                <Ionicons name="mail-unread-outline" size={18} color={accent} />
                <Txt variant="small" style={{ flex: 1 }}>
                  {info}
                </Txt>
              </Animated.View>
            ) : null}

            <Button
              label={busy ? 'STAND BY…' : SUBMIT[mode].label}
              icon={SUBMIT[mode].icon}
              onPress={submit}
              disabled={busy}
              style={{ marginTop: 6 }}
            />
            {recovering ? (
              <Button
                label={mode === 'reset' ? 'SEND A NEW EMAIL' : 'BACK TO SIGN IN'}
                variant="ghost"
                small
                onPress={() => go(mode === 'reset' ? 'forgot' : 'signin')}
                disabled={busy}
              />
            ) : null}
          </Animated.View>

          <View style={{ flex: 1, minHeight: 28 }} />
          <Press onPress={() => setSettings({ guest: true })} tapHaptic style={{ alignSelf: 'center', paddingVertical: 10 }}>
            <Txt variant="label" color={c.textDim}>
              CONTINUE OFFLINE →
            </Txt>
          </Press>
          <Txt variant="label" color={c.textFaint} style={{ textAlign: 'center', marginTop: 6, fontSize: 9 }}>
            ACCOUNT = CLOUD BACKUP + ACCESS FROM ANY DEVICE · SAME LOGIN AS GRINDZONE
          </Txt>
        </ScrollView>
      </View>
    </View>
  );
}
