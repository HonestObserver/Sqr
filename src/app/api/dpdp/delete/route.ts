import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * DPDP account deletion: calls anonymize_and_delete_account(), which wipes
 * payment handles, turns the profile into "Deleted Member" in every group
 * (keeping ledger math intact), and removes the auth user.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  }

  const { error: rpcError } = await supabase.rpc('anonymize_and_delete_account');
  if (rpcError) {
    return NextResponse.json({ error: rpcError.message }, { status: 400 });
  }

  try {
    await supabase.auth.signOut();
  } catch {
    // The auth user is already removed by the RPC; local cookie cleanup is best-effort.
  }

  return NextResponse.json({ ok: true, anonymized: true });
}
