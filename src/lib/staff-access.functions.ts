import { createServerFn } from '@tanstack/react-start';
import { staffRequestInput } from './roles';

/**
 * Creates a staff account that waits for admin approval. No email is sent: the account is created
 * already confirmed, and the database trigger marks it as pending staff because app_metadata
 * (which only the server can set) says so. It can sign in, but sees only the "waiting for approval"
 * screen and cannot save anything until the admin approves it.
 */
export const requestStaffAccount = createServerFn({ method: 'POST' })
  .validator(staffRequestInput)
  .handler(async ({ data }) => {
    const { createSupabaseAdminClient } = await import('@/integrations/supabase/admin.server');
    const admin = createSupabaseAdminClient();
    const { data: lab } = await admin.from('labs').select('id').eq('id', data.labId).maybeSingle();
    if (!lab) throw new Error('Choose your school and lab from the list.');
    const { data: created, error } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      app_metadata: { signup_role: 'staff' },
      user_metadata: { display_name: data.displayName, lab_id: data.labId },
    });
    if (error) {
      console.error('[staff request]', error.message);
      throw new Error('Unable to create this staff request. If you already have an account, sign in instead.');
    }
    // Supabase attaches app_metadata after the row is inserted, so the profile trigger may have
    // made an ordinary student profile. Mark it pending staff here; never leave an active account.
    const userId = created.user.id;
    const { data: marked, error: markError } = await admin.from('profiles')
      .upsert({ id: userId, email: data.email, display_name: data.displayName, role: 'staff', status: 'pending', lab_id: data.labId }, { onConflict: 'id' })
      .select('id').single();
    if (markError || !marked) {
      console.error('[staff request] could not mark profile pending', markError?.message);
      await admin.auth.admin.deleteUser(userId);
      throw new Error('Unable to create this staff request. Please try again.');
    }
    return { ok: true as const };
  });
