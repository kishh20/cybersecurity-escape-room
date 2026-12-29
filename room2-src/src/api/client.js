/**
 * Client-side Room 2 API adapter for static GitHub Pages deployment.
 * Mirrors the exact Room 2 rules, timer (45:00), penalties, progressive hints,
 * SHA-256 verification, and XOR-locked Master Key plaque — zero plaintext secrets.
 */

import { R2_DATA } from "../data/r2data.js";

const STORAGE_KEY = "ctf_r2_state_v1";
const DURATION_SEC = 1800;
const PENALTY_FLAG = 0;
const PENALTY_PIN = 0;
const PENALTY_MASTER = 0;
const HINT2_ATTEMPTS = 2;
const HINT2_SECONDS = 180;
const HINT3_ATTEMPTS = 4;
const HINT3_SECONDS = 420;

const CHALLENGE_DEFS = [
  {
    challenge_id: "ch1_filesystem",
    title: "Snapshot Forensics",
    category: "FILESYSTEM",
    difficulty: "HARD",
    points: 250,
    total_hints: 3,
    hints: [
      "Surface folders contain noise left behind during evacuation. Look deeper into hidden directories.",
      "Valid recovery shards share a single chain marker referenced in the snapshot recovery manifest.",
      "Use `find` with `-type f` and `grep -rn` for the chain marker inside `sys_snapshots/`, then join the three ordered shards.",
    ],
  },
  {
    challenge_id: "ch2_correlation",
    title: "Dossier Correlation",
    category: "CORRELATION",
    difficulty: "HARD",
    points: 250,
    total_hints: 3,
    hints: [
      "Drafts and superseded directives conflict with the signed record. Always verify dates and status first.",
      "Identify which badge remained authorized after 04:00 in the access events log, then trace it in the personnel ledger.",
      "Use `ls -lt`, `grep`, and `awk` across `incident_dossier/` to match the active badge to its vault code and confirmed sector.",
    ],
  },
  {
    challenge_id: "ch3_metadata",
    title: "Optic Metadata Audit",
    category: "METADATA",
    difficulty: "VERY HARD",
    points: 300,
    total_hints: 3,
    hints: [
      "Looking at an image hides the records stored inside its headers and after its end marker.",
      "Compare metadata across all PNG files in the forensic captures folder—only one bears investigator `k.vance`.",
      "Inspect PNG text chunks with `exiftool` and check trailing bytes past `IEND` using `strings` on the mirror capture.",
    ],
  },
  {
    challenge_id: "ch4_encoded",
    title: "Signal De-layering",
    category: "ENCODING",
    difficulty: "VERY HARD",
    points: 300,
    total_hints: 3,
    hints: [
      "The intercepted carrier was wrapped in four sequential transformations—one decode step is never enough.",
      "Check the decoding protocol file inside `cipher_intercepts/` and ignore single-stage decoys.",
      "Peel the layers in exact reverse order using `base64 -d`, `rev`, `xxd -r -p`, and `tr 'A-Za-z' 'N-ZA-Mn-za-m'`.",
    ],
  },
];

const MASTER_HINTS = [
  "The final master phrase is sealed inside the concealed archive behind the Master Bookshelf.",
  "Open the concealed bookshelf door after solving all four challenges, then inspect the unlocked vault plaque.",
  "Submit the exact `R2{...}` Master Key on the visible Main Exit Door (East wall) to open Room 3.",
];

const ENC = new TextEncoder();

async function shaBytes(str) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", ENC.encode(str)));
}

async function shaHex(str) {
  return Array.from(await shaBytes(str), (b) => b.toString(16).padStart(2, "0")).join("");
}

function defaultState(player_id = "analyst_01", display_name = "Analyst Zero") {
  return {
    player_id,
    display_name,
    room1_verified: false,
    entered_at: null,
    penalty_seconds: 0,
    score: 0,
    challenges: {
      ch1_filesystem: false,
      ch2_correlation: false,
      ch3_metadata: false,
      ch4_encoded: false,
    },
    solved_flags: {},
    failed: {},
    hints_viewed: {},
    safe_unlocked: false,
    secret_door_unlocked: false,
    secret_door_opened: false,
    master_key_solved: false,
    exit_door_unlocked: false,
    room2_completed: false,
    room3_eligible: false,
    credential: null,
    credential_prefix: null,
  };
}

class LocalApiClient {
  constructor() {
    this.token = null;
    this.state = this._loadState();
    if (this.state.room1_verified) this.token = "local-r2-session";
  }

  _loadState() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return { ...defaultState(), ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return defaultState();
  }

  _saveState() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore
    }
  }

  setToken(token) {
    this.token = token;
  }

  setDevToken() {}

  _elapsedSec() {
    if (!this.state.entered_at) return 0;
    return Math.max(0, Math.floor((Date.now() - this.state.entered_at) / 1000));
  }

  _remainingSec() {
    const dl = Number(sessionStorage.getItem("ctf_deadline_ms"));
    if (dl > 0) return Math.max(0, Math.ceil((dl - Date.now()) / 1000));
    const totalMs = Number(sessionStorage.getItem("ctf_total_ms")) || DURATION_SEC * 1000;
    return Math.max(0, Math.ceil(totalMs / 1000));
  }

  _allFourSolved() {
    return Object.values(this.state.challenges).every(Boolean);
  }

  _publicProgress() {
    const rem = this._remainingSec();
    return {
      player_id: this.state.player_id,
      score: this.state.score,
      remaining_seconds: rem,
      timed_out: rem <= 0 && !this.state.room2_completed,
      challenges: { ...this.state.challenges },
      safe_unlocked: this.state.safe_unlocked,
      secret_door_unlocked: this.state.secret_door_unlocked,
      secret_door_opened: this.state.secret_door_opened,
      master_key_solved: this.state.master_key_solved,
      exit_door_unlocked: this.state.exit_door_unlocked,
      room2_completed: this.state.room2_completed,
      room3_eligible: this.state.room3_eligible,
    };
  }

  _publicChallenges() {
    return CHALLENGE_DEFS.map(({ hints, ...rest }) => rest);
  }

  async checkPasscode(code) {
    const h = await shaHex((code || "").trim());
    const mins = R2_DATA.PASS_MAP?.[h];
    if (!mins) return false;
    sessionStorage.setItem("ctf_total_ms", String(mins * 60000));
    if (!Number(sessionStorage.getItem("ctf_deadline_ms"))) {
      sessionStorage.setItem("ctf_deadline_ms", String(Date.now() + mins * 60000));
    }
    return true;
  }

  async verifyRoom1Hash(key) {
    return (await shaHex((key || "").trim())) === R2_DATA.R1_HASH;
  }

  async verifyEntry(player_id, display_name, room1_key) {
    const pid = (player_id || "").trim();
    if (!pid || pid.length > 64) throw new Error("Valid player_id (1-64 chars) is required.");
    if (!(await this.verifyRoom1Hash(room1_key))) {
      throw new Error("Room 1 completion key could not be verified. Room 2 remains locked.");
    }
    this.state.player_id = pid;
    this.state.display_name = (display_name || "Analyst Zero").trim() || "Analyst Zero";
    this.state.room1_verified = true;
    if (!this.state.entered_at) this.state.entered_at = Date.now();
    if (!Number(sessionStorage.getItem("ctf_deadline_ms"))) {
      const totalMs = Number(sessionStorage.getItem("ctf_total_ms")) || DURATION_SEC * 1000;
      sessionStorage.setItem("ctf_deadline_ms", String(Date.now() + totalMs));
    }
    this.token = "local-r2-session";
    this._saveState();
    sessionStorage.setItem("ctf_r1_key", room1_key.trim());
    sessionStorage.setItem("ctf_r1_done", "1");
    return {
      room2_unlocked: true,
      token: this.token,
      player: { id: pid, display_name: this.state.display_name },
      progress: this._publicProgress(),
      challenges: this._publicChallenges(),
      room3_url: "../room3/",
    };
  }

  async getProgress() {
    return {
      progress: this._publicProgress(),
      challenges: this._publicChallenges(),
      room3_url: this.state.exit_door_unlocked ? "../room3/" : null,
    };
  }

  async submitFlag(challenge_id, flag) {
    if (!this.state.room1_verified) throw new Error("Room 1 completion must be verified first.");
    if (this._remainingSec() <= 0 && !this.state.room2_completed) {
      throw new Error("Time expired! Lockdown engaged.");
    }
    const cdef = CHALLENGE_DEFS.find((c) => c.challenge_id === challenge_id);
    if (!cdef) throw new Error("Unknown challenge identifier.");
    const trimmed = (flag || "").trim();
    if (!trimmed) throw new Error("Flag value cannot be empty.");
    if (this.state.challenges[challenge_id]) {
      return {
        correct: true,
        already_solved: true,
        message: `${cdef.title} is already verified.`,
        progress: this._publicProgress(),
      };
    }

    const ok = (await shaHex(trimmed)) === R2_DATA.FLAG_HASHES[challenge_id];
    if (ok) {
      this.state.challenges[challenge_id] = true;
      this.state.solved_flags[challenge_id] = trimmed;
      this.state.score += cdef.points;
      if (this._allFourSolved()) this.state.secret_door_unlocked = true;
      this._saveState();
      let msg = `Verified! ${cdef.title} solved.`;
      if (challenge_id === "ch1_filesystem") msg += " Steel Filing Cabinet A latch has disengaged.";
      else if (challenge_id === "ch2_correlation") msg += " The Office Safe keypad is now powered on.";
      if (this.state.secret_door_unlocked) {
        msg += " All four flags verified — the concealed Master Bookshelf door can now be unlocked!";
      }
      return { correct: true, message: msg, progress: this._publicProgress() };
    }

    this.state.failed[challenge_id] = (this.state.failed[challenge_id] || 0) + 1;
    this._saveState();
    return {
      correct: false,
      failed_attempts: this.state.failed[challenge_id],
      penalty_seconds: 0,
      message: "Incorrect flag. Keep investigating.",
      progress: this._publicProgress(),
    };
  }

  async submitFlagAuto(flag) {
    const h = await shaHex((flag || "").trim());
    for (const cdef of CHALLENGE_DEFS) {
      if (R2_DATA.FLAG_HASHES[cdef.challenge_id] === h) {
        return this.submitFlag(cdef.challenge_id, flag);
      }
    }
    this._saveState();
    return {
      correct: false,
      penalty_seconds: 0,
      message: "Incorrect flag. Keep investigating.",
      progress: this._publicProgress(),
    };
  }

  async verifySafePin(pin) {
    if (!this.state.challenges.ch2_correlation) {
      throw new Error("The safe dial is frozen. Solve Dossier Correlation first.");
    }
    const trimmed = (pin || "").trim();
    if (!trimmed) throw new Error("PIN cannot be empty.");
    if ((await shaHex(trimmed)) === R2_DATA.SAFE_PIN_HASH) {
      this.state.safe_unlocked = true;
      this._saveState();
      return {
        unlocked: true,
        message: "The safe clicks open! Inside is a note: 'The mirror capture optic_glass_07.png hides data past its end marker.'",
        progress: this._publicProgress(),
      };
    }
    this._saveState();
    return {
      unlocked: false,
      penalty_seconds: 0,
      message: "Invalid PIN. Check the stopped wall clock.",
      progress: this._publicProgress(),
    };
  }

  async unlockSecretDoor() {
    if (!this._allFourSolved()) {
      throw new Error("Investigation incomplete. All four challenge flags must be verified before the concealed door opens.");
    }
    this.state.secret_door_unlocked = true;
    this.state.secret_door_opened = true;
    this._saveState();
    return {
      unlocked: true,
      opened: true,
      message: "The concealed Master Bookshelf slides open, revealing the secret archive.",
      progress: this._publicProgress(),
    };
  }

  async getSecretArea() {
    if (!(this._allFourSolved() && this.state.secret_door_opened)) {
      throw new Error("Secret archive is locked. Verify all four flags and open the concealed bookshelf door first.");
    }
    const order = ["ch1_filesystem", "ch2_correlation", "ch3_metadata", "ch4_encoded"];
    const joined = order.map((k) => this.state.solved_flags[k] || "").join("");
    const key = await shaBytes(joined);
    const masterKey = String.fromCharCode(...R2_DATA.MASTER_LOCK.map((b, i) => b ^ key[i % 32]));
    return {
      unlocked: true,
      title: "Engraved Master Key Plaque",
      message: "Four investigations converged. Enter this Master Key at the visible Main Exit Door (East wall) to open Room 3.",
      master_key: masterKey,
    };
  }

  async getHints(challenge_id) {
    let pool;
    if (challenge_id === "master_key") {
      if (!this._allFourSolved()) throw new Error("Master Key hints unlock only after all four challenges are solved.");
      pool = MASTER_HINTS;
    } else {
      const cdef = CHALLENGE_DEFS.find((c) => c.challenge_id === challenge_id);
      if (!cdef) throw new Error("Unknown challenge_id.");
      pool = cdef.hints;
    }
    const failed = this.state.failed[challenge_id] || 0;
    const elapsed = this._elapsedSec();
    const viewed = new Set(this.state.hints_viewed[challenge_id] || []);
    const avail = {
      1: true,
      2: failed >= HINT2_ATTEMPTS || elapsed >= HINT2_SECONDS,
      3: failed >= HINT3_ATTEMPTS || elapsed >= HINT3_SECONDS,
    };
    return {
      challenge_id,
      failed_attempts: failed,
      elapsed_seconds: elapsed,
      hints: [1, 2, 3].map((level) => {
        const unlocked = avail[level] || viewed.has(level);
        return unlocked
          ? { level, unlocked: true, text: pool[level - 1], viewed: viewed.has(level) }
          : {
              level,
              unlocked: false,
              text: null,
              requirement: level === 2 ? `${HINT2_ATTEMPTS} failed attempts or ${HINT2_SECONDS}s elapsed` : `${HINT3_ATTEMPTS} failed attempts or ${HINT3_SECONDS}s elapsed`,
              viewed: false,
            };
      }),
    };
  }

  async unlockHint(challenge_id, level) {
    const info = await this.getHints(challenge_id);
    const h = info.hints.find((x) => x.level === level);
    if (!h || !h.unlocked) throw new Error(`Hint ${level} is still locked.`);
    const arr = new Set(this.state.hints_viewed[challenge_id] || []);
    arr.add(level);
    this.state.hints_viewed[challenge_id] = [...arr];
    this._saveState();
    return { challenge_id, level, text: h.text };
  }

  async submitMasterKey(master_key) {
    if (!this._allFourSolved()) {
      throw new Error("Complete all four investigation challenges before submitting the Master Key.");
    }
    if (!this.state.secret_door_opened) {
      throw new Error("Open the concealed Master Bookshelf door first.");
    }
    const trimmed = (master_key || "").trim();
    if (!trimmed) throw new Error("Master Key cannot be empty.");
    if ((await shaHex(trimmed)) !== R2_DATA.MASTER_HASH) {
      this._saveState();
      return {
        correct: false,
        penalty_seconds: 0,
        message: "Invalid Master Key. Re-examine the secret archive.",
        progress: this._publicProgress(),
      };
    }

    this.state.master_key_solved = true;
    this.state.exit_door_unlocked = true;
    this.state.room2_completed = true;
    this.state.room3_eligible = true;
    if (!this.state.credential) {
      this.state.score += 500;
      const payload = btoa(JSON.stringify({ pid: this.state.player_id, ts: Math.floor(Date.now() / 1000), r2: 1 }))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const sig = (await shaHex(`${payload}:${trimmed}`)).slice(0, 24);
      this.state.credential = `R2-CRED-${payload}.${sig}`;
      this.state.credential_prefix = this.state.credential.slice(0, 16);
    }
    this._saveState();
    sessionStorage.setItem("ctf_r2_key", trimmed);
    sessionStorage.setItem("ctf_r2_cred", this.state.credential);
    sessionStorage.setItem("ctf_r2_done", "1");

    return {
      correct: true,
      exit_door_unlocked: true,
      room2_completed: true,
      room3_eligible: true,
      message: `Master Key verified! Save this key for Room 3: ${trimmed} — The Main Exit Door to Room 3 is now open.`,
      credential_prefix: this.state.credential_prefix,
      room2_completion_credential: this.state.credential,
      room3_url: "../room3/",
      progress: this._publicProgress(),
    };
  }

  async devLogin() {
    throw new Error("Instructor / developer mode is disabled in the static GitHub Pages build.");
  }
}

export const api = new LocalApiClient();
