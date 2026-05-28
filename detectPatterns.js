/* ============================================================================
 * detectPatterns.js -- Component 3 of the dynamic identity report
 * ----------------------------------------------------------------------------
 * Filed: April 23, 2026
 *
 * PURPOSE
 *   Run the 12 named pattern detectors against a user's enriched data.
 *   Each detector decides whether a particular meta-pattern fires based on
 *   threshold conditions over atoms, payload answers, and rollups.
 *
 * TWELVE CANONICAL PATTERNS
 *   balanced_signature, peaked_single_voice, peaked_blend,
 *   multi_type_enneagram, single_type_enneagram,
 *   uniform_attachment, clear_attachment,
 *   maxed_hsp, creative_driver_bigfive, nocturnal_chronotype,
 *   trauma_informed_polyvagal, multi_modal_capacity (cascading)
 *
 *   Each detector function returns:
 *     { fires: bool, evidence: object, templateId: string, severity: string }
 * ==========================================================================*/

"use strict";

function extractSignatureFacts(payload, atoms, rollups) {
  const facts = {};
  const sc = payload.c3nce && payload.c3nce.running_vector ? payload.c3nce.running_vector : null;
  if (sc) {
    const total = (sc.cz + sc.co + sc.cx + sc.n + sc.ch + sc.ef) || 1;
    const g = (sc.cz + sc.ef) / total;
    const m = (sc.cx + sc.ch) / total;
    const k = (sc.co + sc.n)  / total;
    const voiceSums = { g, m, k };
    const voiceMax = Math.max(g, m, k);
    const voiceMin = Math.min(g, m, k);
    facts.signature = { sc, voiceSums, voiceMax: voiceMax * 100, voiceMin: voiceMin * 100, voiceSpread: (voiceMax - voiceMin) * 100, axisRatios: [sc.cz, sc.co, sc.cx, sc.n, sc.ch, sc.ef].map(x => x / total), axisMax: Math.max(sc.cz, sc.co, sc.cx, sc.n, sc.ch, sc.ef) / total * 100, axisMin: Math.min(sc.cz, sc.co, sc.cx, sc.n, sc.ch, sc.ef) / total * 100 };
    facts.signature.axisSpread = facts.signature.axisMax - facts.signature.axisMin;
  }
  const eAnswers = {};
  for (let t = 1; t <= 9; t++) { const v = payload.answers["e" + t]; if (typeof v === "number") eAnswers["type_" + t] = v; }
  if (Object.keys(eAnswers).length > 0) {
    const sorted = Object.entries(eAnswers).sort((a, b) => b[1] - a[1]);
    const topScore = sorted[0][1];
    const topTypes = sorted.filter(([, s]) => s === topScore).map(([t]) => t);
    facts.enneagram = { raw: eAnswers, sorted, topScore, topTypes, runnerUpScore: sorted[topTypes.length] ? sorted[topTypes.length][1] : 0, gap: topScore - (sorted[topTypes.length] ? sorted[topTypes.length][1] : 0) };
  }
  const atAnswers = {};
  const atKeys = { at1: "secure", at2: "anxious", at3: "avoidant", at4: "disorganized" };
  for (const [q, name] of Object.entries(atKeys)) { const v = payload.answers[q]; if (typeof v === "number") atAnswers[name] = v; }
  if (Object.keys(atAnswers).length === 4) {
    const sorted = Object.entries(atAnswers).sort((a, b) => b[1] - a[1]);
    const max = sorted[0][1], min = sorted[3][1];
    facts.attachment = { raw: atAnswers, sorted, max, min, range: max - min, gap_top_to_next: sorted[0][1] - sorted[1][1], dominant: sorted[0][0] };
  }
  let hspSum = 0, hspCount = 0;
  for (let i = 1; i <= 4; i++) { const v = payload.answers["hsp" + i]; if (typeof v === "number") { hspSum += v; hspCount++; } }
  if (hspCount === 4) facts.hsp = { sum: hspSum, max: 20 };
  const bigfiveQs = { q5: "O", q6: "C", q7: "E", q8: "A", q9: "N" };
  const bigfive = {};
  for (const [q, trait] of Object.entries(bigfiveQs)) { const v = payload.answers[q]; if (typeof v === "number") bigfive[trait] = v; }
  if (Object.keys(bigfive).length === 5) facts.bigfive = bigfive;
  const ch1 = payload.answers.ch1, ch2 = payload.answers.ch2;
  if (typeof ch1 === "number" && typeof ch2 === "number") facts.chronotype = { ch1, ch2 };
  const pv = {};
  for (let i = 2; i <= 5; i++) { const v = payload.answers["pv" + i]; if (typeof v === "number") pv["pv" + i] = v; }
  if (Object.keys(pv).length === 4) facts.polyvagal = pv;
  return facts;
}

const PATTERNS = [
  { id: "balanced_signature", severity: "high", detect: (facts) => { const sig = facts.signature; if (!sig) return { fires: false, evidence: { reason: "no signature data" } }; const fires = sig.voiceSpread < 10 && sig.axisSpread < 8; return { fires, templateId: "balanced_signature_frame", evidence: { voiceSpread_pp: round1(sig.voiceSpread), axisSpread_pp: round1(sig.axisSpread) } }; } },
  { id: "peaked_single_voice", severity: "high", detect: (facts) => { const sig = facts.signature; if (!sig) return { fires: false }; const fires = sig.voiceMax / 100 > 0.45 && sig.axisSpread > 15; return { fires, templateId: "peaked_single_voice_frame", evidence: { dominant_voice: dominantVoiceLabel(sig.voiceSums), dominant_voice_pct: round1(sig.voiceMax), axisSpread_pp: round1(sig.axisSpread) } }; } },
  { id: "peaked_blend", severity: "high", detect: (facts) => { const sig = facts.signature; if (!sig) return { fires: false }; const { g, m, k } = sig.voiceSums; const pairs = [["g+m", g+m], ["g+k", g+k], ["m+k", m+k]]; const topPair = pairs.sort((a, b) => b[1] - a[1])[0]; const thirdVoice = topPair[0] === "g+m" ? k : topPair[0] === "g+k" ? m : g; const fires = topPair[1] > 0.65 && thirdVoice < 0.35; return { fires, templateId: "peaked_blend_frame", evidence: { blend: topPair[0], blend_total_pct: round1(topPair[1] * 100), third_voice_pct: round1(thirdVoice * 100) } }; } },
  { id: "multi_type_enneagram", severity: "interesting", detect: (facts) => { const e = facts.enneagram; if (!e) return { fires: false }; const fires = e.topTypes.length >= 3; return { fires, templateId: "multi_type_enneagram_frame", evidence: { top_types: e.topTypes, top_score: e.topScore, count: e.topTypes.length } }; } },
  { id: "single_type_enneagram", severity: "expected", detect: (facts) => { const e = facts.enneagram; if (!e) return { fires: false }; const fires = e.gap >= 2 && e.topTypes.length === 1; return { fires, templateId: "single_type_enneagram_frame", evidence: { type: e.topTypes[0], score: e.topScore, gap: e.gap } }; } },
  { id: "uniform_attachment", severity: "interesting", detect: (facts) => { const a = facts.attachment; if (!a) return { fires: false }; const fires = a.range <= 1; return { fires, templateId: "uniform_attachment_frame", evidence: { range: a.range, raw: a.raw } }; } },
  { id: "clear_attachment", severity: "expected", detect: (facts) => { const a = facts.attachment; if (!a) return { fires: false }; const fires = a.gap_top_to_next >= 2; return { fires, templateId: "clear_attachment_frame", evidence: { dominant: a.dominant, gap: a.gap_top_to_next, raw: a.raw } }; } },
  { id: "maxed_hsp", severity: "interesting", detect: (facts) => { if (!facts.hsp) return { fires: false }; const fires = facts.hsp.sum >= 16; return { fires, templateId: "maxed_hsp_frame", evidence: { sum: facts.hsp.sum, max: facts.hsp.max } }; } },
  { id: "creative_driver_bigfive", severity: "interesting", detect: (facts) => { const b = facts.bigfive; if (!b) return { fires: false }; const fires = (b.O >= 4) && (b.C >= 4) && (b.N >= 4) && (b.A <= 2); return { fires, templateId: "creative_driver_frame", evidence: { O: b.O, C: b.C, N: b.N, A: b.A, E: b.E } }; } },
  { id: "nocturnal_chronotype", severity: "interesting", detect: (facts) => { const c = facts.chronotype; if (!c) return { fires: false }; const fires = c.ch1 >= 3 && c.ch2 >= 1; return { fires, templateId: "nocturnal_chronotype_frame", evidence: { ch1: c.ch1, ch2: c.ch2 } }; } },
  { id: "trauma_informed_polyvagal", severity: "interesting", detect: (facts) => { const p = facts.polyvagal; if (!p) return { fires: false }; const reactivity = p.pv2 >= 4 || p.pv3 >= 4; const regulation = p.pv4 >= 4 && p.pv5 >= 4; const fires = reactivity && regulation; return { fires, templateId: "trauma_informed_polyvagal_frame", evidence: { stress_reactivity: { pv2: p.pv2, pv3: p.pv3 }, regulation_capacity: { pv4: p.pv4, pv5: p.pv5 } } }; } },
  { id: "multi_modal_capacity", severity: "high", requires: ["balanced_signature", "multi_type_enneagram", "uniform_attachment"], detect: (facts, results) => { if (!results) return { fires: false }; const required = ["balanced_signature", "multi_type_enneagram", "uniform_attachment"]; const allFired = required.every(id => results[id] && results[id].fires); return { fires: allFired, templateId: "multi_modal_capacity_meta_frame", evidence: { triggered_by: required.filter(id => results[id] && results[id].fires) } }; } },
];

function detectPatterns(payload, atoms, rollups) {
  const facts = extractSignatureFacts(payload, atoms, rollups);
  const results = {};
  for (const p of PATTERNS) { if (p.requires) continue; results[p.id] = p.detect(facts); }
  for (const p of PATTERNS) { if (!p.requires) continue; results[p.id] = p.detect(facts, results); }
  const severityRank = { high: 0, interesting: 1, expected: 2 };
  const fired = PATTERNS.filter(p => results[p.id] && results[p.id].fires).map(p => ({ id: p.id, severity: p.severity, templateId: results[p.id].templateId, evidence: results[p.id].evidence })).sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  const all = PATTERNS.map(p => ({ id: p.id, severity: p.severity, fires: results[p.id] ? results[p.id].fires : false, evidence: results[p.id] ? results[p.id].evidence : null }));
  return { fired, all, audit: { total_patterns: PATTERNS.length, fired_count: fired.length, fired_ids: fired.map(f => f.id), facts_extracted: Object.keys(facts) } };
}

function round1(v) { return Math.round(v * 10) / 10; }
function dominantVoiceLabel(voiceSums) { const max = Math.max(voiceSums.g, voiceSums.m, voiceSums.k); if (max === voiceSums.g) return "GEM_SIS"; if (max === voiceSums.m) return "METANOIA"; return "KOYAL"; }

module.exports = { detectPatterns, extractSignatureFacts, PATTERNS };
