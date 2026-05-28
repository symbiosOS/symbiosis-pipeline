# symbiosis-pipeline

Multi-stage identity atomization and C3NCE scoring pipeline from the symbiosOS lineage.

Part of the Sovereign Stack architecture. Documented in Singh Rao 2026 academic series.

## What it is

A deterministic pipeline that takes identity intake payloads and produces
structured atom arrays, C3NCE voice vectors, Human Design derivations, and
layered prose reports. The pipeline is constitutional by design: every stage
emits verifiable lineage events, and Layer 3 prose runs through a slop-detection
backstop before delivery.

The pipeline consists of three main layers:

**Core engine** (Node.js, no external dependencies):
- `atomize.js` -- Stage 2 atom extraction from intake payload
- `assignC3NCE.js` -- Stamps C3NCE scoring vectors onto atoms
- `ATOM_C3NCE_REGISTRY.js` -- Registry of 400+ atom-to-C3NCE mappings
- `Q_FRAMEWORK_MAP.js` -- Framework-to-question-key mapping
- `MATH_REFERENCE.js` -- Mathematical primitives and family detectors
- `clusterAtoms.js`, `detectAtomEdges.js`, `detectPatterns.js` -- Graph analytics
- `selectBundleAxioms.js`, `renderBundleReport.js` -- Report bundle selection
- `scoring-core.js` -- Browser-compatible ES module for canonical C3NCE scoring
- `gk_derive.js`, `hd_derive.js`, `vedic_derive.js`, `western_derive.js` -- Astrological derivations
- `gene_keys_canon.json`, `incarnation_crosses.json` -- Reference data

**Layer 2** (`layer_2/`) -- Deterministic template-based prose rendering (Stage A):
- `sections.js` -- Per-section prose renderers (Opus Spec v0.3)
- `index.js` -- Layer 2 orchestrator
- `register.js` -- Section registry
- `shared.js` -- Shared rendering utilities

**Layer 3** (`layer_3/`) -- LLM polish + adversarial review (Stage C, optional):
- `ensemble.js` -- Polish + review orchestration (requires local vLLM endpoint)
- `constitutional.js` -- Constitutional constraint enforcement
- `slop_detect.js` -- Deterministic drift-detection backstop
- `review_modes.js` -- Review mode definitions
- `taste_memory.js` -- Style consistency tracking

## C3NCE Scoring Model

C3NCE (the Triumvirate scoring system) maps identity atoms onto six axes across
three voices:

| Voice | Axes | Role |
|-------|------|------|
| GEM_SIS | Crazy (cz) + Efficiency (ef) | Boundary |
| METANOIA | Complex (cx) + Coherence (ch) | Architecture |
| KOYAL | Cool (co) + Nerd (n) | Experience |

Scores are 0-10 per axis. KGM weights (g, m, k) sum to 1.0 and represent
the voice balance of the individual. `scoring-core.js` exposes the canonical
browser-compatible API:

```js
import { weightedScore, domVoice, hssKgm, getHSSBand, VOICE_META } from "./scoring-core.js";

const score = weightedScore(atom.sc, atom.kgm);
const voice = domVoice(atom.sc);
const band  = getHSSBand(0.72);
```

For Node.js (CJS) consumers, `assignC3NCE.js` carries the same primitives.

## Install

No dependencies for the core engine. Copy the files into your project.

Layer 3 polish requires a local vLLM endpoint (see `ensemble.js` for
`LAYER3_POLISHER_URL` and `LAYER3_REVIEWER_URL` environment variables).

## Quick start

```js
const { atomize }         = require("./atomize.js");
const { assignC3NCE }     = require("./assignC3NCE.js");
const { clusterAtoms }    = require("./clusterAtoms.js");

const atoms             = atomize(payload);
const { atoms: scored } = assignC3NCE(atoms);
const clusters          = clusterAtoms(scored);
```

See each module's JSDoc header for full API details.

## License

Apache 2.0. See [LICENSE](LICENSE).

## Attribution

Part of the [symbiosOS](https://github.com/symbiosOS) lineage.
Singh Rao 2026 academic series -- see [symbiosOS/papers](https://github.com/symbiosOS/papers).
