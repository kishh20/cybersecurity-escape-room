/**
 * Room 2 Webshell Sidebar — exact Room 1 `#ws` terminal look & workflow,
 * running locally against the authentic Room 2 VFS (real PNGs + multi-layer artifacts).
 */

import { R2_DATA } from "../data/r2data.js";
import { api } from "../api/client.js";
import { WebshellEngine, mountWebshellUI } from "./webshell.js";

export class TerminalSidebar {
  constructor(onProgress = null) {
    this.onProgress = onProgress;
    this.ws = document.getElementById("ws");
    this.engine = new WebshellEngine({
      user: "analyst",
      host: "webshell",
      home: "/home/analyst",
      vfs: R2_DATA.VFS,
      helpExtra:
        "Room 2 shortcuts: submit <flag>  |  safe <pin>  |  door  |  unlock <master>",
      getUsage: () => {
        const t = document.getElementById("hud-timer")?.textContent || "45:00";
        return `disk: 18K of 1G  |  network: disabled  |  time left: ${t}`;
      },
      customCommands: {
        submit: async (args) => {
          const flag = args[0] || "";
          if (!flag) return "usage: submit <R2{...}>";
          if (!api.token) return "Verify Room 1 entry first.";
          // Match challenge id via local API auto-match helper
          const res = await api.submitFlagAuto(flag);
          if (this.onProgress && res.progress) this.onProgress(res.progress, res);
          return res.message;
        },
        safe: async (args) => {
          const pin = args[0] || "";
          if (!pin) return "usage: safe <4-digit-pin>";
          try {
            const res = await api.verifySafePin(pin);
            if (this.onProgress && res.progress) this.onProgress(res.progress, res);
            return res.message;
          } catch (e) {
            return e.message;
          }
        },
        door: async () => {
          try {
            const res = await api.unlockSecretDoor();
            if (this.onProgress && res.progress) this.onProgress(res.progress, res);
            return res.message;
          } catch (e) {
            return e.message;
          }
        },
        unlock: async (args) => {
          const mk = args[0] || "";
          if (!mk) return "usage: unlock <master_key>";
          try {
            const res = await api.submitMasterKey(mk);
            if (this.onProgress && res.progress) this.onProgress(res.progress, res);
            return res.message + (res.room2_completion_credential ? `\nCredential: ${res.room2_completion_credential}` : "");
          } catch (e) {
            return e.message;
          }
        },
      },
    });

    this.ui = mountWebshellUI(this.engine, {
      ws: this.ws,
      term: document.getElementById("term"),
      out: document.getElementById("out"),
      cmd: document.getElementById("cmd"),
      bh: document.getElementById("bh"),
      br: document.getElementById("br"),
      bf: document.getElementById("bf"),
      bx: document.getElementById("bx"),
      bo: document.getElementById("bo"),
    });
  }

  open() {
    this.ui.open();
  }

  close() {
    this.ui.close();
  }

  toggle() {
    this.ui.toggle();
  }

  focus() {
    this.ui.focus();
  }

  connect() {
    // Webshell runs 100% client-side; nothing external to attach.
    this.ui.open();
  }
}
