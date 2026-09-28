import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const source = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const certification = JSON.parse(readFileSync('data/certification/source-certification.json', 'utf8'));
const record = certification.cartridges.s4q17;
const svg = source.diagram.svg;
const close = (actual, expected, tolerance = 0.003) => assert.ok(
  Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`,
);
const point = values => ({ x: Number(values[0]), y: Number(values[1]) });
const matches = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)];
assert.equal(matches.length, 5, 'five vertices');
const [a, b, c, d, e] = matches.map(match => point(match.slice(1)));
const length = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const scale = length(b, c) / (86 * Math.sin(55 * Math.PI / 180));
close(length(a, c) / scale, 86);
close(length(a, d) / scale, 73);
close(length(d, e) / scale, 90);
close(length(a, b) / scale, 86 * Math.cos(55 * Math.PI / 180));
close(length(b, c) / scale, 86 * Math.sin(55 * Math.PI / 180));
close(a.x, b.x, 0.001);
close(b.y, c.y, 0.001);
close(d.y, e.y, 0.001);
close(b.x - d.x, d.y - b.y, 0.001);
const wedge135 = svg.match(/<path d="M320,220 L320\.0,192\.0 A28,28 0 0,0 ([\d.]+),([\d.]+) Z"/);
assert.ok(wedge135, '135 degree sector must be present');
const wedgeEnd = point(wedge135.slice(1));
close(length(b, wedgeEnd), 28, 0.002);
close((wedgeEnd.x - b.x) * (d.y - b.y)
  - (wedgeEnd.y - b.y) * (d.x - b.x), 0, 0.2);
const wedge55 = svg.match(/<path d="M320,([\d.]+) A20,20 0 0,0 ([\d.]+),([\d.]+)"/);
assert.ok(wedge55, '55 degree sector must be present');
const wedge55End = point(wedge55.slice(2));
close(length(a, wedge55End), 20, 0.002);
close((wedge55End.x - a.x) * (c.y - a.y)
  - (wedge55End.y - a.y) * (c.x - a.x), 0, 0.2);
assert.ok(e.x < c.x, 'CE must incline slightly left');
close((c.x - e.x) / scale, 1.128604377164);
const h = (d.y - b.y) / scale;
const bc = length(b, c) / scale;
const area = (bc + length(d, e) / scale) * h / 2;
close(h, 20.68152856831);
close(area, 1659.145391021326, 0.01);
assert.ok(Math.abs((90 - bc) - h) > 1, 'old horizontal projection must fail');
assert.equal(source.final_answer, '≈ 1659.15 cm²');
assert.match(svg, />55°<.*?>135°<.*?>73 cm<.*?>86 cm<.*?>90 cm</s);
assert.doesNotMatch(svg, /1757\.48|\bh\s*=|right angle at E/i);
assert.equal(record.solution_math.status, 'FAIL');
assert.equal(record.adjudication.status, 'APPROVED');
assert.equal(record.solution_math.disposition, 'USER_APPROVED_MARKED_GIVENS_CORRECTION');
assert.match(record.adjudication.rationale, /1659\.15/);
assert.equal(sha('Documentation/Secondary4/Sec 4 Math SO.docx'),
  '25d5f4f071bd41187970f275c9bb12b6632c32e26e512d0c9e37f273d0f6c181');
assert.equal(sha('Documentation/Secondary4/Sec 4 Math SO Solutions.docx'),
  '1d50788e6d07d4798de56bd2f1874fbb7e921583a2e0f4cd8e43a684791353c5');
console.log(`S4Q17: marked givens, scaled SVG, old-method negative, source provenance and corrected area pass (h=${h.toFixed(6)} cm; area=${area.toFixed(6)} cm²)`);
