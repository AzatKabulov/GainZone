import { supabase, temporaryClient } from '@/lib/supabase';

/**
 * Forgot password: we send an email, you bring back what's in it, and choose a new password.
 * The link from the email is pasted instead of tapped, because a tapped link opens the browser, not the app.
 */

type Proof = { token: string } | { token_hash: string } | { access_token: string; refresh_token: string };

/** Understands the code from the email, the link in it, and the address the browser ends up at if the link was tapped. */
export function parseReset(pasted: string): Proof | null {
  const text = pasted.trim();
  const digits = text.replace(/[\s-]/g, '');
  if (/^\d{6,10}$/.test(digits)) return { token: digits };
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // not an encoded link
  }
  for (const t of [text, decoded]) {
    const param = (name: string) => t.match(new RegExp(`[?&#]${name}=([^&#\\s]+)`))?.[1];
    const access_token = param('access_token');
    const refresh_token = param('refresh_token');
    if (access_token && refresh_token) return { access_token, refresh_token };
    const token_hash = param('token_hash') ?? param('token');
    if (token_hash) return { token_hash };
  }
  return null;
}

export async function sendResetEmail(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw error;
}

/** A code or link works once, so after it's accepted it's remembered: a refused password doesn't cost you a new email. */
let accepted: { pasted: string; email: string; client: ReturnType<typeof temporaryClient> } | null = null;

/** Set the new password and sign in with it. */
export async function resetPassword(email: string, pasted: string, password: string) {
  if (accepted?.pasted !== pasted) {
    const proof = parseReset(pasted);
    if (!proof) throw new Error('That is not the code or link from the email.');
    const client = temporaryClient();
    const { data, error } =
      'access_token' in proof
        ? await client.auth.setSession(proof)
        : 'token' in proof
          ? await client.auth.verifyOtp({ type: 'recovery', email, token: proof.token })
          : await client.auth.verifyOtp({ type: 'recovery', token_hash: proof.token_hash });
    if (error) throw error;
    accepted = { pasted, email: data.user?.email ?? email, client };
  }
  const { email: account, client } = accepted;
  const { error } = await client.auth.updateUser({ password });
  // Choosing the password you already had is fine.
  if (error && error.code !== 'same_password') throw error;
  accepted = null;
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: account, password });
  if (signInError) throw signInError;
}
