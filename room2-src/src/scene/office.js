import * as THREE from "three";
import { ROOM2_OBJECTS } from "../objects/catalog.js";

function makeWoodFloorTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#2b1d14";
  ctx.fillRect(0, 0, 512, 512);
  const plankH = 32;
  for (let y = 0; y < 512; y += plankH) {
    const shade = 34 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${shade + 14}, ${shade + 2}, ${shade - 8})`;
    ctx.fillRect(0, y + 1, 512, plankH - 2);
    ctx.strokeStyle = "#180f0a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    const seam = (y * 7 + 120) % 512;
    ctx.beginPath();
    ctx.moveTo(seam, y);
    ctx.lineTo(seam, y + plankH);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  return tex;
}

function makeRulesBoardTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0a121c";
  ctx.fillRect(0, 0, 1024, 640);
  ctx.strokeStyle = "#00ffa3";
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 612);
  ctx.fillStyle = "#00ffa3";
  ctx.font = "bold 40px Consolas, monospace";
  ctx.fillText("ROOM 2 – RULES OF INVESTIGATION", 54, 82);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(54, 104);
  ctx.lineTo(970, 104);
  ctx.stroke();

  const rules = [
    "1. Explore every corner.",
    "2. Not every object contains useful information.",
    "3. Never trust the first information you discover.",
    "4. Observe before interacting.",
    "5. Use the real Linux terminal to investigate.",
    "6. Hidden files may contain important information.",
    "7. Connect clues before submitting answers.",
    "8. Wrong submissions incur countdown penalties.",
  ];
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "28px 'Segoe UI', sans-serif";
  rules.forEach((line, i) => ctx.fillText(line, 58, 168 + i * 52));
  return new THREE.CanvasTexture(c);
}

function makeEvidenceBoardTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#4b3621";
  ctx.fillRect(0, 0, 1024, 512);
  const cards = [
    [90, 90, 200, 120, "ACCESS_EVENTS\n04:27 ALLOWED"],
    [410, 70, 210, 130, "REV 2 SIGNED\nSECTOR 6318"],
    [730, 110, 200, 120, "PERSONNEL_LEDGER\nCORRELATE"],
    [250, 300, 210, 120, "ID-418 REVOKED\n03:18"],
    [600, 290, 210, 120, "KESTREL-9\n3 SHARDS"],
  ];
  ctx.strokeStyle = "#ef4444";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(185, 140);
  ctx.lineTo(515, 135);
  ctx.lineTo(830, 160);
  ctx.lineTo(705, 340);
  ctx.lineTo(355, 355);
  ctx.closePath();
  ctx.stroke();

  for (const [x, y, w, h, txt] of cards) {
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 20px Consolas, monospace";
    txt.split("\n").forEach((line, i) => ctx.fillText(line, x + 14, y + 48 + i * 32));
  }
  return new THREE.CanvasTexture(c);
}

function makeClockTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#00ffa3";
  ctx.lineWidth = 8;
  ctx.stroke();
  // Stopped at 04:27
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(180, 170);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(148, 212);
  ctx.stroke();
  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 26px Consolas, monospace";
  ctx.fillText("04:27", 88, 72);
  return new THREE.CanvasTexture(c);
}

function makePlaqueTexture(earnedKey = null) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#040d14";
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = earnedKey ? "#00ffa3" : "#38bdf8";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 300);
  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 24px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.fillText("MASTER KEY ARCHIVE", 256, 72);
  ctx.fillStyle = earnedKey ? "#00ffa3" : "#94a3b8";
  ctx.font = earnedKey ? "bold 28px Consolas, monospace" : "bold 22px Consolas, monospace";
  ctx.fillText(earnedKey || "[SEALED — PRESS E]", 256, 168);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "18px 'Segoe UI', sans-serif";
  ctx.fillText(
    earnedKey ? "Enter at Main Exit Door (East Wall)" : "Requires 4 Flags + Concealed Door",
    256,
    240
  );
  return new THREE.CanvasTexture(c);
}

function makeExitSignTexture(unlocked = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#040d14";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = unlocked ? "#00ffa3" : "#ef4444";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = unlocked ? "#00ffa3" : "#f87171";
  ctx.font = "bold 36px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.fillText(unlocked ? "EXIT OPEN → ROOM 3" : "MAIN EXIT // LOCKED", 256, 74);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "20px 'Segoe UI', sans-serif";
  ctx.fillText(unlocked ? "Walk Through or Press E" : "Requires Master Key", 256, 118);
  return new THREE.CanvasTexture(c);
}

export function buildOfficeScene(scene) {
  scene.background = new THREE.Color(0x050911);
  scene.fog = new THREE.FogExp2(0x050911, 0.042);

  // Lighting
  scene.add(new THREE.AmbientLight(0x64748b, 0.54));
  scene.add(new THREE.HemisphereLight(0x38bdf8, 0x1e1610, 0.42));

  const greenKey = new THREE.PointLight(0x00ffa3, 18, 18, 1.5);
  greenKey.position.set(0, 3.8, -2.5);
  greenKey.castShadow = true;
  scene.add(greenKey);

  const blueAccent = new THREE.PointLight(0x38bdf8, 14, 16, 1.5);
  blueAccent.position.set(-7.5, 3.0, 2.8);
  scene.add(blueAccent);

  const eastAccent = new THREE.PointLight(0x00ffa3, 14, 16, 1.5);
  eastAccent.position.set(7.5, 3.0, 4.5);
  scene.add(eastAccent);

  const secretLight = new THREE.PointLight(0x00ffa3, 10, 10, 1.6);
  secretLight.position.set(0, 2.8, -9.2);
  scene.add(secretLight);

  // Floor (main 20m x 15m + secret alcove behind north wall)
  const woodTex = makeWoodFloorTexture();
  const floorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.08 });
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.1, 15), floorMat);
  mainFloor.position.set(0, -0.05, 0);
  mainFloor.receiveShadow = true;
  scene.add(mainFloor);

  const secretFloor = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.1, 3.4),
    new THREE.MeshStandardMaterial({ color: 0x0b151e, roughness: 0.6, metalness: 0.2 })
  );
  secretFloor.position.set(0, -0.05, -9.2);
  scene.add(secretFloor);

  // Glowing Room 3 Exit Threshold behind the East Main Exit Door (X: 10..12.8, Z: 4.0..6.2)
  const exitCorridorFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.1, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x062133, roughness: 0.35, metalness: 0.4 })
  );
  exitCorridorFloor.position.set(11.4, -0.05, 5.1);
  scene.add(exitCorridorFloor);
  const exitPortalLight = new THREE.PointLight(0x38bdf8, 12, 8, 1.4);
  exitPortalLight.position.set(11.4, 2.2, 5.1);
  scene.add(exitPortalLight);

  // Walls
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x161f2c, roughness: 0.88, metalness: 0.06 });
  const secretWallMat = new THREE.MeshStandardMaterial({ color: 0x0b1722, roughness: 0.8 });
  const addWall = (w, h, d, x, y, z, mat = wallMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = true;
    scene.add(m);
    return m;
  };

  // South & West walls
  addWall(20.4, 4.5, 0.3, 0, 2.25, 7.55);
  addWall(0.3, 4.5, 15.4, -10.05, 2.25, 0);

  // East wall split around the visible MAIN EXIT DOOR (Z: 4.1..6.1)
  addWall(0.3, 4.5, 11.8, 10.05, 2.25, -1.8);
  addWall(0.3, 4.5, 1.6, 10.05, 2.25, 6.9);
  addWall(0.3, 1.7, 2.0, 10.05, 3.65, 5.1); // lintel

  // North wall split around the ONE concealed bookshelf doorway (X: -1.4..1.4)
  addWall(8.7, 4.5, 0.3, -5.75, 2.25, -7.5);
  addWall(8.7, 4.5, 0.3, 5.75, 2.25, -7.5);
  addWall(2.8, 1.4, 0.3, 0, 3.8, -7.5);

  // Secret alcove walls (solid back wall — NO second door inside secret alcove)
  addWall(6.6, 3.4, 0.25, 0, 1.7, -10.8, secretWallMat);
  addWall(0.25, 3.4, 3.5, -3.2, 1.7, -9.15, secretWallMat);
  addWall(0.25, 3.4, 3.5, 3.2, 1.7, -9.15, secretWallMat);
  const secretCeiling = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.2, 3.5), secretWallMat);
  secretCeiling.position.set(0, 3.4, -9.15);
  scene.add(secretCeiling);

  // Room 3 Exit Corridor Walls behind East Main Exit Door
  addWall(2.8, 3.2, 0.2, 11.4, 1.6, 3.8, secretWallMat);
  addWall(2.8, 3.2, 0.2, 11.4, 1.6, 6.4, secretWallMat);
  addWall(0.2, 3.2, 2.8, 12.8, 1.6, 5.1, new THREE.MeshStandardMaterial({ color: 0x072638, emissive: 0x0284c7, emissiveIntensity: 0.45 }));

  // Overhead sign above Main Exit Door
  const exitSignMat = new THREE.MeshStandardMaterial({
    map: makeExitSignTexture(false),
    emissive: 0x3b0a0a,
    emissiveIntensity: 0.65,
  });
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 1.9), exitSignMat);
  exitSign.position.set(9.84, 3.15, 5.1);
  scene.add(exitSign);

  // Main Ceiling
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(20.4, 0.2, 15.4),
    new THREE.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.95 })
  );
  ceiling.position.set(0, 4.55, 0);
  scene.add(ceiling);

  // Neon ceiling trim strips
  const neonGreenMat = new THREE.MeshStandardMaterial({ color: 0x00ffa3, emissive: 0x00ffa3, emissiveIntensity: 1.5 });
  const neonBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.4 });
  const neonRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 });
  const trim1 = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.05, 0.08), neonGreenMat);
  trim1.position.set(0, 4.42, -7.25);
  scene.add(trim1);
  const trim2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 14.2), neonBlueMat);
  trim2.position.set(-9.75, 4.42, 0);
  scene.add(trim2);
  const trim3 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 14.2), neonGreenMat);
  trim3.position.set(9.75, 4.42, 0);
  scene.add(trim3);

  const interactables = [];
  const colliders = [];
  const serverLeds = [];
  let secretDoorGroup = null;
  let secretDoorCollider = null;
  let mainExitLeft = null;
  let mainExitRight = null;
  let mainExitCollider = null;
  let deskDrawerGroup = null;
  let cabinetDoorGroup = null;
  let plaqueMeshMat = null;
  let ceilingFan = null;

  const woodDark = new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.65 });
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.72 });
  const screenGreen = new THREE.MeshStandardMaterial({ color: 0x06291e, emissive: 0x00ffa3, emissiveIntensity: 0.65 });
  const screenBlue = new THREE.MeshStandardMaterial({ color: 0x082032, emissive: 0x38bdf8, emissiveIntensity: 0.65 });

  for (const meta of ROOM2_OBJECTS) {
    const group = new THREE.Group();
    group.position.set(meta.pos[0], meta.pos[1], meta.pos[2]);
    group.name = meta.id;
    const [sx, sy, sz] = meta.size;

    let mat = metalDark;
    if (["desk", "bookshelf", "secret_door", "drawer", "table"].includes(meta.type)) {
      mat = woodDark;
    }

    if (meta.type === "rules_board") {
      group.add(new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        new THREE.MeshStandardMaterial({ map: makeRulesBoardTexture(), emissive: 0x06201a, emissiveIntensity: 0.35 })
      ));
    } else if (meta.type === "evidence_board") {
      group.add(new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        new THREE.MeshStandardMaterial({ map: makeEvidenceBoardTexture(), roughness: 0.8 })
      ));
    } else if (meta.type === "clock") {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(sx / 2, sx / 2, sz, 24),
        new THREE.MeshStandardMaterial({ map: makeClockTexture() })
      );
      m.rotation.x = Math.PI / 2;
      group.add(m);
    } else if (meta.type === "secret_plaque") {
      plaqueMeshMat = new THREE.MeshStandardMaterial({
        map: makePlaqueTexture(null),
        emissive: 0x04241a,
        emissiveIntensity: 0.55,
      });
      group.add(new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), plaqueMeshMat));
    } else if (meta.type === "mirror") {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), woodDark);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(sx + 0.02, sy - 0.18, sz - 0.18),
        new THREE.MeshStandardMaterial({ color: 0x7dd3fc, metalness: 0.95, roughness: 0.08, emissive: 0x082f49, emissiveIntensity: 0.35 })
      );
      group.add(frame, glass);
    } else if (meta.type === "monitor" || meta.type === "laptop") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metalDark);
      body.position.y = sy / 2;
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(sx * 0.88, sy * 0.8),
        meta.id.includes("right") ? screenBlue : screenGreen
      );
      scr.position.set(0, sy / 2, sz / 2 + 0.01);
      group.add(body, scr);
    } else if (meta.type === "bookshelf" || meta.type === "secret_door") {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), woodDark);
      shelf.position.y = sy / 2;
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      group.add(shelf);
      const colors = [0x0f766e, 0x1e3a8a, 0x7f1d1d, 0x334155, 0x065f46, 0x3730a3];
      for (let r = 0; r < 4; r++) {
        for (let b = 0; b < 7; b++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.38, sz * 0.7),
            new THREE.MeshStandardMaterial({ color: colors[(r * 7 + b) % colors.length], roughness: 0.8 })
          );
          bk.position.set(-sx / 2 + 0.35 + b * 0.35, 0.52 + r * 0.68, sz * 0.18);
          group.add(bk);
        }
      }
      if (meta.isConcealedDoor) secretDoorGroup = group;
    } else if (meta.type === "drawer") {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), woodDark);
      mesh.position.y = sy / 2;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.06), metalDark);
      handle.position.set(0, sy / 2, sz / 2 + 0.03);
      group.add(mesh, handle);
      if (meta.isAnimatedDrawer) deskDrawerGroup = group;
    } else if (meta.type === "cabinet") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metalDark);
      body.position.y = sy / 2;
      group.add(body);
      if (meta.isAnimatedCabinet) {
        const doorPivot = new THREE.Group();
        doorPivot.position.set(sx / 2, sy / 2, -sz / 2);
        const doorPanel = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, sy - 0.1, sz - 0.06),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
        );
        doorPanel.position.set(0.02, 0, sz / 2);
        doorPivot.add(doorPanel);
        group.add(doorPivot);
        cabinetDoorGroup = doorPivot;
      }
    } else if (meta.type === "safe") {
      const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metalDark);
      box.position.y = sy / 2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.05), screenBlue);
      pad.position.set(-sx / 2 - 0.02, sy * 0.62, 0);
      pad.rotation.y = -Math.PI / 2;
      group.add(box, pad);
    } else if (meta.type === "server_rack") {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metalDark);
      rack.position.y = sy / 2;
      group.add(rack);
      for (let i = 0; i < 12; i++) {
        const ledMat = new THREE.MeshStandardMaterial({
          color: i % 3 === 0 ? 0x00ffa3 : i % 3 === 1 ? 0x38bdf8 : 0xfbbf24,
          emissive: i % 3 === 0 ? 0x00ffa3 : i % 3 === 1 ? 0x38bdf8 : 0xfbbf24,
          emissiveIntensity: 1.3,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), ledMat);
        led.position.set(-0.32 + (i % 4) * 0.21, 0.5 + Math.floor(i / 4) * 0.55, sz / 2 + 0.01);
        group.add(led);
        serverLeds.push({ mat: ledMat, phase: i * 1.17, speed: 2.2 + (i % 3) * 1.4 });
      }
    } else if (meta.type === "main_exit_door") {
      const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz / 2 - 0.02), metalDark);
      leftPanel.position.set(0, sy / 2, -sz / 4);
      const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz / 2 - 0.02), metalDark);
      rightPanel.position.set(0, sy / 2, sz / 4);
      const stripL = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.04, sy - 0.2, 0.06), neonRedMat);
      stripL.position.set(0, 0, sz / 4 - 0.08);
      leftPanel.add(stripL);
      const stripR = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.04, sy - 0.2, 0.06), neonRedMat);
      stripR.position.set(0, 0, -sz / 4 + 0.08);
      rightPanel.add(stripR);
      group.add(leftPanel, rightPanel);
      mainExitLeft = leftPanel;
      mainExitRight = rightPanel;
    } else if (meta.type === "lamp") {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, sy * 0.82, 12), metalDark);
      pole.position.y = sy * 0.41;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.38, 16), meta.id.includes("1") ? neonBlueMat : neonGreenMat);
      shade.position.y = sy * 0.88;
      group.add(pole, shade);
    } else if (meta.type === "fan") {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 16), metalDark);
      group.add(hub);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, 0.22), metalDark);
        blade.rotation.y = (i * Math.PI) / 2;
        group.add(blade);
      }
      ceilingFan = group;
    } else if (meta.type === "plant") {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 12), woodDark);
      pot.position.y = 0.225;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.9 })
      );
      bush.position.y = 0.85;
      group.add(pot, bush);
    } else if (meta.type === "secret_console") {
      const base = new THREE.Mesh(new THREE.BoxGeometry(sx, sy * 0.65, sz), metalDark);
      base.position.y = sy * 0.325;
      const scr = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.78, sy * 0.42, 0.12), screenGreen);
      scr.position.set(0, sy * 0.82, -0.15);
      scr.rotation.x = -0.25;
      group.add(base, scr);
    } else {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.y = sy / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    group.traverse((child) => {
      if (child.isMesh) child.userData.meta = meta;
    });
    scene.add(group);
    interactables.push(group);

    if (meta.collide) {
      const box = {
        id: meta.id,
        minX: meta.pos[0] - sx / 2,
        maxX: meta.pos[0] + sx / 2,
        minZ: meta.pos[2] - sz / 2,
        maxZ: meta.pos[2] + sz / 2,
        active: true,
      };
      colliders.push(box);
      if (meta.isConcealedDoor) secretDoorCollider = box;
      if (meta.isMainExitDoor) mainExitCollider = box;
    }
  }

  let doorTargetX = 0;
  let doorCurrentX = 0;
  let exitTargetOpen = 0;
  let exitCurrentOpen = 0;
  let exitDoorOpenFlag = false;
  let drawerTargetZ = -2.0;
  let drawerCurrentZ = -2.0;
  let cabinetTargetRot = 0;
  let cabinetCurrentRot = 0;
  let elapsed = 0;

  return {
    interactables,
    colliders,
    objectCount: ROOM2_OBJECTS.length,
    isExitDoorOpen() {
      return exitDoorOpenFlag;
    },
    toggleDeskDrawer() {
      drawerTargetZ = drawerTargetZ > -1.8 ? -2.0 : -1.62;
    },
    unlockCabinet() {
      cabinetTargetRot = 1.65;
    },
    revealSecretPlaque(earnedKey) {
      if (plaqueMeshMat) {
        plaqueMeshMat.map = makePlaqueTexture(earnedKey);
        plaqueMeshMat.needsUpdate = true;
      }
    },
    openSecretDoor() {
      doorTargetX = 2.65;
      if (secretDoorCollider) secretDoorCollider.active = false;
    },
    openMainExitDoor() {
      exitDoorOpenFlag = true;
      exitTargetOpen = 0.92;
      if (mainExitCollider) mainExitCollider.active = false;
      exitSignMat.map = makeExitSignTexture(true);
      exitSignMat.emissive.setHex(0x064e3b);
      exitSignMat.needsUpdate = true;
      neonRedMat.color.setHex(0x00ffa3);
      neonRedMat.emissive.setHex(0x00ffa3);
    },
    update(dt) {
      elapsed += dt;
      if (ceilingFan) ceilingFan.rotation.y += dt * 0.55;
      if (secretDoorGroup && Math.abs(doorTargetX - doorCurrentX) > 0.01) {
        doorCurrentX += (doorTargetX - doorCurrentX) * Math.min(1, dt * 1.8);
        secretDoorGroup.position.x = doorCurrentX;
      }
      if (mainExitLeft && mainExitRight && Math.abs(exitTargetOpen - exitCurrentOpen) > 0.005) {
        exitCurrentOpen += (exitTargetOpen - exitCurrentOpen) * Math.min(1, dt * 1.8);
        mainExitLeft.position.z = -0.5 - exitCurrentOpen;
        mainExitRight.position.z = 0.5 + exitCurrentOpen;
      }
      if (deskDrawerGroup && Math.abs(drawerTargetZ - drawerCurrentZ) > 0.005) {
        drawerCurrentZ += (drawerTargetZ - drawerCurrentZ) * Math.min(1, dt * 5.0);
        deskDrawerGroup.position.z = drawerCurrentZ;
      }
      if (cabinetDoorGroup && Math.abs(cabinetTargetRot - cabinetCurrentRot) > 0.005) {
        cabinetCurrentRot += (cabinetTargetRot - cabinetCurrentRot) * Math.min(1, dt * 3.0);
        cabinetDoorGroup.rotation.y = cabinetCurrentRot;
      }
      for (const l of serverLeds) {
        const pulse = Math.sin(elapsed * l.speed + l.phase) > 0.15 ? 1.8 : 0.15;
        l.mat.emissiveIntensity = pulse;
      }
    },
  };
}
