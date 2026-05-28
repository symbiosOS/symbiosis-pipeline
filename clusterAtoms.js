/* ============================================================================
 * clusterAtoms.js -- Step 4 atom-level graph clustering with SMRT diagnostics
 * ----------------------------------------------------------------------------
 * Filed: April 23, 2026
 * Pairs with: detectAtomEdges.js (input), MATH_REFERENCE.js (primitives)
 *
 * PURPOSE
 *   Cluster atoms by their edge graph, not by their raw vectors. The graph
 *   carries three signal types (sibling/cosine/convergence) that feed a
 *   weighted merge. Output: variable-count atom-clusters that are richer
 *   than framework-bundles (which are coarse-grained groupings of whole frameworks).
 *
 * EDGE TYPE WEIGHTS (default -- operator-tunable)
 *   sibling:      1.00   (deterministic co-emission, near-mandatory together)
 *   cosine:       0.60   (vector similarity, soft signal)
 *   convergence:  0.80   (semantic text-overlap, operator-curated by threadmap)
 *
 * SMRT DIAGNOSTICS PER CLUSTER (the recursion data layer)
 *   Each cluster output carries:
 *     - derivation_basis_distribution: count by basis tag
 *     - canonical_ratio: % atoms with phase_spec_canonical basis
 *     - centroid_sc: average sc vector across members
 *     - centroid_kgm: average kgm distribution
 *     - framework_spread: count of distinct frameworks in cluster
 *     - registry_revision_candidates: atoms with sc far from centroid
 *     - internal_entropy: shannon entropy of basis distribution within cluster
 * ==========================================================================*/

"use strict";

const M = require("./MATH_REFERENCE.js");

const DEFAULT_EDGE_WEIGHTS = {
  sibling:     1.00,
  cosine:      0.40,
  convergence: 0.80,
};

const DEFAULT_AFFINITY_THRESHOLD = 1.00;
const REVISION_CANDIDATE_DISTANCE = 0.25;
const TARGET_MIN_CLUSTERS = 5;
const TARGET_MAX_CLUSTERS = 12;
const EXCLUDED_FRAMEWORKS = new Set(["c3nce", "voice_journey"]);

function buildAdjacency(edges, edgeWeights) {
  edgeWeights = edgeWeights || DEFAULT_EDGE_WEIGHTS;
  const adj = {};
  const _add = (a, b, w) => {
    if (!adj[a]) adj[a] = {};
    adj[a][b] = (adj[a][b] || 0) + w;
  };
  for (const e of edges) {
    const w = (edgeWeights[e.type] || 0) * (e.weight || 1);
    if (w === 0) continue;
    _add(e.source, e.target, w);
    _add(e.target, e.source, w);
  }
  return adj;
}

function clusterAffinity(c1, c2, adj) {
  let total = 0;
  const memberSet2 = new Set(c2.members);
  for (const a of c1.members) {
    const neighbors = adj[a] || {};
    for (const b of Object.keys(neighbors)) {
      if (memberSet2.has(b)) total += neighbors[b];
    }
  }
  const denom = Math.max(1, Math.min(c1.members.length, c2.members.length));
  return total / denom;
}

function buildClusterDiagnostics(cluster, atomLookup) {
  const memberAtoms = cluster.members.map(id => atomLookup[id]).filter(Boolean);
  if (memberAtoms.length === 0) return { atom_count: 0, error: "no atoms" };

  const basisDist = {};
  for (const a of memberAtoms) {
    const b = a.derivation_basis || "(none)";
    basisDist[b] = (basisDist[b] || 0) + 1;
  }
  const total = memberAtoms.length;
  const canonicalRatio = (basisDist.phase_spec_canonical || 0) / total;
  const v1Ratio = (basisDist.operator_judgment_v1 || 0) / total;
  const v2Ratio = (basisDist.operator_judgment_v2 || 0) / total;
  const derivedRatio = (basisDist.derived_from_class || 0) / total;

  const sc_vectors = memberAtoms.map(a => a.sc || {}).filter(v => Object.keys(v).length > 0);
  const centroid_sc = M.averageVectors(sc_vectors);
  const kgm_vectors = memberAtoms.map(a => a.kgm || {}).filter(v => Object.keys(v).length > 0);
  const centroid_kgm = M.averageVectors(kgm_vectors);

  const km = centroid_kgm.k || 0, gm = centroid_kgm.g || 0, mm = centroid_kgm.m || 0;
  const max = Math.max(km, gm, mm);
  const dominant_voice = max === gm ? "GEM_SIS" : max === mm ? "METANOIA" : "KOYAL";

  const frameworks = {};
  for (const a of memberAtoms) frameworks[a.source_framework] = (frameworks[a.source_framework] || 0) + 1;

  const candidates = [];
  for (const a of memberAtoms) {
    const dist = 1 - M.cosineSimilarity(a.sc || {}, centroid_sc);
    if (dist > REVISION_CANDIDATE_DISTANCE) {
      candidates.push({ atom_id: a.id, distance: dist, derivation_basis: a.derivation_basis, source_framework: a.source_framework });
    }
  }
  candidates.sort((x, y) => y.distance - x.distance);

  const internal_entropy = M.shannonEntropy(basisDist);
  const normalized_entropy = M.normalizedEntropy(basisDist);

  return {
    atom_count: total,
    framework_count: Object.keys(frameworks).length,
    framework_distribution: frameworks,
    is_cross_framework: Object.keys(frameworks).length > 1,
    derivation_basis_distribution: basisDist,
    canonical_ratio: canonicalRatio,
    operator_judgment_v1_ratio: v1Ratio,
    operator_judgment_v2_ratio: v2Ratio,
    derived_from_class_ratio: derivedRatio,
    centroid_sc, centroid_kgm,
    dominant_voice,
    registry_revision_candidates: candidates,
    revision_priority: v1Ratio,
    internal_entropy_bits: internal_entropy,
    internal_entropy_normalized: normalized_entropy,
  };
}

function computeThreeScaleEntropy(atoms, clusters) {
  const scales = {};
  const atomTypeCounts = {};
  for (const a of atoms) atomTypeCounts[a.atom_type] = (atomTypeCounts[a.atom_type] || 0) + 1;
  scales.atom_type = { distribution: atomTypeCounts, entropy_bits: M.shannonEntropy(atomTypeCounts), normalized_entropy: M.normalizedEntropy(atomTypeCounts), bin_count: Object.keys(atomTypeCounts).length };
  const frameworkCounts = {};
  for (const a of atoms) frameworkCounts[a.source_framework] = (frameworkCounts[a.source_framework] || 0) + 1;
  scales.framework = { distribution: frameworkCounts, entropy_bits: M.shannonEntropy(frameworkCounts), normalized_entropy: M.normalizedEntropy(frameworkCounts), bin_count: Object.keys(frameworkCounts).length };
  if (clusters && clusters.length > 0) {
    const clusterCounts = {};
    for (const c of clusters) clusterCounts[c.id] = c.members.length;
    scales.cluster = { distribution: clusterCounts, entropy_bits: M.shannonEntropy(clusterCounts), normalized_entropy: M.normalizedEntropy(clusterCounts), bin_count: clusters.length };
  }
  return scales;
}

function clusterAtoms(atoms, edges, opts) {
  opts = opts || {};
  let threshold = opts.affinityThreshold == null ? DEFAULT_AFFINITY_THRESHOLD : opts.affinityThreshold;
  const edgeWeights = opts.edgeWeights || DEFAULT_EDGE_WEIGHTS;
  let calibrationLog = null;

  if (opts.autoCalibrate) {
    const minC = opts.targetMin || TARGET_MIN_CLUSTERS;
    const maxC = opts.targetMax || TARGET_MAX_CLUSTERS;
    calibrationLog = { sweep: [], chosen: null, target_min: minC, target_max: maxC };
    const candidates = [0.10, 0.20, 0.30, 0.50, 0.75, 1.0, 1.5, 2.0, 3.0, 5.0];
    let chosen = null;
    for (const t of candidates) {
      const trial = clusterAtoms(atoms, edges, { affinityThreshold: t, edgeWeights, autoCalibrate: false, _quiet: true });
      calibrationLog.sweep.push({ threshold: t, cluster_count: trial.clusters.length });
      if (chosen === null && trial.clusters.length >= minC && trial.clusters.length <= maxC) chosen = t;
    }
    if (chosen === null) { chosen = DEFAULT_AFFINITY_THRESHOLD; calibrationLog.note = "no candidate produced target cluster count; defaulting"; }
    threshold = chosen;
    calibrationLog.chosen = chosen;
  }

  const eligible = atoms.filter(a => !EXCLUDED_FRAMEWORKS.has(a.source_framework));
  const excluded = atoms.filter(a => EXCLUDED_FRAMEWORKS.has(a.source_framework));
  const eligibleSet = new Set(eligible.map(a => a.id));
  const eligibleEdges = edges.filter(e => eligibleSet.has(e.source) && eligibleSet.has(e.target));
  const adj = buildAdjacency(eligibleEdges, edgeWeights);

  let clusters = eligible.map(a => ({ id: a.id, members: [a.id] }));
  const initialCount = clusters.length;
  const mergeHistory = [];
  let iter = 0;
  const MAX_ITER = atoms.length * 2;

  while (clusters.length > 1 && iter < MAX_ITER) {
    iter++;
    let bestI = -1, bestJ = -1, bestAff = -Infinity;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const aff = clusterAffinity(clusters[i], clusters[j], adj);
        if (aff > bestAff) { bestAff = aff; bestI = i; bestJ = j; }
      }
    }
    if (bestAff < threshold) break;
    if (bestI < 0) break;
    if (mergeHistory.length < 50) mergeHistory.push({ step: mergeHistory.length + 1, affinity: bestAff, size_a: clusters[bestI].members.length, size_b: clusters[bestJ].members.length });
    const merged = { id: "atom_cluster_pending", members: [...clusters[bestI].members, ...clusters[bestJ].members] };
    const next = [];
    for (let k = 0; k < clusters.length; k++) { if (k !== bestI && k !== bestJ) next.push(clusters[k]); }
    next.push(merged);
    clusters = next;
  }

  clusters.sort((a, b) => b.members.length - a.members.length);
  clusters.forEach((c, i) => { c.id = "atom_cluster_" + (i + 1); });

  const atomLookup = {};
  for (const a of atoms) atomLookup[a.id] = a;

  for (const c of clusters) { c.diagnostics = buildClusterDiagnostics(c, atomLookup); c.member_count = c.members.length; }

  const scales = computeThreeScaleEntropy(atoms, clusters);
  const singletons = clusters.filter(c => c.members.length === 1).length;
  const cross_framework_clusters = clusters.filter(c => c.diagnostics.is_cross_framework).length;
  const revision_priority_ranking = clusters.map(c => ({ id: c.id, atom_count: c.member_count, v1_ratio: c.diagnostics.operator_judgment_v1_ratio, candidates_count: c.diagnostics.registry_revision_candidates.length })).sort((a, b) => b.v1_ratio - a.v1_ratio);

  const audit = {
    initial_atom_count: atoms.length,
    eligible_atom_count: initialCount,
    excluded_atom_count: excluded.length,
    excluded_frameworks: [...EXCLUDED_FRAMEWORKS],
    final_cluster_count: clusters.length,
    singleton_count: singletons,
    cross_framework_cluster_count: cross_framework_clusters,
    threshold_used: threshold,
    threshold_source: opts.autoCalibrate ? "auto_calibrate" : (opts.affinityThreshold == null ? "default" : "operator_override"),
    edge_weights: edgeWeights,
    merges_performed: iter,
    calibration_log: calibrationLog,
    revision_priority_ranking_top5: revision_priority_ranking.slice(0, 5),
    three_scale_entropy: scales,
  };

  return { clusters, audit, mergeHistory, scales };
}

module.exports = { clusterAtoms, buildAdjacency, clusterAffinity, buildClusterDiagnostics, computeThreeScaleEntropy, DEFAULT_EDGE_WEIGHTS, DEFAULT_AFFINITY_THRESHOLD, REVISION_CANDIDATE_DISTANCE, TARGET_MIN_CLUSTERS, TARGET_MAX_CLUSTERS };
