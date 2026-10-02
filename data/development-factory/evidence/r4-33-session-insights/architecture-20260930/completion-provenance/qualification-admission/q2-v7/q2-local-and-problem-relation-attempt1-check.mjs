import fs from 'node:fs';
import assert from 'node:assert/strict';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { buildTutorPrompt } from '../../../../../../../../lib/tutor-prompt.js';
const root='../../../../../../../../';
const cart=JSON.parse(fs.readFileSync(new URL(root+'data/cartridges/sec3/s3q02_polynomial_expansion.json',import.meta.url),'utf8'));
const lesson=JSON.parse(fs.readFileSync(new URL(root+'data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/q2-structured-normal-current-lesson.json',import.meta.url),'utf8'));
const t4=lesson.turns[3].submitted_message;
const assessment=assessSolutionRouteTurn(cart,t4,[],'en',4);
const wrong=assessment.claims.find(c=>c.raw_span.includes('144x⁴ − 264x³ + 169x² + 44x + 4'));
assert.ok(wrong); assert.equal(wrong.math_verdict.relation,'equivalent');
assert.equal(wrong.original_problem_math_fact.relation,'different');
assert.equal(wrong.assessment,'unknown'); assert.equal(wrong.role,'retracted');
assert.equal(assessment.observed_errors.length,0);
const correct=assessSolutionRouteTurn(cart,'My final result is 144x^4-264x^3+169x^2-44x+4.','en'===null?[]:[],'en',5);
const correctClaim=correct.claims.find(c=>c.ownership==='whole_result');
const correctFact=correctClaim?.original_problem_math_fact;
assert.equal(correctFact?.relation,'equivalent');
const intermediate=assessSolutionRouteTurn(cart,'The first square is (4x-1)^2 = 16x^2-8x+1.\n','en'===null?[]:[],'en',6);
const intermediateClaim=intermediate.claims.find(c=>c.math_verdict?.status==='supported');
assert.ok(intermediateClaim); assert.equal(intermediateClaim.original_problem_math_fact.relation,'different');
assert.equal(intermediateClaim.math_verdict.assessment,'validated'); assert.notEqual(intermediateClaim.assessment,'contradicted');
const unknown=assessSolutionRouteTurn(cart,'Suppose my result is 144x^4-264x^3+169x^2-44x+4 mystery(x).',[],'en',7);
assert.ok(unknown.claims.some(c=>c.original_problem_math_fact.status==='unknown'));
const session={history:[],analytics:{}};
const prompt=buildTutorPrompt(cart,session,'en','collects_like_terms',{latestMessage:t4,openConcern:true,mathAssessment:assessment});
assert.match(prompt,/math_verdict\.relation compares it only with its local reference_expression/);
assert.match(prompt,/original_problem_math_fact\.relation compares the same complete claim with the immutable authored original problem source/);
assert.match(prompt,/'relation':'different'|"relation":"different"/);
const out={schema:'q2-local-and-problem-relation-attempt1-check.v1',realProviderCalls:0,actualT4:{localRelation:wrong.math_verdict.relation,problemRelation:wrong.original_problem_math_fact.relation,role:wrong.role,assessment:wrong.assessment,observedErrors:assessment.observed_errors.length},correct:correctFact.relation,intermediate:{problemRelation:intermediateClaim.original_problem_math_fact.relation,role:intermediateClaim.role,assessment:intermediateClaim.assessment},unknown:unknown.claims.map(c=>c.original_problem_math_fact.status),promptIncludesBothFields:true};
fs.writeFileSync(new URL('./q2-local-and-problem-relation-attempt1-check-result.json',import.meta.url),JSON.stringify(out,null,2)+'\n'); console.log(JSON.stringify(out,null,2));



