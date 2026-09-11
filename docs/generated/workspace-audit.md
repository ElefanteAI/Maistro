# Workspace Audit

> **Type:** Machine-generated structural evidence
> **Authority:** None for active status or teaching acceptance
> **Generator:** `node scripts/audit-workspace.js --write [--installed <explicit-directory>]`
> **Current assessment:** [current-work.md](../development/current-work.md)

Observed: 2026-09-10T23:32:39.217Z. Source branch: `fix/teaching-evidence-recovery`; HEAD: `c5c833166994d4496e794bb3a7a5361788b9bb95`.

Metadata for non-vendor directories; no symlink traversal, model calls, deletions, moves, secret or transcript content reads. Binary contents excluded from duplicate analysis. Payload files are hashed only against an explicit installed manifest.

## Development folders

| Folder | Purpose | Files | Tracked | Ignored | Private metadata only |
|---|---|---:|---:|---:|---:|
| (root files) | Entrypoints, package metadata, project orientation and private configuration | 17 | 16 | 1 | 1 |
| .codex | Development-agent configuration; not the tutoring provider | 4 | 4 | 0 | 0 |
| .github | CI, thin task entrypoints and the canonical engineering skill | 7 | 7 | 0 | 0 |
| Documentation | Upstream exam originals and navigation-only conversion; source manifest binds provenance | 5 | 1 | 4 | 0 |
| data | Runtime cartridges/assets/configuration; certification and private insights have distinct subowners | 304 | 216 | 88 | 88 |
| docs | Audience/lifecycle documentation; docs/README.md routes authority | 82 | 81 | 0 | 0 |
| installer | Packaged wrappers/build/payload tooling; delegates to shared install/start engines | 10 | 10 | 0 | 0 |
| lib | Shared runtime and authoring capabilities; imports determine actual runtime inclusion | 69 | 69 | 0 | 0 |
| mobile | Preserved optional mobile implementation; activation belongs to current-work | 28 | 28 | 0 | 0 |
| public | Student/Tutor/Developer interface and bundled presentation assets | 1 | 1 | 0 | 0 |
| scripts | Verification, authoring, release and diagnostic entrypoints; not all are package scripts | 108 | 107 | 0 | 0 |
| student-engine | Curated synthetic learners and evaluator; results are evidence, not acceptance authority | 101 | 65 | 36 | 96 |
| tmp | Local working material plus deliberately tracked diagnostic recovery tools; not disposable by name | 26 | 3 | 23 | 0 |

Opaque exclusions: .git, node_modules, public/vendor.

Byte-identical groups: 27. These are review leads, not deletion instructions.
- `data/diagrams/sec3/s3q01_statistics_distribution.svg` ↔ `data/diagrams/sec3/s3q01.svg`
- `data/diagrams/sec3/s3q02_polynomial_expansion.svg` ↔ `data/diagrams/sec3/s3q02.svg`
- `data/diagrams/sec3/s3q03_exponent_simplification.svg` ↔ `data/diagrams/sec3/s3q03.svg`
- `data/diagrams/sec3/s3q04_two_triangles.svg` ↔ `data/diagrams/sec3/s3q04.svg`
- `data/diagrams/sec3/s3q05_rectangular_prism.svg` ↔ `data/diagrams/sec3/s3q05.svg`
- `data/diagrams/sec3/s3q06_stratified_sampling.svg` ↔ `data/diagrams/sec3/s3q06.svg`
- `data/diagrams/sec3/s3q07_cone_sphere_volume.svg` ↔ `data/diagrams/sec3/s3q07.svg`
- `data/diagrams/sec3/s3q08_linear_function.svg` ↔ `data/diagrams/sec3/s3q08.svg`
- `data/diagrams/sec3/s3q09_rectangle_area.svg` ↔ `data/diagrams/sec3/s3q09.svg`
- `data/diagrams/sec3/s3q10_exponent_reduction.svg` ↔ `data/diagrams/sec3/s3q10.svg`
- `data/diagrams/sec3/s3q11_linear_rate_of_change.svg` ↔ `data/diagrams/sec3/s3q11.svg`
- `data/diagrams/sec3/s3q12_polynomial_simplification.svg` ↔ `data/diagrams/sec3/s3q12.svg`
- `data/diagrams/sec3/s3q13_weighted_average.svg` ↔ `data/diagrams/sec3/s3q13.svg`
- `data/diagrams/sec3/s3q15_water_tank.svg` ↔ `data/diagrams/sec3/s3q15.svg`
- `data/diagrams/sec3/s3q16_birdhouse.svg` ↔ `data/diagrams/sec3/s3q16.svg`
- `data/diagrams/sec3/s3q17_bus_rental.svg` ↔ `data/diagrams/sec3/s3q17.svg`
- `data/diagrams/sec3/s3q18_algebraic_expressions.svg` ↔ `data/diagrams/sec3/s3q18.svg`
- `data/diagrams/sec3/s3q19_statistical_choices.svg` ↔ `data/diagrams/sec3/s3q19.svg`
- `data/diagrams/sec3/s3q20_trapezoid_park.svg` ↔ `data/diagrams/sec3/s3q20.svg`
- `data/diagrams/sec4/s4q01_perpendicular_lines.svg` ↔ `data/diagrams/sec4/s4q01.svg`
- `data/diagrams/sec4/s4q02_correlation_ordering.svg` ↔ `data/diagrams/sec4/s4q02.svg`
- `data/diagrams/sec4/s4q04_interval_increase.svg` ↔ `data/diagrams/sec4/s4q04.svg`
- `data/diagrams/sec4/s4q08_scatter_plot.svg` ↔ `data/diagrams/sec4/s4q08.svg`
- `data/diagrams/sec4/s4q14_quadratic_from_constraints.svg` ↔ `data/diagrams/sec4/s4q14.svg`
- `data/diagrams/sec4/s4q16_semilinear_system.svg` ↔ `data/diagrams/sec4/s4q16.svg`
- `data/diagrams/sec4/s4q23_game_of_chance.svg` ↔ `data/diagrams/sec4/s4q23.svg`
- `data/diagrams/sec4/s4q27_second_degree_proof.svg` ↔ `data/diagrams/sec4/s4q27.svg`

Tracked recovery files under tmp/results: 63; preserve them.

Detailed inventory, exclusions and installation comparison: [workspace-audit.json](workspace-audit.json).

This is a complete structural inventory within the stated exclusions, not a line-by-line semantic audit of every source file, dependency, private log or archived claim.

## Installed snapshot

Path: `C:\Users\PC-02\AppData\Local\Programs\Maestro`. Payload entries checked: 4646; mismatches: 0; unsafe manifest paths: 0.

Comparable first-party files: 0 byte-identical; 77 line-ending-only differences; 29 content differences; 15 source-only. The installation is an independent deployed snapshot, not a redundant development checkout. Differences are not automatically defects.

## Additional workspace references

Explicit reference root: `C:\Users\PC-02\.codex\visualizations\2026\09\04\01a06dbd-9c16-7840-a535-b1ba0e683321`; 1843 non-vendor files inventoried. Nothing moved, deleted or promoted.

| Copy | Version | HEAD | Git clean (ignored files excluded) | Relationship |
|---|---|---|---|---|
| Maistro | 6.9.1 | 9a8bbc6bf1cc9875f440a238d6dd7c0b2012b640 | true | ancestor of active HEAD |
| Maistro-audit | 6.9.1 | 9a8bbc6bf1cc9875f440a238d6dd7c0b2012b640 | true | ancestor of active HEAD |
| Maistro-src | 6.10.2 | 601e6603b411f1650cd602aca423045bc19fac43 | true | unknown: commit unavailable or Git comparison failed |

A clean snapshot is not current authority. Unknown ancestry is not proof of redundancy; preserve that repository and review unique history before any future consolidation.
