import { z } from 'zod';

export type Role = 'student' | 'staff' | 'admin';
export type AccountStatus = 'active' | 'pending' | 'rejected';
export type Access = 'portal' | 'pending' | 'rejected' | 'missing-profile';

/** What a signed-in account may see. Only active accounts reach the portal. */
export function accessFor(profile: { role: Role; status: AccountStatus } | null | undefined): Access {
  if (!profile) return 'missing-profile';
  if (profile.status === 'active') return 'portal';
  return profile.status;
}

/**
 * The main menu. Students see their own lab only. The manual-based question builder appears only for
 * labs that have built-in manuals. Staff and the admin also manage lab content; only the admin sees the Admin Panel.
 */
export const studentNav = ['My Dashboard', 'Study Material', 'Practice Test'] as const;
export const manualNav = ['Build Question Bank', 'Question Bank', 'Create Mock Test', 'Appear Mock Test'] as const;

/** Staff and the admin can change content only in their own allotted lab. */
export function canManageLab(role: Role, ownLab: string | null | undefined, viewedLab: string) {
  return (role === 'staff' || role === 'admin') && !!ownLab && ownLab === viewedLab;
}

export function navFor(role: Role, options: { hasManuals?: boolean; canManage?: boolean } = {}): string[] {
  const nav: string[] = [...studentNav, ...(options.hasManuals ? manualNav : [])];
  if ((role === 'staff' || role === 'admin') && (options.canManage ?? true)) nav.push('Manage Lab Content');
  if (role === 'admin') nav.push('Admin Panel');
  return nav;
}

export const roleLabels: Record<Role, string> = { student: 'Student', staff: 'Staff', admin: 'Admin' };

/** Shared by the staff request form and the server function that creates the account. */
export const staffRequestInput = z.object({
  displayName: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(320),
  password: z.string().min(8, 'Use at least 8 characters.').max(72),
  labId: z.string().uuid('Choose your school and lab.'),
});
export type StaffRequest = z.infer<typeof staffRequestInput>;
