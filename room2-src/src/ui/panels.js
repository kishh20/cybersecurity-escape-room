import { api } from "../api/client.js";
import { sfx } from "../audio/sfx.js";
import { ROOM2_BOOKS, ROOM2_DOCS } from "../objects/catalog.js";

export class UIManager {
  constructor(office, controller) {
    this.office = office;
    this.controller = controller;
    this.progress = null;
    this.challenges = [];
    this.room3Url = null;
    this.deadlineMs = null;
    this.currentDocName = null;
    this.currentDocPage = 0;

    this._bindBaseEvents();
    this._startTimerLoop();
  }

  toast(message, type = "success") {
    const c = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    c.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  flashPenalty() {
    const timerEl = document.getElementById("hud-timer");
    if (!timerEl) return;
    timerEl.classList.remove("penalty-flash");
    void timerEl.offsetWidth;
    timerEl.classList.add("penalty-flash");
  }

  _startTimerLoop() {
    setInterval(() => {
      const el = document.getElementById("hud-timer");
      if (!el || !this.deadlineMs) return;
      if (this.progress?.room2_completed) {
        el.textContent = "CLEARED";
        el.classList.add("solved");
        return;
      }
      const rem = Math.max(0, Math.ceil((this.deadlineMs - Date.now()) / 1000));
      const m = Math.floor(rem / 60);
      const s = String(rem % 60).padStart(2, "0");
      el.textContent = `${m}:${s}`;
      el.classList.toggle("danger", rem <= 180);
    }, 500);
  }

  updateProgress(progress, challenges, room3Url = null) {
    this.progress = progress;
    if (challenges) this.challenges = challenges;
    if (room3Url) this.room3Url = room3Url;

    if (typeof progress.remaining_seconds === "number" && !progress.room2_completed) {
      this.deadlineMs = Date.now() + progress.remaining_seconds * 1000;
    }

    const map = [
      ["ch1_filesystem", "chip-ch1"],
      ["ch2_correlation", "chip-ch2"],
      ["ch3_metadata", "chip-ch3"],
      ["ch4_encoded", "chip-ch4"],
    ];
    for (const [cid, elId] of map) {
      const solved = !!progress.challenges?.[cid];
      const span = document.getElementById(elId);
      span.textContent = solved ? "✓" : "○";
      span.parentElement.classList.toggle("solved", solved);
    }

    // Chained physical unlocks
    if (progress.challenges?.ch1_filesystem) {
      this.office.unlockCabinet?.();
    }

    const doorChip = document.getElementById("chip-door");
    const doorState = document.getElementById("chip-door-state");
    if (progress.secret_door_opened) {
      doorState.textContent = "OPEN";
      doorChip.classList.add("solved");
      this.office.openSecretDoor();
    } else if (progress.secret_door_unlocked) {
      doorState.textContent = "READY";
      doorChip.classList.add("unlocked");
    } else {
      doorState.textContent = "🔒";
    }

    const masterChip = document.getElementById("chip-master");
    const masterState = document.getElementById("chip-master-state");
    if (progress.exit_door_unlocked || progress.master_key_solved) {
      masterState.textContent = "OPEN";
      masterChip.classList.add("solved");
      this.office.openMainExitDoor?.();
      this._ensureRoom3Button();
    } else if (progress.secret_door_opened) {
      masterState.textContent = "READY";
      masterChip.classList.add("unlocked");
    }

    this.renderChallenges();
  }

  _ensureRoom3Button() {
    const box = document.getElementById("mk-credential-box");
    if (!box) return;
    box.classList.remove("hidden");
    const savedCred = sessionStorage.getItem("ctf_r2_cred");
    if (savedCred && !box.textContent.includes("R2-CRED-")) {
      const txt = document.createElement("div");
      txt.textContent = `Main Exit Open! Signed Room 2 Credential (for Room 3): ${savedCred}`;
      box.prepend(txt);
    }
    if (!box.querySelector("#btn-go-room3")) {
      const btn = document.createElement("button");
      btn.id = "btn-go-room3";
      btn.className = "btn-primary";
      btn.style.marginTop = "8px";
      btn.style.display = "block";
      btn.textContent = "Proceed to Room 3 →";
      btn.addEventListener("click", () => this.redirectToRoom3());
      box.appendChild(btn);
    }
  }

  openDocument(docName) {
    const pages = ROOM2_DOCS[docName];
    if (!pages) return;
    document.exitPointerLock?.();
    this.currentDocName = docName;
    this.currentDocPage = 0;
    this._renderDocPage();
    document.getElementById("doc-modal").classList.remove("hidden");
    sfx.pageTurn();
  }

  _renderDocPage() {
    const pages = ROOM2_DOCS[this.currentDocName] || [];
    const el = document.getElementById("doc-page");
    document.getElementById("doc-title").textContent = `${this.currentDocName} · Page ${this.currentDocPage + 1}/${pages.length}`;
    el.textContent = pages[this.currentDocPage] || "";
    el.classList.remove("turn");
    void el.offsetWidth;
    el.classList.add("turn");
  }

  openBookshelfReader() {
    document.exitPointerLock?.();
    const list = document.getElementById("book-list");
    const detail = document.getElementById("book-detail");
    list.innerHTML = "";
    detail.textContent = "Select a volume from the shelf to inspect its marginalia.";
    ROOM2_BOOKS.forEach(([title, text], idx) => {
      const btn = document.createElement("button");
      btn.className = "book-btn";
      btn.textContent = `${idx + 1}. ${title}`;
      btn.addEventListener("click", () => {
        sfx.pageTurn();
        detail.textContent = `Volume ${idx + 1}: ${title}\n\n${text}`;
      });
      list.appendChild(btn);
    });
    document.getElementById("book-modal").classList.remove("hidden");
  }

  redirectToRoom3() {
    const url = this.room3Url || "../room3/";
    this.toast("Transitioning to Room 3...", "success");
    setTimeout(() => {
      window.location.href = url;
    }, 600);
  }

  async showEvidence(meta) {
    document.exitPointerLock?.();
    sfx.interact();

    if (meta.isAnimatedDrawer) {
      this.office.toggleDeskDrawer?.();
      sfx.slide();
    }
    if (meta.isReadableDoc) {
      this.openDocument(meta.isReadableDoc);
      return;
    }
    if (meta.isReadableBookshelf) {
      this.openBookshelfReader();
      return;
    }

    const card = document.getElementById("evidence-card");
    document.getElementById("ev-category").textContent = meta.category.replace(/_/g, " ");
    document.getElementById("ev-title").textContent = meta.name;
    document.getElementById("ev-id").textContent = `Object ID: ${meta.id}`;
    document.getElementById("ev-body").textContent = meta.note;

    const actions = document.getElementById("ev-actions");
    actions.innerHTML = "";

    // Concealed Master Bookshelf Door
    if (meta.isConcealedDoor) {
      const btn = document.createElement("button");
      btn.className = "btn-primary";
      btn.textContent = this.progress?.secret_door_opened ? "Door Opened" : "Attempt Concealed Latch";
      btn.disabled = !!this.progress?.secret_door_opened;
      btn.addEventListener("click", async () => {
        try {
          const res = await api.unlockSecretDoor();
          this.office.openSecretDoor();
          this.updateProgress(res.progress);
          sfx.slide();
          sfx.success();
          this.toast(res.message, "success");
          card.classList.add("hidden");
        } catch (err) {
          sfx.error();
          this.toast(err.message, "error");
        }
      });
      actions.appendChild(btn);
    }

    // Electronic Safe Keypad (backend-validated PIN)
    if (meta.isSafeKeypad) {
      if (this.progress?.safe_unlocked) {
        const msg = document.createElement("div");
        msg.className = "cred-box";
        msg.textContent = "Safe Unlocked: Check optic_glass_07.png for trailing bytes past IEND.";
        actions.appendChild(msg);
      } else {
        const display = document.createElement("div");
        display.className = "keypad-display";
        display.textContent = "____";
        let entered = "";
        const grid = document.createElement("div");
        grid.className = "keypad-grid";
        for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"]) {
          const b = document.createElement("button");
          b.className = "keypad-btn";
          b.textContent = k;
          b.addEventListener("click", async () => {
            sfx.beep(740, 0.04, "sine", 0.04);
            if (k === "C") {
              entered = "";
              display.textContent = "____";
            } else if (k === "OK") {
              try {
                const res = await api.verifySafePin(entered);
                this.updateProgress(res.progress);
                if (res.unlocked) {
                  sfx.success();
                  this.toast(res.message, "success");
                  display.textContent = "OPEN";
                } else {
                  sfx.error();
                  this.flashPenalty();
                  this.toast(res.message, "error");
                  entered = "";
                  display.textContent = "____";
                }
              } catch (err) {
                sfx.error();
                this.toast(err.message, "error");
              }
            } else if (entered.length < 4) {
              entered += k;
              display.textContent = entered.padEnd(4, "_");
            }
          });
          grid.appendChild(b);
        }
        actions.append(display, grid);
      }
    }

    // Secret Plaque / Console (fetch earned Master Key from backend ONLY once unlocked)
    if (meta.isSecretPlaque) {
      try {
        const plaque = await api.getSecretArea();
        document.getElementById("ev-body").textContent = `${plaque.message}\n\nMASTER KEY:\n${plaque.master_key}`;
        this.office.revealSecretPlaque?.(plaque.master_key);
      } catch (err) {
        document.getElementById("ev-body").textContent = err.message;
      }
    }

    // Separate Visible MAIN EXIT DOOR (to Room 3)
    if (meta.isMainExitDoor) {
      if (this.progress?.exit_door_unlocked) {
        const goBtn = document.createElement("button");
        goBtn.className = "btn-primary";
        goBtn.textContent = "Proceed to Room 3 →";
        goBtn.addEventListener("click", () => this.redirectToRoom3());
        actions.appendChild(goBtn);
      } else {
        const wrap = document.createElement("div");
        wrap.className = "ch-submit";
        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = "Enter Master Key (R2{...})";
        const btn = document.createElement("button");
        btn.className = "btn-primary";
        btn.textContent = "Unlock Exit";
        btn.addEventListener("click", async () => {
          try {
            const res = await api.submitMasterKey(input.value);
            this.updateProgress(res.progress, null, res.room3_url);
            if (res.correct) {
              sfx.slide();
              sfx.success();
              this.toast(res.message, "success");
              const box = document.getElementById("mk-credential-box");
              box.classList.remove("hidden");
              box.textContent = res.room2_completion_credential
                ? `Main Exit Open! Signed Room 2 Credential (for Room 3): ${res.room2_completion_credential}`
                : `Main Exit Open! Credential prefix: ${res.credential_prefix}`;
              this._ensureRoom3Button();
              card.classList.add("hidden");
            } else {
              sfx.error();
              this.flashPenalty();
              this.toast(res.message, "error");
            }
          } catch (err) {
            sfx.error();
            this.toast(err.message, "error");
          }
        });
        wrap.append(input, btn);
        actions.appendChild(wrap);
      }
    }

    card.classList.remove("hidden");
  }

  async renderChallenges() {
    const list = document.getElementById("challenge-list");
    list.innerHTML = "";
    for (const c of this.challenges) {
      const solved = !!this.progress?.challenges?.[c.challenge_id];
      const div = document.createElement("div");
      div.className = `challenge-item ${solved ? "solved" : ""}`;
      div.innerHTML = `
        <div class="ch-head">
          <strong>${c.title}</strong>
          <span class="status-pill ${solved ? "solved" : ""}">${solved ? "SOLVED" : c.difficulty}</span>
        </div>
        <p class="ch-desc">${c.category} • ${c.points} pts</p>
        <div class="ch-submit">
          <input type="text" placeholder="R2{...}" ${solved ? "disabled" : ""} data-flag-input="${c.challenge_id}" />
          <button class="btn-primary" ${solved ? "disabled" : ""} data-flag-btn="${c.challenge_id}">${solved ? "Done" : "Submit"}</button>
        </div>
        <div class="hints-row" data-hints-box="${c.challenge_id}">
          <button class="hint-btn" data-load-hints="${c.challenge_id}">Load Progressive Hints (1–3)</button>
        </div>
      `;
      list.appendChild(div);
    }

    list.querySelectorAll("[data-flag-btn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cid = btn.getAttribute("data-flag-btn");
        const input = list.querySelector(`[data-flag-input="${cid}"]`);
        try {
          const res = await api.submitFlag(cid, input.value);
          this.updateProgress(res.progress);
          if (res.correct) {
            sfx.success();
          } else {
            sfx.error();
            this.flashPenalty();
          }
          this.toast(res.message, res.correct ? "success" : "error");
        } catch (err) {
          sfx.error();
          this.toast(err.message, "error");
        }
      });
    });

    list.querySelectorAll("[data-load-hints]").forEach((btn) => {
      btn.addEventListener("click", () => this.loadHints(btn.getAttribute("data-load-hints")));
    });

    const mkBox = document.getElementById("master-key-box");
    const mkInput = document.getElementById("input-master-key");
    const mkBtn = document.getElementById("btn-submit-master");
    const mkStatus = document.getElementById("mk-status");
    const unlocked = !!this.progress?.secret_door_opened;
    const solved = !!this.progress?.master_key_solved;

    mkBox.classList.toggle("locked", !unlocked);
    mkBox.classList.toggle("solved", solved);
    mkInput.disabled = !unlocked || solved;
    mkBtn.disabled = !unlocked || solved;
    mkStatus.textContent = solved ? "VERIFIED" : unlocked ? "READY" : "LOCKED";
    mkStatus.className = `status-pill ${solved ? "solved" : ""}`;
  }

  async loadHints(challenge_id) {
    const box = document.querySelector(`[data-hints-box="${challenge_id}"]`);
    try {
      const data = await api.getHints(challenge_id);
      box.innerHTML = "";
      for (const h of data.hints) {
        if (h.unlocked) {
          const btn = document.createElement("button");
          btn.className = "hint-btn";
          btn.textContent = `Hint ${h.level}: Reveal`;
          const txt = document.createElement("div");
          txt.className = "hint-text hidden";
          txt.textContent = h.text;
          btn.addEventListener("click", async () => {
            try {
              await api.unlockHint(challenge_id, h.level);
              txt.classList.remove("hidden");
              btn.remove();
            } catch (err) {
              this.toast(err.message, "error");
            }
          });
          box.append(btn, txt);
        } else {
          const lockedBtn = document.createElement("button");
          lockedBtn.className = "hint-btn";
          lockedBtn.disabled = true;
          lockedBtn.textContent = `Hint ${h.level} Locked (${h.requirement})`;
          box.appendChild(lockedBtn);
        }
      }
    } catch (err) {
      this.toast(err.message, "error");
    }
  }

  _bindBaseEvents() {
    document.getElementById("btn-close-evidence").addEventListener("click", () => {
      document.getElementById("evidence-card").classList.add("hidden");
    });

    document.getElementById("btn-open-challenges").addEventListener("click", () => {
      document.exitPointerLock?.();
      document.getElementById("challenge-drawer").classList.toggle("hidden");
    });

    document.getElementById("btn-close-challenges").addEventListener("click", () => {
      document.getElementById("challenge-drawer").classList.add("hidden");
    });

    document.querySelectorAll("[data-open-panel]").forEach((el) => {
      el.addEventListener("click", () => {
        document.exitPointerLock?.();
        document.getElementById("challenge-drawer").classList.remove("hidden");
      });
    });

    // Sound mute button
    const muteBtn = document.getElementById("btn-mute");
    if (muteBtn) {
      muteBtn.addEventListener("click", () => {
        const muted = sfx.toggleMute();
        muteBtn.textContent = muted ? "🔇" : "🔊";
        muteBtn.title = muted ? "Unmute Ambient Sound & SFX" : "Mute Sound";
      });
    }

    // Document reader buttons
    document.getElementById("doc-prev")?.addEventListener("click", () => {
      if (this.currentDocPage > 0) {
        this.currentDocPage--;
        this._renderDocPage();
        sfx.pageTurn();
      }
    });
    document.getElementById("doc-next")?.addEventListener("click", () => {
      const pages = ROOM2_DOCS[this.currentDocName] || [];
      if (this.currentDocPage < pages.length - 1) {
        this.currentDocPage++;
        this._renderDocPage();
        sfx.pageTurn();
      }
    });
    document.getElementById("doc-close")?.addEventListener("click", () => {
      document.getElementById("doc-modal").classList.add("hidden");
    });

    // Bookshelf modal close
    document.getElementById("book-close")?.addEventListener("click", () => {
      document.getElementById("book-modal").classList.add("hidden");
    });

    document.getElementById("btn-submit-master").addEventListener("click", async () => {
      const val = document.getElementById("input-master-key").value;
      try {
        const res = await api.submitMasterKey(val);
        this.updateProgress(res.progress, null, res.room3_url);
        if (res.correct) {
          sfx.slide();
          sfx.success();
          const box = document.getElementById("mk-credential-box");
          box.classList.remove("hidden");
          box.innerHTML = res.room2_completion_credential
            ? `<strong>Main Exit Open! Signed Room 2 Credential (for Room 3):</strong><br/>${res.room2_completion_credential}`
            : `<strong>Main Exit Open!</strong> Credential prefix: ${res.credential_prefix}`;
        } else {
          sfx.error();
          this.flashPenalty();
        }
        this.toast(res.message, res.correct ? "success" : "error");
      } catch (err) {
        sfx.error();
        this.toast(err.message, "error");
      }
    });

    // Pause / Resume
    const pauseOverlay = document.getElementById("pause-overlay");
    document.getElementById("btn-pause").addEventListener("click", () => {
      this.controller.setEnabled(false);
      pauseOverlay.classList.remove("hidden");
    });
    document.getElementById("btn-resume").addEventListener("click", () => {
      pauseOverlay.classList.add("hidden");
      this.controller.setEnabled(true);
    });
    document.getElementById("btn-reset-pos").addEventListener("click", () => {
      this.controller.resetPosition();
      pauseOverlay.classList.add("hidden");
      this.controller.setEnabled(true);
    });

    // Developer / Instructor Mode
    const devOverlay = document.getElementById("dev-overlay");
    document.getElementById("btn-open-dev").addEventListener("click", () => {
      document.exitPointerLock?.();
      devOverlay.classList.remove("hidden");
    });
    document.getElementById("btn-close-dev").addEventListener("click", () => {
      devOverlay.classList.add("hidden");
    });
    document.getElementById("dev-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("dev-error");
      errEl.classList.add("hidden");
      try {
        const res = await api.devLogin(
          document.getElementById("dev-user").value,
          document.getElementById("dev-pass").value
        );
        api.setDevToken(res.token);
        document.getElementById("dev-login-view").classList.add("hidden");
        document.getElementById("dev-dashboard-view").classList.remove("hidden");
        this.loadDevTab("answers");
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });

    document.querySelectorAll(".dev-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".dev-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        this.loadDevTab(tab.getAttribute("data-tab"));
      });
    });
  }

  async loadDevTab(tab) {
    const out = document.getElementById("dev-tab-content");
    out.innerHTML = "<p class='mono-dim'>Loading...</p>";
    try {
      if (tab === "answers") {
        const data = await api.devChallenges();
        out.innerHTML = data.challenges
          .map(
            (c) => `
          <div class="dev-card">
            <strong>${c.title}</strong> (${c.difficulty}) — <code>${c.filesystem_location}</code><br/>
            <span>Answer:</span> <code style="color:#00ffa3">${c.correct_answer}</code>
            <pre>${c.walkthrough}</pre>
          </div>`
          )
          .join("");
        out.innerHTML += `
          <div class="dev-card" style="border-color:#00ffa3">
            <strong>${data.master_key.title}</strong><br/>
            <span>Master Key:</span> <code style="color:#00ffa3">${data.master_key.correct_answer}</code>
            <p class="mono-dim" style="margin-top:4px">${data.master_key.note}</p>
          </div>`;
      } else if (tab === "players") {
        const data = await api.devPlayers();
        out.innerHTML = data.players
          .map(
            (p) => `
          <div class="dev-card">
            <strong>${p.player_id}</strong> (${p.display_name}) — Score: ${p.progress?.score ?? 0} | Failed: ${p.failed_attempts} | Hints: ${p.hints_used}
            <button class="btn-secondary" style="float:right" data-reset-player="${p.player_id}">Reset</button>
          </div>`
          )
          .join("") || "<p class='mono-dim'>No players yet.</p>";
        out.querySelectorAll("[data-reset-player]").forEach((b) => {
          b.addEventListener("click", async () => {
            await api.devResetPlayer(b.getAttribute("data-reset-player"));
            this.toast("Player test session reset.", "info");
            this.loadDevTab("players");
          });
        });
      } else if (tab === "health") {
        const data = await api.devContainerHealth();
        out.innerHTML = `
          <div class="dev-card" style="border-color:#38bdf8;margin-bottom:10px">
            <strong>Developer Door Preview (Visual Inspection Only)</strong>
            <p class="mono-dim" style="margin:6px 0">Backend-verified via <code>POST /api/dev/preview-doors</code> (requires instructor role; off for normal players). Does not issue Room 3 credentials.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn-secondary" id="btn-prev-secret">Open Concealed Bookshelf</button>
              <button class="btn-secondary" id="btn-prev-exit">Open Main Exit Door</button>
              <button class="btn-primary" id="btn-prev-both">Open Both Doors</button>
            </div>
          </div>
          <div class="dev-card"><pre>${JSON.stringify(data, null, 2)}</pre></div>`;

        const runPreview = async (door) => {
          try {
            const res = await api.devPreviewDoors(door);
            if (res.open_secret_door) this.office.openSecretDoor?.();
            if (res.open_exit_door) this.office.openMainExitDoor?.();
            sfx.slide();
            this.toast(res.message, "info");
          } catch (err) {
            this.toast(err.message, "error");
          }
        };
        out.querySelector("#btn-prev-secret")?.addEventListener("click", () => runPreview("secret"));
        out.querySelector("#btn-prev-exit")?.addEventListener("click", () => runPreview("exit"));
        out.querySelector("#btn-prev-both")?.addEventListener("click", () => runPreview("both"));
      } else if (tab === "logs") {
        const data = await api.devAuditLogs();
        out.innerHTML = `<div class="dev-card"><pre>${data.logs
          .map((l) => `[${l.created_at}] ${l.actor_id} (${l.event_type}): ${l.details}`)
          .join("\n")}</pre></div>`;
      }
    } catch (err) {
      out.innerHTML = `<div class="error-msg">${err.message}</div>`;
    }
  }
}
