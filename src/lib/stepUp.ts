import type { SupabaseClient } from '@supabase/supabase-js';
import { askPrompt, showAlert } from './dialog';

export interface StepResult { data: any; error: { message: string } | null }

/** Asks for the admin's password and checks it on the server. Sensitive actions then stay open for 10 minutes. */
export async function confirmPassword(supabase: SupabaseClient): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pw = await askPrompt('Confirm your password to continue. This keeps keys, approvals and money settings safe even if someone borrows your screen.', { secret: true });
    if (pw === null) return false;
    const { error } = await supabase.rpc('admin_stepup_verify', { p_password: pw });
    if (!error) return true;
    if (/too many|rate/i.test(error.message)) { await showAlert('Too many tries. Wait a few minutes and try again.'); return false; }
    await showAlert(/not right/i.test(error.message) ? 'That password is not right.' : `Could not check the password: ${error.message}`);
  }
  return false;
}

/**
 * Calls a protected function. If the server says the password has to be confirmed first,
 * asks for it once and then repeats the call. A cancelled prompt returns an empty error message.
 */
export async function rpcStep(supabase: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<StepResult> {
  let res = await supabase.rpc(fn, args);
  if (res.error && /Confirm your password first/i.test(res.error.message)) {
    if (!(await confirmPassword(supabase))) return { data: null, error: { message: '' } };
    res = await supabase.rpc(fn, args);
  }
  return { data: res.data, error: res.error ? { message: res.error.message } : null };
}
