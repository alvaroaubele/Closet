"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Layers, Sparkles, X } from "lucide-react";
import type { BodyProfile, Garment, StyleProfile } from "@/lib/schema";
import type { DollLayersManifest } from "@/lib/storage";

interface AtelierParallaxExperienceProps {
  garments: Garment[];
  style: StyleProfile;
  body: BodyProfile;
  dollLayers: DollLayersManifest;
}

const TRACK_VH = 760;

const STAGE_OUTFITS = [
  {
    id: "minimal-black",
    label: "Polera Negra + Arena",
    topId: "b1-08",
    bottomId: "b1-10",
    shoeId: "b2-01",
  },
  {
    id: "salmon-charcoal",
    label: "Salmón + Carbón",
    topId: "b3-03",
    bottomId: "b3-04",
    shoeId: "b2-05",
  },
  {
    id: "shirt-navy",
    label: "Camisa Blanca + Marino",
    topId: "b3-16",
    bottomId: "b3-06",
    shoeId: "b2-04",
  },
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutSine(t: number): number {
  const c = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function rangeProgress(p: number, start: number, end: number): number {
  return clamp((p - start) / Math.max(1e-6, end - start), 0, 1);
}

export function AtelierParallaxExperience({
  garments,
  style,
  body,
  dollLayers,
}: AtelierParallaxExperienceProps) {
  const [ready, setReady] = useState(false);
  const [stageOutfitIdx, setStageOutfitIdx] = useState(1);
  const [showMidLayer, setShowMidLayer] = useState(true);

  const loaderRef = useRef<HTMLDivElement | null>(null);
  const capsuleDialogRef = useRef<HTMLDialogElement | null>(null);
  const paletteDialogRef = useRef<HTMLDialogElement | null>(null);

  // Direct DOM refs for 60fps pure scroll-driven transforms (zero React re-renders on scroll)
  const headerRef = useRef<HTMLElement | null>(null);
  const s1Ref = useRef<HTMLDivElement | null>(null);
  const s1SceneRef = useRef<HTMLImageElement | null>(null);
  const s1TitleRef = useRef<HTMLDivElement | null>(null);
  const s1AvatarRef = useRef<HTMLDivElement | null>(null);
  const s1NearRef = useRef<HTMLImageElement | null>(null);

  const s2Ref = useRef<HTMLDivElement | null>(null);
  const s2SceneRef = useRef<HTMLImageElement | null>(null);
  const s2MidRef = useRef<HTMLImageElement | null>(null);
  const s2NearRef = useRef<HTMLImageElement | null>(null);
  const s2CopyRef = useRef<HTMLDivElement | null>(null);

  const s3Ref = useRef<HTMLDivElement | null>(null);
  const s3SceneRef = useRef<HTMLImageElement | null>(null);
  const s3MidRef = useRef<HTMLDivElement | null>(null);
  const s3NearRef = useRef<HTMLImageElement | null>(null);
  const s3CopyRef = useRef<HTMLDivElement | null>(null);

  const s4Ref = useRef<HTMLDivElement | null>(null);
  const s4SceneRef = useRef<HTMLImageElement | null>(null);
  const s4MidRef = useRef<HTMLImageElement | null>(null);
  const s4NearRef = useRef<HTMLImageElement | null>(null);
  const s4CopyRef = useRef<HTMLDivElement | null>(null);

  const s5Ref = useRef<HTMLDivElement | null>(null);
  const s5SceneRef = useRef<HTMLImageElement | null>(null);
  const s5MidRef = useRef<HTMLImageElement | null>(null);
  const s5NearRef = useRef<HTMLImageElement | null>(null);
  const s5CopyRef = useRef<HTMLDivElement | null>(null);

  const wipeColRef = useRef<HTMLImageElement | null>(null);
  const doorLeftRef = useRef<HTMLImageElement | null>(null);
  const doorRightRef = useRef<HTMLImageElement | null>(null);

  const stateRef = useRef({
    targetP: 0,
    currentP: 0,
    px: 0,
    py: 0,
    targetPx: 0,
    targetPy: 0,
    reducedMotion: false,
    isScreenshot: false,
  });

  const activeOutfit = STAGE_OUTFITS[stageOutfitIdx % STAGE_OUTFITS.length];
  const totalCombos =
    Object.keys(dollLayers.top).length *
    (Object.keys(dollLayers.mid).length + 1) *
    (Object.keys(dollLayers.outer).length + 1) *
    Object.keys(dollLayers.bottom).length *
    Object.keys(dollLayers.shoe).length;

  const activeGarmentCount = garments.filter(
    (g) => g.status === "active" && g.subcategory !== "underwear"
  ).length;

  const applyFrame = useCallback((p: number, px: number, py: number, reduced: boolean) => {
    const mx = reduced ? 0 : px;
    const my = reduced ? 0 : py;

    // Corner Header: completely hidden at p = 0, revealed cleanly after scrolling begins
    const hdr = headerRef.current;
    if (hdr) {
      const hAlpha = rangeProgress(p, 0.04, 0.09);
      hdr.style.opacity = String(hAlpha);
      hdr.style.visibility = hAlpha > 0.02 ? "visible" : "hidden";
      hdr.style.pointerEvents = hAlpha > 0.5 ? "auto" : "none";
      if (hAlpha <= 0.02) {
        hdr.setAttribute("inert", "");
      } else {
        hdr.removeAttribute("inert");
      }
    }

    // Transition windows (strictly one-way, zero pre-wipe flashes)
    // T1 (Ch1 -> Ch2): p 0.14..0.22 via solid travertine column sweep right->left
    const t1 = rangeProgress(p, 0.14, 0.22);
    // T2 (Ch2 -> Ch3): p 0.38..0.46 via solid travertine column sweep right->left
    const t2 = rangeProgress(p, 0.38, 0.46);
    // T3 (Ch3 -> Ch4): p 0.62..0.72 via symmetrical smoked-oak doors closing (0..0.5) & parting (0.5..1)
    const t3 = rangeProgress(p, 0.62, 0.72);
    // T4 (Ch4 -> Ch5): p 0.84..0.93 via symmetrical smoked-oak doors closing & parting
    const t4 = rangeProgress(p, 0.84, 0.93);

    // Column spine solid X band verified via inspect-alpha: 41.09% .. 57.47% (center = 49.3%)
    // Moving column from +72% (off right) to -72% (off left) sweeps spine cleanly across 100% -> 0%
    const col1Visible = t1 > 0 && t1 < 1;
    const col2Visible = t2 > 0 && t2 < 1;
    const colActiveT = col1Visible ? t1 : col2Visible ? t2 : -1;
    const colTxPct = colActiveT >= 0 ? 72 - easeInOutSine(colActiveT) * 144 : 120;
    const wipeEdgePct = clamp(50 + colTxPct, 0, 100);

    if (wipeColRef.current) {
      const vis = colActiveT >= 0;
      wipeColRef.current.style.visibility = vis ? "visible" : "hidden";
      wipeColRef.current.style.transform = vis
        ? `translate3d(${colTxPct.toFixed(3)}%, 0, 0) scale(1.06)`
        : "translate3d(120%, 0, 0)";
    }

    // Symmetrical smoked-oak doors for T3 and T4
    // Each door flank is 28% wide on outer edges; translating inward +25% / -25% with scaleX(1.85) closes 100%
    const doorT = t3 > 0 && t3 < 1 ? t3 : t4 > 0 && t4 < 1 ? t4 : -1;
    let doorClose = 0;
    if (doorT >= 0) {
      doorClose =
        doorT < 0.48
          ? easeInOutSine(doorT / 0.48)
          : doorT <= 0.54
          ? 1
          : 1 - easeInOutSine((doorT - 0.54) / 0.46);
    }
    if (doorLeftRef.current && doorRightRef.current) {
      const dVis = doorT >= 0 && doorClose > 0.005;
      doorLeftRef.current.style.visibility = dVis ? "visible" : "hidden";
      doorRightRef.current.style.visibility = dVis ? "visible" : "hidden";
      if (dVis) {
        const shift = (1 - doorClose) * 56;
        doorLeftRef.current.style.transform = `translate3d(${(-shift).toFixed(3)}%, 0, 0) scale(1.82, 1.14)`;
        doorRightRef.current.style.transform = `translate3d(${shift.toFixed(3)}%, 0, 0) scale(1.82, 1.14)`;
      }
    }

    // ─── CHAPTER 1: OPENING COVER (p = 0.00 .. 0.22) ───
    const s1Active = p < 0.22;
    if (s1Ref.current) {
      s1Ref.current.style.visibility = s1Active ? "visible" : "hidden";
      if (s1Active) {
        const lp = rangeProgress(p, 0, 0.16);
        const zoom = reduced ? 1.06 : 1.06 + lp * 0.06;
        if (s1SceneRef.current) {
          s1SceneRef.current.style.transform = `translate3d(${(-mx * 10).toFixed(1)}px, ${(-my * 6 - lp * 12).toFixed(1)}px, 0) scale(${zoom.toFixed(4)})`;
        }
        if (s1TitleRef.current) {
          const titleFade = 1 - easeOutCubic(rangeProgress(p, 0.035, 0.12));
          const titleY = reduced ? 0 : -lp * 75;
          s1TitleRef.current.style.opacity = String(titleFade);
          s1TitleRef.current.style.transform = `translate3d(${(mx * 6).toFixed(1)}px, ${(titleY + my * 4).toFixed(1)}px, 0)`;
        }
        if (s1AvatarRef.current) {
          const avY = reduced ? 0 : lp * 44;
          const avScale = reduced ? 1 : 1 + lp * 0.08;
          s1AvatarRef.current.style.transform = `translate3d(${(mx * 11).toFixed(1)}px, ${(avY + my * 5).toFixed(1)}px, 0) scale(${avScale.toFixed(4)})`;
        }
        if (s1NearRef.current) {
          const nearScale = reduced ? 1.04 : 1.04 + lp * 0.24;
          s1NearRef.current.style.transform = `translate3d(${(mx * 22).toFixed(1)}px, ${(my * 11).toFixed(1)}px, 0) scale(${nearScale.toFixed(4)})`;
        }
      }
    }

    // ─── CHAPTER 2: ARQUITECTURA DEL NEUTRO (p = 0.14 .. 0.46) ───
    const s2Active = p >= 0.14 && p < 0.46;
    if (s2Ref.current) {
      s2Ref.current.style.visibility = s2Active ? "visible" : "hidden";
      if (s2Active) {
        // Strict clip-path inside column spine during T1, full frame after
        s2Ref.current.style.clipPath =
          t1 > 0 && t1 < 1 ? `inset(0 0 0 ${wipeEdgePct.toFixed(2)}%)` : "none";
        const lp = rangeProgress(p, 0.2, 0.4);
        if (s2SceneRef.current) {
          const tx = reduced ? 0 : -lp * 2.2;
          s2SceneRef.current.style.transform = `translate3d(${(tx - mx * 0.6).toFixed(2)}%, ${(-my * 0.4).toFixed(2)}%, 0) scale(1.09)`;
        }
        if (s2MidRef.current) {
          const tx = reduced ? 0 : (0.5 - lp) * 3.8;
          s2MidRef.current.style.transform = `translate3d(${(tx + mx * 0.8).toFixed(2)}%, ${(my * 0.4).toFixed(2)}%, 0) scale(1.04)`;
        }
        if (s2NearRef.current) {
          const tx = reduced ? 0 : (0.5 - lp) * 7.5;
          s2NearRef.current.style.transform = `translate3d(${(tx + mx * 1.6).toFixed(2)}%, ${(my * 0.8).toFixed(2)}%, 0) scale(1.06)`;
        }
        if (s2CopyRef.current) {
          const copyIn = easeOutCubic(rangeProgress(p, 0.2, 0.26));
          const copyOut = 1 - easeOutCubic(rangeProgress(p, 0.37, 0.41));
          const op = Math.min(copyIn, copyOut);
          s2CopyRef.current.style.opacity = String(op);
          s2CopyRef.current.style.pointerEvents = op > 0.6 ? "auto" : "none";
          s2CopyRef.current.style.transform = reduced
            ? "none"
            : `translate3d(0, ${((1 - copyIn) * 24).toFixed(1)}px, 0)`;
        }
      }
    }

    // ─── CHAPTER 3: PROBADOR MODULAR 3 CAPAS (p = 0.38 .. 0.67) ───
    const s3Active = p >= 0.38 && p < 0.675;
    if (s3Ref.current) {
      s3Ref.current.style.visibility = s3Active ? "visible" : "hidden";
      if (s3Active) {
        s3Ref.current.style.clipPath =
          t2 > 0 && t2 < 1 ? `inset(0 0 0 ${wipeEdgePct.toFixed(2)}%)` : "none";
        const lp = rangeProgress(p, 0.45, 0.64);
        if (s3SceneRef.current) {
          const tx = reduced ? 0 : -lp * 2.0;
          s3SceneRef.current.style.transform = `translate3d(${(tx - mx * 0.6).toFixed(2)}%, ${(-my * 0.35).toFixed(2)}%, 0) scale(1.09)`;
        }
        if (s3MidRef.current) {
          const tx = reduced ? 0 : (0.5 - lp) * 3.0;
          s3MidRef.current.style.transform = `translate3d(${(tx + mx * 0.9).toFixed(2)}%, ${(my * 0.4).toFixed(2)}%, 0)`;
        }
        if (s3NearRef.current) {
          const tx = reduced ? 0 : (0.5 - lp) * 6.5;
          s3NearRef.current.style.transform = `translate3d(${(tx + mx * 1.7).toFixed(2)}%, ${(my * 0.7).toFixed(2)}%, 0) scale(1.06)`;
        }
        if (s3CopyRef.current) {
          const copyIn = easeOutCubic(rangeProgress(p, 0.44, 0.5));
          const copyOut = 1 - easeOutCubic(rangeProgress(p, 0.61, 0.65));
          const op = Math.min(copyIn, copyOut);
          s3CopyRef.current.style.opacity = String(op);
          s3CopyRef.current.style.pointerEvents = op > 0.6 ? "auto" : "none";
          s3CopyRef.current.style.transform = reduced
            ? "none"
            : `translate3d(0, ${((1 - copyIn) * 24).toFixed(1)}px, 0)`;
        }
      }
    }

    // ─── CHAPTER 4: INVERSIÓN INTELIGENTE 46 EU (p = 0.67 .. 0.89) ───
    // Swaps cleanly behind closed smoked-oak doors at p = 0.67!
    const s4Active = p >= 0.67 && p < 0.89;
    if (s4Ref.current) {
      s4Ref.current.style.visibility = s4Active ? "visible" : "hidden";
      if (s4Active) {
        const lp = rangeProgress(p, 0.71, 0.85);
        if (s4SceneRef.current) {
          const tx = reduced ? 0 : -lp * 2.0;
          s4SceneRef.current.style.transform = `translate3d(${(tx - mx * 0.6).toFixed(2)}%, ${(-my * 0.35).toFixed(2)}%, 0) scale(1.09)`;
        }
        if (s4MidRef.current) {
          // Grounded firmly into bottom-right (+7% Y, +3% X) so zero floating gap
          const tx = 3 + (reduced ? 0 : (0.5 - lp) * 3.5);
          s4MidRef.current.style.transform = `translate3d(${(tx + mx * 0.9).toFixed(2)}%, ${(7.5 + my * 0.4).toFixed(2)}%, 0) scale(1.08)`;
        }
        if (s4NearRef.current) {
          const tx = reduced ? 0 : (0.5 - lp) * 6.5;
          s4NearRef.current.style.transform = `translate3d(${(tx + mx * 1.6).toFixed(2)}%, ${(my * 0.7).toFixed(2)}%, 0) scale(1.06)`;
        }
        if (s4CopyRef.current) {
          const copyIn = easeOutCubic(rangeProgress(p, 0.7, 0.75));
          const copyOut = 1 - easeOutCubic(rangeProgress(p, 0.83, 0.86));
          const op = Math.min(copyIn, copyOut);
          s4CopyRef.current.style.opacity = String(op);
          s4CopyRef.current.style.pointerEvents = op > 0.6 ? "auto" : "none";
          s4CopyRef.current.style.transform = reduced
            ? "none"
            : `translate3d(0, ${((1 - copyIn) * 24).toFixed(1)}px, 0)`;
        }
      }
    }

    // ─── CHAPTER 5: FINALE (p = 0.885 .. 1.00) ───
    // Swaps behind closed doors at p = 0.885!
    const s5Active = p >= 0.885;
    if (s5Ref.current) {
      s5Ref.current.style.visibility = s5Active ? "visible" : "hidden";
      if (s5Active) {
        const lp = rangeProgress(p, 0.91, 1.0);
        if (s5SceneRef.current) {
          const sc = reduced ? 1.06 : 1.06 + lp * 0.05;
          s5SceneRef.current.style.transform = `translate3d(${(-mx * 0.7).toFixed(2)}%, ${(-my * 0.4).toFixed(2)}%, 0) scale(${sc.toFixed(4)})`;
        }
        if (s5MidRef.current) {
          const ty = reduced ? 2 : 3 - lp * 2.5;
          s5MidRef.current.style.transform = `translate3d(${(mx * 0.8).toFixed(2)}%, ${(ty + my * 0.5).toFixed(2)}%, 0) scale(1.05)`;
        }
        if (s5NearRef.current) {
          const sc = reduced ? 1.04 : 1.04 + lp * 0.08;
          s5NearRef.current.style.transform = `translate3d(${(mx * 1.7).toFixed(2)}%, ${(my * 0.8).toFixed(2)}%, 0) scale(${sc.toFixed(4)})`;
        }
        if (s5CopyRef.current) {
          const copyIn = easeOutCubic(rangeProgress(p, 0.92, 0.96));
          s5CopyRef.current.style.opacity = String(copyIn);
          s5CopyRef.current.style.pointerEvents = copyIn > 0.6 ? "auto" : "none";
          s5CopyRef.current.style.transform = reduced
            ? "none"
            : `translate3d(0, ${((1 - copyIn) * 20).toFixed(1)}px, 0)`;
        }
      }
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramP = params.get("p");
    const isShot = params.get("screenshot") === "1";
    const reducedParam = params.get("reducedMotion") === "1";
    const prefersReduced =
      reducedParam ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

    stateRef.current.reducedMotion = prefersReduced;
    stateRef.current.isScreenshot = isShot;
    if (isShot && loaderRef.current) {
      loaderRef.current.style.display = "none";
    }

    if (paramP !== null) {
      const parsed = clamp(Number(paramP), 0, 1);
      if (Number.isFinite(parsed)) {
        stateRef.current.targetP = parsed;
        stateRef.current.currentP = parsed;
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        window.scrollTo(0, parsed * maxScroll);
      }
    }

    applyFrame(stateRef.current.currentP, 0, 0, prefersReduced);

    // Boot readiness: wait for Beat-0 images + fonts, then mark #screenshot-ready
    const beat0Urls = [
      "/images/parallax/s1-scene-3840.webp",
      "/images/parallax/s1-near-3840.webp",
    ];
    let cancelled = false;

    const finishBoot = async () => {
      try {
        await Promise.all([
          document.fonts?.ready,
          ...beat0Urls.map(
            (src) =>
              new Promise<void>((resolve) => {
                const img = new Image();
                img.onload = () => resolve();
                img.onerror = () => resolve();
                img.src = src;
                if (img.complete && img.naturalWidth > 0) resolve();
              })
          ),
        ]);
      } catch {
        // continue gracefully
      }
      if (cancelled) return;
      setReady(true);

      // In screenshot mode, wait 2 rAF frames after rendering target p then signal readiness
      requestAnimationFrame(() => {
        applyFrame(stateRef.current.currentP, 0, 0, stateRef.current.reducedMotion);
        requestAnimationFrame(() => {
          if (!cancelled) {
            document.body.id = "screenshot-ready";
          }
        });
      });

      // Warm-decode offscreen 4K layers asynchronously after Beat 0 boots
      if (!isShot) {
        const offscreen = [
          "/images/parallax/s2-scene-3840.webp",
          "/images/parallax/s2-mid-3840.webp",
          "/images/parallax/s2-near-3840.webp",
          "/images/parallax/wipe-column-3840.webp",
          "/images/parallax/s3-scene-3840.webp",
          "/images/parallax/s3-near-3840.webp",
          "/images/parallax/wipe-door-left-3840.webp",
          "/images/parallax/wipe-door-right-3840.webp",
          "/images/parallax/s4-scene-3840.webp",
          "/images/parallax/s4-mid-3840.webp",
          "/images/parallax/s4-near-3840.webp",
          "/images/parallax/s5-scene-3840.webp",
          "/images/parallax/s5-mid-3840.webp",
          "/images/parallax/s5-near-3840.webp",
        ];
        for (const src of offscreen) {
          const im = new Image();
          im.src = src;
          im.decode?.().catch(() => {});
        }
      }
    };
    finishBoot();

    const onScroll = () => {
      if (stateRef.current.isScreenshot) return;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      stateRef.current.targetP = clamp(window.scrollY / maxScroll, 0, 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (coarsePointer || stateRef.current.reducedMotion || stateRef.current.isScreenshot) {
        return;
      }
      stateRef.current.targetPx = (e.clientX / window.innerWidth - 0.5) * 2;
      stateRef.current.targetPy = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let rafId = 0;
    const tick = () => {
      const s = stateRef.current;
      if (s.isScreenshot || s.reducedMotion) {
        s.currentP = s.targetP;
        s.px = 0;
        s.py = 0;
      } else {
        s.currentP += (s.targetP - s.currentP) * 0.14;
        if (Math.abs(s.targetP - s.currentP) < 0.0001) s.currentP = s.targetP;
        s.px += (s.targetPx - s.px) * 0.08;
        s.py += (s.targetPy - s.py) * 0.08;
      }
      applyFrame(s.currentP, s.px, s.py, s.reducedMotion);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [applyFrame]);

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="relative bg-[#EAE4DA] text-[#141311]">
      {/* Boot loader: hidden immediately in ?screenshot=1 mode */}
      {!ready && (
        <div
          ref={loaderRef}
          id="stage-loader"
          className="fixed inset-0 z-[100] bg-[#F4F0E8] flex items-center justify-center"
        >
          <p className="font-editorial text-3xl tracking-tight text-[#141311]">
            Closet Atelier
          </p>
        </div>
      )}

      {/* Minimal Bar-Free Corner Header (Hidden at p = 0, revealed cleanly on scroll) */}
      <header
        ref={headerRef}
        style={{ opacity: 0, visibility: "hidden", pointerEvents: "none" }}
        className="fixed top-0 inset-x-0 z-50 px-6 sm:px-10 pt-6 pb-2 flex items-center justify-between transition-opacity duration-300"
      >
        <button
          type="button"
          onClick={scrollToTop}
          className="px-3.5 py-1.5 bg-[#F6F3EC]/92 backdrop-blur-sm border border-[#DDD7CD] rounded-sm font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#141311] hover:bg-[#141311] hover:text-[#F6F3EC] transition-colors"
        >
          Closet Atelier
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => capsuleDialogRef.current?.showModal()}
            className="hidden sm:inline-flex items-center px-3.5 py-2 bg-[#F6F3EC]/92 hover:bg-[#EAE4DA] text-[#141311] border border-[#CFC7BA] text-xs font-medium rounded-sm transition-colors"
          >
            Resumen Cápsula
          </button>
          <Link
            href="/?tab=tryon"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm transition-colors"
          >
            Abrir Probador
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Scroll-height spacer */}
      <div style={{ height: `${TRACK_VH}vh` }} aria-hidden="true" />

      {/* Fixed Full-Viewport 16:9 Overscan Stage */}
      <main className="fixed inset-0 z-10 overflow-hidden bg-[#EAE4DA]">
        {/* Shared 16:9 cover stage container */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
          style={{
            width: "max(100vw, 177.78dvh)",
            height: "max(100dvh, 56.25vw)",
          }}
        >
          {/* ══════════ CHAPTER 1: OPENING COVER (MONUMENTAL Z-SANDWICHED TITLE) ══════════ */}
          <section
            ref={s1Ref}
            aria-label="Portada Closet Atelier"
            className="absolute inset-0 z-10"
          >
            {/* z-scene */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s1SceneRef}
              src="/images/parallax/s1-scene-3840.webp"
              alt="Atelier de piedra travertino en luz de mañana"
              className="absolute inset-0 z-0 w-full h-full object-cover will-change-transform"
            />

            {/* Monumental Z-Sandwiched Cover Title (Inside Travertine Archway, Behind Álvaro RGBA in 2.5D!) */}
            <div
              ref={s1TitleRef}
              className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center justify-center text-center px-4"
              style={{ top: "21%" }}
            >
              <h1
                className="font-editorial font-semibold tracking-[-0.02em] leading-[0.94] text-[#141311] max-w-[min(90vw,60%)]"
                style={{
                  fontSize: "clamp(2.35rem, min(6.6vw, 13.5dvh), 6.8rem)",
                }}
              >
                CLOSET ATELIER
              </h1>
              <p className="mt-3 max-w-[min(84vw,460px)] text-xs sm:text-sm font-medium text-[#2A2622] leading-snug">
                Smart-casual minimalista calibrado a {body.heightCm} cm, calzado {body.sizes.shoesEu} EU y {garments.length} prendas reales.
              </p>
            </div>

            {/* z-mid: Álvaro's REAL Native-RGBA Full-Body Avatar overlapping lower title letters! */}
            <div
              ref={s1AvatarRef}
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 will-change-transform"
              style={{
                bottom: "-1%",
                height: "66%",
                aspectRatio: "3 / 4",
              }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2"
                style={{
                  bottom: "3.2%",
                  width: "36%",
                  height: "4.5%",
                  background:
                    "radial-gradient(ellipse at center, rgba(24,20,16,0.34) 0%, rgba(24,20,16,0) 75%)",
                  filter: "blur(4px)",
                }}
              />
              {dollLayers.bottom["b1-10"] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.bottom["b1-10"]}
                  alt="Chino beige arena"
                  className="absolute inset-0 z-10 w-full h-full object-contain"
                />
              )}
              {dollLayers.shoe["b2-01"] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.shoe["b2-01"]}
                  alt="Botín chukka espresso"
                  className="absolute inset-0 z-20 w-full h-full object-contain"
                />
              )}
              {dollLayers.top["b1-08"] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.top["b1-08"]}
                  alt="Polera negra básica"
                  className="absolute inset-0 z-30 w-full h-full object-contain"
                />
              )}
            </div>

            {/* z-near: Travertine Architectural Arch Reveal framing cover in true 2.5D */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s1NearRef}
              src="/images/parallax/s1-near-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 w-full h-full object-cover will-change-transform"
            />
          </section>

          {/* ══════════ CHAPTER 2: LA ARQUITECTURA DEL NEUTRO ══════════ */}
          <section
            ref={s2Ref}
            aria-label="Arquitectura del neutro"
            style={{ visibility: "hidden" }}
            className="absolute inset-0 z-20"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s2SceneRef}
              src="/images/parallax/s2-scene-3840.webp"
              alt="Galería mediterránea de piedra caliza"
              className="absolute inset-0 z-0 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s2MidRef}
              src="/images/parallax/s2-mid-3840.webp"
              alt="Prendas dobladas en salvia, marino y crema sobre plinto de travertino"
              className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s2NearRef}
              src="/images/parallax/s2-near-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover will-change-transform"
            />
          </section>

          {/* ══════════ CHAPTER 3: PROBADOR MODULAR 3 CAPAS ══════════ */}
          <section
            ref={s3Ref}
            aria-label="Probador modular de tres capas"
            style={{ visibility: "hidden" }}
            className="absolute inset-0 z-30"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s3SceneRef}
              src="/images/parallax/s3-scene-3840.webp"
              alt="Estudio minimalista de fotografía de moda"
              className="absolute inset-0 z-0 w-full h-full object-cover will-change-transform"
            />

            {/* z-mid: LIVE Interactive Native-RGBA 3-Layer Avatar standing in the right studio bay */}
            <div
              ref={s3MidRef}
              className="pointer-events-none absolute z-10 will-change-transform"
              style={{
                right: "14%",
                bottom: "3%",
                height: "84%",
                aspectRatio: "3 / 4",
              }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2"
                style={{
                  bottom: "3.4%",
                  width: "36%",
                  height: "4.6%",
                  background:
                    "radial-gradient(ellipse at center, rgba(28,24,20,0.34) 0%, rgba(28,24,20,0) 76%)",
                  filter: "blur(4px)",
                }}
              />
              {dollLayers.bottom[activeOutfit.bottomId] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.bottom[activeOutfit.bottomId]}
                  alt="Pantalón seleccionado"
                  className="absolute inset-0 z-10 w-full h-full object-contain"
                />
              )}
              {dollLayers.shoe[activeOutfit.shoeId] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.shoe[activeOutfit.shoeId]}
                  alt="Calzado seleccionado"
                  className="absolute inset-0 z-20 w-full h-full object-contain"
                />
              )}
              {dollLayers.top[activeOutfit.topId] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.top[activeOutfit.topId]}
                  alt="Capa 1 seleccionada"
                  className="absolute inset-0 z-30 w-full h-full object-contain"
                  style={{
                    clipPath: showMidLayer ? "inset(0 39.5% 0 39.5%)" : undefined,
                  }}
                />
              )}
              {showMidLayer && dollLayers.mid["b3-19"] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dollLayers.mid["b3-19"]}
                  alt="Polerón con cierre gris Capa 2"
                  className="absolute inset-0 z-40 w-full h-full object-contain"
                />
              )}
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s3NearRef}
              src="/images/parallax/s3-near-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover will-change-transform"
            />
          </section>

          {/* ══════════ CHAPTER 4: INVERSIÓN INTELIGENTE 46 EU ══════════ */}
          <section
            ref={s4Ref}
            aria-label="Inversión en calzado 46 EU y transición"
            style={{ visibility: "hidden" }}
            className="absolute inset-0 z-40"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s4SceneRef}
              src="/images/parallax/s4-scene-3840.webp"
              alt="Vestidor nocturno en roble ahumado y luz cálida"
              className="absolute inset-0 z-0 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s4MidRef}
              src="/images/parallax/s4-mid-3840.webp"
              alt="Botines chukka espresso y derby cognac sobre pedestal de roble"
              className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s4NearRef}
              src="/images/parallax/s4-near-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover will-change-transform"
            />
          </section>

          {/* ══════════ CHAPTER 5: FINALE ══════════ */}
          <section
            ref={s5Ref}
            aria-label="Tu armario vivo"
            style={{ visibility: "hidden" }}
            className="absolute inset-0 z-40"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s5SceneRef}
              src="/images/parallax/s5-scene-3840.webp"
              alt="Terraza de piedra caliza al atardecer frente al mar"
              className="absolute inset-0 z-0 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s5MidRef}
              src="/images/parallax/s5-mid-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover will-change-transform"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={s5NearRef}
              src="/images/parallax/s5-near-3840.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover will-change-transform"
            />
          </section>

          {/* ══════════ ONE-WAY PHYSICAL TRANSITION WIPES (z-50) ══════════ */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={wipeColRef}
            src="/images/parallax/wipe-column-3840.webp"
            alt=""
            aria-hidden="true"
            style={{ visibility: "hidden" }}
            className="pointer-events-none absolute inset-0 z-50 w-full h-full object-cover will-change-transform"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={doorLeftRef}
            src="/images/parallax/wipe-door-left-3840.webp"
            alt=""
            aria-hidden="true"
            style={{ visibility: "hidden", transformOrigin: "left center" }}
            className="pointer-events-none absolute inset-0 z-50 w-full h-full object-cover will-change-transform"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={doorRightRef}
            src="/images/parallax/wipe-door-right-3840.webp"
            alt=""
            aria-hidden="true"
            style={{ visibility: "hidden", transformOrigin: "right center" }}
            className="pointer-events-none absolute inset-0 z-50 w-full h-full object-cover will-change-transform"
          />
        </div>

        {/* ══════════ VIEWPORT-SAFE EDITORIAL COPY OVERLAYS (HEIGHT-AWARE CLAMPING) ══════════ */}
        {/* Chapter 2 Copy (Left calm pale plaster wall, high-contrast #141311 ink) */}
        <div
          ref={s2CopyRef}
          style={{ opacity: 0, pointerEvents: "none" }}
          className="fixed inset-y-0 left-0 z-40 flex items-center px-6 sm:px-14 lg:px-20 w-full max-w-[min(560px,88vw)] sm:max-w-[min(560px,52vw)]"
        >
          <div className="space-y-4">
            <h2
              className="font-editorial font-medium leading-[1.04] tracking-tight text-[#141311]"
              style={{ fontSize: "clamp(2rem, min(4.2vw, 6.2dvh), 3.75rem)" }}
            >
              Menos ruido visual, más combinaciones reales
            </h2>
            <p className="text-sm sm:text-base text-[#282420] leading-relaxed max-w-md">
              Tu cápsula de {activeGarmentCount} prendas activas gira sobre cinco tonos neutros: arena, verde pizarra, azul marino, gris carbón y espresso. Cada pieza suma sinergia sin depender de logos.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => paletteDialogRef.current?.showModal()}
                className="px-4 py-2.5 bg-[#141311] hover:bg-[#2E2B27] text-[#F6F3EC] text-xs font-medium rounded-sm transition-colors"
              >
                Ver paleta de tu cápsula
              </button>
              <Link
                href="/?tab=graph"
                className="px-4 py-2.5 bg-[#F6F3EC] hover:bg-[#EAE4DA] text-[#141311] border border-[#C8BFB0] text-xs font-medium rounded-sm transition-colors"
              >
                Abrir grafo de sinergia
              </Link>
            </div>
          </div>
        </div>

        {/* Chapter 3 Copy + Live Native-RGBA Layer Switcher (Left calm limewash wall) */}
        <div
          ref={s3CopyRef}
          style={{ opacity: 0, pointerEvents: "none" }}
          className="fixed inset-y-0 left-0 z-40 flex items-center px-6 sm:px-14 lg:px-20 w-full max-w-[min(570px,88vw)] sm:max-w-[min(570px,52vw)]"
        >
          <div className="space-y-4">
            <h2
              className="font-editorial font-medium leading-[1.04] tracking-tight text-[#141311]"
              style={{ fontSize: "clamp(2rem, min(4.2vw, 6.2dvh), 3.75rem)" }}
            >
              Tres capas reales en cero milisegundos
            </h2>
            <p className="text-sm sm:text-base text-[#282420] leading-relaxed max-w-md">
              Cada prenda se fotografía una sola vez con transparencia RGBA nativa y se apila en vivo: Capa 1 base, Capa 2 abierta y Capa 3 exterior para {totalCombos.toLocaleString("es-CL")} combinaciones inmediatas.
            </p>

            {/* Live interactive demo right inside Chapter 3 */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {STAGE_OUTFITS.map((o, idx) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setStageOutfitIdx(idx)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors ${
                    stageOutfitIdx === idx
                      ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                      : "bg-[#F6F3EC] text-[#141311] border-[#C8BFB0] hover:border-[#141311]"
                  }`}
                >
                  {o.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowMidLayer((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors ${
                  showMidLayer
                    ? "bg-[#455240] text-[#F6F3EC] border-[#455240]"
                    : "bg-[#F6F3EC] text-[#141311] border-[#C8BFB0] hover:border-[#141311]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {showMidLayer ? "Capa 2: Polerón ON" : "Capa 2: OFF"}
              </button>
            </div>

            <div className="pt-1">
              <Link
                href="/?tab=tryon"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141311] hover:bg-[#2E2B27] text-[#F6F3EC] text-xs font-medium rounded-sm transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Abrir Probador SOTA ({totalCombos.toLocaleString("es-CL")} looks)
              </Link>
            </div>
          </div>
        </div>

        {/* Chapter 4 Copy (Left deep smoked-oak espresso wall, high-contrast #F6F3EC ivory ink) */}
        <div
          ref={s4CopyRef}
          style={{ opacity: 0, pointerEvents: "none" }}
          className="fixed inset-y-0 left-0 z-40 flex items-center px-6 sm:px-14 lg:px-20 w-full max-w-[min(560px,88vw)] sm:max-w-[min(560px,52vw)]"
        >
          <div className="space-y-4">
            <h2
              className="font-editorial font-medium leading-[1.04] tracking-tight text-[#F6F3EC]"
              style={{ fontSize: "clamp(2rem, min(4.2vw, 6.2dvh), 3.75rem)" }}
            >
              Invierte primero en lo que no cambia de talla
            </h2>
            <p className="text-sm sm:text-base text-[#E2DCD2] leading-relaxed max-w-md">
              Mientras bajas de {body.currentWeightKg} a {body.targetWeightKg} kg, tu calzado {body.sizes.shoesEu} EU y las próximas chaquetas de Capa 3 entregan el mayor retorno visual hoy sin arriesgar pantalones que quedarán sueltos.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/?tab=critic"
                className="px-4 py-2.5 bg-[#F6F3EC] hover:bg-[#E6DFD3] text-[#141311] text-xs font-medium rounded-sm transition-colors"
              >
                Abrir Modo Tienda
              </Link>
              <Link
                href="/?tab=audit"
                className="px-4 py-2.5 bg-[#2A2521] hover:bg-[#3A332D] text-[#F6F3EC] border border-[#5C5249] text-xs font-medium rounded-sm transition-colors"
              >
                Ver auditoría de brechas
              </Link>
            </div>
          </div>
        </div>

        {/* Chapter 5 Finale Copy (Upper open luminous sky, centered #141311 ink) */}
        <div
          ref={s5CopyRef}
          style={{ opacity: 0, pointerEvents: "none", top: "14%" }}
          className="fixed inset-x-0 z-40 flex flex-col items-center text-center px-6"
        >
          <h2
            className="font-editorial font-medium leading-[1.03] tracking-tight text-[#141311] max-w-2xl"
            style={{ fontSize: "clamp(2.2rem, min(4.8vw, 7dvh), 4.2rem)" }}
          >
            Tu armario real, listo para cada decisión
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#24201C] max-w-lg leading-relaxed">
            Prueba tus {totalCombos.toLocaleString("es-CL")} combinaciones en transparencia RGBA nativa, evalúa nuevas prendas en tienda o integra tu Tanda 4 de chaquetas en Capa 3.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/?tab=tryon"
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#141311] hover:bg-[#2E2B27] text-[#F6F3EC] text-xs sm:text-sm font-medium rounded-sm transition-colors"
            >
              Entrar al Probador SOTA
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              className="px-5 py-3 bg-[#455240] hover:bg-[#364132] text-[#F6F3EC] text-xs sm:text-sm font-medium rounded-sm transition-colors"
            >
              Ir al Inventario Completo
            </Link>
          </div>
        </div>
      </main>

      {/* Native <dialog> 1: Capsule Summary */}
      <dialog
        ref={capsuleDialogRef}
        className="backdrop:bg-[#141311]/60 backdrop:backdrop-blur-xs bg-[#FDFCFA] text-[#141311] border border-[#DDD7CD] rounded-sm p-6 max-w-md w-[92vw] m-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E5DFD5]">
          <h3 className="font-editorial text-2xl font-medium">
            Resumen de tu Cápsula
          </h3>
          <button
            type="button"
            onClick={() => capsuleDialogRef.current?.close()}
            className="p-1 text-[#6B655D] hover:text-[#141311]"
            aria-label="Cerrar resumen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="py-4 space-y-3 text-sm text-[#3A352F]">
          <p>
            <strong>{garments.length} prendas catalogadas</strong> en Tandas 1 a 3 ({activeGarmentCount} piezas activas de calle + prendas en revisión todas renderizadas).
          </p>
          <p>
            <strong>{totalCombos.toLocaleString("es-CL")} combinaciones RGBA nativas</strong> en 3 capas superiores (Capa 1 base, Capa 2 polerón abierto y Capa 3 lista para chaquetas).
          </p>
          <p>
            Perfil calibrado a <strong>{body.heightCm} cm</strong>, transición <strong>{body.currentWeightKg} a {body.targetWeightKg} kg</strong> y calzado estable <strong>{body.sizes.shoesEu} EU</strong>.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DFD5]">
          <button
            type="button"
            onClick={() => capsuleDialogRef.current?.close()}
            className="px-3.5 py-2 text-xs border border-[#DDD7CD] rounded-sm hover:bg-[#F6F3EC]"
          >
            Cerrar
          </button>
          <Link
            href="/?tab=tryon"
            className="px-4 py-2 text-xs font-medium bg-[#141311] text-[#F6F3EC] rounded-sm hover:bg-[#2F2C28]"
          >
            Abrir Probador
          </Link>
        </div>
      </dialog>

      {/* Native <dialog> 2: Core Palette */}
      <dialog
        ref={paletteDialogRef}
        className="backdrop:bg-[#141311]/60 backdrop:backdrop-blur-xs bg-[#FDFCFA] text-[#141311] border border-[#DDD7CD] rounded-sm p-6 max-w-md w-[92vw] m-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E5DFD5]">
          <h3 className="font-editorial text-2xl font-medium">
            Paleta Smart-Casual Activa
          </h3>
          <button
            type="button"
            onClick={() => paletteDialogRef.current?.close()}
            className="p-1 text-[#6B655D] hover:text-[#141311]"
            aria-label="Cerrar paleta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="py-4 grid grid-cols-2 gap-2.5">
          {style.corePalette.map((swatch) => (
            <div
              key={swatch.name}
              className="flex items-center gap-2.5 p-2 bg-[#F6F3EC] border border-[#E3DDD3] rounded-sm"
            >
              <span
                className="w-7 h-7 rounded-sm border border-[#141311]/15 shrink-0"
                style={{ backgroundColor: swatch.hex }}
              />
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{swatch.name}</p>
                <p className="font-technical text-[10px] text-[#6B655D] uppercase">
                  {swatch.role}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DFD5]">
          <button
            type="button"
            onClick={() => paletteDialogRef.current?.close()}
            className="px-3.5 py-2 text-xs border border-[#DDD7CD] rounded-sm hover:bg-[#F6F3EC]"
          >
            Cerrar
          </button>
          <Link
            href="/?tab=style"
            className="px-4 py-2 text-xs font-medium bg-[#141311] text-[#F6F3EC] rounded-sm hover:bg-[#2F2C28]"
          >
            Calibrar estilo
          </Link>
        </div>
      </dialog>
    </div>
  );
}
