import { classifyStudentMove, classifyLearnerIntent } from '../../../../../../../../lib/student-move-classifier.js';
import { classifyCompletionTurn } from '../../../../../../../../lib/completion-close.js';
const cases = [
  'For the second square I got (3x − 2)(3x − 2) = 9x² + 12x + 4. Is the middle term’s sign right?',
  'That answers my question.',
  'My notes ask, “is the middle term right?”',
  'Suppose I ask whether the middle term is right?',
  'I wrote the middle term as +12x.',
  'With (4y − 5)², is the sign of the middle term right?',
  'Is this intermediate step correct?',
];
console.log(JSON.stringify(cases.map(message => {
 const move = classifyStudentMove(message, 'en');
 return {message, kind: classifyCompletionTurn({message, locale:'en', studentMove:move}), intent:classifyLearnerIntent(message,'en',move)};
}),null,2));
