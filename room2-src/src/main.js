import * as THREE from "three";
import { api } from "./api/client.js";
import { buildOfficeScene } from "./scene/office.js";
import { FirstPersonController } from "./controls/player.js";
import { TerminalSidebar } from "./terminal/sidebar.js";
import { UIManager } from "./ui/panels.js";

const viewportPane = document.getElementById("viewport-pane");
const canvas = document.getElementById("room-canvas");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 80);

const office = buildOfficeScene(scene);
let ui;
const terminal = new TerminalSidebar((progress, res) => {
  if (!ui) return;
  if (res?.room2_completion_credential) {
    const box = document.getElementById("mk-credential-box");
    if (box) {
      box.classList.remove("hidden");
      box.textContent = `Main Exit Open! Signed Room 2 Credential (for Room 3): ${res.room2_completion_credential}`;
    }
  }
  ui.updateProgress(progress, null, res?.room3_url);
  if (res?.message) ui.toast(res.message, res.correct === false || res.unlocked === false ? "error" : "success");
});

const controller = new FirstPersonController(
  camera,
  canvas,
  office,
  (meta) => ui.showEvidence(meta),
  () => ui.redirectToRoom3()
);
ui = new UIManager(office, controller);

document.getElementById("btn-toggle-terminal")?.addEventListener("click", () => {
  terminal.toggle();
});

// Touch D-Pad controls
const dirMap = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};
document.querySelectorAll("[data-touch-dir]").forEach((btn) => {
  const [x, y] = dirMap[btn.getAttribute("data-touch-dir")];
  const start = (e) => {
    e.preventDefault();
    controller.setTouchMove(x, y);
  };
  const stop = (e) => {
    e.preventDefault();
    controller.setTouchMove(0, 0);
  };
  btn.addEventListener("touchstart", start, { passive: false });
  btn.addEventListener("touchend", stop, { passive: false });
  btn.addEventListener("mousedown", start);
  btn.addEventListener("mouseup", stop);
  btn.addEventListener("mouseleave", stop);
});
document.getElementById("btn-touch-interact")?.addEventListener("click", () => {
  controller.triggerInteract();
});

function handleResize() {
  const w = Math.max(200, viewportPane.clientWidth);
  const h = Math.max(200, viewportPane.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", handleResize);
window.addEventListener("room2:viewport-resized", handleResize);
handleResize();

function enterOffice(res, msg) {
  api.setToken(res.token);
  document.getElementById("entry-overlay").classList.add("hidden");
  ui.updateProgress(res.progress, res.challenges, res.room3_url || "../room3/");
  ui.toast(msg || `Welcome to Room 2 (${office.objectCount} unique 3D objects loaded).`, "info");
  controller.setEnabled(true);
  terminal.connect();
}

// Passcode gate check if player opens /room2/ directly without passing Room 1 gate
const passGate = document.getElementById("pass-gate");
async function bootEntry() {
  const savedR1 = sessionStorage.getItem("ctf_r1_key");
  if (savedR1 && (await api.verifyRoom1Hash(savedR1))) {
    const res = await api.verifyEntry("analyst_01", "Analyst Zero", savedR1);
    enterOffice(res, `Welcome to Room 2 (${office.objectCount} unique 3D objects loaded).`);
    return;
  }
  if (api.state.room1_verified) {
    const res = await api.getProgress();
    enterOffice({ ...res, token: "local-r2-session" }, `Resumed Room 2 (${office.objectCount} unique 3D objects loaded).`);
  }
}

if (sessionStorage.getItem("ctf_passcode_ok") === "1") {
  passGate.classList.add("hidden");
  bootEntry();
} else {
  document.getElementById("pass-gate-code")?.focus();
}

document.getElementById("pass-gate-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = document.getElementById("pass-gate-code").value;
  if (await api.checkPasscode(code)) {
    sessionStorage.setItem("ctf_passcode_ok", "1");
    passGate.classList.add("hidden");
    bootEntry();
  } else {
    document.getElementById("pass-gate-err").textContent = "Invalid passcode.";
  }
});

// Room 1 -> Room 2 Entry Gate
document.getElementById("entry-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("entry-error");
  errEl.classList.add("hidden");

  const pid = document.getElementById("entry-player-id").value.trim();
  const name = document.getElementById("entry-display-name").value.trim();
  const r1key = document.getElementById("entry-room1-key").value.trim();

  try {
    const res = await api.verifyEntry(pid, name, r1key);
    enterOffice(res);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
});

// Render loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  office.update(dt);
  controller.update(dt);
  renderer.render(scene, camera);
}
animate();
