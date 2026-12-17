/** Schools and labs: TATA IIS structure. Every student and staff member belongs to one lab. */
export type School = { id: string; name: string; sort_order: number };
export type Lab = { id: string; school_id: string; name: string; sort_order: number };
export type SchoolWithLabs = School & { labs: Lab[] };

/** Schools in their set order, each with its labs in order. Schools without labs are kept (the admin may be adding them). */
export function groupLabs(schools: School[], labs: Lab[]): SchoolWithLabs[] {
  const byOrder = <T extends { sort_order: number; name: string }>(a: T, b: T) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  return [...schools].sort(byOrder).map(school => ({ ...school, labs: labs.filter(l => l.school_id === school.id).sort(byOrder) }));
}

/** "Industrial Robotics · School of Intelligent Automation & Robotics" */
export function labLabel(labId: string | null | undefined, schools: School[], labs: Lab[]) {
  const lab = labs.find(l => l.id === labId);
  if (!lab) return '';
  const school = schools.find(s => s.id === lab.school_id);
  return school ? `${lab.name} · ${school.name}` : lab.name;
}

/**
 * The built-in manuals that ship with the portal belong to these labs (by lab name).
 * A manual can serve more than one lab. Labs not listed here start with only what their staff upload.
 */
const builtInManualLabs: Record<string, string[]> = {
  'uploaded-rapid-kernel': ['Industrial Robotics'],
  'uploaded-rapid-reference': ['Industrial Robotics'],
  'uploaded-omnicore': ['Industrial Robotics'],
  'uploaded-irc5': ['Industrial Robotics'],
  'uploaded-robot-assessment': ['Industrial Robotics'],
  'uploaded-arcware': ['Industrial Robotics', 'Welding (M&R)'],
  'uploaded-arc-welding': ['Industrial Robotics', 'Welding (M&R)'],
  'uploaded-3d-printing': ['Industrial Robotics', '3D Printing'],
  'uploaded-cobot-handbook': ['Cobot / AMR'],
  'uploaded-modbus': ['Cobot / AMR'],
  'uploaded-student-guide': ['Cobot / AMR'],
  'uploaded-core-training': ['Cobot / AMR'],
  'uploaded-cobot-assessment': ['Cobot / AMR'],
  'uploaded-amr-assessment': ['Cobot / AMR'],
  'uploaded-assessment-archive': ['Industrial Robotics', 'Cobot / AMR'],
};

export function manualLabs(materialId: string) {
  return builtInManualLabs[materialId] ?? [];
}

/** The built-in manuals a lab's students see. */
export function manualsForLab<T extends { id: string }>(materials: T[], labName: string | undefined) {
  if (!labName) return [];
  return materials.filter(m => manualLabs(m.id).includes(labName));
}

/** The lab chosen on the sign-in page is kept for this browser tab until the portal has checked it. */
export const chosenLabKey = 'tjk-chosen-lab';
export function rememberChosenLab(labId: string) {
  try { window.sessionStorage.setItem(chosenLabKey, labId); } catch { /* private mode: the portal will ask instead */ }
}
export function readChosenLab(): string | null {
  try { return window.sessionStorage.getItem(chosenLabKey); } catch { return null; }
}
export function clearChosenLab() {
  try { window.sessionStorage.removeItem(chosenLabKey); } catch { /* nothing to clear */ }
}

export type LabCheck =
  | { kind: 'ok'; labId: string }
  | { kind: 'choose' }
  | { kind: 'assign'; labId: string }
  | { kind: 'mismatch'; accountLab: string; chosenLab: string };

/**
 * Decides what happens after sign-in. Students and staff must sign in to their own lab.
 * An account with no lab yet takes the lab picked at sign-in (or is asked to choose one).
 * The admin has an own lab too (the only lab the admin can change) but may open any lab to look at it;
 * the one picked at sign-in becomes the lab shown first.
 */
export function checkLab(role: 'student' | 'staff' | 'admin', accountLab: string | null, chosenLab: string | null): LabCheck {
  if (role === 'admin' && accountLab) return { kind: 'ok', labId: chosenLab || accountLab };
  if (!accountLab) return chosenLab ? { kind: 'assign', labId: chosenLab } : { kind: 'choose' };
  if (chosenLab && chosenLab !== accountLab) return { kind: 'mismatch', accountLab, chosenLab };
  return { kind: 'ok', labId: accountLab };
}

/** "Cobot / AMR" -> "cobot-amr", "Welding (M&R)" -> "welding-m-r": short, readable names for links. */
export function labSlug(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Finds the lab a shared link points to (by its link name or its id). */
export function findLabByLink<T extends { id: string; name: string }>(labs: T[], value: string | undefined) {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  return labs.find(l => l.id === v || labSlug(l.name) === labSlug(v));
}

export type LinkRole = 'student' | 'staff' | 'admin';
export const linkRoles: LinkRole[] = ['student', 'staff', 'admin'];

/** A link that opens the sign-in page with the account type (and lab) already chosen. */
export function signInLink(origin: string, role: LinkRole, lab?: { name: string }) {
  const params = new URLSearchParams({ as: role });
  if (lab && role !== 'admin') params.set('lab', labSlug(lab.name));
  return `${origin}/?${params.toString()}`;
}
