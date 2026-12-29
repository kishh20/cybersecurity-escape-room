import * as THREE from "three";

export class FirstPersonController {
  constructor(camera, domElement, office, onInteract, onExitWalkthrough) {
    this.camera = camera;
    this.domElement = domElement;
    this.office = office;
    this.onInteract = onInteract;
    this.onExitWalkthrough = onExitWalkthrough;

    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.locked = false;
    this.enabled = false;
    this.exitTriggered = false;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 4.6;
    this.center = new THREE.Vector2(0, 0);
    this.focusedMeta = null;
    this.highlightedMeshes = [];

    this.promptEl = document.getElementById("interact-prompt");
    this.promptLabel = document.getElementById("interact-label");

    this.resetPosition();
    this._bindEvents();
    this._bindTouchEvents();
  }

  resetPosition() {
    this.camera.position.set(0, 1.65, 5.4);
    this.yaw = 0;
    this.pitch = 0;
    this.exitTriggered = false;
    this._applyRotation();
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag && document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
  }

  setTouchMove(x, y) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  triggerInteract() {
    if (this.enabled && this.focusedMeta) {
      this.onInteract(this.focusedMeta);
    }
  }

  _applyRotation() {
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  _clearHighlight() {
    for (const item of this.highlightedMeshes) {
      if (item.mat && item.mat.emissive) {
        item.mat.emissive.copy(item.origEmissive);
        item.mat.emissiveIntensity = item.origIntensity;
      }
    }
    this.highlightedMeshes = [];
  }

  _applyHighlight(group) {
    this._clearHighlight();
    if (!group) return;
    group.traverse((child) => {
      if (child.isMesh && child.material && child.material.emissive && child.material.isMeshStandardMaterial) {
        this.highlightedMeshes.push({
          mat: child.material,
          origEmissive: child.material.emissive.clone(),
          origIntensity: child.material.emissiveIntensity,
        });
        child.material.emissive.lerp(new THREE.Color(0x00ffa3), 0.35);
        child.material.emissiveIntensity = Math.max(child.material.emissiveIntensity, 0.45);
      }
    });
  }

  _bindEvents() {
    this.domElement.addEventListener("click", () => {
      if (this.enabled && document.pointerLockElement !== this.domElement) {
        this.domElement.requestPointerLock?.();
      }
    });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.domElement;
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.locked || !this.enabled) return;
      const sens = 0.0022;
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - e.movementY * sens));
      this._applyRotation();
    });

    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.closest("#terminal-sidebar, #ws")) {
        return;
      }
      this.keys.add(e.code);
      if (e.code === "KeyE" && this.enabled && this.focusedMeta) {
        this.onInteract(this.focusedMeta);
      }
      if (e.code === "Escape") {
        document.exitPointerLock?.();
      }
    });

    document.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
  }

  _bindTouchEvents() {
    let lastX = 0;
    let lastY = 0;
    let dragging = false;

    this.domElement.addEventListener(
      "touchstart",
      (e) => {
        if (!this.enabled || e.touches.length !== 1) return;
        dragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      },
      { passive: true }
    );
    this.domElement.addEventListener(
      "touchmove",
      (e) => {
        if (!dragging || !this.enabled || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - lastX;
        const dy = e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
        this.yaw -= dx * 0.006;
        this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * 0.006));
        this._applyRotation();
      },
      { passive: true }
    );
    this.domElement.addEventListener("touchend", () => {
      dragging = false;
    });
  }

  _collides(nx, nz) {
    const r = 0.35;
    if (nx < -9.5 + r || nz > 7.0 - r) return true;

    // East wall + Main Exit Door threshold (Z: 4.1..6.1)
    if (nx > 9.5 - r) {
      if (this.office.isExitDoorOpen?.() && nz >= 4.2 && nz <= 6.0 && nx < 12.2) {
        return false;
      }
      return true;
    }

    // North wall + ONE concealed bookshelf doorway / secret alcove
    if (nz < -7.15 - r) {
      if (nx < -2.85 + r || nx > 2.85 - r || nz < -10.4 + r) return true;
    }

    for (const c of this.office.colliders) {
      if (!c.active) continue;
      if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  update(dt) {
    if (!this.enabled) {
      this.promptEl.classList.add("hidden");
      this._clearHighlight();
      return;
    }

    const sprinting = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const speed = sprinting ? 7.4 : 4.5;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) move.add(fwd);
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) move.sub(fwd);
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) move.add(right);
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) move.sub(right);
    if (Math.abs(this.touchMove.y) > 0.05) move.addScaledVector(fwd, this.touchMove.y);
    if (Math.abs(this.touchMove.x) > 0.05) move.addScaledVector(right, this.touchMove.x);

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed * dt);
      const tryX = this.camera.position.x + move.x;
      const tryZ = this.camera.position.z + move.z;
      if (!this._collides(tryX, this.camera.position.z)) this.camera.position.x = tryX;
      if (!this._collides(this.camera.position.x, tryZ)) this.camera.position.z = tryZ;
    }

    // Walking through the opened Main Exit Door triggers Room 3 transition
    if (
      !this.exitTriggered &&
      this.office.isExitDoorOpen?.() &&
      this.camera.position.x > 10.25 &&
      this.camera.position.z >= 4.1 &&
      this.camera.position.z <= 6.1
    ) {
      this.exitTriggered = true;
      this.onExitWalkthrough?.();
    }

    // Raycast for targeted object highlight & prompt
    this.raycaster.setFromCamera(this.center, this.camera);
    const hits = this.raycaster.intersectObjects(this.office.interactables, true);
    const hitMesh = hits.find((h) => h.object.userData?.meta)?.object || null;
    const hitMeta = hitMesh?.userData.meta || null;

    if (hitMeta !== this.focusedMeta) {
      this.focusedMeta = hitMeta;
      const targetGroup = hitMeta ? this.office.interactables.find((g) => g.name === hitMeta.id) : null;
      this._applyHighlight(targetGroup);
    }

    if (hitMeta) {
      const verb = hitMeta.isReadableDoc
        ? "READ"
        : hitMeta.isReadableBookshelf
          ? "BROWSE BOOKS"
          : hitMeta.isSafeKeypad
            ? "OPEN KEYPAD"
            : hitMeta.isMainExitDoor
              ? this.office.isExitDoorOpen?.()
                ? "PROCEED TO ROOM 3"
                : "UNLOCK EXIT"
              : "INTERACT";
      this.promptLabel.textContent = `PRESS E TO ${verb} — ${hitMeta.name}`;
      this.promptEl.classList.remove("hidden");
    } else {
      this.promptEl.classList.add("hidden");
    }
  }
}
