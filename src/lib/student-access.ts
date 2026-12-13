export const studentRecordsKey = (userId: string) => ['student-records', userId] as const;
export function studentOwnsRecord(currentUserId: string | null, recordUserId: string) {
  return currentUserId !== null && currentUserId === recordUserId;
}
export const minimumNewPasswordLength = 8;
export function validNewPassword(password: string, confirmation: string) {
  return password.length >= minimumNewPasswordLength && password === confirmation;
}
