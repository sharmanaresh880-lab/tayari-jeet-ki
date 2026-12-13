export const mockTestTopics = ['Industrial Robots', 'Cobots', 'AMR', 'Welding Robots'] as const;
export const quizTopic = 'Industrial Robots, Cobots, AMR and Welding Robots';
export const quizQuestions = [
  { id: 'robot-tcp', q: 'What is TCP in robot programming?', options: ['Tool Center Point', 'Total Control Program', 'Torque Control Path', 'Tool Current Position'], answer: 'Tool Center Point' },
  { id: 'cobot-safety', q: 'What is required before operating a collaborative robot application?', options: ['A documented application risk assessment', 'Removing all guards', 'Bypassing safety limits', 'Assuming every application is safe'], answer: 'A documented application risk assessment' },
  { id: 'amr-navigation', q: 'What is an AMR?', options: ['An autonomous mobile robot', 'A fixed welding fixture', 'A manual relay', 'A CNC tool offset'], answer: 'An autonomous mobile robot' },
  { id: 'welding-safety', q: 'Which protective measure is required in a robotic arc-welding cell?', options: ['Suitable guarding and protection from arc radiation', 'Viewing the arc without eye protection', 'Entering the cell during automatic welding', 'Bypassing interlocked guards'], answer: 'Suitable guarding and protection from arc radiation' },
] as const;
export function scoreQuiz(answers: Record<string, string>) {
  return { score: quizQuestions.filter(q => answers[q.id] === q.answer).length, total: quizQuestions.length };
}
export function clampPage(page: number, total: number) {
  return Math.max(0, Math.min(Math.floor(page), Math.max(0, total - 1)));
}
