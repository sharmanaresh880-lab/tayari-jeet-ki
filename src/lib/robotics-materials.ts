import { importedStudyMaterials } from './imported-study-materials';
export const roboticsSubjects = ['Industrial Robotics', 'Collaborative Robots (Cobots)', 'Autonomous Robots'];
export function roboticsCategory(id: string) {
  if (id === 'uploaded-amr-assessment') return 'Autonomous Robots';
  if (['uploaded-cobot-handbook','uploaded-modbus','uploaded-student-guide','uploaded-core-training','uploaded-cobot-assessment'].includes(id)) return 'Collaborative Robots (Cobots)';
  return 'Industrial Robotics';
}
export const roboticsMaterials = importedStudyMaterials.map(material => ({ ...material, subject: roboticsCategory(material.id) }));
