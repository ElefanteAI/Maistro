import { readFile } from 'node:fs/promises';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
const cart=JSON.parse(await readFile(new URL('../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url),'utf8'));
const base='That answers my question. I can combine terms only when the variable and exponent both match. I am finished with the polynomial I gave and choice B.';
for (const suffix of ['', ' Also, x = 7.', ' The result is 7x^4 + 9.', ' Also 2+2=5.', ' I think the answer is 12x^2-11x+2.']) { const message=base+suffix; const r=assessSolutionRouteTurn(cart,message,[{role:'assistant',content:cart.problem_text?.en||'Polynomial expansion'}],'en',2); console.log(JSON.stringify({suffix,claims:r.claims.map(({raw_span,role,assessment,ownership})=>({raw_span,role,assessment,ownership})),observed_errors:r.observed_errors})); }
