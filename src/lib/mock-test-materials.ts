import type { StudyMaterial } from './study-materials';
export function matchesMockTopic(material: StudyMaterial, topic: string) {
  if (topic === 'Welding Robots') return ['uploaded-arcware','uploaded-arc-welding'].includes(material.id);
  if (topic === 'Cobots') return material.subject === 'Collaborative Robots (Cobots)';
  if (topic === 'AMR') return material.subject === 'Autonomous Robots';
  return material.subject === 'Industrial Robotics';
}