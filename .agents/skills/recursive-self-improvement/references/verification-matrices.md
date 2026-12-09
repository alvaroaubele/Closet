# Domain Verification Matrices & Adversarial QA Playbooks

Load this reference during **Gate 3 (Exhaustive Matrix & Macro-Boundary QA)** and **Gate 5 (Production Hygiene)** to choose concrete, runnable checks matched to the project type.

---

## 1. Visual Web Apps & UIs

| Check | Concrete Method | Common Defects Caught |
| :--- | :--- | :--- |
| **Multi-viewport layout** | Capture real Playwright screenshots at `1440×900`, `1366×768` (short laptop), and `390×844` (mobile) | Cropped media (`object-cover` cutting off heads/feet/charts), overflowing headlines, cramped mobile columns, hidden nav bars |
| **Pixel-level contrast** | Compute WCAG 2.1 contrast on actual rendered pixels behind text/buttons (`>= 4.5:1` body, `>= 3.0:1` display) | Text crossing bright/dark photo horizons, pale buttons with harsh border variance, low-contrast muted labels |
| **Interactive state coverage** | Exercise empty, loading, error, archived/flagged, and preset-switched states | Dead ends on non-default records, stale derived state, React `setState`-in-effect lint violations |
| **Runtime & asset health** | Assert `0` browser console errors, `0` failed network requests, and HTTP `200` on 100% of manifest/catalog asset URLs | Broken relative paths, missing thumbnails, unversioned renamed assets |

---

## 2. Image, Media & Layered Compositing Pipelines

| Check | Concrete Method | Common Defects Caught |
| :--- | :--- | :--- |
| **1-unit alignment & fidelity spike** | Measure pixel shift (`dx, dy`) and face/landmark MAE on 1 sample before batch-rendering `N` items | Model drift (wrong model tier), framing zoom, aspect-ratio distortion |
| **Exhaustive N×M contact sheet** | Render a composite grid of **all `N` items** against both **darkest and lightest** backgrounds/partners; visually inspect via `view_file` | Missing/unrendered items, inconsistent crop/tuck conventions, folded/glitched source plates, asymmetric hems |
| **400% macro seam crops** | Crop `300×250` windows strictly around every transition zone (alpha borders, joints, collars, hems, overlaps) and inspect via `view_file` | Color-decontamination halos on internal seams, dark anti-aliasing dots along cutouts, phantom bleed-through from lower layers |
| **Raw alpha-channel inspection** | Render isolated layers over solid magenta (`#FF00FF`) + inspect grayscale alpha channel directly | Unintentional semi-transparent holes in bright highlights, jagged flood-fill bites, unanchored floating fragments |

---

## 3. APIs, Backends & Serverless Deployments

| Check | Concrete Method | Common Defects Caught |
| :--- | :--- | :--- |
| **Live capability probe** | Query provider model/feature APIs before hardcoding model IDs or flags | Deprecated parameters (`temperature`/`top_p` on Gemini 4), wrong model capabilities, unsupported beta flags |
| **Read-only FS & env parity** | Test write paths with read-only simulation (`VERCEL=1` / `EROFS`) and missing optional env vars | Production crashes on `fs.writeFile`, ungraceful fallbacks when keys are absent |
| **CRUD & schema contract** | Run full `POST → GET → PATCH → DELETE` roundtrip against live production server (`next start` / prod binary) | Validation drift, broken query-param parsing, stale mock assertions |
| **CDN & browser cache check** | Audit `Cache-Control` headers (`immutable` / long `max-age`) vs asset URLs; enforce SHA-1/content-hash versioning (`?v=<hash>`) | Users seeing pre-fix cached images/files after a successful deploy |

---

## 4. Escalation Rubric (When a Gate Fails Twice)

1. **Cycle 1 failure:** Inspect intermediate artifact/buffer directly (raw alpha, network response, DOM rect, git diff) and fix the root cause.
2. **Cycle 2 failure on same issue:** Stop parameter-tweaking. Question the underlying primitive (return to **Gate 0 Capability Discovery** or **Gate 1 Spike**) — e.g., swap heuristic masking for native RGBA output, or swap an unstable model for a pixel-locked model.
3. **Coupled / subtle failures:** Run a fresh-context adversarial verifier (independent subagent or automated script) that only inspects the live rendered output without seeing the author's assumptions.
