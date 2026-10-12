import { createHash } from 'node:crypto';
import { classifyMathematicalCoverage, classifyOriginalSurfaceCoverage, evaluateMathExpression, expressionHasRequiredFormClaim } from './algebraic-equivalence.js';

const SAMPLES = [0, 1, -1, 2, 3, -2, 5, 7];
const sha = value => createHash('sha256').update(String(value)).digest('hex');
export function explicitCompletedCalculation(entry) {
  const submission = entry?.completed_calculation;
  if (!submission || typeof submission !== 'object' || Array.isArray(submission)
    || submission.version !== 1 || submission.field !== 'completed_calculation'
    || submission.disposition !== 'learner_submitted_completed_calculation'
    || typeof submission.value !== 'string' || !submission.value.trim()
    || !Number.isInteger(submission.turn) || submission.turn < 1
    || submission.turn !== entry.turn
    || typeof submission.request_id !== 'string' || !submission.request_id
    || submission.message_sha256 !== sha(String(entry.content || ''))
    || submission.calculation_sha256 !== sha(submission.value)
    || !submission.assessment || !Array.isArray(submission.assessment.claims)
    || submission.assessment.turn !== submission.turn
    || submission.assessment_sha256 !== sha(JSON.stringify(submission.assessment))) return null;
  return submission;
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function norm(value) {
  const sup = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9' };
  return String(value).toLowerCase()
    .replace(/(?<![a-z_])([a-z])\s+to\s+the\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))\s+power\b/giu, (_,v,n)=>`${v}^${({first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10})[n]||n.replace(/\D+$/u,'')}`)
    .replace(/(?<![a-z_])([a-z])\s+(?:squared|square)\b/giu,'$1^2').replace(/(?<![a-z_])([a-z])\s+(?:cubed|cube)\b/giu,'$1^3')
    .replace(/\bplus\b/giu,'+').replace(/\bminus\b/giu,'-').replace(/\b(?:multiplied\s+by|times)\b/giu,'*').replace(/\bdivided\s+by\b/giu,'/')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/gu, s => '^' + [...s].map(c => sup[c]).join(''))
    .replace(/[−–—]/gu, '-').replace(/[×·]/gu, '*').replace(/÷/gu, '/')
    .replace(/[\[{]/gu, '(').replace(/[\]}]/gu, ')').replace(/(\d),(\d)/gu, '$1.$2');
}
// Positive ownership uses exact rational polynomial identity, never agreement
// at sample points. Bounds keep this additive reader predictable. Expressions
// outside this grammar remain intact and unknown; the established parser is untouched.
const gcd = (a,b) => b ? gcd(b,a%b) : a < 0n ? -a : a;
function rational(n,d=1n) {
  if (!d) throw Error('zero denominator');
  if (d < 0n) { n=-n; d=-d; }
  const g=gcd(n,d); return [n/g,d/g];
}
const addR = (a,b) => rational(a[0]*b[1]+b[0]*a[1],a[1]*b[1]);
const mulR = (a,b) => rational(a[0]*b[0],a[1]*b[1]);
function polynomialReader(raw,variables) {
  try {
    const text=norm(raw).replace(/\s+/gu,'');
    if (!text || text.length>400 || variables.length>4) return null;
    const input=text.match(/(?:\d+(?:\.\d+)?|\.\d+)|[a-z_][a-z0-9_]*|./gu);
    const zero=variables.map(()=>0).join(',');
    const constant = r => new Map(r[0] ? [[zero,r]] : []);
    const checked = p => {
      if (p.size>128 || [...p.keys()].some(k=>k.split(',').reduce((a,b)=>a+Number(b),0)>32)) throw Error('polynomial bound');
      return p;
    };
    const add = (a,b) => {
      const p=new Map(a);
      for(const [k,r] of b) { const v=addR(p.get(k)||[0n,1n],r); if(v[0]) p.set(k,v); else p.delete(k); }
      return checked(p);
    };
    const scale = (a,r) => new Map([...a].map(([k,v])=>[k,mulR(v,r)]).filter(([,v])=>v[0]));
    const multiply = (a,b) => {
      let p=new Map();
      for (const [ka,ra] of a) for (const [kb,rb] of b) {
        const k=ka.split(',').map((x,i)=>Number(x)+Number(kb.split(',')[i])).join(',');
        p=add(p,new Map([[k,mulR(ra,rb)]]));
      }
      return checked(p);
    };
    let index=0;
    const peek=()=>input[index];
    const take=t=>peek()===t ? (index++,true) : false;
    function primary() {
      const token=peek();
      if (/^(?:\d+(?:\.\d+)?|\.\d+)$/u.test(token||'')) {
        index++; const [a,b='']=token.split('.'); return constant(rational(BigInt((a||'0')+b),10n**BigInt(b.length)));
      }
      if (variables.includes(token)) { index++; const powers=variables.map(v=>v===token?1:0).join(','); return new Map([[powers,[1n,1n]]]); }
      if(take('(')) { const p=expression(); if(!take(')')) throw Error('unbalanced'); return p; }
      throw Error('unsupported primary');
    }
    function power() {
      let p=primary();
      if(take('^')) {
        const exponent=unary();
        const r=exponent.get(zero)||[0n,1n];
        if(exponent.size>1 || (exponent.size && !exponent.has(zero)) || r[1]!==1n || r[0]<0n || r[0]>12n) throw Error('unsupported exponent');
        let q=constant([1n,1n]); for(let i=0;i<Number(r[0]);i++) q=multiply(q,p); p=q;
      }
      return p;
    }
    function unary() { if(take('+')) return unary(); if(take('-')) return scale(unary(),[-1n,1n]); return power(); }
    function product() {
      let p=unary();
      while(index<input.length) {
        if(take('*')) p=multiply(p,unary());
        else if(take('/')) {
          const q=unary(); if(q.size!==1 || !q.has(zero)) throw Error('nonconstant division');
          const r=q.get(zero); p=scale(p,rational(r[1],r[0]));
        } else if(peek()==='(' || variables.includes(peek()) || /^(?:\d|\.)/u.test(peek()||'')) p=multiply(p,power());
        else break;
      }
      return p;
    }
    function expression() {
      let p=product();
      while(index<input.length) { if(take('+')) p=add(p,product()); else if(take('-')) p=add(p,scale(product(),[-1n,1n])); else break; }
      return p;
    }
    const p=expression(); if(index!==input.length) return null;
    const key=[...p].sort(([a],[b])=>a.localeCompare(b)).map(([k,r])=>k+':'+r[0]+'/'+r[1]).join('|');
    return { key, polynomial:p };
  } catch { return null; }
}
const equal = (a,b) => Boolean(a && b && a.key===b.key);
function adoptionContext(text) {
  // Identity is a discourse decision made before mathematical validation.
  if (/\b(?:final\s+(?:answer|result)|(?:ma\s+)?réponse\s+finale|résultat\s+final)\b/iu.test(text)) return 'conclusion';
  if (/\b(?:term|coefficient|terme)\b/iu.test(text)) return 'component';
  if (/\b(?:intermediate|intermédiaire|first\s+square|second\s+square|premier\s+carré|deuxième\s+carré|product|trinomial)\b/iu.test(text)) return 'intermediate';
  if (/\b(?:used|reference|example|utilisé|exemple)\b/iu.test(text)) return 'reference';
  return 'answer';
}

// Split only structural prose boundaries. Decimal punctuation, grouped syntax
// and quoted spans cannot be split into independently adopted fragments.
function frames(raw) {
  const output=[]; let start=0; let depth=0; let quote=null; let scope=null;
  const emit = end => {
    let a=start,b=end;
    while(a<b && /\s/u.test(raw[a])) a++;
    while(b>a && /\s/u.test(raw[b-1])) b--;
    if(a<b) {
      const frame={text:raw.slice(a,b),start:a,end:b};
      const ownRole=roleOf(frame);
      frame.scope=scope || ownRole;
      output.push(frame);
      if(frame.scope!=='adopted') scope=frame.scope;
    }
  };
  for(let i=0;i<raw.length;i++) {
    const c=raw[i];
    if(quote) { if(c===quote) quote=null; continue; }
    if(c==='"' || c==='“' || c==='‘') { quote=c==='“'?'”':c==='‘'?'’':'"'; continue; }
    if('([{'.includes(c)) depth++;
    if(')]}'.includes(c)) depth=Math.max(0,depth-1);
    if(depth) continue;
    const decimal=c==='.' && /\d/u.test(raw[i+1]||'') && (i===0 || /[\d\s=+*/(\-]/u.test(raw[i-1]));
    // An attached property/foreign tail is mathematical payload, not a new
    // sentence. An attached exclamation may be an unsupported factorial.
    const sentence=';\n?？'.includes(c) || (c==='!' && /\s/u.test(raw[i-1]||''))
      || (c==='.' && !decimal && (!raw[i+1] || /\s/u.test(raw[i+1])));
    const connective=(c===',' && /^,\s*(?:so|therefore|thus|and|but|donc|ainsi|et|mais)\b/iu.test(raw.slice(i)));
    const conjunction=/^\s+(?:and|et)\s+/iu.exec(raw.slice(i));
    const assertionJoin=conjunction&&raw.slice(start,i).includes('=')
      &&raw.slice(i+conjunction[0].length).includes('=');
    const assertionBoundary=(c===':'&& !raw.slice(start,i).includes('=')&&raw.slice(i+1).includes('='))
      || (/[—–]/u.test(c)&&raw.slice(i+1).includes('='));
    if(sentence || connective || assertionJoin || assertionBoundary) {
      const end=assertionJoin||assertionBoundary?i:sentence?i+1:i;
      const next=assertionJoin?i+conjunction[0].length:i+1;
      emit(end);start=next;if(sentence)scope=null;
    }
  }
  emit(raw.length); return output;
}
function roleOf(frame) {
  if(frame.scope && frame.scope!=='adopted') return frame.scope;
  if(/["“”‘]/u.test(frame.text)) return 'reference';
  if(/[?？]\s*$/u.test(frame.text) || /\b(?:if|suppose|supposing|would|could|might|hypothetically|si|supposons|pourrait)\b/iu.test(frame.text)) return 'proposed';
  if(/\b(?:not|never|pas|jamais|rather than|instead of)\b|n['’]est/iu.test(frame.text)) return 'retracted';
  return 'adopted';
}
// Choose a single complete payload using token boundaries, never a valid suffix
// or prefix. All unknown identifiers/operators after the mathematical start stay.
function completeAssertionEnvelope(text) {
  // The complete frame must begin with a supported first-person result clause.
  // A short topical preface is allowed only in its explicit prepositional form;
  // never search inside an arbitrary prefix such as `sin(x) I got ...`.
  const match = /^(?:(?:for|about|regarding|pour|à propos de)\s+(?:(?:the|a|le|la|les|un|une)\s+)?[\p{L}][\p{L}'’]*(?:\s+[\p{L}][\p{L}'’]*){0,2}\s+)?(?:(?:I|we)\s+(?:got|obtained|found|calculated|expanded|simplified)|(?:j['’]ai|je)\s+(?:obtenu|obtiens|trouvé|trouve|calculé|calcule|développé|développe|simplifié|simplifie)|nous\s+(?:avons\s+(?:obtenu|trouvé|calculé|développé|simplifié)|obtenons|trouvons|calculons|développons|simplifions))\s+(?=[\d([{+\-−])/iu.exec(text);
  return match ? match[0].length : 0;
}
function payload(text,base,variables) {
  let body=String(text);
  const envelopeEnd = completeAssertionEnvelope(body);
  if (envelopeEnd) { base += envelopeEnd; body = body.slice(envelopeEnd); }
  // Recognize a complete, language-bounded copular prefix outside the math
  // payload. Unknown mathematical calls, including spaced calls, stay intact.
  const copula=/^(?:[\p{L}][\p{L}'’]*\s+)*(?:is|est)\s+(?=[\d([{+\-−])/iu.exec(body);
  if(copula) { base+=copula[0].length; body=body.slice(copula[0].length); }
  const lexemes=[...body.matchAll(/(?:\d+(?:[.,]\d+)?|[.,]\d+)|[\p{L}_][\p{L}\p{N}_]*|[^\s]/gu)];
  const first=lexemes.findIndex((m,i)=>{
    const token=m[0], next=lexemes[i+1]?.[0];
    return /^(?:\d|[([{+\-−])/u.test(token) || variables.includes(token.toLowerCase())
      || (next==='(' && /^[\p{L}_]/u.test(token))
      || (/^[a-z]$/iu.test(token) && /[=+*/^⁰¹²³⁴⁵⁶⁷⁸⁹]/u.test(next||''));
  });
  if(first<0) return null;
  let a=lexemes[first].index,b=body.length;
  // Only explicit prose framing can terminate a payload; arbitrary tails cannot.
  const rest=body.slice(a);
  const boundary=rest.match(/\s+(?:the\s+cross[- ]terms?|for\s+(?:the\s+)?(?:[a-z](?:\s*\^\s*\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?\s+)?(?:term|coefficient)|pour\s+le\s+terme)|\s+(?:which\s+(?:matches|is)|and\s+(?:it\s+)?matches|so\s+|but\s+|here|ici)\b/iu);
  if(boundary) {
    const coverage=classifyMathematicalCoverage(rest.slice(boundary.index),variables);
    if(coverage.kind==='prose') b=a+boundary.index;
  }
  while(b>a && /\s/u.test(body[b-1])) b--;
  return {text:body.slice(a,b),start:base+a,end:base+b};
}
function copied(text,history) {
  const syntax=value=>norm(value).replace(/\s+/gu,'').replace(/\*/gu,'');
  let compact=syntax(text);
  // Whole wrapping groups do not change expression syntax. Keep all internal
  // grouping and every operation: provenance never uses polynomial identity.
  while(compact.startsWith('(') && compact.endsWith(')')) {
    let depth=0; let whole=true;
    for(let i=0;i<compact.length;i++) {
      if(compact[i]==='(') depth++; else if(compact[i]===')') depth--;
      if(depth===0 && i<compact.length-1) { whole=false; break; }
    }
    if(!whole || depth!==0) break;
    compact=compact.slice(1,-1);
  }
  return Boolean(compact && history.some(item=>item?.role==='assistant' && syntax(item.content||'').includes(compact)));
}
function assessmentText(raw,frame,span,variables=['x'],locale='en',{allowOriginalSurfaceProse=false}={}){
  let text=String(raw).slice(span.start,span.end);
  const prefix=String(raw).slice(frame.start,span.start);
  const lastWord=prefix.trimEnd().match(/([\p{L}_][\p{L}\p{N}_]*)$/u)?.[1]?.toLowerCase()||'';
  if(/^(?:equals?|equal)$/u.test(lastWord)){
    const relation=prefix.match(/\b(?:equals?|equal)\s*$/iu);
    const left=relation&&payload(prefix.slice(0,relation.index),frame.start,variables);
    if(!left||!polynomialReader(left.text,variables))return '';
  } else if(prefix.trim()&&!/[:=]\s*$/u.test(prefix)
    && !/^(?:is|are|was|were|be|namely|yielding|giving)$/u.test(lastWord)
    && classifyMathematicalCoverage(prefix,variables,locale).kind!=='prose'
    && !(allowOriginalSurfaceProse&&classifyOriginalSurfaceCoverage(prefix,variables).kind==='prose'))return '';
  const tail=String(raw).slice(span.end,frame.end);
  if(text.endsWith(',')&&/^\s*(?:which|that|so|therefore|thus)\b/iu.test(tail)
    && !/[0-9=+*/^√!(){}\[\]]/u.test(tail.replace(/^\s*(?:which|that|so|therefore|thus)\b/iu,'')))text=text.slice(0,-1);
  return text;
}

function freezeDeep(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freezeDeep);Object.freeze(value);}return value;}

function exactVerdict(expression,reference,variables,{role='adopted',ownership='unbound',provenance='independent',sourceOffsets=null,sourceId=null,sourceSha256=null,requiredForms=[]}={}){
  const parsed=polynomialReader(expression,variables),expected=reference?polynomialReader(reference,variables):null;
  const same=Boolean(parsed&&expected&&parsed.key===expected.key);
  const different=Boolean(parsed&&expected&&!same);
  const relation=!expected?'unknown':same?'equivalent':different?'different':'unknown';
  // Authored-bound ownership (whole_result against the source expression, or a
  // declared relationship) may validate or contradict. A free-standing
  // intermediate claim validates only by exact rational identity; sample
  // disagreement never contradicts work the declaration does not own.
  const assessment=role==='adopted'&&['whole_result','relationship','intermediate'].includes(ownership)
    ? relation==='equivalent'?'validated'
      :['whole_result','relationship'].includes(ownership)&&relation==='different'&&provenance==='independent'?'contradicted':'unknown'
    : 'unknown';
  return freezeDeep({schema:'maestro.exact-polynomial-verdict.v1',status:parsed?'supported':'unknown',
    relation,assessment,
    normalized_expression:parsed?norm(expression).replace(/\s+/gu,''):'',
    polynomial_key:parsed?.key||null,
    reference_expression:reference||null,
    reference_key:expected?.key||null,
    required_form:parsed?requiredForms.some(form=>expressionHasRequiredFormClaim(norm(expression),form)):false,
    role,ownership,provenance,authored_source_id:sourceId,authored_source_sha256:sourceSha256,
    source_offsets:sourceOffsets?{...sourceOffsets}:null});
}

/** One exact-rational verdict shared with Tutor guards for an explicitly bound pair. */
export function evaluateExactPolynomialRelation(claim,reference,variables=['x'],metadata={}){
  return exactVerdict(claim,reference,variables,metadata);
}
function witness(expression,source,variables) {
  for(let i=0;i<SAMPLES.length;i++) {
    const values=Object.fromEntries(variables.map((v,j)=>[v,SAMPLES[(i+j)%SAMPLES.length]]));
    try {
      const claimed=evaluateMathExpression(norm(expression),values), expected=evaluateMathExpression(norm(source),values);
      if(Math.abs(claimed-expected)>1e-8*Math.max(1,Math.abs(claimed),Math.abs(expected))) return {variable_values:values,claimed_value:claimed,source_value:expected};
    } catch { /* A domain failure is never a contradiction. Try another defined point. */ }
  }
  return null;
}
function claimRecord(raw,turn,declaration,frame,span,metadata) {
  const rawSpan=raw.slice(span.start,span.end);
  return {id:sha([turn,declaration.id,declaration.source_sha256,span.start,span.end,metadata.provenance,rawSpan].join('|')),
    raw_span:rawSpan,raw_clause:frame.text,raw_start:span.start,raw_end:span.end,
    declaration_id:declaration.id||null,source_id:declaration.source_id||null,source_sha256:declaration.source_sha256,
    source_expression:declaration.source_expression||null,
    canonical_source_id:declaration.canonical_source_id||declaration.source_id||null,
    relationship_source_reference:declaration.relationship_source_reference||null,
    antecedent_claim_ids:[],...metadata};
}

/** Immutable assessment of complete, adopted, source-owned polynomial claims.
 * Outside the bounded exact grammar or unresolved discourse ownership: unknown.
 * This augments assessment only; it grants no graph/solution completion evidence.
 */
export function assessLearnerMathTurn({message='',history=[],locale='en',turn=null,declarations=[]}={}) {
  const raw=String(message), claims=[];
  const prior=Array.isArray(history)?history:[];
  // The V7 completed-calculation field is the complete submitted work, not a
  // sentence from which a mathematical suffix may be harvested. This is a
  // syntax-only whole-field boundary: failed parses remain unknown and never
  // become learner errors.
  const submittedField=raw.trim();
  const equationParts=submittedField.split('=');
  const variables=[...new Set((declarations||[]).flatMap(item=>item.variables||['x']))];
  const syntaxVariables=Object.fromEntries(variables.map(name=>[String(name).toLowerCase(),1]));
  let completeFieldSyntax=Boolean(submittedField) && equationParts.length<=2
    && equationParts.every(part=>part.trim());
  if(completeFieldSyntax) {
    try { for(const part of equationParts) evaluateMathExpression(part.trim(),syntaxVariables); }
    catch { completeFieldSyntax=false; }
  }
  if(!completeFieldSyntax) return freeze({schema:'maestro.learner-math-assessment.v1',locale,turn,claims:[],observed_errors:[]});
  for(const item of Array.isArray(declarations)?declarations:[]) {
    const declaration={...item,variables:item.variables?.length?item.variables:['x'],source_sha256:item.source_sha256||sha(item.source_expression||'')};
    const variables=declaration.variables;
    const parse=text=>polynomialReader(text,variables);
    const source=parse(declaration.source_expression);
    const operands=[];
    const addClaim=(frame,span,{ownership='unbound',assessment='unknown',syntax='unsupported',antecedents=[],declarationOwner=declaration,pair=null,...other}={})=>{
      const selected=pair||selectPair(frame,span,parse(assessmentText(raw,frame,span,variables,locale)),
        ownership==='relationship'?other.reference_expression:null,
        ownership==='relationship'?parse(other.reference_expression):null,declarationOwner,ownership);
      const mathText=selected.mathText;
      const provenance=selected.math_verdict.provenance;
      const math_verdict=selected.math_verdict;
      if(math_verdict.status!=='supported'){syntax='unsupported';assessment='unknown';}
      else assessment=math_verdict.assessment;
      const c=claimRecord(raw,turn,declarationOwner,frame,span,{role:roleOf(frame),provenance,ownership,syntax,assessment,...other,
        math_verdict,
        result_scope: ownership === 'whole_result' ? declaration.result_scope || null : null,
        antecedent_claim_ids:antecedents.map(o=>o.claim.id)});
      claims.push(c); return c;
    };
    // Select an immutable reference/claim pair before validation. Every
    // assessment, witness and provenance field below derives from this pair.
    const selectPair=(frame,span,parsedClaim,referenceExpression,parsedReference,declarationOwner,ownership='unbound',
      {allowOriginalSurfaceProse=false,framingEvidence=null}={})=>{
      const mathText=assessmentText(raw,frame,span,variables,locale,{allowOriginalSurfaceProse});
      const provenance=copied(mathText,prior)?'tutor_supplied':'independent';
      const bound=['whole_result','relationship','intermediate'].includes(ownership);
      const math_verdict=exactVerdict(mathText,bound?referenceExpression:null,variables,{role:roleOf(frame),ownership,provenance,
        sourceOffsets:{start:span.start,end:span.end},sourceId:declarationOwner.source_id||declarationOwner.id,
        sourceSha256:declarationOwner.source_sha256||null,requiredForms:declarationOwner.requirements||[]});
      return Object.freeze({span,parsedClaim,referenceExpression,parsedReference,declarationOwner,ownership,mathText,math_verdict,framingEvidence});
    };
    const assess=(frame,pair,owned,antecedents=[],component=false,ownershipOverride=null)=>{
      let w=null;
      const {span,parsedClaim,parsedReference,referenceExpression,declarationOwner}=pair;
      const assessment=pair.math_verdict.assessment;
      if(assessment==='contradicted')w=witness(span.text,referenceExpression,variables);
      return addClaim(frame,span,{declarationOwner,ownership:pair.ownership,
        syntax:pair.math_verdict.status==='supported'?'supported':'unsupported',assessment,antecedents,pair,
        ...(pair.framingEvidence||{}),
        ...(w?{witness:w}:{}),reference_expression:referenceExpression});
    };
    for(const frame of frames(raw)) {
      const role=roleOf(frame);
      const text=frame.text.replace(/[.?？;]\s*$/u,'');
      const context=adoptionContext(text);
      const component=context==='component';
      const indices=[...text.matchAll(/=/gu)];
      const gives=/\b(?:gives?|yields?|produces?|results?\s+in|donne(?:nt)?|produit|produisent)\b/iu.exec(text);
      if(gives&&indices.length===0) {
        const introduction=/^(?:(?:my|the)\s+)?(?:expansion|développement)\s+(?:of|de)\s+|^(?:expanding|expanded)\s+/iu.exec(text);
        const inputBase=frame.start+(introduction?.[0].length||0);
        const input=payload(text.slice(introduction?.[0].length||0,gives.index),inputBase,variables);
        const outputOffset=gives.index+gives[0].length;
        const output=payload(text.slice(outputOffset),frame.start+outputOffset,variables);
        if(input&&output) {
          const inputParsed=parse(input.text),outputParsed=parse(output.text);
          const relation=(declaration.relationships||[]).find(item=>equal(inputParsed,parse(item.input)));
          const sourceOwned=equal(inputParsed,source);
          const referenceExpression=sourceOwned?declaration.source_expression:relation?.output||null;
          const parsedReference=sourceOwned?source:relation?parse(relation.output):null;
          const owner=relation&&!sourceOwned?{...declaration,id:relation.id,
            canonical_source_id:declaration.source_id,
            relationship_source_reference:relation.source_reference}:declaration;
          const pair=selectPair(frame,output,outputParsed,referenceExpression,parsedReference,owner,
            sourceOwned?'whole_result':relation?'relationship':'unbound');
          let c;
          if(sourceOwned||relation) c=assess(frame,pair,true,[],component,relation&&!sourceOwned?'relationship':null);
          else c=addClaim(frame,output,{declarationOwner:declaration,ownership:'unbound',pair,
            syntax:inputParsed&&outputParsed?'supported':'unsupported',assessment:'unknown',
            reference_expression:null,assertion_input:input.text,assertion_input_start:input.start,assertion_input_end:input.end,
            assertion_output_start:output.start,assertion_output_end:output.end});
          c.assertion_input=input.text;c.assertion_input_start=input.start;c.assertion_input_end=input.end;
          c.assertion_output_start=output.start;c.assertion_output_end=output.end;
          continue;
        }
      }
      if(indices.length>1) {
        let previous=0;
        for(let i=0;i<indices.length;i++) {
          const at=indices[i].index,next=indices[i+1]?.index??text.length;
          const input=payload(text.slice(previous,at),frame.start+previous,variables);
          const output=payload(text.slice(at+1,next),frame.start+at+1,variables);
          if(input&&output) {
            const inputParsed=parse(input.text),outputParsed=parse(output.text);
            const owner={...declaration,canonical_source_id:declaration.source_id};
            // A free-standing equation chain is intermediate work: validated
            // only by exact identity, never contradicted by witness sampling.
            const pair=selectPair(frame,output,outputParsed,input.text,inputParsed,owner,'intermediate');
            addClaim(frame,pair.span,{declarationOwner:pair.declarationOwner,ownership:'intermediate',pair,
              syntax:inputParsed&&outputParsed?'supported':'unsupported',
              reference_expression:pair.referenceExpression,
              assertion_input:input.text,assertion_input_start:input.start,assertion_input_end:input.end,
              assertion_output_start:output.start,assertion_output_end:output.end});
          }
          previous=at+1;
        }
        continue;
      }
      if(indices.length===1) {
        const at=indices[0].index;
        const left=payload(text.slice(0,at),frame.start,variables), right=payload(text.slice(at+1),frame.start+at+1,variables);
        if(left && right) {
          const lp=parse(left.text),rp=parse(right.text),lo=equal(lp,source),ro=equal(rp,source);
          const relation=(declaration.relationships||[]).find(item=>equal(lp,parse(item.input)) || equal(rp,parse(item.input)));
          if(relation && !lo && !ro && context!=='conclusion') {
            const inputOnLeft=equal(lp,parse(relation.input));
            const span=inputOnLeft?right:left, referenceExpression=relation.input;
            const p=inputOnLeft?rp:lp, reference=parse(referenceExpression);
            const owner={...declaration,id:relation.id,canonical_source_id:declaration.source_id,
              relationship_source_reference:relation.source_reference};
            const pair=selectPair(frame,span,p,referenceExpression,reference,owner,'relationship');
            const independent=!copied(assessmentText(raw,frame,span,variables,locale),prior);
            const w=role==='adopted' && p && reference && independent && !equal(lp,rp)
              ? witness(pair.span.text,pair.referenceExpression,variables) : null;
            addClaim(frame,span,{declarationOwner:owner,ownership:'relationship',pair,syntax:lp&&rp?'supported':'unsupported',
              assessment:role==='adopted'&&lp&&rp ? equal(lp,rp)?'validated':w?'contradicted':'unknown':'unknown',
              ...(w?{witness:w}:{}),relationship_input:relation.input,reference_expression:referenceExpression});
            continue;
          }
          const complete=declaration.result_scope==='complete_solution' && context==='conclusion';
          let span=right, parsedClaim=rp, referenceExpression=left.text, parsedReference=lp;
          let equationOwner=declaration;
          if(lo&&ro) {
            const form=declaration.requirements?.find(item=>item.required_form);
            const leftForm=Boolean(form&&expressionHasRequiredFormClaim(left.text,form));
            const rightForm=Boolean(form&&expressionHasRequiredFormClaim(right.text,form));
            if(leftForm&&!rightForm) { span=left;parsedClaim=lp; }
            else if(rightForm&&!leftForm) { span=right;parsedClaim=rp; }
            referenceExpression=declaration.source_expression;parsedReference=source;
          }
          else if(lo&&!ro) { span=right;parsedClaim=rp;referenceExpression=declaration.source_expression;parsedReference=source; }
          else if(ro&&!lo) { span=left;parsedClaim=lp;referenceExpression=declaration.source_expression;parsedReference=source; }
          else if(complete) { span=right;parsedClaim=rp;referenceExpression=declaration.source_expression;parsedReference=source; }
          if(lp&&rp) equationOwner={...declaration,canonical_source_id:declaration.source_id};
          const pairOwnership=component?'component':complete?'whole_result':lo||ro?'whole_result':lp&&rp?'intermediate':'unbound';
          const pair=selectPair(frame,span,parsedClaim,referenceExpression,parsedReference,equationOwner,pairOwnership);
          const c=assess(frame,pair,lo||ro||complete,[],component);
          // A declared relationship owns its equation; an independently
          // asserted equation in the supported grammar is intermediate work,
          // validated only by exact identity and never contradicted.
          // It is not a complete-problem conclusion merely because it is false.
          // Preserve an unsupported opposite side as its own complete unknown
          // payload. A valid numeric side cannot hide an unknown function.
          if(!lp && span!==left) addClaim(frame,left);
          if(!rp && span!==right) addClaim(frame,right);
          const valid=equal(lp,rp);
          if(valid && source && role==='adopted' && !component) {
            if(context!=='conclusion') operands.push({expression:right.text,parsed:rp,claim:c,frame,kind:'equation'});
          }
          continue;
        }
      }
      const assignment=/\b(?:the\s+)?(given|original|target|product|trinomial|expression)\s*(?:expression\s+|quantity\s+)?is\s+/iu.exec(text);
      if(assignment) {
        const offset=assignment.index+assignment[0].length, span=payload(text.slice(offset),frame.start+offset,variables);
        if(span) {
          const p=parse(span.text), sourceAssignment=/^(?:given|original|target)$/iu.test(assignment[1]);
          // Only a source assignment binds to the authored source; other
          // assignments stay unbound intermediates with no authored reference.
          const pair=selectPair(frame,span,p,sourceAssignment?declaration.source_expression:null,
            sourceAssignment?source:null,declaration,sourceAssignment?'whole_result':'intermediate');
          const c=assess(frame,pair,sourceAssignment,[],component);
          if(p && role==='adopted' && !component && (!sourceAssignment || equal(p,source))) operands.push({expression:span.text,parsed:p,claim:c,frame,kind:assignment[1]});
          continue;
        }
      }
      const operation=/\b(squaring|square|expanding|expand)\s+(it|that|this|the\s+(?:product|trinomial|expression))\s+(?:gives|gave|produces|produced|yields|yielded|is)\s+/iu.exec(text);
      if(operation) {
        const offset=operation.index+operation[0].length, span=payload(text.slice(offset),frame.start+offset,variables);
        if(span) {
          const square=/^squar/iu.test(operation[1]);
          const eligible=operands.filter(o=>o.frame.start<frame.start
            && equal(parse(square?'('+o.expression+')^2':o.expression),source));
          // The bound reference is the operation applied to the validated
          // antecedent (its square for a squaring operation), which eligibility
          // already proves source-equivalent — never the raw antecedent itself.
          const bound=eligible.length===1;
          const referenceExpression=bound?(square?'('+eligible[0].expression+')^2':eligible[0].expression):declaration.source_expression;
          const pair=selectPair(frame,span,parse(span.text),referenceExpression,
            bound?parse(referenceExpression):source,declaration,bound?'whole_result':'unbound');
          const c=assess(frame,pair,bound,bound?eligible:[],component);
          // An unambiguous positively validated operation may supply later work.
          if(c.assessment==='validated' && role==='adopted') operands.push({expression:span.text,parsed:parse(span.text),claim:c,frame,kind:'operation'});
          continue;
        }
      }
      const span=payload(text,frame.start,variables);
      if(span) {
        const parsed=parse(span.text);
        const scoped=declaration.result_scope === 'complete_solution' && role === 'adopted'
          && (context==='conclusion' || context==='answer');
        if (scoped) {
          // A generic answer frame can own a complete result for completion
          // ordering, but a fragment is not an assertion that it equals the
          // source expression. Only compare generic frames to the source when
          // the complete payload is already exactly source-equivalent.
          const genericMismatch=context==='answer' && !equal(parsed,source);
          const permitOutcomeOnly= context==='answer' && !genericMismatch && Boolean(parsed)
            && role==='adopted' && !component;
          const pair=selectPair(frame,span,parsed,genericMismatch?null:declaration.source_expression,
            genericMismatch?null:source,declaration,'whole_result',permitOutcomeOnly?{
              allowOriginalSurfaceProse:true,
              framingEvidence:{framing_assessment:'unknown',framing_prefix:raw.slice(frame.start,span.start),
                framing_start:frame.start,framing_end:span.start},
            }:{});
          assess(frame,pair,true);
        }
        else addClaim(frame,span,{ownership:component ? 'component' : context==='intermediate' ? 'intermediate' : 'unbound',syntax:parsed?'supported':'unsupported'});
      }
    }
  }
  return freeze({schema:'maestro.learner-math-assessment.v1',locale,turn,claims,
    observed_errors:claims.filter(c=>c.role==='adopted' && c.assessment==='contradicted'
      && c.provenance==='independent' && ['whole_result','relationship'].includes(c.ownership) && c.syntax==='supported').map(c=>c.id)});
}
