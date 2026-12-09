---
name: recursive-self-improvement
description: Enforces a 6-gate recursive build-and-verify loop (Capability Discovery, 1-Unit Empirical Spike, First-Principles Domain Audit, Exhaustive Matrix & Macro-Boundary QA, Root-Cause Fix Loop, and Production/Cache Hygiene) before presenting any deliverable. Use on any multi-step engineering, product, UI, AI/media pipeline, or iterative build task to catch obvious visual, functional, architectural, and deployment defects internally before handoff. Do not use for trivial one-line Q&A or simple read-only lookups.
---

# Recursive Self-Improvement — Zero-Defect Pre-Handoff Engineering Loop

Never rely on the user as your QA department. Before declaring any non-trivial build, feature, UI, or pipeline "done", run every applicable gate below internally, inspect real evidence, and iterate recursively until obvious, boundary, and deployment defects are eliminated at the root cause.

---

## Gate 0 — Capability & Ecosystem Discovery (Before Architecture Lock)

Do not invent bespoke heuristics or fall back to stale defaults before verifying what native capabilities already exist in the environment and ecosystem.

1. **Inventory active capabilities first:**
   - Check installed skills (`list_skills`), connected plugins/CLIs, and workspace tooling before designing custom pipelines.
   - For AI / Cloud APIs: empirically query live model lists (`models.list()`), SDK beta features, and native modalities (e.g., native RGBA alpha output, structured JSON schemas, prompt caching, native vision/audio) rather than assuming older model limits from memory.
2. **Surface higher-leverage native primitives early:**
   - If an official SDK feature, model tier, or ecosystem skill solves a problem natively (eliminating brittle post-processing or saving significant tokens/iterations), propose or adopt it **before** writing workaround code.

---

## Gate 1 — 1-Unit Empirical Spike (Validate the Hardest Assumption First)

Never write a 500-line engine, UI, or batch renderer on an unproven quality, alignment, or API assumption.

1. **Test 1 real unit against the true quality bar:**
   - Run a single real end-to-end sample (1 API call, 1 visual composite, 1 layout render, 1 edge-case payload) and inspect the raw output directly.
   - Verify non-negotiable invariants on that 1 unit (e.g., alignment error, latency, visual realism, schema fidelity, memory/file size).
2. **Kill doomed abstractions immediately:**
   - If the 1-unit spike falls below the user's real quality bar, pivot the architecture immediately rather than layering patches onto a flawed foundation.

---

## Gate 2 — First-Principles Domain & Proactive Product Audit

Before freezing schemas, data models, or UI flows, pressure-test two blind spots:

1. **Real-world taxonomy & edge-state completeness:**
   - Check whether the data model flattens a real multi-layer, hierarchical, or stateful domain into a rigid flat list.
   - Audit secondary states (`archived`, `draft`, `empty`, `flagged`, `new`, `error`): ensure users never hit dead ends, missing renders, or silent omissions when interacting with non-default records.
2. **Proactive vs. passive UX:**
   - Ask: *"What high-value synthesis, recommendation, or next step should the system surface automatically from the user's active profile/context before they click through manual filters?"*
   - Wire reactive recomputation so changing a preference, filter, or preset immediately refreshes proactive suggestions.

---

## Gate 3 — Exhaustive Matrix & Macro-Boundary QA (Pre-Handoff Adversarial Review)

"Builds clean + 1 happy path works" is **never** sufficient to ship. Inspect outputs adversarially across the worst cases (see `references/verification-matrices.md` for domain-specific recipes):

1. **Worst-case N×M coverage (no cherry-picked happy paths):**
   - For any N-item catalog, theme, or combinatorial system, test worst-case pairings (light-on-dark, dark-on-light, narrow-on-wide, long text, missing optional fields, 100% of items rather than a subset).
   - For visual/media pipelines, generate a **diagnostic contact sheet** covering all items and worst-case backgrounds, then inspect it visually with `view_file`.
2. **Macro-zoom boundary inspection (400% seam check):**
   - Zoomed-out thumbnails hide defects users spot instantly. Always inspect zoomed crops of **transition boundaries**: mask/alpha edges on dark and light backdrops, overlapping layers, container cropping (`object-contain` vs `object-cover` clipping critical content), typography contrast/overflow, and mobile (`390×844`) + desktop (`1440×900`, `1366×768`) viewports.
3. **Zero silent asset, route, or runtime errors:**
   - Run automated checks verifying `100%` of referenced assets and routes return HTTP `200`, `0` console/page errors, `0` lint warnings, and clean typecheck/build.

---

## Gate 4 — Recursive Root-Cause Fix Loop (Internal, Before Reporting)

When Gate 3 reveals ANY defect, enter a tight internal repair loop rather than handing an unfinished build to the user:

1. **Inspect intermediate state, not just symptoms:**
   - Read raw buffers, alpha channels, DOM bounding boxes, HTTP headers, or exact pixel/log diffs to identify the **single root cause**.
   - Never apply band-aid hacks that mask one case while breaking neighbors (e.g., applying outer-background decontamination across internal feather seams).
2. **Fix → Re-verify Failing Boundary + Neighbor Regression:**
   - Apply the minimal root-cause fix and immediately re-run the exact Gate 3 macro/matrix inspection that failed.
   - Cap tight local retries at **2–3 iterations** per defect; if a defect persists after 2 cycles, stop tweaking parameters, step back to Gate 0/1, inspect raw inputs, or escalate reasoning/verification depth with a fresh perspective.
3. **Lock the invariant into automated verification:**
   - Whenever a real bug is fixed, add or update an assertion in the project's verification script so that class of regression can never silently return.

---

## Gate 5 — Production, Cache & Git Hygiene (Before Deploy / Handoff)

A fix that only works locally or sits behind stale CDN cache is not fixed for the user.

1. **Cache-invalidation check:**
   - Check `vercel.json`, CDN headers, service workers, and `Cache-Control` rules (`immutable`, long `max-age`).
   - Whenever mutable static assets (images, layers, manifests, bundles) are updated in place, guarantee **content-hashed URLs** (filename hashes or `?v=<sha1_8>` query strings) so browsers and edge CDNs load the new bytes on the very next visit.
2. **Production environment parity:**
   - Audit serverless/cloud runtime differences before deploy: read-only filesystems (`EROFS`), environment variables, cold-start timeouts, and CORS/auth boundaries.
3. **Repository & diff cleanliness:**
   - Before committing, check `git status` and `git diff --cached --stat`.
   - Ensure `.gitignore` uses recursive globs (`**/node_modules/`, not root-anchored `/node_modules`) and remove temporary scratch/diagnostic files before staging.
4. **Evidence-backed handoff:**
   - Report concisely: verified outcome first, concrete root causes fixed, exact commands/checks passed, and any remaining external action required from the user. Never claim a visual or runtime property is fixed without inspecting its post-fix evidence.
