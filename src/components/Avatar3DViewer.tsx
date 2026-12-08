"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Pause, Play, RotateCw, Sun, Snowflake } from "lucide-react";
import type { Garment } from "@/lib/schema";

interface Avatar3DViewerProps {
  top: Garment | null;
  bottom: Garment | null;
  shoe: Garment | null;
  heightCm: number;
  weightKg: number;
  onWeightPreviewChange?: (w: number) => void;
}

export function Avatar3DViewer({
  top,
  bottom,
  shoe,
  heightCm,
  weightKg,
  onWeightPreviewChange,
}: Avatar3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const partsRef = useRef<{
    skinMat: THREE.MeshStandardMaterial;
    topMat: THREE.MeshStandardMaterial;
    bottomMat: THREE.MeshStandardMaterial;
    shoeMat: THREE.MeshStandardMaterial;
    soleMat: THREE.MeshStandardMaterial;
    torsoGroup: THREE.Group;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
    bootShafts: THREE.Mesh[];
    poloCollar: THREE.Mesh;
  } | null>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(true);
  const [skinSeason, setSkinSeason] = useState<"winter" | "summer">("summer");
  const [previewWeight, setPreviewWeight] = useState(weightKg);
  const targetRotY = useRef(0.28);
  const isDragging = useRef(false);
  const lastX = useRef(0);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Initialize Three.js Studio Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F4F1EB");

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.02, 3.65);
    camera.lookAt(0, 0.94, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Editorial Soft Studio Lighting
    const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd8d0c3, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.25);
    keyLight.position.set(2.4, 4.2, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeef3ff, 0.55);
    rimLight.position.set(-2.5, 2.8, -2.5);
    scene.add(rimLight);

    // Subtle Studio Floor Pedestal + Contact Shadow
    const floorGeo = new THREE.CircleGeometry(1.15, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#EAE4DA",
      roughness: 0.92,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ringGeo = new THREE.RingGeometry(0.68, 0.70, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#D3CBC0",
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);

    // Sculpted 1.88m Male Atelier Figure
    const figure = new THREE.Group();
    groupRef.current = figure;

    const skinMat = new THREE.MeshStandardMaterial({
      color: "#C69573",
      roughness: 0.68,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: "#171616",
      roughness: 0.85,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: top?.colorHex || "#1B1B1D",
      roughness: 0.86,
      metalness: 0.02,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: bottom?.colorHex || "#A9947E",
      roughness: 0.88,
      metalness: 0.02,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: shoe?.colorHex || "#4A372E",
      roughness: 0.55,
      metalness: 0.08,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: "#22201E",
      roughness: 0.85,
    });

    // Head & Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.11, 24), skinMat);
    neck.position.set(0, 1.56, 0);
    neck.castShadow = true;
    figure.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 28), skinMat);
    head.scale.set(0.92, 1.12, 0.98);
    head.position.set(0, 1.72, 0.005);
    head.castShadow = true;
    figure.add(head);

    // Sculpted Short Neat Black Hair
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.119, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.scale.set(0.95, 1.12, 1.03);
    hair.position.set(0, 1.735, -0.006);
    hair.rotation.x = -0.18;
    hair.castShadow = true;
    figure.add(hair);

    // Torso Group (morphable with weight 97 <-> 85 kg)
    const torsoGroup = new THREE.Group();
    figure.add(torsoGroup);

    // Upper chest & shoulders (T-shirt body)
    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.225, 0.175, 0.54, 32),
      topMat
    );
    chest.scale.set(1, 1, 0.62);
    chest.position.set(0, 1.24, 0);
    chest.castShadow = true;
    torsoGroup.add(chest);

    const shoulders = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.34, 12, 24),
      topMat
    );
    shoulders.rotation.z = Math.PI / 2;
    shoulders.position.set(0, 1.46, 0);
    shoulders.scale.set(1, 1, 0.82);
    shoulders.castShadow = true;
    torsoGroup.add(shoulders);

    // Crewneck / Optional Polo Collar
    const poloCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.018, 12, 32),
      topMat
    );
    poloCollar.rotation.x = Math.PI / 2;
    poloCollar.position.set(0, 1.525, 0.005);
    poloCollar.visible = false;
    torsoGroup.add(poloCollar);

    // Sleeves + Arms
    [-1, 1].forEach((side) => {
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.056, 0.22, 20),
        topMat
      );
      sleeve.position.set(side * 0.255, 1.37, 0);
      sleeve.rotation.z = side * 0.14;
      sleeve.castShadow = true;
      torsoGroup.add(sleeve);

      const arm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.044, 0.36, 10, 20),
        skinMat
      );
      arm.position.set(side * 0.285, 1.07, 0.01);
      arm.rotation.z = side * 0.06;
      arm.castShadow = true;
      torsoGroup.add(arm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 16), skinMat);
      hand.scale.set(0.82, 1.2, 0.65);
      hand.position.set(side * 0.295, 0.85, 0.02);
      torsoGroup.add(hand);
    });

    // Pelvis / Waistband
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.172, 0.16, 28),
      bottomMat
    );
    pelvis.scale.set(1, 1, 0.66);
    pelvis.position.set(0, 0.91, 0);
    pelvis.castShadow = true;
    torsoGroup.add(pelvis);

    // Legs (Tailored Tapered Chinos)
    const legGeo = new THREE.CylinderGeometry(0.088, 0.056, 0.78, 24);
    const leftLeg = new THREE.Mesh(legGeo, bottomMat);
    leftLeg.position.set(-0.095, 0.47, 0);
    leftLeg.castShadow = true;
    figure.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, bottomMat);
    rightLeg.position.set(0.095, 0.47, 0);
    rightLeg.castShadow = true;
    figure.add(rightLeg);

    // Footwear (46 EU proportional shoes + toggleable boot ankle shaft)
    const bootShafts: THREE.Mesh[] = [];
    [-1, 1].forEach((side) => {
      const footGroup = new THREE.Group();
      footGroup.position.set(side * 0.098, 0.04, 0.045);

      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.102, 0.028, 0.275),
        soleMat
      );
      sole.position.set(0, -0.022, 0.01);
      sole.castShadow = true;
      footGroup.add(sole);

      const upper = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.048, 0.155, 10, 20),
        shoeMat
      );
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1.04, 1, 0.72);
      upper.position.set(0, 0.012, 0.012);
      upper.castShadow = true;
      footGroup.add(upper);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.054, 0.056, 0.105, 20),
        shoeMat
      );
      shaft.position.set(0, 0.068, -0.045);
      shaft.castShadow = true;
      footGroup.add(shaft);
      bootShafts.push(shaft);

      figure.add(footGroup);
    });

    scene.add(figure);

    partsRef.current = {
      skinMat,
      topMat,
      bottomMat,
      shoeMat,
      soleMat,
      torsoGroup,
      leftLeg,
      rightLeg,
      bootShafts,
      poloCollar,
    };

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (autoRotateRef.current && !isDragging.current) {
        targetRotY.current += 0.008;
      }
      figure.rotation.y += (targetRotY.current - figure.rotation.y) * 0.12;
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reactive Updates: Garment colors, shoe silhouettes, skin tone & 97 <-> 85 kg weight morph!
  useEffect(() => {
    const p = partsRef.current;
    if (!p) return;

    p.topMat.color.set(top?.colorHex || "#1B1B1D");
    p.bottomMat.color.set(bottom?.colorHex || "#A9947E");
    p.shoeMat.color.set(shoe?.colorHex || "#4A372E");

    // Distinct sole & shaft geometry per real footwear type
    const sub = (shoe?.subcategory || "").toLowerCase();
    const isBoot = sub.includes("boot");
    const isSneaker = sub.includes("sneaker") || sub.includes("running");
    p.bootShafts.forEach((s) => {
      s.visible = isBoot;
    });
    p.soleMat.color.set(isSneaker ? "#F4F2EC" : "#221E1C");
    p.shoeMat.roughness = sub.includes("derby") ? 0.32 : isBoot ? 0.72 : 0.55;

    // Collar visibility for polo/shirt
    const topSub = (top?.subcategory || "").toLowerCase();
    p.poloCollar.visible = topSub.includes("polo") || topSub.includes("shirt");

    // Skin tone (Verano Tostado vs Invierno Claro)
    p.skinMat.color.set(skinSeason === "summer" ? "#BD8A66" : "#DFBA9D");

    // Live Weight Morph (85 kg = 0.90x sleek taper, 97 kg = 1.04x fuller build)
    const t = Math.max(0, Math.min(1, (previewWeight - 82) / 20));
    const widthScale = 0.89 + t * 0.16;
    const depthScale = 0.87 + t * 0.19;
    p.torsoGroup.scale.set(widthScale, 1, depthScale);
    p.leftLeg.scale.set(0.92 + t * 0.12, 1, 0.92 + t * 0.12);
    p.rightLeg.scale.set(0.92 + t * 0.12, 1, 0.92 + t * 0.12);
  }, [top, bottom, shoe, skinSeason, previewWeight]);

  function onPointerDown(e: React.PointerEvent) {
    isDragging.current = true;
    lastX.current = e.clientX;
    setAutoRotate(false);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!isDragging.current) return;
    const dx = e.clientX - lastX.current;
    targetRotY.current += dx * 0.012;
    lastX.current = e.clientX;
  }

  function onPointerUp() {
    isDragging.current = false;
  }

  function snapAngle(deg: number) {
    setAutoRotate(false);
    targetRotY.current = (deg * Math.PI) / 180;
  }

  return (
    <div className="space-y-3">
      <div
        ref={mountRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB] cursor-grab active:cursor-grabbing select-none"
      >
        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5">
          <span className="px-2 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
            3D Real 360° · {heightCm} cm · {previewWeight} kg
          </span>
        </div>

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSkinSeason((s) => (s === "summer" ? "winter" : "summer"));
            }}
            className="inline-flex items-center gap-1 px-2 py-1 bg-[#FDFCFA]/90 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
            title="Cambiar tono de piel estacional"
          >
            {skinSeason === "summer" ? (
              <>
                <Sun className="w-3 h-3" /> Verano
              </>
            ) : (
              <>
                <Snowflake className="w-3 h-3" /> Invierno
              </>
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAutoRotate((v) => !v);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 bg-[#FDFCFA]/90 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
          >
            {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {autoRotate ? "Pausar" : "Girar"}
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] text-[10px] font-technical text-[#6B655D] rounded-sm">
            <RotateCw className="w-3 h-3" /> Arrastra para rotar 360° continuo
          </span>
        </div>
      </div>

      {/* Angle Snap Controls + Live Weight Morph Slider */}
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { deg: 0, label: "Frente 0°" },
          { deg: 90, label: "Der. 90°" },
          { deg: 180, label: "Espalda 180°" },
          { deg: 270, label: "Izq. 270°" },
        ].map((a) => (
          <button
            key={a.deg}
            type="button"
            onClick={() => snapAngle(a.deg)}
            className="py-1.5 text-[10px] font-technical bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] rounded-sm transition-colors"
          >
            {a.label}
          </button>
        ))}
      </div>

      <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm">
        <div className="flex items-center justify-between text-[11px] font-technical mb-1.5">
          <span className="text-[#6B655D] uppercase">Simular silueta (peso)</span>
          <span className="text-[#141311] font-medium">{previewWeight} kg</span>
        </div>
        <input
          type="range"
          min={82}
          max={100}
          value={previewWeight}
          onChange={(e) => {
            const val = Number(e.target.value);
            setPreviewWeight(val);
            onWeightPreviewChange?.(val);
          }}
          className="w-full atelier-slider"
        />
        <div className="flex justify-between font-technical text-[9px] text-[#6B655D] mt-1">
          <span>85 kg (meta)</span>
          <span>97 kg (actual)</span>
        </div>
      </div>
    </div>
  );
}
