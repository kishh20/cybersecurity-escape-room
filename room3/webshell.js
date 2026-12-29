/**
 * Reusable client-side Room 1-style POSIX/CTF Webshell engine.
 * Supports real Uint8Array binary files, pipes, redirection, globs, env vars,
 * grep/find/awk/cut/sort/uniq/tr/rev/xxd/base64/base32/sha256sum/file/strings/exiftool,
 * plus Room 3 binary helpers (binwalk, carve/dd, gzip -d/zcat, vigenere, wsdecode, xor).
 */

const ENC = new TextEncoder();
const DEC = new TextDecoder("utf-8", { fatal: false });

export function bytesToLatin1(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) {
    s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  }
  return s;
}

export function latin1ToBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

export function b64ToBytes(b64) {
  return latin1ToBytes(atob(b64.replace(/\s+/g, "")));
}

export function bytesToB64(u8) {
  return btoa(bytesToLatin1(u8));
}

export function bytesToHex(u8) {
  return Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex) {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
    throw new Error("Invalid hex input");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256Bytes(data) {
  const buf = typeof data === "string" ? ENC.encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
}

export async function sha256Hex(data) {
  return bytesToHex(await sha256Bytes(data));
}

const B32_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(str) {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let val = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32_ALPHA.indexOf(ch);
    if (idx < 0) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((val >>> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function base32Encode(u8) {
  let bits = 0;
  let val = 0;
  let out = "";
  for (const b of u8) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += B32_ALPHA[(val >>> bits) & 31];
    }
  }
  if (bits > 0) out += B32_ALPHA[(val << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += "=";
  return out;
}

function normPath(cwd, home, raw) {
  let p = raw || ".";
  if (p === "~") p = home;
  else if (p.startsWith("~/")) p = home + p.slice(1);
  else if (!p.startsWith("/")) p = (cwd === "/" ? "" : cwd) + "/" + p;
  const parts = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

function globToRegExp(glob) {
  let re = "^";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else if ("\\^$.|+()[]{}".includes(c)) re += "\\" + c;
    else re += c;
  }
  return new RegExp(re + "$");
}

function expandTrSet(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) {
      const n = s[++i];
      out += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n;
    } else if (i + 2 < s.length && s[i + 1] === "-") {
      const a = s.charCodeAt(i);
      const b = s.charCodeAt(i + 2);
      for (let c = a; c <= b; c++) out += String.fromCharCode(c);
      i += 2;
    } else {
      out += s[i];
    }
  }
  return out;
}

function fmtTime(sec) {
  const d = new Date(sec * 1000);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const hh = String(d.getUTCFullYear() ? d.getUTCHours() : 0).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${months[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")} ${hh}:${mm}`;
}

function readU32BE(u8, off) {
  return ((u8[off] << 24) | (u8[off + 1] << 16) | (u8[off + 2] << 8) | u8[off + 3]) >>> 0;
}

function parsePngInfo(u8) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (u8.length < 8 || !sig.every((b, i) => u8[i] === b)) return null;
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  const text = {};
  let iendEnd = -1;
  while (off + 8 <= u8.length) {
    const len = readU32BE(u8, off);
    const type = String.fromCharCode(u8[off + 4], u8[off + 5], u8[off + 6], u8[off + 7]);
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > u8.length) break;
    if (type === "IHDR" && len >= 10) {
      width = readU32BE(u8, dataStart);
      height = readU32BE(u8, dataStart + 4);
      bitDepth = u8[dataStart + 8];
      colorType = u8[dataStart + 9];
    } else if (type === "tEXt") {
      const chunk = u8.subarray(dataStart, dataEnd);
      const nul = chunk.indexOf(0);
      if (nul >= 0) {
        const k = bytesToLatin1(chunk.subarray(0, nul));
        const v = bytesToLatin1(chunk.subarray(nul + 1));
        text[k] = v;
      }
    } else if (type === "IEND") {
      iendEnd = dataEnd + 4;
      break;
    }
    off = dataEnd + 4;
  }
  const trailing = iendEnd >= 0 ? u8.length - iendEnd : 0;
  return { width, height, bitDepth, colorType, text, iendEnd, trailing };
}

function unescapeArgStr(s) {
  return s.replace(/\\([ntr\\])/g, (_, ch) => (ch === "n" ? "\n" : ch === "t" ? "\t" : ch === "r" ? "\r" : "\\"));
}

async function gunzipBytes(u8) {
  if (typeof DecompressionStream !== "function") {
    throw new Error("gzip decompression unavailable in this browser");
  }
  const tryDecomp = async (slice) => {
    const ds = new DecompressionStream("gzip");
    const stream = new Blob([slice]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  try {
    return await tryDecomp(u8);
  } catch {
    // Handle carved gzip streams that carry trailing non-gzip bytes (e.g. binwalk carve).
    if (u8.length >= 18 && u8[0] === 0x1f && u8[1] === 0x8b && u8[2] === 0x08) {
      let hdr = 10;
      const flg = u8[3];
      if (flg & 4) hdr += 2 + (u8[hdr] | (u8[hdr + 1] << 8));
      if (flg & 8) { while (hdr < u8.length && u8[hdr] !== 0) hdr++; hdr++; }
      if (flg & 16) { while (hdr < u8.length && u8[hdr] !== 0) hdr++; hdr++; }
      if (flg & 2) hdr += 2;
      for (let end = hdr + 10; end < u8.length; end++) {
        try {
          return await tryDecomp(u8.subarray(0, end));
        } catch {
          // continue until exact gzip member end (CRC32 + ISIZE) matches
        }
      }
    }
    throw new Error("gzip: invalid compressed data");
  }
}

function vigenereDecrypt(text, key) {
  const k = key.toLowerCase().replace(/[^a-z]/g, "");
  if (!k) throw new Error("vigenere: empty key");
  let out = "";
  let j = 0;
  for (const c of text) {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCharCode(((code - 65 - (k.charCodeAt(j++ % k.length) - 97) + 26) % 26) + 65);
    } else if (code >= 97 && code <= 122) {
      out += String.fromCharCode(((code - 97 - (k.charCodeAt(j++ % k.length) - 97) + 26) % 26) + 97);
    } else {
      out += c;
    }
  }
  return out;
}

export class WebshellEngine {
  constructor(opts) {
    this.user = opts.user || "user";
    this.host = opts.host || "webshell";
    this.home = opts.home || `/home/${this.user}`;
    this.cwd = this.home;
    this.env = { HOME: this.home, USER: this.user, ...(opts.env || {}) };
    this.customCommands = opts.customCommands || {};
    this.helpExtra = opts.helpExtra || "";
    this.getUsage = opts.getUsage || (() => "disk: 4K of 1G  |  network: disabled");
    this.onClear = opts.onClear || (() => {});
    this.onOutput = opts.onOutput || (() => {});
    // files: path -> { bytes: Uint8Array, bin: boolean, mtime: number }
    this.files = new Map();
    this.history = [];
    this.histIdx = 0;
    if (opts.vfs) this.loadVfs(opts.vfs);
  }

  get prompt() {
    const shown = this.cwd === this.home ? "~" : this.cwd.startsWith(this.home + "/") ? "~" + this.cwd.slice(this.home.length) : this.cwd;
    return `${this.user}@${this.host}:${shown === "~" ? "~" : shown}$`;
  }

  loadVfs(vfsObj) {
    for (const [path, entry] of Object.entries(vfsObj)) {
      if (typeof entry === "string") {
        this.putFile(path, entry, false, Math.floor(Date.now() / 1000));
      } else if (entry && entry.b64 !== undefined) {
        this.putBytes(path, b64ToBytes(entry.b64), !!entry.bin, entry.mtime || Math.floor(Date.now() / 1000));
      } else if (entry instanceof Uint8Array) {
        this.putBytes(path, entry, true, Math.floor(Date.now() / 1000));
      }
    }
  }

  putFile(path, text, bin = false, mtime = Math.floor(Date.now() / 1000)) {
    this.files.set(normPath(this.cwd, this.home, path), { bytes: ENC.encode(text), bin, mtime });
  }

  putBytes(path, u8, bin = false, mtime = Math.floor(Date.now() / 1000)) {
    this.files.set(normPath(this.cwd, this.home, path), { bytes: u8 instanceof Uint8Array ? u8 : new Uint8Array(u8), bin, mtime });
  }

  getEntry(rawPath) {
    const p = normPath(this.cwd, this.home, rawPath);
    return { path: p, entry: this.files.get(p) || null };
  }

  isDir(path) {
    if (path === "/") return true;
    const prefix = path.endsWith("/") ? path : path + "/";
    for (const k of this.files.keys()) {
      if (k.startsWith(prefix)) return true;
    }
    return false;
  }

  listDir(dirPath) {
    const prefix = dirPath === "/" ? "/" : dirPath + "/";
    const seen = new Map();
    for (const [k, entry] of this.files.entries()) {
      if (!k.startsWith(prefix)) continue;
      const rest = k.slice(prefix.length);
      if (!rest) continue;
      const slash = rest.indexOf("/");
      if (slash === -1) {
        seen.set(rest, { name: rest, isDir: false, path: k, bytes: entry.bytes, mtime: entry.mtime });
      } else {
        const name = rest.slice(0, slash);
        if (!seen.has(name)) {
          seen.set(name, { name, isDir: true, path: prefix + name, bytes: null, mtime: entry.mtime });
        } else if (entry.mtime > seen.get(name).mtime) {
          seen.get(name).mtime = entry.mtime;
        }
      }
    }
    return [...seen.values()];
  }

  expandGlob(token) {
    if (!/[*?]/.test(token)) return [token];
    const abs = normPath(this.cwd, this.home, token);
    const re = globToRegExp(abs);
    const matches = [];
    for (const k of this.files.keys()) {
      if (re.test(k)) {
        const base = k.split("/").pop();
        const tokBase = token.split("/").pop();
        if (base.startsWith(".") && !tokBase.startsWith(".")) continue;
        matches.push(k);
      }
    }
    matches.sort();
    return matches.length ? matches : [token];
  }

  _tokenize(line) {
    const stages = [{ tokens: [], redir: null }];
    let i = 0;
    const n = line.length;
    const pushTok = (val, quoted) => stages.at(-1).tokens.push({ val, quoted });

    while (i < n) {
      while (i < n && /\s/.test(line[i])) i++;
      if (i >= n) break;
      if (line[i] === "|") {
        stages.push({ tokens: [], redir: null });
        i++;
        continue;
      }
      if (line[i] === ">") {
        const append = line[i + 1] === ">";
        i += append ? 2 : 1;
        while (i < n && /\s/.test(line[i])) i++;
        let target = "";
        while (i < n && !/[\s|>]/.test(line[i])) {
          if (line[i] === "'" || line[i] === '"') {
            const q = line[i++];
            while (i < n && line[i] !== q) target += line[i++];
            i++;
          } else target += line[i++];
        }
        stages.at(-1).redir = { append, target };
        continue;
      }
      let buf = "";
      let quoted = false;
      while (i < n && !/[\s|>]/.test(line[i])) {
        const ch = line[i];
        if (ch === "'") {
          quoted = true;
          i++;
          while (i < n && line[i] !== "'") buf += line[i++];
          i++;
        } else if (ch === '"') {
          quoted = true;
          i++;
          while (i < n && line[i] !== '"') {
            if (line[i] === "\\" && i + 1 < n && '"\\$'.includes(line[i + 1])) buf += line[++i];
            else buf += line[i];
            i++;
          }
          i++;
        } else if (ch === "\\" && i + 1 < n) {
          quoted = true;
          i++;
          buf += line[i++];
        } else {
          buf += line[i++];
        }
      }
      pushTok(buf, quoted);
    }
    return stages;
  }

  _expandVars(s) {
    let out = s.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, a, b) => this.env[a || b] ?? "");
    if (out === "~") out = this.home;
    else if (out.startsWith("~/")) out = this.home + out.slice(1);
    return out;
  }

  async _expandSubst(line) {
    let out = line;
    for (let guard = 0; guard < 6; guard++) {
      const m = out.match(/\$\(([^()]+)\)/);
      if (!m) break;
      const res = await this._execLine(m[1], true);
      out = out.slice(0, m.index) + (res.text || "").replace(/\n+$/, "") + out.slice(m.index + m[0].length);
    }
    return out;
  }

  async execute(rawLine) {
    const line = rawLine.trim();
    if (!line) return "";
    this.history.push(rawLine);
    this.histIdx = this.history.length;
    try {
      const expanded = await this._expandSubst(line);
      const res = await this._execLine(expanded, false);
      return res.text ?? "";
    } catch (e) {
      return (e && e.message) || String(e);
    }
  }

  async _execLine(line, silent) {
    const stages = this._tokenize(line);
    let pipe = null; // { text: string, bytes: Uint8Array } | null
    for (let si = 0; si < stages.length; si++) {
      const st = stages[si];
      if (!st.tokens.length) continue;
      const expanded = st.tokens.map((t) => {
        const val = t.quoted ? t.val.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, a, b) => this.env[a || b] ?? "") : this._expandVars(t.val);
        return { val, quoted: t.quoted };
      });
      const cmd = expanded[0].val;
      const rawArgs = expanded.slice(1);

      // Handle VAR=val assignment
      if (rawArgs.length === 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd)) {
        const eq = cmd.indexOf("=");
        this.env[cmd.slice(0, eq)] = cmd.slice(eq + 1);
        pipe = { text: "", bytes: new Uint8Array(0) };
        continue;
      }

      // Expand globs for non-grep/awk/sed pattern arguments
      const args = [];
      for (let i = 0; i < rawArgs.length; i++) {
        const t = rawArgs[i];
        const skipGlob =
          t.quoted ||
          t.val.startsWith("-") ||
          (cmd === "grep" && i === rawArgs.findIndex((x) => !x.val.startsWith("-"))) ||
          (cmd === "find" && i > 0 && rawArgs[i - 1].val === "-name") ||
          cmd === "echo" ||
          cmd === "awk" ||
          cmd === "sed" ||
          cmd === "tr" ||
          cmd === "export";
        if (skipGlob) args.push(t.val);
        else args.push(...this.expandGlob(t.val));
      }

      const out = await this._runCmd(cmd, args, pipe, silent);
      if (st.redir && st.redir.target) {
        const target = normPath(this.cwd, this.home, this._expandVars(st.redir.target));
        const newBytes = out.bytes ?? ENC.encode(out.text ?? "");
        if (st.redir.append && this.files.has(target)) {
          const old = this.files.get(target).bytes;
          const merged = new Uint8Array(old.length + newBytes.length);
          merged.set(old, 0);
          merged.set(newBytes, old.length);
          this.putBytes(target, merged, false);
        } else {
          this.putBytes(target, newBytes, false);
        }
        pipe = { text: "", bytes: new Uint8Array(0) };
      } else {
        pipe = out;
      }
    }
    return pipe || { text: "", bytes: new Uint8Array(0) };
  }

  _asText(pipe) {
    if (!pipe) return "";
    return pipe.text !== undefined ? pipe.text : DEC.decode(pipe.bytes || new Uint8Array(0));
  }

  _asBytes(pipe) {
    if (!pipe) return new Uint8Array(0);
    return pipe.bytes !== undefined ? pipe.bytes : ENC.encode(pipe.text || "");
  }

  _retText(str) {
    return { text: str, bytes: ENC.encode(str) };
  }

  _retBytes(u8, isRaw = false) {
    return { text: isRaw ? bytesToLatin1(u8) : DEC.decode(u8), bytes: u8 };
  }

  _readInputFiles(fileArgs, pipe) {
    if (!fileArgs.length) return { bytes: this._asBytes(pipe), text: this._asText(pipe), usedFiles: false };
    const chunks = [];
    for (const f of fileArgs) {
      if (f === "-") chunks.push(this._asBytes(pipe));
      else {
        const { entry } = this.getEntry(f);
        if (!entry) throw new Error(`${f}: No such file or directory`);
        chunks.push(entry.bytes);
      }
    }
    const total = chunks.reduce((a, c) => a + c.length, 0);
    const merged = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      merged.set(c, pos);
      pos += c.length;
    }
    return { bytes: merged, text: DEC.decode(merged), usedFiles: true };
  }

  _linesOf(text) {
    if (!text) return [];
    const stripped = text.endsWith("\n") ? text.slice(0, -1) : text;
    return stripped === "" ? [] : stripped.split("\n");
  }

  async _runCmd(cmd, args, pipe) {
    if (cmd in this.customCommands) {
      const r = await this.customCommands[cmd](args, this, pipe);
      return typeof r === "string" ? this._retText(r) : r || this._retText("");
    }

    const flags = new Set();
    const pos = [];
    for (const a of args) {
      if (a.startsWith("--") && a.length > 2) flags.add(a);
      else if (a.startsWith("-") && a.length > 1 && a !== "-") {
        for (const ch of a.slice(1)) flags.add("-" + ch);
      } else pos.push(a);
    }

    switch (cmd) {
      case "help":
        return this._retText(
          "ls [-a|-l|-la|-lt] [dir]  cd [dir]  pwd  tree [dir]  find [dir] [-type f|d] [-name pat]\n" +
            "cat [-n|-A|-T]  less  head [-n N]  tail [-n N]  wc [-l|-w|-c]  stat  file  strings [-n N]\n" +
            "grep [-r|-n|-i|-v|-l|-c|-E]  awk [-Fsep]  sed  cut -d' ' -fN  sort [-kN|-n|-r|-u]  uniq [-u|-d|-c]\n" +
            "rev  tr [-d] SET1 SET2  xxd [-r -p|-p]  base64 [-d]  base32 [-d]  sha256sum  exiftool\n" +
            "binwalk  carve/dd  gzip -d/zcat  vigenere -d <key>  wsdecode  xor  download <file>\n" +
            "echo [-n]  export K=V  env  usage  clear\n" +
            "Pipes |, redirects > >>, globs *, ~, $VAR and $(cmd) work." +
            (this.helpExtra ? "\n" + this.helpExtra : "")
        );

      case "clear":
        this.onClear();
        return this._retText("");

      case "usage":
        return this._retText(this.getUsage());

      case "pwd":
        return this._retText(this.cwd);

      case "cd": {
        const target = normPath(this.cwd, this.home, pos[0] || "~");
        if (!this.isDir(target)) throw new Error(`cd: ${pos[0]}: No such directory`);
        this.cwd = target;
        return this._retText("");
      }

      case "export": {
        for (const a of args) {
          const eq = a.indexOf("=");
          if (eq > 0) this.env[a.slice(0, eq)] = a.slice(eq + 1);
        }
        return this._retText("");
      }

      case "env":
      case "printenv":
        return this._retText(Object.entries(this.env).map(([k, v]) => `${k}=${v}`).join("\n"));

      case "echo": {
        const noNl = args[0] === "-n";
        const body = (noNl ? args.slice(1) : args).join(" ");
        return this._retText(noNl ? body : body + "\n");
      }

      case "ls": {
        const showAll = flags.has("-a");
        const longFmt = flags.has("-l");
        const byTime = flags.has("-t");
        const rev = flags.has("-r");
        const targets = pos.length ? pos : [this.cwd];
        const blocks = [];
        for (const t of targets) {
          const p = normPath(this.cwd, this.home, t);
          if (this.files.has(p)) {
            const e = this.files.get(p);
            blocks.push(longFmt ? `-rw-r--r-- 1 ${this.user} ${this.user} ${String(e.bytes.length).padStart(6)} ${fmtTime(e.mtime)} ${t}` : t);
            continue;
          }
          if (!this.isDir(p)) throw new Error(`ls: cannot access '${t}': No such file or directory`);
          let items = this.listDir(p).filter((x) => showAll || !x.name.startsWith("."));
          if (byTime) items.sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name));
          else items.sort((a, b) => a.name.localeCompare(b.name));
          if (rev) items.reverse();
          const lines = items.map((x) => {
            if (!longFmt) return x.isDir ? x.name + "/" : x.name;
            const kind = x.isDir ? "drwxr-xr-x" : "-rw-r--r--";
            const sz = x.isDir ? 4096 : x.bytes.length;
            return `${kind} 1 ${this.user} ${this.user} ${String(sz).padStart(6)} ${fmtTime(x.mtime)} ${x.name}${x.isDir ? "/" : ""}`;
          });
          if (targets.length > 1) blocks.push(`${t}:\n` + (longFmt ? lines.join("\n") : lines.join("  ")));
          else blocks.push(longFmt ? lines.join("\n") : lines.join("  "));
        }
        return this._retText(blocks.join("\n\n") || "");
      }

      case "tree": {
        const root = normPath(this.cwd, this.home, pos[0] || ".");
        if (!this.isDir(root)) throw new Error(`tree: ${pos[0]}: Not a directory`);
        const showAll = flags.has("-a");
        const out = [pos[0] || "."];
        const walk = (dir, prefix) => {
          const items = this.listDir(dir)
            .filter((x) => showAll || !x.name.startsWith("."))
            .sort((a, b) => a.name.localeCompare(b.name));
          items.forEach((it, idx) => {
            const last = idx === items.length - 1;
            out.push(`${prefix}${last ? "└── " : "├── "}${it.name}`);
            if (it.isDir) walk(it.path, prefix + (last ? "    " : "│   "));
          });
        };
        walk(root, "");
        return this._retText(out.join("\n"));
      }

      case "find": {
        let start = ".";
        let typeFilter = null;
        let nameRe = null;
        let maxDepth = Infinity;
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === "-type") typeFilter = args[++i];
          else if (a === "-name") nameRe = globToRegExp(args[++i]);
          else if (a === "-maxdepth") maxDepth = parseInt(args[++i], 10);
          else if (!a.startsWith("-")) start = a;
        }
        const root = normPath(this.cwd, this.home, start);
        if (!this.isDir(root) && !this.files.has(root)) throw new Error(`find: '${start}': No such file or directory`);
        const results = [];
        const walk = (dir, depth, relPrefix) => {
          if (typeFilter !== "f") {
            const nm = dir.split("/").pop() || "/";
            if (!nameRe || nameRe.test(nm)) results.push(relPrefix);
          }
          if (depth >= maxDepth) return;
          const items = this.listDir(dir).sort((a, b) => a.name.localeCompare(b.name));
          for (const it of items) {
            const shown = relPrefix === "/" ? "/" + it.name : relPrefix + "/" + it.name;
            if (it.isDir) walk(it.path, depth + 1, shown);
            else if (typeFilter !== "d" && (!nameRe || nameRe.test(it.name))) results.push(shown);
          }
        };
        if (this.files.has(root)) results.push(start);
        else walk(root, 0, start === "/" ? "/" : start.replace(/\/+$/, ""));
        return this._retText(results.join("\n"));
      }

      case "cat":
      case "less": {
        const fileArgs = pos;
        const inp = this._readInputFiles(fileArgs, pipe);
        if (flags.has("-A") || flags.has("-T") || flags.has("-E") || flags.has("-n")) {
          const lines = this._linesOf(inp.text);
          return this._retText(
            lines
              .map((l, idx) => {
                let s = l;
                if (flags.has("-A") || flags.has("-T")) s = s.replace(/\t/g, "^I");
                if (flags.has("-A") || flags.has("-E")) s += "$";
                if (flags.has("-n")) s = `${String(idx + 1).padStart(6)}\t${s}`;
                return s;
              })
              .join("\n") + "\n"
          );
        }
        return this._retBytes(inp.bytes);
      }

      case "head":
      case "tail": {
        let count = 10;
        const files = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === "-n" && args[i + 1]) count = parseInt(args[++i], 10);
          else if (/^-\d+$/.test(args[i])) count = parseInt(args[i].slice(1), 10);
          else if (!args[i].startsWith("-")) files.push(args[i]);
        }
        const inp = this._readInputFiles(files, pipe);
        const lines = this._linesOf(inp.text);
        const sliced = cmd === "head" ? lines.slice(0, count) : lines.slice(-count);
        return this._retText(sliced.join("\n") + (sliced.length ? "\n" : ""));
      }

      case "wc": {
        const inp = this._readInputFiles(pos, pipe);
        const lc = (inp.text.match(/\n/g) || []).length || (inp.text.length ? 1 : 0);
        const wc = inp.text.trim() ? inp.text.trim().split(/\s+/).length : 0;
        const bc = inp.bytes.length;
        if (flags.has("-l")) return this._retText(String(lc));
        if (flags.has("-w")) return this._retText(String(wc));
        if (flags.has("-c")) return this._retText(String(bc));
        return this._retText(`${lc} ${wc} ${bc}`);
      }

      case "grep": {
        let pattern = null;
        const targets = [];
        let afterFlags = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (!afterFlags && a === "--") {
            afterFlags = true;
            continue;
          }
          if (!afterFlags && a.startsWith("-") && a.length > 1) continue;
          if (pattern === null) pattern = a;
          else targets.push(a);
        }
        if (pattern === null) throw new Error("grep: missing pattern");
        const ci = flags.has("-i");
        const inv = flags.has("-v");
        const num = flags.has("-n");
        const rec = flags.has("-r") || flags.has("-R");
        const filesOnly = flags.has("-l");
        const countOnly = flags.has("-c");
        const noName = flags.has("-h");
        let re;
        try {
          re = new RegExp(flags.has("-F") ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : pattern, ci ? "i" : "");
        } catch {
          re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ci ? "i" : "");
        }

        const collectFiles = (t) => {
          const p = normPath(this.cwd, this.home, t);
          if (this.files.has(p)) return [{ label: t, entry: this.files.get(p) }];
          if (rec && this.isDir(p)) {
            const pref = p === "/" ? "/" : p + "/";
            const base = t.replace(/\/+$/, "");
            return [...this.files.entries()]
              .filter(([k]) => k.startsWith(pref))
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([k, entry]) => ({ label: base + "/" + k.slice(pref.length), entry }));
          }
          throw new Error(`grep: ${t}: No such file or directory`);
        };

        const out = [];
        if (!targets.length) {
          const lines = this._linesOf(this._asText(pipe));
          let hits = 0;
          lines.forEach((l, idx) => {
            const match = re.test(l);
            if (inv ? !match : match) {
              hits++;
              if (!countOnly && !filesOnly) out.push(num ? `${idx + 1}:${l}` : l);
            }
          });
          if (countOnly) out.push(String(hits));
        } else {
          const sources = targets.flatMap(collectFiles);
          const showFile = !noName && (sources.length > 1 || rec);
          for (const src of sources) {
            const text = DEC.decode(src.entry.bytes);
            const lines = this._linesOf(text);
            let hits = 0;
            lines.forEach((l, idx) => {
              const match = re.test(l);
              if (inv ? !match : match) {
                hits++;
                if (!countOnly && !filesOnly) {
                  let line = "";
                  if (showFile) line += src.label + ":";
                  if (num) line += idx + 1 + ":";
                  line += l;
                  out.push(line);
                }
              }
            });
            if (filesOnly && hits > 0) out.push(src.label);
            if (countOnly) out.push(showFile ? `${src.label}:${hits}` : String(hits));
          }
        }
        return this._retText(out.join("\n") + (out.length ? "\n" : ""));
      }

      case "cut": {
        let delim = "\t";
        let fSpec = "1";
        const files = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === "-d") delim = args[++i] ?? "\t";
          else if (a.startsWith("-d")) delim = a.slice(2);
          else if (a === "-f") fSpec = args[++i] ?? "1";
          else if (a.startsWith("-f")) fSpec = a.slice(2);
          else if (!a.startsWith("-")) files.push(a);
        }
        const indices = [];
        for (const part of fSpec.split(",")) {
          const m = part.match(/^(\d+)-(\d+)$/);
          if (m) {
            for (let k = +m[1]; k <= +m[2]; k++) indices.push(k - 1);
          } else if (/^\d+$/.test(part)) indices.push(+part - 1);
        }
        const inp = this._readInputFiles(files, pipe);
        const lines = this._linesOf(inp.text).map((l) => {
          const cols = l.split(delim);
          return indices.map((idx) => cols[idx] ?? "").join(delim);
        });
        return this._retText(lines.join("\n") + (lines.length ? "\n" : ""));
      }

      case "awk": {
        let fs = null;
        let prog = null;
        const files = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === "-F") fs = args[++i];
          else if (a.startsWith("-F")) fs = a.slice(2);
          else if (prog === null) prog = a;
          else files.push(a);
        }
        if (!prog) throw new Error("awk: missing program");
        const inp = this._readInputFiles(files, pipe);
        const lines = this._linesOf(inp.text);
        let condRe = null;
        let body = prog.trim();
        const mCond = body.match(/^\/((?:\\\/|[^/])+)\/\s*\{([\s\S]*)\}$/);
        if (mCond) {
          condRe = new RegExp(mCond[1]);
          body = mCond[2].trim();
        } else {
          const mBlock = body.match(/^\{([\s\S]*)\}$/);
          if (mBlock) body = mBlock[1].trim();
        }
        const out = [];
        lines.forEach((line, idx) => {
          if (condRe && !condRe.test(line)) return;
          const fields = fs ? line.split(fs) : line.trim().split(/\s+/);
          const getField = (ref) => {
            if (ref === "$0") return line;
            if (ref === "NR") return String(idx + 1);
            if (ref === "NF") return String(fields.length);
            const fm = ref.match(/^\$(\d+)$/);
            if (fm) return fields[+fm[1] - 1] ?? "";
            if ((ref.startsWith('"') && ref.endsWith('"')) || (ref.startsWith("'") && ref.endsWith("'"))) {
              return unescapeArgStr(ref.slice(1, -1));
            }
            return ref;
          };
          const mPrintf = body.match(/^printf\s+"([^"]*)"\s*,\s*(.+)$/);
          if (mPrintf) {
            let fmt = unescapeArgStr(mPrintf[1]);
            const vals = mPrintf[2].split(",").map((s) => getField(s.trim()));
            let vi = 0;
            out.push(fmt.replace(/%s|%d/g, () => vals[vi++] ?? ""));
          } else {
            const mPrint = body.match(/^print\s*(.*)$/);
            const rest = mPrint ? mPrint[1].trim() : body;
            if (!rest) out.push(line + "\n");
            else out.push(rest.split(",").map((s) => getField(s.trim())).join(" ") + "\n");
          }
        });
        return this._retText(out.join(""));
      }

      case "sed": {
        let script = null;
        const files = [];
        const quiet = flags.has("-n");
        for (const a of args) {
          if (a.startsWith("-")) continue;
          if (script === null) script = a;
          else files.push(a);
        }
        if (!script) throw new Error("sed: missing script");
        const inp = this._readInputFiles(files, pipe);
        const lines = this._linesOf(inp.text);
        const mRange = script.match(/^(\d+)(?:,(\d+))?p$/);
        if (mRange) {
          const s = +mRange[1] - 1;
          const e = mRange[2] ? +mRange[2] : +mRange[1];
          const out = lines.slice(s, e);
          return this._retText(out.join("\n") + (out.length ? "\n" : ""));
        }
        const mSub = script.match(/^s(.)(.+?)\1(.*?)\1([gi]*)$/);
        if (mSub) {
          const re = new RegExp(mSub[2], mSub[4]);
          const out = lines.map((l) => l.replace(re, mSub[3]));
          return this._retText((quiet ? "" : out.join("\n") + (out.length ? "\n" : "")));
        }
        throw new Error(`sed: unsupported expression '${script}'`);
      }

      case "sort": {
        let keyIdx = null;
        let delim = null;
        const files = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === "-k") keyIdx = parseInt(args[++i], 10);
          else if (a.startsWith("-k")) keyIdx = parseInt(a.slice(2), 10);
          else if (a === "-t") delim = args[++i];
          else if (a.startsWith("-t")) delim = a.slice(2);
          else if (!a.startsWith("-")) files.push(a);
        }
        const inp = this._readInputFiles(files, pipe);
        let lines = this._linesOf(inp.text);
        const fieldOf = (l) => {
          if (keyIdx === null) return l;
          const cols = delim ? l.split(delim) : l.trim().split(/\s+/);
          return cols[keyIdx - 1] ?? "";
        };
        lines.sort((a, b) => {
          const ka = fieldOf(a);
          const kb = fieldOf(b);
          if (flags.has("-n")) return parseFloat(ka) - parseFloat(kb) || a.localeCompare(b);
          return ka < kb ? -1 : ka > kb ? 1 : a < b ? -1 : a > b ? 1 : 0;
        });
        if (flags.has("-u")) lines = [...new Set(lines)];
        if (flags.has("-r")) lines.reverse();
        return this._retText(lines.join("\n") + (lines.length ? "\n" : ""));
      }

      case "uniq": {
        const inp = this._readInputFiles(pos, pipe);
        const groups = [];
        for (const l of this._linesOf(inp.text)) {
          const prev = groups.at(-1);
          if (prev && prev[0] === l) prev[1]++;
          else groups.push([l, 1]);
        }
        const out = groups
          .filter(([, n]) => (flags.has("-u") ? n === 1 : flags.has("-d") ? n > 1 : true))
          .map(([l, n]) => (flags.has("-c") ? `${n} ${l}` : l));
        return this._retText(out.join("\n") + (out.length ? "\n" : ""));
      }

      case "rev": {
        const inp = this._readInputFiles(pos, pipe);
        const out = this._linesOf(inp.text).map((l) => [...l].reverse().join(""));
        return this._retText(out.join("\n") + (inp.text.endsWith("\n") ? "\n" : ""));
      }

      case "tr": {
        const del = flags.has("-d");
        const s1 = expandTrSet(pos[0] || "");
        const s2 = expandTrSet(pos[1] || "");
        const text = this._asText(pipe);
        if (del) {
          const rm = new Set([...s1]);
          return this._retText([...text].filter((c) => !rm.has(c)).join(""));
        }
        return this._retText([...text].map((c) => {
          const idx = s1.indexOf(c);
          return idx >= 0 ? (s2[idx] ?? s2.at(-1) ?? c) : c;
        }).join(""));
      }

      case "base64": {
        const inp = this._readInputFiles(pos, pipe);
        if (flags.has("-d")) {
          const clean = DEC.decode(inp.bytes).replace(/\s+/g, "");
          const decoded = latin1ToBytes(atob(clean));
          return this._retBytes(decoded);
        }
        return this._retText(bytesToB64(inp.bytes) + "\n");
      }

      case "base32": {
        const inp = this._readInputFiles(pos, pipe);
        if (flags.has("-d")) return this._retBytes(base32Decode(DEC.decode(inp.bytes)));
        return this._retText(base32Encode(inp.bytes) + "\n");
      }

      case "xxd": {
        const inp = this._readInputFiles(pos, pipe);
        if (flags.has("-r")) {
          const raw = hexToBytes(DEC.decode(inp.bytes));
          return this._retBytes(raw);
        }
        if (flags.has("-p")) return this._retText(bytesToHex(inp.bytes) + "\n");
        const lines = [];
        for (let i = 0; i < Math.min(inp.bytes.length, 4096); i += 16) {
          const sl = inp.bytes.subarray(i, i + 16);
          const hex = Array.from(sl, (b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47, " ");
          const asc = Array.from(sl, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("");
          lines.push(`${i.toString(16).padStart(8, "0")}: ${hex}  ${asc}`);
        }
        return this._retText(lines.join("\n"));
      }

      case "sha256sum": {
        if (!pos.length) return this._retText(`${await sha256Hex(this._asBytes(pipe))}  -`);
        const lines = [];
        for (const f of pos) {
          const { entry } = this.getEntry(f);
          if (!entry) throw new Error(`sha256sum: ${f}: No such file or directory`);
          lines.push(`${await sha256Hex(entry.bytes)}  ${f}`);
        }
        return this._retText(lines.join("\n"));
      }

      case "stat": {
        const lines = [];
        for (const f of pos) {
          const { path, entry } = this.getEntry(f);
          if (!entry) throw new Error(`stat: cannot stat '${f}': No such file or directory`);
          lines.push(
            `  File: ${path}\n` +
              `  Size: ${entry.bytes.length}\tregular file\n` +
              `Modify: ${new Date(entry.mtime * 1000).toISOString().replace("T", " ").slice(0, 19)} +0000`
          );
        }
        return this._retText(lines.join("\n"));
      }

      case "file": {
        const lines = [];
        for (const f of pos) {
          const { entry } = this.getEntry(f);
          if (!entry) throw new Error(`${f}: cannot open (No such file or directory)`);
          const b = entry.bytes;
          const png = parsePngInfo(b);
          if (png) {
            lines.push(`${f}: PNG image data, ${png.width} x ${png.height}, ${png.bitDepth}-bit/color RGB, non-interlaced${png.trailing ? ` (${png.trailing} trailing bytes after IEND)` : ""}`);
          } else if (b.length >= 3 && b[0] === 0x1f && b[1] === 0x8b && b[2] === 0x08) {
            lines.push(`${f}: gzip compressed data`);
          } else if (b.slice(0, 256).some((x) => x === 0)) {
            lines.push(`${f}: data (binary, ${b.length} bytes)`);
          } else {
            lines.push(`${f}: ASCII text (${b.length} bytes)`);
          }
        }
        return this._retText(lines.join("\n"));
      }

      case "strings": {
        let minLen = 4;
        const files = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === "-n" && args[i + 1]) minLen = parseInt(args[++i], 10);
          else if (!args[i].startsWith("-")) files.push(args[i]);
        }
        const inp = this._readInputFiles(files, pipe);
        const found = [];
        let cur = "";
        for (const b of inp.bytes) {
          if (b >= 32 && b <= 126) cur += String.fromCharCode(b);
          else {
            if (cur.length >= minLen) found.push(cur);
            cur = "";
          }
        }
        if (cur.length >= minLen) found.push(cur);
        return this._retText(found.join("\n") + (found.length ? "\n" : ""));
      }

      case "exiftool": {
        const blocks = [];
        for (const f of pos) {
          const { entry } = this.getEntry(f);
          if (!entry) throw new Error(`Error: File not found - ${f}`);
          const png = parsePngInfo(entry.bytes);
          if (!png) {
            blocks.push(`======== ${f}\nFile Size                       : ${entry.bytes.length} bytes\nFile Type                       : Binary/Unknown`);
            continue;
          }
          const lines = [
            `======== ${f}`,
            `File Size                       : ${entry.bytes.length} bytes`,
            `File Type                       : PNG`,
            `Image Size                      : ${png.width}x${png.height}`,
            `Bit Depth                       : ${png.bitDepth}`,
          ];
          for (const [k, v] of Object.entries(png.text)) {
            lines.push(`${k.padEnd(32)}: ${v}`);
          }
          if (png.trailing > 0) {
            lines.push(`Warning                         : [minor] Trailer data after PNG IEND chunk (${png.trailing} bytes)`);
          }
          blocks.push(lines.join("\n"));
        }
        return this._retText(blocks.join("\n\n"));
      }

      case "binwalk": {
        const inp = this._readInputFiles(pos, pipe);
        const b = inp.bytes;
        const out = ["DECIMAL       HEXADECIMAL     DESCRIPTION", "--------------------------------------------------------------------------------"];
        for (let i = 0; i < b.length - 3; i++) {
          if (b[i] === 0x1f && b[i + 1] === 0x8b && b[i + 2] === 0x08) {
            out.push(`${String(i).padEnd(14)}0x${i.toString(16).toUpperCase().padEnd(14)}gzip compressed data`);
          } else if (b[i] === 0x89 && b[i + 1] === 0x50 && b[i + 2] === 0x4e && b[i + 3] === 0x47) {
            out.push(`${String(i).padEnd(14)}0x${i.toString(16).toUpperCase().padEnd(14)}PNG image`);
          }
        }
        return this._retText(out.join("\n"));
      }

      case "carve": {
        if (pos.length < 2) throw new Error("usage: carve <file> <offset> [outfile]");
        const { entry } = this.getEntry(pos[0]);
        if (!entry) throw new Error(`carve: ${pos[0]}: No such file`);
        const off = pos[1].startsWith("0x") ? parseInt(pos[1], 16) : parseInt(pos[1], 10);
        const sliced = entry.bytes.subarray(off);
        if (pos[2]) {
          this.putBytes(pos[2], sliced, true);
          return this._retText(`Carved ${sliced.length} bytes from offset ${off} -> ${pos[2]}`);
        }
        return this._retBytes(sliced, true);
      }

      case "dd": {
        let infile = null;
        let outfile = null;
        let skip = 0;
        let count = null;
        for (const a of args) {
          if (a.startsWith("if=")) infile = a.slice(3);
          else if (a.startsWith("of=")) outfile = a.slice(3);
          else if (a.startsWith("skip=")) skip = parseInt(a.slice(5), 10);
          else if (a.startsWith("count=")) count = parseInt(a.slice(6), 10);
        }
        if (!infile) throw new Error("dd: missing if=");
        const { entry } = this.getEntry(infile);
        if (!entry) throw new Error(`dd: ${infile}: No such file`);
        const sliced = count === null ? entry.bytes.subarray(skip) : entry.bytes.subarray(skip, skip + count);
        if (outfile) {
          this.putBytes(outfile, sliced, true);
          return this._retText(`${sliced.length} bytes copied`);
        }
        return this._retBytes(sliced, true);
      }

      case "gzip":
      case "zcat": {
        const inp = this._readInputFiles(pos, pipe);
        const out = await gunzipBytes(inp.bytes);
        return this._retBytes(out);
      }

      case "vigenere": {
        let key = "";
        const files = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === "-d") key = args[++i] || "";
          else if (!args[i].startsWith("-")) files.push(args[i]);
        }
        if (!key) throw new Error("usage: vigenere -d <key> [file]");
        const inp = this._readInputFiles(files, pipe);
        return this._retText(vigenereDecrypt(inp.text, key));
      }

      case "wsdecode": {
        const inp = this._readInputFiles(pos, pipe);
        const lines = this._linesOf(inp.text).slice(1).filter(Boolean);
        const out = new Uint8Array(lines.length);
        for (let i = 0; i < lines.length; i++) {
          const tail = lines[i].match(/[ \t]+$/)?.[0] || "";
          const bits = [...tail].map((c) => (c === "\t" ? "1" : "0")).join("");
          out[i] = parseInt(bits || "0", 2);
        }
        return this._retBytes(out);
      }

      case "xor": {
        let keyStr = null;
        let useSha = false;
        let hexIn = false;
        let hexOut = false;
        let keyHex = null;
        const files = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === "--key") keyStr = args[++i];
          else if (a === "--sha256") {
            useSha = true;
            keyStr = args[++i];
          } else if (a === "--hexkey") keyHex = args[++i];
          else if (a === "--hex-in") hexIn = true;
          else if (a === "--hex-out") hexOut = true;
          else if (!a.startsWith("-")) files.push(a);
        }
        const inp = this._readInputFiles(files, pipe);
        const data = hexIn ? hexToBytes(inp.text.trim().split(/\s+/).pop()) : inp.bytes;
        const keyBytes = keyHex ? hexToBytes(keyHex) : useSha ? await sha256Bytes(keyStr || "") : ENC.encode(keyStr || "");
        if (!keyBytes.length) throw new Error("xor: specify --key <str> or --sha256 <str>");
        const res = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++) res[i] = data[i] ^ keyBytes[i % keyBytes.length];
        return hexOut ? this._retText(bytesToHex(res) + "\n") : this._retBytes(res);
      }

      case "download": {
        const f = pos[0];
        if (!f) throw new Error("usage: download <file>");
        const { path, entry } = this.getEntry(f);
        if (!entry) throw new Error(`download: ${f}: No such file`);
        const name = path.split("/").pop();
        const url = URL.createObjectURL(new Blob([entry.bytes], { type: "application/octet-stream" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return this._retText(`Downloaded ${name} (${entry.bytes.length} bytes)`);
      }

      default:
        throw new Error(`${cmd}: command not found`);
    }
  }
}

export function mountWebshellUI(engine, els) {
  const { ws, term, out, cmd, bh, br, bf, bx, bo } = els;
  const promptEl = ws.querySelector("#term label span");
  const syncPrompt = () => {
    if (promptEl) promptEl.textContent = engine.prompt;
  };
  const print = (s) => {
    if (!s && s !== "") return;
    out.textContent += String(s).replace(/\n?$/, "\n");
    term.scrollTop = 1e9;
  };
  engine.onClear = () => {
    out.textContent = "";
    const motd = ws.querySelector("#motd");
    if (motd) motd.hidden = true;
  };
  syncPrompt();

  const run = async (line) => {
    print(`${engine.prompt} ${line}`);
    const res = await engine.execute(line);
    if (res) print(res);
    syncPrompt();
  };

  cmd.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      const val = cmd.value;
      cmd.value = "";
      if (val.trim()) run(val);
    } else if (e.key === "ArrowUp") {
      if (engine.histIdx > 0) {
        engine.histIdx--;
        cmd.value = engine.history[engine.histIdx] || "";
        e.preventDefault();
      }
    } else if (e.key === "ArrowDown") {
      if (engine.histIdx < engine.history.length - 1) {
        engine.histIdx++;
        cmd.value = engine.history[engine.histIdx] || "";
      } else {
        engine.histIdx = engine.history.length;
        cmd.value = "";
      }
      e.preventDefault();
    }
  });

  term.addEventListener("click", () => {
    if (!String(window.getSelection())) cmd.focus();
  });

  bh.addEventListener("click", () => run("help"));
  br.addEventListener("click", () => {
    out.textContent = "";
    const motd = ws.querySelector("#motd");
    if (motd) motd.hidden = false;
    engine.cwd = engine.home;
    syncPrompt();
  });
  bf.addEventListener("click", () => {
    ws.classList.toggle("full");
    window.dispatchEvent(new CustomEvent("room2:viewport-resized"));
  });
  const closeWs = () => {
    ws.hidden = true;
    ws.style.display = "none";
    if (bo) bo.hidden = false;
    window.dispatchEvent(new CustomEvent("room2:viewport-resized"));
  };
  const openWs = () => {
    ws.hidden = false;
    ws.style.display = "";
    if (bo) bo.hidden = true;
    window.dispatchEvent(new CustomEvent("room2:viewport-resized"));
  };
  bx.addEventListener("click", closeWs);
  if (bo) bo.addEventListener("click", openWs);

  return {
    run,
    print,
    open: openWs,
    close: closeWs,
    toggle: () => (ws.hidden ? openWs() : closeWs()),
    focus: () => {
      openWs();
      cmd.focus();
    },
  };
}
