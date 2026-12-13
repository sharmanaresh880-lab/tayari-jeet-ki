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

export const portalNav = [
  'My Dashboard',
  'Bookshelf',
  'View Books',
  'Build Question Bank',
  'Question Bank',
  'Create Mock Test',
  'Appear Mock Test',
] as const;

export function navFor(role: Role): string[] {
  return role === 'admin' ? [...portalNav, 'Admin Panel'] : [...portalNav];
}

export const roleLabels: Record<Role, string> = { student: 'Student', staff: 'Staff', admin: 'Admin' };

/** Shared by the staff request form and the server function that creates the account. */
export const staffRequestInput = z.object({
  displayName: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(320),
  password: z.string().min(8, 'Use at least 8 characters.').max(72),
});
export type StaffRequest = z.infer<typeof staffRequestInput>;
