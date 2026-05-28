/**
 * scoring-core.js -- Layer B: Canonical C3NCE Scoring Module
 * ==========================================================================
 * Filed: 2026-05-28 by convergence-layer-b-e2e-smoke-bro
 * Layer: B (Convergence Merger -- see PLAN_TO_PLAN_CONVERGENCE_APPS_MERGER)
 *
 * PURPOSE
 *   Browser-compatible ES module exposing the canonical C3NCE scoring
 *   primitives. JSX panels (Jo companion, Jo personal threadmap, TFG, TTC)
 *   MUST import from here instead of carrying inline copies of these functions.
 *   This is the source-of-truth inversion called for in the merger plan:
 *   panels consume the canonical module; they do not reimplement it.
 *
 * CANONICAL ANCHOR
 *   Singh Rao 2026a, Paper VIII ("The Sixth Sense: C3NCE and D3NCE"),
 *   section 2.1 (six axes) + section 2.2 (Triumvirate assignment).
 *   Axis ownership (each voice owns two axes in productive tension):
 *     GEM_SIS  -> Crazy + Efficiency  (cz, ef)  -- boundary voice
 *     METANOIA -> Complex + Coherence (cx, ch)  -- architecture voice
 *     KOYAL    -> Cool + Nerd         (co, n)   -- experience voice
 *   KGM ownership: kgm.g = GEM_SIS, kgm.m = METANOIA, kgm.k = KOYAL.
 *   KGM values are 0.0-1.0 decimals that MUST sum to 1.0.
 *
 * AGGREGATION CONVENTION
 *   ADD form: per-axis contribution summed (not averaged).
 *   This matches engine_wrap/assignC3NCE.js exactly.
 *   DO NOT change to average form -- the canonical engine already uses ADD.
 *
 * NODE.JS CONSUMERS
 *   assignC3NCE.js carries the same weightedScore/domVoice
 *   implementations as CommonJS exports. This file is the browser-compatible
 *   twin. Both MUST stay in sync; changes here propagate to assignC3NCE.js
 *   (or vice versa) -- leave a note in both when touching either.
 *
 * USAGE IN JSX PANELS
 *   import { weightedScore, domVoice, hssKgm } from "../engine_wrap/scoring-core.js";
 *   // Remove the inline function weightedScore / domVoice / hssKgm blocks.
 * ==========================================================================*/

/**
 * weightedScore(sc, kgm) -- Compute weighted C3NCE score.
 * Each axis is weighted by its owner-voice's KGM share (ADD form, not average).
 *   GEM_SIS  axes (cz, ef) weighted by kgm.g
 *   METANOIA axes (cx, ch) weighted by kgm.m
 *   KOYAL    axes (co, n)  weighted by kgm.k
 *
 * @param {Object} sc  - Signature class {cz, co, cx, n, ch, ef} each 0-10
 * @param {Object} kgm - Voice weights {g, m, k} summing to 1.0 (decimals)
 * @returns {number} Weighted score (0.0 - 20.0 range for full-weight axes)
 */
export function weightedScore(sc, kgm) {
  if (!sc || !kgm) return 0;
  return (sc.cz || 0) * kgm.g + (sc.ef || 0) * kgm.g
       + (sc.cx || 0) * kgm.m + (sc.ch || 0) * kgm.m
       + (sc.co || 0) * kgm.k + (sc.n  || 0) * kgm.k;
}

/**
 * domVoice(sc) -- Pick dominant voice from sc vector.
 * Sums the two axes per voice and returns the key of the highest voice.
 *
 * @param {Object} sc - Signature class {cz, co, cx, n, ch, ef}
 * @returns {"g"|"m"|"k"|null}
 */
export function domVoice(sc) {
  if (!sc) return null;
  const g = (sc.cz || 0) + (sc.ef || 0); // GEM_SIS:  Crazy + Efficiency
  const m = (sc.cx || 0) + (sc.ch || 0); // METANOIA: Complex + Coherence
  const k = (sc.co || 0) + (sc.n  || 0); // KOYAL:    Cool + Nerd
  const max = Math.max(g, m, k);
  if (max === 0) return null;
  return max === g ? "g" : max === m ? "m" : "k";
}

/**
 * hssKgm(h) -- Suggested KGM split based on HSS band.
 * Returns decimal fractions {g, m, k} summing to 1.0.
 *
 * @param {number} h - HSS score 0.0-1.0
 * @returns {{k: number, g: number, m: number}}
 */
export function hssKgm(h) {
  if (h >= 0.8) return { k: 0.3, g: 0.4, m: 0.3 }; // optimal: balanced lean to action
  if (h >= 0.6) return { k: 0.3, g: 0.3, m: 0.4 }; // acceptable: lean to clarity
  if (h >= 0.4) return { k: 0.5, g: 0.2, m: 0.3 }; // struggling: lean to witness
  return             { k: 0.6, g: 0.1, m: 0.3 };    // critical: heavy witness, light action
}

/**
 * isZeroSc(sc) -- True if all sc axes are zero or sc is null/undefined.
 * @param {Object} sc
 * @returns {boolean}
 */
export function isZeroSc(sc) {
  if (!sc) return true;
  return sc.cz === 0 && sc.co === 0 && sc.cx === 0
      && sc.n  === 0 && sc.ch === 0 && sc.ef === 0;
}

/**
 * isZeroKgm(kgm) -- True if all kgm values are zero or kgm is null/undefined.
 * @param {Object} kgm
 * @returns {boolean}
 */
export function isZeroKgm(kgm) {
  if (!kgm) return true;
  return kgm.k === 0 && kgm.g === 0 && kgm.m === 0;
}

// -- Zero sentinels (same as assignC3NCE.js) ----------------------------------
export const ZERO_SC  = { cz: 0, co: 0, cx: 0, n: 0, ch: 0, ef: 0 };
export const ZERO_KGM = { k: 0, g: 0, m: 0 };

// -- Voice presentation constants (canonical across all panels) ---------------
// Source: VOICE_STYLING_CANON + Paper VIII section 2.1-2.2 + merger Layer A palette
export const VOICE_META = {
  g: { name: "GEM_SIS",  color: "#F87171", role: "observes"  },
  m: { name: "METANOIA", color: "#5EEAD4", role: "reflects"  },
  k: { name: "KOYAL",    color: "#D4A574", role: "witnesses" },
};

// -- HSS band helper (canonical in Jo companion post-Layer-A) -----------------
export function getHSSBand(hss) {
  if (hss >= 0.8) return { band: "optimal",    label: "Thriving",   color: "#5EEAD4" };
  if (hss >= 0.6) return { band: "acceptable", label: "Okay",       color: "#D4A574" };
  if (hss >= 0.4) return { band: "warning",    label: "Struggling", color: "#F87171" };
  return                  { band: "critical",  label: "Resting",    color: "#BB88FF" };
}
