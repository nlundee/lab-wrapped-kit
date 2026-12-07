#!/usr/bin/env node
// Lab Wrapped 2026: aggregate counts of your own Claude Code and lab git activity; writes a file only with --save.
// Transcript scanning adapted from claude-wrapped by Nate Herk (MIT), see THIRD_PARTY_NOTICES.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const isAutomated = cwd => /^(\/private)?\/(var\/folders|tmp)\//.test(cwd || '');
const GAP_CAP_MS = 10 * 60 * 1000;
const pad = n => (n < 10 ? '0' + n : '' + n);
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

const PROMPT_COUNTERS = {
  takk: /\btakk\w*/,
  thanks: /\b(thank you|thanks|thx|ty|appreciate it)\b/,
  please: /\b(please|pls|plz)\b/,
  vaerSaSnill: /(vær så snill|vær snill|vennligst)/,
  fix: /\b(fix\w*|fiks\w*)/,
  swears: /\b(wtf|wth|ffs|fuck\w*|shit\w*|damn\w*|goddamn|faen|fy faen|helvete\w*|jævl\w*|dritt\w*|satan|pokker|søren)\b/,
  sorry: /\b(sorry|my bad|apologies|unnskyld\w*|beklager|sorri)\b/,
  haha: /\b(ha(ha)+|he(he)+|lol|lmao)\b/,
  wow: /\b(wow|amazing|perfect|nailed it|awesome|insane|nydelig|rått|digg|konge)\b/,
  pushback: /\b(that'?s wrong|still (not|broken|doesn'?t|isn'?t)|not what i (asked|wanted)|try again|you broke|fortsatt ikke|funker ikke|virker ikke|feil igjen)\b/,
  ultrathink: /\b(ultrathink|think hard|think harder)\b/,
};
const GO_PROMPT = /^(go|continue|fortsett|kjør|kjør på|yes|ja|ok|okay|do it|gjør det|proceed|ship it|videre)[\s.!]*$/;
const NORWEGIAN = /\b(jeg|ikke|og|det|er|på|kan|du|som|skal|hva|hvordan|med|til)\b/g;
const REPLY_COUNTERS = {
  youreRight: /\byou'?re (absolutely |completely |totally |quite )?right\b|\bdu har (helt )?rett\b/i,
  absolutelyRight: /\babsolutely right\b/i,
  greatQuestion: /\bgreat question\b/i,
  perfectOpener: /^(perfect|excellent|great|done)!/i,
};
const EM_DASH = String.fromCharCode(0x2014);
const LAB_REPOS = [
  /^digdir\/genki(-.+)?$/,
  /^digdir\/(kunnskapsassistent(en)?|ka)(-.+)?$/,
  /^digdir\/(ki\.norge\.no|ki-norge(-.+)?|kinorge)$/,
  /^altinn\/altinn-studio$/,
  /^digdir\/ai-review(-.+)?$/,
  /^digdir\/(digdir-)?headless-rag$/,
  /^(digdir|altinn)\/brui$/,
  /^digdir\/skills$/,
  /^digdir\/lab-.+$/,
  /^altinn\/hekketid$/,
  /^digdir\/aivar-lab$/,
];
const isLabSlug = slug => LAB_REPOS.some(re => re.test(slug.toLowerCase()));
const NOREPLY = /^(\d+\+)?([a-z0-9-]+)@users\.noreply\.github\.com$/i;
const README_NAMES = ['README.md', 'README', 'readme.md', 'Readme.md', 'README.rst', 'README.txt'];
const maskEmail = e => { const [u, d] = e.replace(/^\d+\+/, '').split('@'); return `${u.slice(0, 1)}***@${d}`; };
const BUILD_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const READ_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS']);

function wordCount(s) {
  let n = 0, inWord = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const ws = c === 32 || c === 10 || c === 9 || c === 13;
    if (!ws && !inWord) { n++; inWord = true; } else if (ws) inWord = false;
  }
  return n;
}

// ---------------------------------------------------------------- worker
function runWorker() {
  const { files, year } = workerData;
  const sessions = {};
  const seenMsgIds = new Set();
  const seenPrompts = new Set();
  const seenBlocks = new Set();

  const newSession = (id) => ({
    id, cwd: null, start: 0, end: 0, activeMs: 0, intervals: [], prompts: 0, words: 0, maxWords: 0,
    dayPrompts: {}, hours: new Array(24).fill(0), weekdays: new Array(7).fill(0), monthPrompts: {}, monthWords: {},
    modelMonth: {}, modelTokens: {}, modelFirst: {}, tools: {}, skills: {}, mcp: {}, agentTypes: {}, subagents: 0,
    fun: {}, claude: {}, emDashes: 0, interrupts: 0, goPrompts: 0, norwegian: 0, questions: 0, allCaps: 0,
    gitCommitsViaClaude: 0, subagentMonth: {}, entry: null, files: 0,
  });

  const humanText = (content) => {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return null;
    const parts = [];
    for (const b of content) {
      if (!b) continue;
      if (b.type === 'tool_result') return null;
      if (b.type === 'text' && typeof b.text === 'string') parts.push(b.text);
    }
    const human = parts.filter(t => !t.trimStart().startsWith('<system-reminder>'));
    return human.length ? human.join('\n') : null;
  };

  const PREFIX = Buffer.from('{"type":"');

  for (const file of files) {
    const isSub = /[\\/]subagents[\\/]/.test(file);
    const sid = isSub ? path.basename(path.dirname(path.dirname(file))) : path.basename(file, '.jsonl');
    const S = (sessions[sid] ||= newSession(sid));
    S.files++;
    let last = 0;
    let cur = null;

    const touch = (ts) => {
      if (!ts) return false;
      if (new Date(ts).getFullYear() !== year) return false;
      if (isSub) return true;
      if (!S.start || ts < S.start) S.start = ts;
      if (ts > S.end) S.end = ts;
      if (last && ts > last) {
        const add = Math.min(ts - last, GAP_CAP_MS);
        S.activeMs += add;
        const a = ts - add;
        if (cur && a <= cur[1] + 60000) cur[1] = Math.max(cur[1], ts);
        else { cur = [a, ts]; S.intervals.push(cur); }
      }
      if (ts > last) last = ts;
      return true;
    };

    const handleLine = (line) => {
      if (line.length > 12 && line.compare(PREFIX, 0, PREFIX.length, 0, PREFIX.length) === 0) {
        const head = line.subarray(9, 24).toString('latin1');
        if (!head.startsWith('user"') && !head.startsWith('assistant"')) return;
      }
      const s = line.toString('utf8');
      if (s.includes('"tool_result"') && !s.includes('"type":"assistant"')) {
        const i = s.lastIndexOf('"timestamp":"');
        if (i !== -1) touch(Date.parse(s.slice(i + 13, i + 37)));
        if (!isSub && s.includes('[Request interrupted by user')) S.interrupts++;
        return;
      }
      let o;
      try { o = JSON.parse(s); } catch { return; }
      if (o.type !== 'user' && o.type !== 'assistant') return;
      const ts = Date.parse(o.timestamp);
      if (!touch(ts)) return;
      if (!isSub && !S.cwd && o.cwd) S.cwd = o.cwd;
      if (!isSub && !S.entry && o.entrypoint) S.entry = o.entrypoint;
      const d = new Date(ts);

      if (o.type === 'assistant') {
        const m = o.message || {};
        const model = m.model;
        if (!model || model === '<synthetic>') return;
        const id = m.id || o.uuid;
        const first = !seenMsgIds.has(id);
        if (first) {
          seenMsgIds.add(id);
          const u = m.usage || {};
          inc(S.modelMonth, monthKey(d) + '|' + model);
          const t = (S.modelTokens[model] ||= { total: 0, output: 0 });
          t.output += u.output_tokens || 0;
          t.total += (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
          if (!S.modelFirst[model] || ts < S.modelFirst[model]) S.modelFirst[model] = ts;
        }
        for (const b of Array.isArray(m.content) ? m.content : []) {
          const bkey = id + ':' + (b.id || b.type + ':' + (typeof b.text === 'string' ? b.text.length : 0));
          if (seenBlocks.has(bkey)) continue;
          seenBlocks.add(bkey);
          if (b.type === 'text' && typeof b.text === 'string' && !isSub) {
            for (const [k, re] of Object.entries(REPLY_COUNTERS)) if (re.test(b.text)) inc(S.claude, k);
            S.emDashes += b.text.split(EM_DASH).length - 1;
          } else if (b.type === 'tool_use') {
            const name = b.name || 'unknown';
            const inp = b.input || {};
            if (name.startsWith('mcp__')) { inc(S.mcp, name.split('__')[1] || 'mcp'); inc(S.tools, 'MCP'); }
            else inc(S.tools, name);
            if (name === 'Skill' && inp.skill) inc(S.skills, String(inp.skill).replace(/^\//, ''));
            if (name === 'Task' || name === 'Agent') {
              S.subagents++;
              inc(S.subagentMonth, monthKey(d));
              inc(S.agentTypes, inp.subagent_type || 'general-purpose');
            }
            if (name === 'Bash' && typeof inp.command === 'string' && /\bgit\b[^\n]*\bcommit\b/.test(inp.command)) S.gitCommitsViaClaude++;
          }
        }
        return;
      }

      if (isSub || o.isMeta || o.isCompactSummary || o.isVisibleInTranscriptOnly) return;
      const text = humanText(o.message?.content);
      if (text == null) return;
      const t = text.trim();
      if (!t) return;
      if (t.startsWith('[Request interrupted by user')) { S.interrupts++; return; }
      if (t.startsWith('<local-command') || t.startsWith('Caveat:') || t.startsWith('<task-notification') ||
          t.startsWith('<bash-') || t.startsWith('<user-memory') || t.startsWith('This session is being continued')) return;
      const pid = (o.promptId || o.uuid) + ':' + t.length;
      if (seenPrompts.has(pid)) return;
      seenPrompts.add(pid);
      let prompt = t;
      const cmd = t.match(/<command-name>\s*(\/?[^<\s]+)\s*<\/command-name>/);
      if (cmd) {
        const args = t.match(/<command-args>([\s\S]*?)<\/command-args>/);
        prompt = args ? args[1].trim() : cmd[1];
      } else if (t.startsWith('<')) return;

      S.prompts++;
      inc(S.dayPrompts, dayKey(d));
      inc(S.monthPrompts, monthKey(d));
      S.hours[d.getHours()]++;
      S.weekdays[d.getDay()]++;
      const words = wordCount(prompt);
      S.words += words;
      inc(S.monthWords, monthKey(d), words);
      if (words > S.maxWords) S.maxWords = words;
      const low = prompt.toLowerCase();
      for (const [k, re] of Object.entries(PROMPT_COUNTERS)) if (re.test(low)) inc(S.fun, k);
      if (GO_PROMPT.test(low.trim())) S.goPrompts++;
      if (/[æøå]/.test(low) || (low.match(NORWEGIAN) || []).length >= 2) S.norwegian++;
      if (prompt.includes('?')) S.questions++;
      const letters = prompt.replace(/[^A-Za-z]/g, '');
      if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.75) S.allCaps++;
    };

    let fd;
    try { fd = fs.openSync(file, 'r'); } catch { parentPort.postMessage({ progress: 1 }); continue; }
    const buf = Buffer.allocUnsafe(1 << 22);
    let carry = null, pos = 0;
    try {
      for (;;) {
        const n = fs.readSync(fd, buf, 0, buf.length, pos);
        if (n <= 0) break;
        pos += n;
        let data = buf.subarray(0, n);
        if (carry) { data = Buffer.concat([carry, data]); carry = null; }
        let start = 0;
        for (;;) {
          const nl = data.indexOf(10, start);
          if (nl === -1) { carry = Buffer.from(data.subarray(start)); break; }
          if (nl > start) { try { handleLine(data.subarray(start, nl)); } catch { /* skip bad line */ } }
          start = nl + 1;
        }
      }
      if (carry && carry.length) { try { handleLine(carry); } catch { /* skip bad line */ } }
    } finally { fs.closeSync(fd); }
    parentPort.postMessage({ progress: 1 });
  }
  parentPort.postMessage({ done: Object.values(sessions) });
}

if (!isMainThread) { runWorker(); }
else { await main(); }

// ---------------------------------------------------------------- main
async function main() {
  const argv = process.argv.slice(2);
  const arg = (name) => { const i = argv.indexOf('--' + name); return i === -1 ? null : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
  const list = (name) => argv.flatMap((a, i) => (a === '--' + name && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1].split(',') : [])).map(s => s.trim()).filter(Boolean);
  const YEAR = Number(arg('year') || 2026);
  const HOME = os.homedir();
  const expand = p => path.resolve(p.replace(/^~(?=$|[\\/])/, HOME));
  const log = (...a) => process.stderr.write(a.join(' ') + '\n');
  const realOr = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const git = (cwd, args) => { try { return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).trim(); } catch { return null; } };
  const remoteName = (dir) => { const u = git(dir, ['remote', 'get-url', 'origin']); return u ? u.replace(/\.git$/, '').split(/[/:]/).pop() : null; };
  const remoteOwner = (dir) => { const u = git(dir, ['remote', 'get-url', 'origin']); return u ? (u.replace(/\.git$/, '').split(/[/:]/).slice(-2, -1)[0] || '') : ''; };
  const slugOf = (url) => { const p = url.replace(/\/+$/, '').replace(/\.git$/, '').split(/[/:]/).filter(Boolean); return p.length >= 2 ? p.slice(-2).join('/') : null; };

  const roots = [...new Set([process.env.CLAUDE_CONFIG_DIR, path.join(HOME, '.claude'), path.join(HOME, '.claude-personal')]
    .filter(Boolean).map(r => path.join(r, 'projects')).filter(p => fs.existsSync(p)).map(realOr))];
  if (!roots.length) { log('No Claude Code transcripts found (looked in ~/.claude/projects and ~/.claude-personal/projects).'); }

  const yearStart = new Date(YEAR, 0, 1).getTime();
  const files = new Map();
  const walk = (dir, depth) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); }
      else if (e.name.endsWith('.jsonl')) {
        let st; try { st = fs.statSync(p); } catch { continue; }
        if (st.mtimeMs < yearStart) continue;
        const rp = realOr(p);
        if (!files.has(rp)) files.set(rp, { file: rp, size: st.size, project: path.relative(roots.find(r => rp.startsWith(r)) || dir, rp).split(path.sep)[0] });
      }
    }
  };
  for (const r of roots) walk(r, 0);

  if (argv.includes('--list')) return listCandidates();

  const AUTO = argv.includes('--auto');
  const skips = new Set(list('skip').map(s => s.toLowerCase()));
  if (AUTO) log('Looking for git repos (local folders only)...');
  const found = AUTO ? discoverRepos() : [];

  // lab entries: [{ prefix, label }], most specific first
  const labEntries = [];
  const gitRepos = new Map();
  const addRepo = (dir, label) => {
    const common = git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    if (!common) return false;
    const key = realOr(common);
    if (!gitRepos.has(key)) gitRepos.set(key, { dir, label });
    return true;
  };
  const picked = new Map();
  const pick = (r) => {
    labEntries.push({ prefix: r.dir, label: r.label });
    addRepo(r.dir, r.label);
    picked.set(shownName(r), (picked.get(shownName(r)) || 0) + 1);
  };
  for (const r of found) if (r.lab && !skips.has(r.slug.toLowerCase())) pick(r);
  for (const spec of list('lab')) {
    const [p, forced] = spec.split('=');
    const dir = realOr(expand(p));
    if (!fs.existsSync(dir)) {
      const bySlug = !AUTO ? [] : /^[\w.-]+\/[\w.-]+$/.test(p) ? found.filter(r => r.slug.toLowerCase() === p.toLowerCase())
        : /^[\w.-]+$/.test(p) ? found.filter(r => !r.slug && path.basename(r.dir) === p) : [];
      if (bySlug.length) { for (const r of bySlug) if (!r.lab) pick({ ...r, label: forced || r.label }); }
      else log(`skip (not found): ${p}`);
      continue;
    }
    const top = git(dir, ['rev-parse', '--show-toplevel']);
    const label = forced || (top ? remoteName(dir) : null) || path.basename(dir);
    labEntries.push({ prefix: dir, label });
    if (top) addRepo(dir, label);
    else {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!e.isDirectory() || e.name.startsWith('.')) continue;
        const child = path.join(dir, e.name);
        if (!fs.existsSync(path.join(child, '.git'))) continue;
        const cl = remoteName(child) || e.name;
        labEntries.push({ prefix: child, label: cl, parentBase: path.basename(dir) });
        addRepo(child, cl);
      }
    }
  }
  const labNames = list('lab-name');
  const onlyLab = argv.includes('--only-lab');
  const authorEmails = new Set([...list('author'), git(HOME, ['config', '--global', 'user.email'])].filter(Boolean).map(e => e.toLowerCase()));
  if (AUTO) {
    for (const r of found) if (r.email) authorEmails.add(r.email.toLowerCase());
    for (const s of skips) authorEmails.delete(s);
    for (const e of githubNoreply()) authorEmails.add(e);
  }
  for (const s of skips) authorEmails.delete(s);

  const classify = (cwd) => {
    if (!cwd) return 'other';
    const rc = realOr(cwd.split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0]);
    const base = path.basename(rc), parent = path.dirname(rc);
    let best = null, bestLen = 0;
    const offer = (label, len) => { if (len > bestLen) { best = label; bestLen = len; } };
    for (const e of labEntries) {
      if (rc === e.prefix || rc.startsWith(e.prefix + path.sep)) offer(e.label, e.prefix.length);
      const sibs = [[path.dirname(e.prefix), path.basename(e.prefix) + '-']];
      if (e.parentBase) sibs.push([path.dirname(path.dirname(e.prefix)), e.parentBase + '-' + path.basename(e.prefix) + '-']);
      for (const [dir, pre] of sibs) if (parent === dir && base.startsWith(pre)) offer(e.label, dir.length + 1 + pre.length);
    }
    if (best) return best;
    for (const n of labNames) if (base === n || base.startsWith(n + '-')) return n;
    return 'other';
  };

  // ---- scan transcripts in workers, sharded by project folder so duplicates dedupe within one worker
  const byProject = new Map();
  for (const f of files.values()) { if (!byProject.has(f.project)) byProject.set(f.project, []); byProject.get(f.project).push(f); }
  const nW = Math.max(1, Math.min(os.cpus().length - 1, 8));
  const shards = Array.from({ length: nW }, () => ({ files: [], size: 0 }));
  for (const group of [...byProject.values()].sort((a, b) => b.reduce((s, f) => s + f.size, 0) - a.reduce((s, f) => s + f.size, 0))) {
    const sh = shards.reduce((m, s) => (s.size < m.size ? s : m));
    for (const f of group) { sh.files.push(f.file); sh.size += f.size; }
  }
  log(`Reading ${files.size} transcript files from ${roots.length} folder(s) with ${nW} workers...`);
  const self = fileURLToPath(import.meta.url);
  let doneFiles = 0;
  const results = await Promise.all(shards.filter(s => s.files.length).map(s => new Promise((resolve, reject) => {
    const w = new Worker(self, { workerData: { files: s.files, year: YEAR } });
    w.on('message', m => {
      if (m.progress) { doneFiles++; if (doneFiles % 250 === 0) log(`  ${doneFiles}/${files.size}`); }
      if (m.done) resolve(m.done);
    });
    w.on('error', reject);
  })));

  // merge subagent records into their parent sessions
  const sessMap = new Map();
  for (const arr of results) for (const s of arr) {
    const prev = sessMap.get(s.id);
    if (!prev) { sessMap.set(s.id, s); continue; }
    const [a, b] = prev.cwd ? [prev, s] : [s, prev];
    for (const k of ['modelMonth', 'tools', 'skills', 'mcp', 'agentTypes', 'subagentMonth', 'claude', 'fun']) for (const [kk, v] of Object.entries(b[k])) inc(a[k], kk, v);
    for (const [m, t] of Object.entries(b.modelTokens)) { const x = (a.modelTokens[m] ||= { total: 0, output: 0 }); x.total += t.total; x.output += t.output; }
    for (const [m, ts] of Object.entries(b.modelFirst)) if (!a.modelFirst[m] || ts < a.modelFirst[m]) a.modelFirst[m] = ts;
    a.subagents += b.subagents; a.gitCommitsViaClaude += b.gitCommitsViaClaude;
    sessMap.set(s.id, a);
  }

  let automated = 0;
  const all = [];
  const otherCwds = {};
  for (const s of sessMap.values()) {
    if (!s.start && !Object.keys(s.modelMonth).length) continue;
    if (isAutomated(s.cwd)) { automated++; continue; }
    s.project = classify(s.cwd);
    if (s.project === 'other' && s.cwd && s.prompts > 0) inc(otherCwds, s.cwd);
    if (onlyLab && s.project === 'other') continue;
    all.push(s);
  }
  const sessions = all.filter(s => s.prompts > 0);

  // ---- aggregate
  const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);
  const addMaps = (key) => { const o = {}; for (const s of all) for (const [k, v] of Object.entries(s[key])) inc(o, k, v); return o; };
  const top = (o, n) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n));
  const prompts = sum(sessions, s => s.prompts);
  const hours = new Array(24).fill(0), weekdays = new Array(7).fill(0);
  for (const s of sessions) { s.hours.forEach((v, i) => (hours[i] += v)); s.weekdays.forEach((v, i) => (weekdays[i] += v)); }
  const dayPrompts = addMaps('dayPrompts');
  const days = Object.keys(dayPrompts).sort();

  const minuteMap = new Uint8Array(367 * 1440);
  const markAll = (ss, from = yearStart, to = Infinity) => { minuteMap.fill(0); for (const s of ss) for (const [a0, b0] of s.intervals) { const a = Math.max(a0, from), b = Math.min(b0, to); if (b < a) continue; const i0 = Math.max(0, Math.floor((a - yearStart) / 60000)), i1 = Math.min(minuteMap.length - 1, Math.floor((b - yearStart) / 60000)); for (let i = i0; i <= i1; i++) minuteMap[i] = 1; } let n = 0; for (const v of minuteMap) n += v; return n; };
  const activeHours = (ss, from, to) => Math.round(markAll(ss, from, to) / 6) / 10;

  let streak = 0, run = 0, prev = null;
  for (const k of days) {
    const t = new Date(k + 'T12:00:00').getTime();
    run = prev && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    if (run > streak) streak = run;
    prev = t;
  }
  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const argmax = a => a.indexOf(Math.max(...a));
  const nightPrompts = hours.slice(22).concat(hours.slice(0, 6)).reduce((a, b) => a + b, 0);
  const earlyPrompts = hours.slice(5, 8).reduce((a, b) => a + b, 0);
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
  const median = arr => { if (!arr.length) return 0; const x = [...arr].sort((a, b) => a - b); const m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
  const promptHourMedian = (() => { let acc = 0; for (let h = 0; h < 24; h++) { acc += hours[h]; if (acc >= prompts / 2) return h; } return null; })();

  const longest = sessions.reduce((m, s) => (s.activeMs > (m?.activeMs || 0) ? s : m), null);
  const peakDay = Object.entries(dayPrompts).sort((a, b) => b[1] - a[1])[0];

  const modelsByMonth = {};
  for (const [k, v] of Object.entries(addMaps('modelMonth'))) { const [m, model] = k.split('|'); inc((modelsByMonth[m] ||= {}), model, v); }
  const modelTokens = {}; const modelFirstUse = {};
  for (const s of all) {
    for (const [m, t] of Object.entries(s.modelTokens)) { const x = (modelTokens[m] ||= { total: 0, output: 0 }); x.total += t.total; x.output += t.output; }
    for (const [m, ts] of Object.entries(s.modelFirst)) if (!modelFirstUse[m] || ts < modelFirstUse[m]) modelFirstUse[m] = ts;
  }

  const months = {};
  const monthPrompts = addMaps('monthPrompts'), monthWords = addMaps('monthWords'), subMonth = addMaps('subagentMonth');
  for (const m of [...new Set([...Object.keys(monthPrompts), ...Object.keys(modelsByMonth)])].sort()) {
    const ms = sessions.filter(s => monthKey(new Date(s.start)) === m);
    const [yy, mm] = m.split('-').map(Number);
    months[m] = { sessions: ms.length, prompts: monthPrompts[m] || 0, avgPromptWords: monthPrompts[m] ? Math.round((monthWords[m] || 0) / monthPrompts[m]) : 0, subagents: subMonth[m] || 0, activeHours: activeHours(sessions, new Date(yy, mm - 1, 1).getTime(), new Date(yy, mm, 1).getTime() - 1) };
  }

  const projects = {};
  for (const label of [...new Set(sessions.map(s => s.project))]) {
    const ps = sessions.filter(s => s.project === label);
    const ds = ps.map(s => dayKey(new Date(s.start))).sort();
    projects[label] = { sessions: ps.length, prompts: sum(ps, s => s.prompts), activeHours: activeHours(ps), subagents: sum(ps, s => s.subagents), firstDate: ds[0], lastDate: ds[ds.length - 1] };
  }
  const projectsSorted = Object.fromEntries(Object.entries(projects).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1].activeHours - a[1].activeHours));

  const tools = addMaps('tools');
  const buildN = sum(Object.entries(tools), ([k, v]) => (BUILD_TOOLS.has(k) ? v : 0));
  const readN = sum(Object.entries(tools), ([k, v]) => (READ_TOOLS.has(k) ? v : 0));
  const fun = addMaps('fun');
  const claude = addMaps('claude');
  const subagents = sum(all, s => s.subagents);
  const totalActive = activeHours(sessions);

  const out = {
    kit: 'lab-wrapped-2026 collect v1',
    year: YEAR,
    generated: dayKey(new Date()),
    scope: onlyLab ? 'lab projects only' : 'all Claude Code sessions; non-lab projects counted only as other',
    claudeCode: {
      sessions: sessions.length,
      prompts,
      activeDays: days.length,
      activeHours: totalActive,
      firstSessionDate: days[0] || null,
      lastSessionDate: days[days.length - 1] || null,
      longestStreakDays: streak,
      peakHour: prompts ? argmax(hours) : null,
      peakWeekday: prompts ? weekdayNames[argmax(weekdays)] : null,
      promptsByHour: hours,
      promptsByWeekday: Object.fromEntries(weekdayNames.map((n, i) => [n, weekdays[i]])),
      nightOwlSharePct: pct(nightPrompts, prompts),
      earlyBirdSharePct: pct(earlyPrompts, prompts),
      weekendSharePct: pct(weekdays[0] + weekdays[6], prompts),
      medianPromptHour: promptHourMedian,
      peakDay: peakDay ? { date: peakDay[0], prompts: peakDay[1] } : null,
      longestSession: longest ? { date: dayKey(new Date(longest.start)), activeMinutes: Math.round(longest.activeMs / 60000), wallClockMinutes: Math.round((longest.end - longest.start) / 60000), prompts: longest.prompts, project: longest.project } : null,
      medianSessionMinutes: Math.round(median(sessions.map(s => s.activeMs / 60000))),
      avgPromptWords: prompts ? Math.round(sum(sessions, s => s.words) / prompts) : 0,
      longestPromptWords: Math.max(0, ...sessions.map(s => s.maxWords)),
      subagentsSpawned: subagents,
      subagentsPerSession: sessions.length ? Math.round((100 * subagents) / sessions.length) / 100 : 0,
      buildToolSharePct: pct(buildN, buildN + readN),
      gitCommitsViaClaude: sum(all, s => s.gitCommitsViaClaude),
      automatedSessionsSkipped: automated,
      months,
      modelsByMonth,
      modelTokens,
      modelFirstUse: Object.fromEntries(Object.entries(modelFirstUse).map(([m, ts]) => [m, dayKey(new Date(ts))])),
      topTools: top(tools, 12),
      topSkills: top(addMaps('skills'), 10),
      topMcpServers: top(addMaps('mcp'), 8),
      topAgentTypes: top(addMaps('agentTypes'), 8),
      projects: projectsSorted,
    },
    fun: {
      promptsWith: {
        takk: fun.takk || 0, thanks: fun.thanks || 0, please: fun.please || 0, vaerSaSnill: fun.vaerSaSnill || 0,
        fix: fun.fix || 0, swears: fun.swears || 0, sorry: fun.sorry || 0, haha: fun.haha || 0, wow: fun.wow || 0,
        pushback: fun.pushback || 0, ultrathink: fun.ultrathink || 0,
      },
      goPrompts: sum(sessions, s => s.goPrompts),
      norwegianPrompts: sum(sessions, s => s.norwegian),
      questionPrompts: sum(sessions, s => s.questions),
      allCapsPrompts: sum(sessions, s => s.allCaps),
      interrupts: sum(sessions, s => s.interrupts),
      claudeSaid: { youreRight: claude.youreRight || 0, absolutelyRight: claude.absolutelyRight || 0, greatQuestion: claude.greatQuestion || 0, perfectOpener: claude.perfectOpener || 0 },
      claudeEmDashes: sum(all, s => s.emDashes),
    },
    git: gitStats(),
  };

  for (const f of list('omit')) {
    const keys = f.split('.'); let o = out;
    for (const k of keys.slice(0, -1)) o = o?.[k];
    if (o && keys[keys.length - 1] in o) { delete o[keys[keys.length - 1]]; (out.omitted ||= []).push(f); }
  }
  privacyGuard(out);
  if (AUTO) printAutoSummary(out.git);

  const json = JSON.stringify(out, null, 2);
  process.stdout.write(json + '\n');
  const save = arg('save');
  if (save) {
    const target = expand(save === true ? path.join(HOME, `lab-wrapped-2026-${os.userInfo().username}.json`) : save);
    fs.writeFileSync(target, json + '\n');
    log(`Saved to ${target}`);
  } else log('Not saved. Run again with --save to write the file.');

  function authorArgs(dir) {
    const emails = [...new Set([...authorEmails, git(dir, ['config', 'user.email'])].filter(Boolean).map(e => e.toLowerCase()))].filter(e => !skips.has(e));
    return emails.length ? ['--all', '--no-merges', '--fixed-strings', '--regexp-ignore-case', `--since=${YEAR}-01-01T00:00:00`, `--until=${YEAR + 1}-01-01T00:00:00`, ...emails.map(e => '--author=' + e)] : null;
  }

  function gitStats() {
    const repos = {};
    const seen = new Set();
    const total = { commits: 0, added: 0, removed: 0, nightCommits: 0, weekendCommits: 0, claudeCoAuthored: 0 };
    const hours = new Array(24).fill(0);
    for (const { dir, label } of gitRepos.values()) {
      const args = authorArgs(dir);
      if (!args) continue;
      const raw = git(dir, ['log', ...args,
        '--format=%x1e%H%x09%aI%x09%(trailers:key=Co-authored-by,valueonly,separator=%x1f)', '--numstat']);
      if (raw == null) continue;
      const r = (repos[label] ||= { commits: 0, added: 0, removed: 0, byMonth: {}, firstDate: null, lastDate: null, nightCommits: 0, weekendCommits: 0, claudeCoAuthored: 0 });
      for (const chunk of raw.split('\x1e')) {
        if (!chunk.trim()) continue;
        const [head, ...rest] = chunk.split('\n');
        const [hash, iso, trailers] = head.split('\t');
        if (!hash || seen.has(hash)) continue;
        seen.add(hash);
        const hour = Number(iso.slice(11, 13));
        const date = iso.slice(0, 10);
        const wd = new Date(date + 'T12:00:00').getDay();
        let add = 0, del = 0;
        for (const l of rest) { const m = l.match(/^(\d+)\t(\d+)\t/); if (m) { add += +m[1]; del += +m[2]; } }
        r.commits++; r.added += add; r.removed += del;
        inc(r.byMonth, date.slice(0, 7));
        if (!r.firstDate || date < r.firstDate) r.firstDate = date;
        if (!r.lastDate || date > r.lastDate) r.lastDate = date;
        const night = hour >= 22 || hour < 6, weekend = wd === 0 || wd === 6, co = /claude|anthropic/i.test(trailers || '');
        if (night) r.nightCommits++;
        if (weekend) r.weekendCommits++;
        if (co) r.claudeCoAuthored++;
        hours[hour]++;
        total.commits++; total.added += add; total.removed += del; total.nightCommits += night; total.weekendCommits += weekend; total.claudeCoAuthored += co;
      }
    }
    for (const r of Object.values(repos)) r.byMonth = Object.fromEntries(Object.entries(r.byMonth).sort());
    const sorted = Object.fromEntries(Object.entries(repos).filter(([, r]) => r.commits).sort((a, b) => b[1].commits - a[1].commits));
    return { reposScanned: gitRepos.size, ...total, peakCommitHour: total.commits ? argmax(hours) : null, repos: sorted };
  }

  function privacyGuard(o, at = '') {
    const bad = (s) => typeof s === 'string' && (s.length > 64 || /[\\/@]/.test(s) || /\s{2,}|\n/.test(s));
    for (const [k, v] of Object.entries(o)) {
      if (bad(k) || bad(v)) throw new Error(`privacy guard: unexpected value at ${at}${k}; nothing was printed or saved`);
      if (v && typeof v === 'object') privacyGuard(v, `${at}${k}.`);
    }
  }

  function sessionCwds() {
    const cwds = new Map();
    for (const f of files.values()) {
      if (/[\\/]subagents[\\/]/.test(f.file)) continue;
      let head = '';
      let m = null;
      try {
        const fd = fs.openSync(f.file, 'r'); const b = Buffer.alloc(1 << 20);
        for (let pos = 0; !m && pos < 64 << 20;) {
          const n = fs.readSync(fd, b, 0, b.length, pos); if (n <= 0) break;
          head = head.slice(-4096) + b.subarray(0, n).toString('utf8'); pos += n;
          m = head.match(/"cwd":"((?:[^"\\]|\\.)*)"/);
        }
        fs.closeSync(fd);
      } catch { continue; }
      if (!m) continue;
      const cwd = JSON.parse('"' + m[1] + '"').split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0];
      if (isAutomated(cwd)) continue;
      cwds.set(cwd, (cwds.get(cwd) || 0) + 1);
    }
    return cwds;
  }

  function discoverRepos() {
    const deadline = Date.now() + 20000;
    const SKIP = new Set(['node_modules', 'Library', 'Applications', 'Movies', 'Music', 'Pictures']);
    const inHome = d => d.startsWith(HOME + path.sep) && !path.relative(HOME, d).split(path.sep).some(x => x.startsWith('.') || SKIP.has(x));
    const dirs = new Set();
    const visit = (dir, depth, root = false) => {
      if (Date.now() > deadline || dirs.size > 5000) return;
      if (!root && fs.existsSync(path.join(dir, '.git'))) { dirs.add(realOr(dir)); return; }
      if (depth <= 0) return;
      let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of ents) if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name)) visit(path.join(dir, e.name), depth - 1);
    };
    visit(HOME, 2, true);
    for (const r of ['code', 'kode', 'dev', 'src', 'projects', 'repos', 'git', 'Documents', 'Desktop', 'work']) visit(path.join(HOME, r), 2, true);
    for (const cwd of sessionCwds().keys()) {
      if (!inHome(cwd)) continue;
      const top = fs.existsSync(cwd) ? git(cwd, ['rev-parse', '--show-toplevel']) : null;
      if (top) dirs.add(realOr(top)); else if (fs.existsSync(cwd)) visit(cwd, 1, true);
      const parent = path.dirname(top || cwd);
      if (parent !== HOME && inHome(parent) && fs.existsSync(parent)) visit(parent, 1, true);
    }
    if (Date.now() > deadline) log('Repo search stopped after 20 seconds; add missing repos with --lab.');
    const out = [];
    for (const dir of dirs) {
      const cfg = git(dir, ['config', '--get-regexp', '^(remote\\..*\\.url|user\\.email)$']) || '';
      const remotes = []; let email = null;
      for (const line of cfg.split('\n')) {
        const [k, v] = [line.slice(0, line.indexOf(' ')).toLowerCase(), line.slice(line.indexOf(' ') + 1).trim()];
        if (k === 'user.email') email = v;
        else if (k.startsWith('remote.')) { const slug = slugOf(v); if (slug) remotes.push({ name: k.slice(7, -4), slug }); }
      }
      remotes.sort((a, b) => (b.name === 'origin') - (a.name === 'origin'));
      const labRemote = remotes.find(r => isLabSlug(r.slug));
      const shown = labRemote || remotes[0];
      if (!shown) { out.push({ dir, email, slug: '', label: path.basename(dir), lab: false }); continue; }
      out.push({ dir, email, slug: shown.slug, label: shown.slug.split('/')[1], lab: !!labRemote });
    }
    return out;
  }

  function githubNoreply() {
    const names = new Set(), noreply = new Map();
    for (const { dir } of gitRepos.values()) {
      const raw = git(dir, ['log', '--all', `--since=${YEAR}-01-01T00:00:00`, '--format=%an%x09%ae']) || '';
      for (const line of new Set(raw.split('\n'))) {
        const [name, email] = line.split('\t');
        if (!name || !email) continue;
        if (authorEmails.has(email.toLowerCase())) names.add(name);
        const m = email.match(NOREPLY);
        if (m && !/\[bot\]/.test(email)) { if (!noreply.has(name)) noreply.set(name, new Set()); noreply.get(name).add(email.toLowerCase()); }
      }
    }
    const out = new Set();
    for (const n of names) for (const e of noreply.get(n) || []) { out.add(e); out.add(e.replace(/^\d+\+/, '')); }
    return out;
  }

  function shownName(r) { return r.slug || `lokal, uten remote: ${path.basename(r.dir)}`; }

  function readmeLine(dir) {
    for (const n of README_NAMES) {
      let text; try { text = fs.readFileSync(path.join(dir, n), 'utf8').slice(0, 20000); } catch { continue; }
      for (const raw of text.replace(/<!--[\s\S]*?-->|<[^>]*>/g, '\n').split('\n')) {
        const l = raw.replace(/^[#=>*\s-]+/, '').trim();
        if (!l || /^(!\[|\[!|```)/.test(l)) continue;
        return l.length > 100 ? l.slice(0, 99) + '…' : l;
      }
      return '';
    }
    return '';
  }

  function candidates() {
    const covered = d => labEntries.some(e => d === e.prefix || d.startsWith(e.prefix + path.sep));
    const groups = new Map();
    for (const r of found) {
      if (r.lab || covered(r.dir) || (r.slug && skips.has(r.slug.toLowerCase()))) continue;
      const k = shownName(r);
      if (!groups.has(k)) groups.set(k, { name: k, dirs: [] });
      groups.get(k).dirs.push(r.dir);
    }
    const cwds = Object.entries(otherCwds).map(([cwd, n]) => [realOr(cwd.split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0]), n]);
    for (const c of groups.values()) {
      const hashes = new Set();
      for (const dir of c.dirs) {
        const args = authorArgs(dir);
        const raw = args ? git(dir, ['log', ...args, '--format=%H']) : null;
        for (const h of (raw || '').split('\n')) if (h) hashes.add(h);
      }
      c.commits = hashes.size;
      c.sessions = cwds.reduce((t, [cwd, n]) => t + (c.dirs.some(d => cwd === d || cwd.startsWith(d + path.sep)) ? n : 0), 0);
      c.readme = c.dirs.map(readmeLine).find(Boolean) || '';
    }
    return [...groups.values()].sort((a, b) => b.sessions - a.sessions || b.commits - a.commits || a.name.localeCompare(b.name));
  }

  function printAutoSummary(g) {
    const skipped = [...new Set(found.filter(r => r.slug && skips.has(r.slug.toLowerCase())).map(r => r.slug))].sort();
    const cands = candidates();
    const lines = ['', '=== Lab Wrapped --auto: sjekk dette (vises bare her, er ikke med i JSON-en) ===',
      `Fant ${found.length} git-mapper på maskinen.`, '', 'Tatt med (sikre lab-repoer og det du har lagt til med --lab):'];
    for (const [name, n] of [...picked].sort()) lines.push(`  ${name}${n > 1 ? ` (${n} mapper)` : ''}`);
    if (!picked.size) lines.push('  (ingen)');
    if (cands.length) {
      lines.push('', `Kandidater, IKKE tatt med (${cands.length}). Legg til med --lab eier/navn, eller --lab mappenavn=navn for lokale repoer.`,
        `Tall: Claude-økter i ${YEAR} | dine commits i ${YEAR} | første linje i README`);
      for (const c of cands) lines.push(`  ${c.name}  | ${c.sessions} økter | ${c.commits} commits${c.readme ? ` | ${c.readme}` : ''}`);
    }
    if (skipped.length) { lines.push('', 'Hoppet over med --skip:'); for (const m of skipped) lines.push('  ' + m); }
    lines.push('', 'E-poster brukt til å finne dine commits (bare lokalt):');
    for (const e of [...new Set([...authorEmails].map(maskEmail))].sort()) lines.push('  ' + e);
    if (!authorEmails.size) lines.push('  (ingen; legg til med --author e-post)');
    lines.push('', `Commits funnet i ${YEAR} i repoene som er tatt med: ${g?.commits ?? 0} i ${Object.keys(g?.repos || {}).length} repo(er).`,
      'All Claude Code-bruk telles uansett; repoer utenfor lab heter bare «other» i JSON-en.',
      'Endre: --lab eier/navn eller --author e-post legger til, --skip eier/navn eller --skip e-post fjerner.', '');
    log(lines.join('\n'));
  }

  function listCandidates() {
    const cwds = sessionCwds();
    const rows = new Map();
    for (const [cwd, n] of cwds) {
      const exists = fs.existsSync(cwd);
      const top = exists ? git(cwd, ['rev-parse', '--show-toplevel']) : null;
      const key = top || cwd;
      const r = rows.get(key) || { path: key, sessions: 0, remote: top ? (remoteName(top) ? `${remoteOwner(top)}/${remoteName(top)}` : '(git, no remote)') : (exists ? '(folder, not git)' : '(gone)') };
      r.sessions += n;
      rows.set(key, r);
    }
    const lab = /^(digdir|altinn)\//i;
    const sorted = [...rows.values()].sort((a, b) => lab.test(b.remote) - lab.test(a.remote) || b.sessions - a.sessions);
    process.stdout.write('LOCAL ONLY. Folders where you used Claude Code in ' + YEAR + ' (sessions, path, git remote). digdir/ and Altinn/ repos first.\n');
    for (const r of sorted.slice(0, 80)) process.stdout.write(`${String(r.sessions).padStart(5)}  ${r.path}  ${r.remote}${lab.test(r.remote) ? '  <- lab org' : ''}\n`);
    process.stdout.write('\nPick lab repos or folders and run: node collect.mjs --lab <path>,<path>[=label]\n');
  }
}
