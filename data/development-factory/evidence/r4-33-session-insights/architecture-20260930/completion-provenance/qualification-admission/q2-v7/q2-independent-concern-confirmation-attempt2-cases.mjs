import { learnerConfirmsConcernResolved as check } from '../../../../../../../../lib/completion-close.js';
const cases=[
 ['direct_en','That answers my question.','en',true],
 ['direct_en_contraction',"I'm satisfied now.",'en',true],
 ['direct_fr','Je comprends maintenant.','fr',true],
 ['direct_fr_satisfaction','Je suis satisfaite maintenant.','fr',true],
 ['quoted_only_curly','She wrote, “That answers my question.”','en',false],
 ['quoted_only_ascii','She wrote, "That answers my question."','en',false],
 ['quoted_only_single',"She wrote, 'That answers my question.'",'en',false],
 ['reported_embedded','My teacher said that answers my question.','en',false],
 ['planned_embedded','I will say that answers my question later.','en',false],
 ['own_after_quote','She wrote, “That answers my question.” I understand now.','en',true],
 ['own_after_quote_direct_cue','She wrote, “noted.” That answers my question.','en',true],
 ['new_question','That answers my question, but why does this step work?','en',false],
 ['lingering','That answers my question, but I am still unsure.','en',false],
 ['exact_native_ack','That answers my question. I multiply each term in (4x − 1)(4x − 1): 16x² − 4x − 4x + 1, so the first square is 16x² − 8x + 1.','en',true],
];
const results=cases.map(([id,text,locale,expected])=>({id,expected,actual:check(text,locale),pass:check(text,locale)===expected}));
console.log(JSON.stringify({cases:results,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass)},null,2));
