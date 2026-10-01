import fs from 'node:fs';
import { sourceGroundedConcernCandidate } from '../../../../../../../../lib/authored-teaching-selection.js';
const dir='data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7/';
const failure=JSON.parse(fs.readFileSync(dir+'actual-turn6-claim-projection-failure.json','utf8'));
const cart=JSON.parse(fs.readFileSync('data/cartridges/sec3/s3q02_polynomial_expansion.json','utf8'));
const mk=(id,input,output,sourceValue,claimedValue,locale='en',role='adopted',assessment='contradicted',studentMessage=failure.message,variableValues={x:0})=>{
 const claim={id,raw_span:output,reference_expression:input,assertion_input:input,source_id:'solution_routes.verified_result.source_expression',source_sha256:'afdaf5c7ce1bc84c013cfbd4860945a8575d3323b2d80735cb8fecae2806e1e6',declaration_id:'verified_result',role,provenance:'independent',ownership:'relationship',syntax:'supported',assessment,witness:{variable_values:variableValues,source_value:sourceValue,claimed_value:claimedValue}};
 const mathAssessment={claims:[claim],observed_errors:assessment==='contradicted'&&role==='adopted'?[id]:[]};
 const candidate=sourceGroundedConcernCandidate({cart,session:{},activeStepId:null,studentMessage,locale,mathAssessment});
 return {claim,candidate};
};
const original=failure.claims[0];const actual=mk(original.id,original.assertion_input,original.raw_span,original.witness.source_value,original.witness.claimed_value);
const different=mk('different-givens-claim','2(7)(3)+(-5)²','42 + 26',67,68,'en','adopted','contradicted',failure.message,{y:0});
const trueEq=mk('true-equality','2(7)(3)+(-5)²','42 + 25',67,67,'en','adopted','validated');
const hypothetical=mk('hypothetical-equality','2(7)(3)+(-5)²','42 + 26',67,68,'en','proposed','contradicted');
const unknown=mk('unknown-syntax','mystery(7)','68',null,68,'en','adopted','unknown');
const french=mk(original.id,original.assertion_input,original.raw_span,169,165,'fr','adopted','contradicted','J’ai calculé 2(12)(2) + (−11)² = 44 + 121 = 165.',{y:0});
const englishT=mk('different-givens-t','2(7)(3)+(-5)² + t','42 + 26',67,68,'en','adopted','contradicted',failure.message,{t:2});
const frenchZ=mk('different-givens-z','2(7)(3)+(-5)² + z','42 + 26',67,68,'fr','adopted','contradicted','J’ai calculé 2(7)(3)+(-5)² + z = 42 + 26.',{z:1});
const idsStable=actual.candidate?.assessmentClaimId===original.id&&actual.candidate?.mathAssessment?.claims?.[0]?.source_id===original.source_id&&actual.candidate?.mathAssessment?.claims?.[0]?.source_sha256===original.source_sha256;
const output={actual_turn6:{text:actual.candidate?.text??null,kind:actual.candidate?.kind??null,idsStable},different_givens_false_compound:{text:different.candidate?.text??null,pairIncluded:!!different.candidate?.text?.includes('2(7)(3)+(-5)² = 42 + 26'),y:!!different.candidate?.text?.includes('y = 0')},true_equality_no_error:!trueEq.candidate,hypothetical_no_error:!hypothetical.candidate,unknown_no_error:!unknown.candidate,french:{text:french.candidate?.text??null,pairIncluded:!!french.candidate?.text?.includes(original.assertion_input)&&!!french.candidate?.text?.includes(original.raw_span),y:!!french.candidate?.text?.includes('y = 0')},englishT:englishT.candidate?.text??null,frenchZ:frenchZ.candidate?.text??null,correct_rhs_not_called_wrong:!actual.candidate?.text?.includes('44 + 121 is incorrect')};
console.log(JSON.stringify(output,null,2));
if (!actual.candidate || !different.candidate || trueEq.candidate || hypothetical.candidate || unknown.candidate
  || !french.candidate || !englishT.candidate?.text?.includes('t = 2') || !frenchZ.candidate?.text?.includes('z = 1')
  || !output.french.y || !output.different_givens_false_compound.y || !idsStable || !output.actual_turn6.text.includes('44 + 121 = 165” is correct')
  || !output.french.text.includes('44 + 121 = 165 est exact')) process.exitCode=1;
