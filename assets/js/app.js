/* ══════════════════════════════════════════════════════════════
   结构深渊 · STRUCTURE ABYSS
   Main engine: import, roguelike loop, cards, shadows, saves.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Data ─────────────────────────────────────────────────── */

  const BANK = window.STRUCTURE_QUESTIONS || { questions: [], meta: {} };
  const QUESTIONS = BANK.questions || [];
  const QMAP = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));
  const BY_CHAPTER = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  QUESTIONS.forEach(q => BY_CHAPTER[q.chapter].push(q));

  const LAYER_INFO = {
    1: {
      roman: 'I', name: '绪论', en: 'ORIGIN', theme: '复杂度天平',
      boss: '平衡的僭主', bossTitle: '复杂度守层者', count: 20,
      tagline: '每一次循环，都在称量你的理解。',
    },
    2: {
      roman: 'II', name: '线性表', en: 'LINEAR', theme: '断链与重连',
      boss: '断链者', bossTitle: '线性表守层者', count: 25,
      tagline: '指针断开的地方，思考必须重新接上。',
    },
    3: {
      roman: 'III', name: '栈和队列', en: 'BOUNDARY', theme: '栈溢出抖动',
      boss: '溢流之喉', bossTitle: '栈与队列守层者', count: 25,
      tagline: '边界只容得下两种纪律：后进先出，先进先出。',
    },
    4: {
      roman: 'IV', name: '树 · 基础', en: 'BRANCH', theme: '结点生长',
      boss: '枯荣之根', bossTitle: '树形守层者', count: 24,
      tagline: '一个根，分叉出整座森林的秩序。',
    },
    5: {
      roman: 'V', name: '树 · 遍历', en: 'TRAVERSE', theme: '遍历高亮',
      boss: '环视之眼', bossTitle: '遍历守层者', count: 14,
      tagline: '走过每一条边，才知一棵树的全部形状。',
    },
    6: {
      roman: 'VI', name: '图', en: 'NETWORK', theme: '边连通成图',
      boss: '万维织网者', bossTitle: '图层守层者', count: 25,
      tagline: '没有孤岛。所有关系，最终都会显形。',
    },
  };

  const MODES = {
    single: {
      key: 'single', label: '单层试炼', icon: 'single',
      short: '单层 · 约 10 题 · 6 分钟', featured: false,
    },
    tri: {
      key: 'tri', label: '三层潜行', icon: 'tri',
      short: '连续三层 · 约 32 题 · 18 分钟', featured: true,
    },
    full: {
      key: 'full', label: '全程深潜', icon: 'full',
      short: '贯穿六层 · 约 64 题 · 35 分钟', featured: false,
    },
  };

  // 卡牌现在全部围绕“打守层者 / 保命”设计。
  // 类型保留原卡名，效果重做为：攻击、回血、护盾，以及唯一的时间卡。
  const CARD_DEFS = {
    time: {
      name: '时间·缓存', code: 'T', glyph: 'clock', color: '#6ee7f5', kind: 'time', value: 8,
      effect: '本题时限 +8 秒。', limit: '每题限用 1 张',
      short: '+8 秒',
    },
    prune: {
      name: '剪枝', code: 'P', glyph: 'scissors', color: '#ff9b86', kind: 'attack', value: 120,
      effect: '剪去冗余结构，对守层者造成 120 点伤害。', limit: '仅守层者战可用',
      short: '攻击 120',
    },
    pop: {
      name: '弹栈', code: 'S', glyph: 'stack', color: '#ffb37c', kind: 'attack', value: 180,
      effect: '回弹结构，对守层者造成 180 点伤害。', limit: '仅守层者战可用',
      short: '攻击 180',
    },
    shortest: {
      name: '最短路', code: 'D', glyph: 'route', color: '#ff7a86', kind: 'attack', value: 240,
      effect: '直达核心，对守层者造成 240 点伤害。', limit: '仅守层者战可用',
      short: '攻击 240',
    },
    level: {
      name: '层序', code: 'L', glyph: 'tree', color: '#9beab2', kind: 'heal', value: 22,
      effect: '重排自身结构，立即回复 22 点生命。', limit: '生命未满时可用',
      short: '回复 22',
    },
    backtrack: {
      name: '回溯', code: 'B', glyph: 'rewind', color: '#7ee7b0', kind: 'heal', value: 35,
      effect: '让结构退回完整状态，立即回复 35 点生命。', limit: '生命未满时可用',
      short: '回复 35',
    },
    expand: {
      name: '扩容', code: 'E', glyph: 'expand', color: '#79c8ff', kind: 'shield', value: 45,
      effect: '展开结构屏障，立即获得 45 点护盾。', limit: '护盾未满时可用',
      short: '护盾 +45',
    },
    recycle: {
      name: '回收站', code: 'R', glyph: 'recycle', color: '#e6c67a', kind: 'shield', value: 70,
      effect: '回收残片重组成护盾，立即获得 70 点护盾。', limit: '护盾未满时可用',
      short: '护盾 +70',
    },
  };

  // Every correct answer now yields one card. The 5-streak bonus grants one
  // extra. Weights sum to 100; attack cards are common enough that a normal
  // 1000-HP boss can be broken with the hand the layer produces.
  const CARD_DROP_TABLE = [
    ['time', 20],
    ['prune', 13], ['pop', 12], ['shortest', 12],
    ['level', 12], ['backtrack', 10],
    ['expand', 11], ['recycle', 10],
  ];

  // These two fill-in questions carry their own semantic alternatives in the
  // original paper: "答案三选一" for c02-q22 and "填真/假" for c03-q23.
  // They are used only as word-card distractors, never as the answer key.
  const EXTRA_DISTRACTORS = {
    'c02-q22': ['散列表', '索引表'],
    'c03-q23': ['真'],
  };

  const CONFIG = {
    maxHp: 100,
    correctHeal: 5,
    organizeExtraHeal: 5,
    wrongDamage: 12,
    bossWrongDamage: 20,
    fullShadowDamage: 30,
    maxShadows: 5,
    baseTime: 25,
    timePerLayer: 2,
    minTime: 15,
    streakTimeEvery: 3,
    streakTimeBonus: 5,
    streakCardEvery: 5,
    pollutionChance: 0.40,
    bossHp: 1000,
    bossHit: 80,
    bossComboHit: 100,
    bossAttackBase: 14,
    bossAttackPerLayer: 3,
    shieldPerShadow: 40,
    maxShield: 100,
    baseHand: 4,
    gateCount: 4,
    timeCardBonus: 8,
    correctAutoDelay: 900,
    wrongReadDelay: 1100,
  };

  const STORAGE_KEY = 'structure-abyss.v1';
  const LIVE_KEY = 'structure-abyss.live';
  const GAP_RE = /（\s*）|\(\s*\)|_{2,}/g;

  /* ── Tiny helpers ─────────────────────────────────────────── */

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const nowMs = () => Date.now();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clone = obj => JSON.parse(JSON.stringify(obj));

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rich(text) {
    return esc(text || '')
      .replace(/\{\^([^}]*)\}/g, '<sup>$1</sup>')
      .replace(/\n/g, '<br>');
  }

  function attr(value) {
    return esc(value);
  }

  function formatInt(n) {
    return Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function romanFloor(n) {
    const map = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI' };
    return map[n] || String(n);
  }

  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  function mulberry(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function maskRich(text, seed) {
    const rnd = mulberry(seed);
    const chunks = String(text == null ? '' : text).split(/(\{\^[^}]*\})/);
    let out = '';
    for (const chunk of chunks) {
      if (/^\{\^/.test(chunk)) {
        out += esc(chunk).replace(/\{\^([^}]*)\}/g, '<sup>$1</sup>');
        continue;
      }
      const chars = Array.from(chunk);
      const positions = chars.map((ch, i) => (/^\s$/.test(ch) || ch === '\n' ? -1 : i)).filter(i => i >= 0);
      const hidden = new Set();
      if (positions.length) {
        const pool = positions.slice();
        const count = Math.max(1, Math.round(positions.length * 0.30));
        for (let k = 0; k < count && pool.length; k++) {
          const j = Math.floor(rnd() * pool.length);
          hidden.add(pool[j]);
          pool.splice(j, 1);
        }
      }
      chars.forEach((ch, i) => {
        if (ch === '\n') out += '<br>';
        else if (/\s/.test(ch)) out += ' ';
        else if (hidden.has(i)) out += '<span class="redact" aria-hidden="true">▓</span>';
        else out += esc(ch);
      });
    }
    return out;
  }

  function looksCodeLine(line) {
    const s = String(line || '').trim();
    return !!s && !/[\u4e00-\u9fff]/.test(s) &&
      /(?:for\s*\(|while\s*\(|if\s*\(|C\[|[=;{}])/.test(s) &&
      /[A-Za-z]/.test(s);
  }

  function looksCode(text) {
    const s = String(text || '');
    // Only true code fragments (pointer moves / statement separators) take
    // the full width. Formulas such as O(log2n) stay in the tidy 2-column
    // answer grid.
    return /->|;/.test(s) && /[A-Za-z]/.test(s);
  }

  function stemHtml(q, active, feedback) {
    const polluted = !feedback && active && active.pollution && active.pollution.effect === 'hide';
    if (q.type === 'blank') return fillStemHtml(q, active, feedback, polluted);
    if (!polluted) {
      const lines = q.stem.split('\n');
      if (lines.length < 2) return rich(q.stem);
      let out = '';
      let code = [];
      const flushCode = () => {
        if (!code.length) return;
        out += `<div class="q-code">${code.map(line => esc(line)).join('\n')}</div>`;
        code = [];
      };
      for (const line of lines) {
        if (looksCodeLine(line)) {
          code.push(line);
        } else {
          flushCode();
          if (out) out += '<br>';
          out += rich(line);
        }
      }
      flushCode();
      return out;
    }
    return maskRich(q.stem, active.maskSeed || 1);
  }

  function fillStemHtml(q, active, feedback, polluted) {
    let idx = 0;
    const tokenized = q.stem.replace(GAP_RE, () => `\u0001B${idx++}\u0001`);
    const parts = tokenized.split(/\u0001B(\d+)\u0001/);
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        const text = parts[i];
        out += polluted && active ? maskRich(text, active.maskSeed || 1) : rich(text);
      } else {
        out += fillBlankHtml(q, active, Number(parts[i]), feedback);
      }
    }
    return out;
  }

  function fillBlankHtml(q, active, i, feedback) {
    const answer = q.blanks[i] || { answer: '', aliases: [] };
    const wordId = active && active.placed ? active.placed[i] : null;
    const word = wordId && active ? active.words.find(w => w.id === wordId) : null;
    const correct = feedback && word ? answer.aliases.includes(word.text) : false;
    const cls = ['inline-blank'];
    if (word) cls.push('is-filled');
    if (active && active.selectedWordId && !word) cls.push('is-selected');
    if (feedback) {
      cls.push(correct ? 'is-correct' : 'is-wrong');
    } else if (active && active.answered) {
      cls.push('is-locked');
    }
    const disabled = feedback || (active && active.answered);
    let inner;
    if (word) {
      inner = `<span class="blank-place">${esc(word.text)}</span>`;
    } else if (feedback) {
      inner = '<span class="blank-place">—</span>';
    } else {
      inner = `<span class="blank-place">空位 ${i + 1}</span>`;
    }
    return `<button type="button" class="${cls.join(' ')}" data-action="fill-blank" data-blank="${i}"${disabled ? ' disabled' : ''} aria-label="第 ${i + 1} 个空位${word ? '：' + esc(word.text) : ''}">${inner}</button>`;
  }

  function sourceShort(q) {
    return `${q.sourceLabel.replace(/\s*作业题\d*/, '')} · 第 ${q.sourceNumber} 题`;
  }

  function sourceLine(q) {
    return `${q.sourceLabel} · 第 ${q.sourceNumber} 题`;
  }

  function answerTextPlain(q) {
    return q.correctText || '';
  }

  function typeName(type) {
    return type === 'single' ? '单选题' : type === 'blank' ? '填空题' : '判断题';
  }

  /* ── Icons ─────────────────────────────────────────────────── */

  const ICONS = {
    abyss: '<path d="M12 2.5l8 5v9l-8 5-8-5v-9l8-5z"/><path d="M12 7.2l4 2.5v4.6l-4 2.5-4-2.5V9.7l4-2.5z"/><circle cx="12" cy="12" r="1.3"/>',
    arrowRight: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    chevronRight: '<path d="M9 5l7 7-7 7"/>',
    chevronDown: '<path d="M5 9l7 7 7-7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    play: '<path d="M8 5l11 7-11 7V5z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    soundOn: '<path d="M4 9v6h3l5 4V5L7 9H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8 8 0 0 1 0 12"/>',
    soundOff: '<path d="M4 9v6h3l5 4V5L7 9H4z"/><path d="M16 9l5 6M21 9l-5 6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9.1a2.4 2.4 0 1 1 4.1 1.8c-.9.7-1.8 1.2-1.8 2.6"/><path d="M12 17.2h.01"/>',
    archive: '<path d="M4 7h16v13H4z"/><path d="M3 4h18v4H3zM9 11h6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
    scissors: '<circle cx="6.2" cy="7" r="2.5"/><circle cx="6.2" cy="17" r="2.5"/><path d="M8.4 8.6L20 18M8.4 15.4L20 6"/>',
    stack: '<path d="M4 8l8-4 8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
    tree: '<path d="M12 21v-6M12 15l-4-4M12 15l4-4"/><circle cx="12" cy="5" r="2.2"/><circle cx="7" cy="10" r="2.2"/><circle cx="17" cy="10" r="2.2"/><path d="M12 7.2v2M10 9.4l-2.2 0M14 9.4l2.2 0"/>',
    route: '<circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="6" r="2.2"/><circle cx="12" cy="10" r="2.2"/><path d="M6.5 16.5l4-5M13.8 10.8L17.5 7"/>',
    recycle: '<path d="M20 11a8 8 0 0 0-14.5-4.8L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.8L20 16"/><path d="M20 20v-4h-4"/>',
    rewind: '<path d="M9 7L4 12l5 5"/><path d="M4 12h9a6 6 0 0 1 6 6v1"/>',
    expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    shield: '<path d="M12 3l7 3v5c0 4.8-3 8-7 10-4-2-7-5.2-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    heart: '<path d="M12 21s-7.5-4.5-9.5-9A5.2 5.2 0 0 1 12 6.2 5.2 5.2 0 0 1 21.5 12c-2 4.5-9.5 9-9.5 9z"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    spark: '<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z"/><path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16z"/>',
    skull: '<path d="M7 20v-3.2A7.5 7.5 0 1 1 17 16.8V20z"/><circle cx="9.2" cy="11.5" r="1.3"/><circle cx="14.8" cy="11.5" r="1.3"/><path d="M9 16h6"/>',
    flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16z"/><path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    restart: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8"/><path d="M4 4v4h4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    check: '<path d="M5 12l4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-13h-7l1-7z"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    cards: '<rect x="4" y="5" width="12" height="15" rx="2" transform="rotate(-8 4 5)"/><rect x="8" y="4" width="12" height="15" rx="2" transform="rotate(5 8 4)"/>',
    single: '<circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6"/>',
    tri: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="7" cy="7" r="1.4" fill="currentColor" stroke="none"/><circle cx="17" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="10" cy="17" r="1.4" fill="currentColor" stroke="none"/>',
    full: '<path d="M4 12c2-4 5-6 8-6s6 2 8 6c-2 4-5 6-8 6s-6-2-8-6z"/><circle cx="12" cy="12" r="2.4"/>',
    flame: '<path d="M12 22c4 0 7-2.7 7-7 0-3-1.8-5-3.5-7C14 6.4 13 4 13 2c-1.8 2.2-2 4.2-2 6.3 0 2-1.4 2-1.4 2C8.2 8.6 7 6.8 7 5c-1.3 1.8-2 4.1-2 6.4C5 18 8 22 12 22z"/>',
  };

  function icon(name, cls = '') {
    const path = ICONS[name] || ICONS.spark;
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  }

  /* ── Sound ─────────────────────────────────────────────────── */

  const Sound = {
    enabled: true,
    ctx: null,
    ensure() {
      if (!this.enabled) return false;
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return false;
        try { this.ctx = new Ctor(); } catch (e) { this.ctx = null; return false; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    },
    tone(freq, dur, opts = {}) {
      if (!this.enabled || !this.ensure()) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (opts.delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
      const vol = opts.vol == null ? 0.025 : opts.vol;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },
    play(name) {
      if (!this.enabled) return;
      const play = (f, d, o) => this.tone(f, d, o);
      switch (name) {
        case 'click': play(420, 0.06, { type: 'triangle', vol: 0.017, to: 500 }); break;
        case 'select': play(620, 0.07, { type: 'triangle', vol: 0.02, to: 700 }); break;
        case 'correct':
          play(660, 0.16, { vol: 0.027 }); play(880, 0.18, { vol: 0.022, delay: 0.08 });
          play(1320, 0.22, { vol: 0.015, delay: 0.16 });
          break;
        case 'wrong': play(150, 0.24, { type: 'sawtooth', vol: 0.022, to: 68 }); play(92, 0.3, { type: 'triangle', vol: 0.02, delay: 0.03 }); break;
        case 'timeout': play(220, 0.18, { type: 'triangle', vol: 0.024, to: 130 }); play(130, 0.22, { type: 'triangle', vol: 0.015, delay: 0.14 }); break;
        case 'card': play(1040, 0.12, { vol: 0.02 }); play(1320, 0.16, { vol: 0.014, delay: 0.06 }); break;
        case 'discard': play(520, 0.11, { type: 'triangle', vol: 0.016, to: 300 }); break;
        case 'boss': play(74, 0.4, { type: 'sine', vol: 0.038, to: 38 }); play(146, 0.24, { type: 'triangle', vol: 0.018, delay: 0.03 }); break;
        case 'bossHit': play(110, 0.2, { type: 'triangle', vol: 0.026, to: 55 }); play(920, 0.1, { vol: 0.012, delay: 0.03 }); break;
        case 'bossMove': play(190, 0.22, { type: 'sawtooth', vol: 0.016, to: 95 }); break;
        case 'level': play(392, 0.28, { vol: 0.02 }); play(587, 0.36, { vol: 0.017, delay: 0.08 }); play(784, 0.5, { vol: 0.012, delay: 0.16 }); break;
        case 'victory':
          [392, 523, 659, 784, 1046].forEach((f, i) => play(f, 0.42, { vol: 0.016, delay: i * 0.1 }));
          break;
        case 'fail':
          [262, 196, 147, 98].forEach((f, i) => play(f, 0.32, { type: 'triangle', vol: 0.02, delay: i * 0.11 }));
          break;
        case 'expand': play(330, 0.2, { vol: 0.018 }); play(660, 0.24, { vol: 0.012, delay: 0.1 }); break;
      }
    },
  };

  /* ── Persistence ───────────────────────────────────────────── */

  function defaultProfile() {
    return {
      bestScore: 0,
      completedRuns: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      seen: {},
      archive: {},
      disputes: [],
      settings: { sound: true, selectedStart: 1 },
    };
  }

  function normalizeProfile(input) {
    const base = defaultProfile();
    const p = input && typeof input === 'object' ? input : {};
    base.bestScore = Number(p.bestScore) || 0;
    base.completedRuns = Number(p.completedRuns) || 0;
    base.totalAnswered = Number(p.totalAnswered) || 0;
    base.totalCorrect = Number(p.totalCorrect) || 0;
    base.seen = p.seen && typeof p.seen === 'object' ? { ...p.seen } : {};
    base.disputes = Array.isArray(p.disputes) ? p.disputes.slice(0, 200) : [];
    base.settings = { sound: true, selectedStart: 1, ...(p.settings || {}) };
    base.settings.selectedStart = clamp(Number(base.settings.selectedStart) || 1, 1, 6);
    base.settings.sound = base.settings.sound !== false;
    base.archive = {};
    if (p.archive && typeof p.archive === 'object') {
      for (const [qid, val] of Object.entries(p.archive)) {
        if (!QMAP[qid]) continue;
        if (typeof val === 'number') {
          base.archive[qid] = { count: val, lastAt: 0 };
        } else if (val && typeof val === 'object') {
          base.archive[qid] = { count: Number(val.count) || 1, lastAt: Number(val.lastAt) || 0 };
        }
      }
    }
    return base;
  }

  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    let data = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch (e) { data = null; }
    }
    profile = normalizeProfile(data && data.profile);
    run = data && data.activeRun ? data.activeRun : null;
    // v1 runs used the old utility-card system and have incompatible card and
    // boss semantics. Keep the profile/archive but start the active run fresh.
    if (run && (run.version !== 2 || !Array.isArray(run.layers))) run = null;
    ui.selectedStart = profile.settings.selectedStart || 1;
    if (run) normalizeRun(run);
  }

  function normalizeRun(r) {
    r.version = 2;
    r.cards = Array.isArray(r.cards) ? r.cards : [];
    r.pendingCards = Array.isArray(r.pendingCards) ? r.pendingCards : [];
    r.shadows = Array.isArray(r.shadows) ? r.shadows : [];
    r.wrongs = Array.isArray(r.wrongs) ? r.wrongs : [];
    r.disputes = Array.isArray(r.disputes) ? r.disputes : [];
    r.cardSeq = Number(r.cardSeq) || 0;
    r.shadowSeq = Number(r.shadowSeq) || 0;
    r.wrongSeq = Number(r.wrongSeq) || 0;
    r.maxStreak = Number(r.maxStreak) || 0;
    r.streak = Number(r.streak) || 0;
    r.nextTimeBonus = Number(r.nextTimeBonus) || 0;
    r.score = Number(r.score) || 0;
    r.hp = Number.isFinite(r.hp) ? clamp(r.hp, 0, CONFIG.maxHp) : CONFIG.maxHp;
    r.shield = Number.isFinite(r.shield) ? clamp(r.shield, 0, CONFIG.maxShield) : 0;
    r.stats = r.stats && typeof r.stats === 'object' ? r.stats : {
      answered: 0, correct: 0, wrong: 0, skipped: 0, totalElapsed: 0, gainedScore: 0,
    };
    r.stats.skipped = Number(r.stats.skipped) || 0;
    r.stats.gainedScore = Number(r.stats.gainedScore) || 0;
    if (r.layer) {
      r.layer.usedIds = Array.isArray(r.layer.usedIds) ? r.layer.usedIds : [];
      r.layer.wrongs = Array.isArray(r.layer.wrongs) ? r.layer.wrongs : [];
      r.layer.stats = r.layer.stats && typeof r.layer.stats === 'object' ? r.layer.stats : {
        answered: 0, correct: 0, wrong: 0, totalElapsed: 0, gainedScore: 0,
      };
      delete r.layer.flags;
      if (r.layer.boss) {
        r.layer.boss.attack = Number(r.layer.boss.attack) ||
          (CONFIG.bossAttackBase + CONFIG.bossAttackPerLayer * r.layer.chapter);
        r.layer.boss.maxHp = Number(r.layer.boss.maxHp) || CONFIG.bossHp;
        r.layer.boss.hp = clamp(Number(r.layer.boss.hp) || 0, 0, r.layer.boss.maxHp);
      }
    }
  }

  let store = null;
  let profile = defaultProfile();
  let run = null;
  let screen = 'title';
  let modal = null;
  let scene = null;
  let lastFrame = performance.now();
  let lastTimerSave = 0;
  let modalReturnFocus = null;
  let cardPreviewUid = null;
  let archiveTab = 'mistakes';
  let pendingNew = null;
  let appNode = null;
  let modalRoot = null;
  let toastRoot = null;
  let modalPreviouslyFocused = null;

  const ui = {
    selectedStart: 1,
    busy: false,
  };

  function saveState(syncLiveFlag = true) {
    store = {
      version: 2,
      profile,
      activeRun: run || null,
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) { /* storage may be disabled */ }
    if (syncLiveFlag) syncLive();
  }

  function syncLive() {
    try {
      if ((screen === 'game' || screen === 'results') && run) sessionStorage.setItem(LIVE_KEY, '1');
      else sessionStorage.removeItem(LIVE_KEY);
    } catch (e) { /* ignore */ }
  }

  function liveFlag() {
    try { return sessionStorage.getItem(LIVE_KEY) === '1'; } catch (e) { return false; }
  }

  /* ── Run helpers ───────────────────────────────────────────── */

  function currentQuestion() {
    return run && run.active ? QMAP[run.active.qid] : null;
  }

  function normalCards(r = run) {
    return r ? r.cards : [];
  }

  function hasPending(r = run) {
    return !!(r && r.pendingCards && r.pendingCards.length);
  }

  function handLimit() {
    return CONFIG.baseHand;
  }

  function isBlocked() {
    return !!modal || document.hidden || hasPending();
  }

  function isCampPhase() {
    return run && ['organize', 'bossIntro', 'layerClear'].includes(run.phase);
  }

  function makeCard(type, sourceQ = null, extra = {}) {
    const def = CARD_DEFS[type];
    run.cardSeq = (run.cardSeq || 0) + 1;
    return {
      uid: 'c' + run.cardSeq,
      type,
      name: def.name,
      code: def.code,
      knowledge: sourceQ ? sourceQ.knowledge : (extra.knowledge || def.name),
      sourceQid: sourceQ ? sourceQ.id : null,
      sourceLabel: sourceQ ? sourceLine(sourceQ) : (extra.sourceLabel || ''),
      answerText: sourceQ ? answerTextPlain(sourceQ) : (extra.answerText || ''),
      createdAt: Date.now(),
    };
  }

  function acquireCard(card) {
    if (!run.pendingCards.length && normalCards().length < handLimit()) {
      run.cards.push(card);
    } else {
      run.pendingCards.push(card);
    }
  }

  function drainPending() {
    while (run.pendingCards.length && normalCards().length < handLimit()) {
      run.cards.push(run.pendingCards.shift());
    }
  }

  function discardCard(uid) {
    const idx = run.cards.findIndex(c => c.uid === uid);
    if (idx < 0) return false;
    const [removed] = run.cards.splice(idx, 1);
    const before = run.pendingCards.length;
    drainPending();
    const accepted = before > run.pendingCards.length ? run.pendingCards : null;
    if (run.phase === 'feedback' && run.feedback && run.feedback.correct && !hasPending()) {
      run.feedback.autoAt = Date.now() + 700;
    }
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    if (run.pendingCards.length) toast(`已弃置「${removed.name}」 · 还需继续整理手牌`, 'gold');
    else toast(`已弃置「${removed.name}」`, 'gold');
    Sound.play('discard');
    return true;
  }

  function removeShadow(uid) {
    const idx = run.shadows.findIndex(s => s.uid === uid);
    if (idx < 0) return null;
    return run.shadows.splice(idx, 1)[0];
  }

  function removeShadowByQid(qid) {
    const idx = run.shadows.findIndex(s => s.qid === qid);
    if (idx < 0) return null;
    return run.shadows.splice(idx, 1)[0];
  }

  function markSeen(qid) {
    profile.seen[qid] = (profile.seen[qid] || 0) + 1;
  }

  function baseTime(layer) {
    return Math.max(CONFIG.minTime, CONFIG.baseTime - (layer - 1) * CONFIG.timePerLayer);
  }

  function layerProgress() {
    if (!run) return 0;
    if (run.phase === 'intro') return 0.02;
    if (run.phase === 'organize' || run.phase === 'bossIntro') return 0.62;
    if (run.phase === 'layerClear') return 1;
    if (!run.active) return 0.1;
    if (run.active.stage === 'gate') return ((run.layer.gatesDone || 0) + 0.6) / CONFIG.gateCount * 0.55;
    if (run.active.stage === 'organize') return 0.64;
    if (run.active.stage === 'boss') {
      const boss = run.layer.boss;
      if (!boss) return 0.7;
      const hpRatio = boss.hp / boss.maxHp;
      return 0.72 + (1 - hpRatio) * 0.28;
    }
    return 0.2;
  }

  function currentLayerNumber() {
    if (!run) return 1;
    return run.layers[run.layerPos] || 1;
  }

  function layerName(layer) {
    return LAYER_INFO[layer] ? LAYER_INFO[layer].name : '未知';
  }

  function modeLayers(mode, start) {
    if (mode === 'single') return [start];
    if (mode === 'tri') return [start, start + 1, start + 2];
    return [1, 2, 3, 4, 5, 6];
  }

  function modeAvailable(mode, start) {
    return !(mode === 'tri' && start > 4);
  }

  function runProgressLabel() {
    if (!run) return '';
    const mode = MODES[run.mode] ? MODES[run.mode].label : '下潜';
    if (run.phase === 'results') return `${mode} · 已结束`;
    const layer = currentLayerNumber();
    return `${mode} · 第 ${layer} 层 ${layerName(layer)}`;
  }

  /* ── Random selection ─────────────────────────────────────── */

  function weightedArchivePick(items) {
    if (!items.length) return null;
    const weights = items.map(q => {
      const a = profile.archive[q.id];
      return Math.max(1, a ? a.count : 1);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function chooseFromChapter(chapter, usedSet) {
    const pool = BY_CHAPTER[chapter] || [];
    let available = pool.filter(q => !usedSet.has(q.id));
    if (!available.length) available = pool.filter(q => q.id !== (run && run.active ? run.active.qid : ''));
    if (!available.length) available = pool.slice();
    const archived = available.filter(q => profile.archive[q.id]);
    if (archived.length && Math.random() < 0.5) return weightedArchivePick(archived);
    return available[Math.floor(Math.random() * available.length)];
  }

  function chooseGateIds(chapter) {
    const used = new Set();
    const ids = [];
    for (let i = 0; i < CONFIG.gateCount; i++) {
      const q = chooseFromChapter(chapter, used);
      if (!q) break;
      used.add(q.id);
      ids.push(q.id);
    }
    return ids;
  }

  /* ── Layer setup / checkpoints ─────────────────────────────── */

  function makeCheckpoint(r) {
    return clone({
      hp: r.hp,
      shield: r.shield || 0,
      score: r.score,
      maxStreak: r.maxStreak,
      cards: r.cards,
      shadowSeq: r.shadowSeq,
      cardSeq: r.cardSeq,
      wrongSeq: r.wrongSeq,
      shadows: r.shadows,
      wrongs: r.wrongs,
      stats: r.stats,
      layerPos: r.layerPos,
    });
  }

  function prepareLayer(layerNo) {
    run.streak = 0;
    run.nextTimeBonus = 0;
    run.active = null;
    run.feedback = null;
    const gateIds = chooseGateIds(layerNo);
    const info = LAYER_INFO[layerNo];
    run.layer = {
      chapter: layerNo,
      name: info.name,
      gateIds,
      gatesDone: 0,
      gateIndex: 0,
      usedIds: gateIds.slice(),
      recycleGranted: false,
      organizeEntered: false,
      organizeAttempted: false,
      boss: null,
      stats: { answered: 0, correct: 0, wrong: 0, totalElapsed: 0, gainedScore: 0 },
      wrongs: [],
      cleared: false,
    };
    run.phase = 'intro';
    run.introUntil = Date.now() + 1700;
    run.checkpoint = makeCheckpoint(run);
    run.currentLayer = layerNo;
  }

  function newRun(mode, start) {
    const layers = modeLayers(mode, start);
    return {
      version: 2,
      runId: 'r' + Date.now().toString(36) + Math.floor(Math.random() * 999),
      mode,
      modeLabel: MODES[mode].label,
      startLayer: start,
      layers,
      layerPos: 0,
      currentLayer: layers[0],
      hp: CONFIG.maxHp,
      maxHp: CONFIG.maxHp,
      shield: 0,
      score: 0,
      streak: 0,
      maxStreak: 0,
      nextTimeBonus: 0,
      cards: [],
      pendingCards: [],
      cardSeq: 0,
      shadowSeq: 0,
      wrongSeq: 0,
      shadows: [],
      layer: null,
      active: null,
      feedback: null,
      phase: 'intro',
      stats: { answered: 0, correct: 0, wrong: 0, skipped: 0, totalElapsed: 0, gainedScore: 0 },
      wrongs: [],
      disputes: [],
      failed: false,
      finished: false,
      final: null,
      checkpoint: null,
      retryCount: 0,
      archived: false,
      introUntil: 0,
      startedAt: Date.now(),
    };
  }

  function archiveRun(r) {
    if (!r || r.archived) return;
    const ts = Date.now();
    for (const w of r.wrongs) {
      if (!QMAP[w.qid]) continue;
      const entry = profile.archive[w.qid];
      if (entry) {
        entry.count += 1;
        entry.lastAt = ts;
      } else {
        profile.archive[w.qid] = { count: 1, lastAt: ts };
      }
    }
    r.archived = true;
  }

  /* ── Time / pollution / boss moves ─────────────────────────── */

  function rollPollution(q) {
    if (!run.shadows.length) return null;
    if (Math.random() >= CONFIG.pollutionChance) return null;
    const effects = [];
    effects.push({ effect: 'hide', label: '遮蔽 · 30% 题干' });
    if (q.type === 'single' && !q.noShuffle) effects.push({ effect: 'shuffle', label: '乱序 · 选项重排' });
    effects.push({ effect: 'time', label: '压缩 · 时限 -5s' });
    const picked = effects[Math.floor(Math.random() * effects.length)];
    picked.maskSeed = 1 + Math.floor(Math.random() * 1e9);
    return picked;
  }

  function prepareActive(q, stage, extras = {}) {
    let timeLimit = baseTime(run.layer.chapter);
    if (run.nextTimeBonus > 0) {
      timeLimit += run.nextTimeBonus;
      run.nextTimeBonus = 0;
    }
    let pollution = null;
    if (stage === 'gate') {
      pollution = rollPollution(q);
      if (pollution && pollution.effect === 'time') timeLimit -= 5;
    }
    timeLimit = Math.max(5, timeLimit);
    const order = [0, 1, 2, 3];
    if (q.type === 'single' && !q.noShuffle) shuffle(order);
    if (pollution && pollution.effect === 'shuffle' && q.type === 'single') shuffle(order);
    const active = {
      qid: q.id,
      stage,
      timeLimit,
      remaining: timeLimit,
      pollution,
      maskSeed: pollution ? pollution.maskSeed : 0,
      order,
      disabled: [],
      usedTime: false,
      selected: null,
      selectedWordId: null,
      words: [],
      placed: [],
      answered: false,
      timedOut: false,
      targetShadowId: extras.targetShadowId || null,
      gateIndex: extras.gateIndex == null ? null : extras.gateIndex,
      bossMove: null,
      startedAt: Date.now(),
      elapsed: 0,
    };
    if (q.type === 'blank') buildFillWords(q, active);
    run.active = active;
    if (!run.layer.usedIds.includes(q.id)) run.layer.usedIds.push(q.id);
    markSeen(q.id);
    return active;
  }

  function buildFillWords(q, active) {
    const correctCards = q.blanks.map((b, i) => ({
      id: 'w' + i,
      text: b.answer,
      correctFor: i,
    }));
    const correctSet = new Set();
    q.blanks.forEach(b => {
      correctSet.add(b.answer);
      (b.aliases || []).forEach(a => correctSet.add(a));
    });
    const distractorPool = [];
    BY_CHAPTER[q.chapter].forEach(other => {
      if (other.type !== 'blank') return;
      other.blanks.forEach(b => {
        if (b.answer && !correctSet.has(b.answer)) distractorPool.push(b.answer);
      });
    });
    if (distractorPool.length < 3) {
      QUESTIONS.forEach(other => {
        if (other.type !== 'blank') return;
        other.blanks.forEach(b => {
          if (b.answer && !correctSet.has(b.answer)) distractorPool.push(b.answer);
        });
      });
    }
    const fixed = (EXTRA_DISTRACTORS[q.id] || []).filter(t => t && !correctSet.has(t));
    const uniqueDistractors = [...new Set(distractorPool)].filter(t => t && !correctSet.has(t) && !fixed.includes(t));
    shuffle(uniqueDistractors);
    const picked = fixed.slice(0, 3);
    if (picked.length < 3) picked.push(...uniqueDistractors.slice(0, 3 - picked.length));
    const cards = correctCards.slice();
    picked.forEach((t, i) => cards.push({ id: 'd' + i, text: t, correctFor: null }));
    shuffle(cards);
    active.words = cards;
    active.placed = Array(q.blanks.length).fill(null);
  }

  function wrongDisplayPositions(active, q) {
    const correctSource = q.answer.charCodeAt(0) - 65;
    return active.order
      .map((source, pos) => (source === correctSource ? -1 : pos))
      .filter(pos => pos >= 0);
  }

  function applyBossMove(active, q) {
    const boss = run.layer.boss;
    if (!boss) return;
    const shouldMove = run.layer.chapter >= 4 || boss.round % 2 === 0;
    if (!shouldMove) return;
    const candidates = [];
    if (q.type === 'single') candidates.push('lock');
    candidates.push('erode');
    if (boss.peeled.length > 0 && !boss.soulUsed) candidates.push('soul');
    const type = candidates[Math.floor(Math.random() * candidates.length)];
    if (type === 'lock') {
      const disabled = wrongDisplayPositions(active, q).filter(pos => !active.disabled.includes(pos));
      shuffle(disabled);
      disabled.slice(0, 2).forEach(pos => active.disabled.push(pos));
      active.bossMove = { type: 'lock', label: '封锁', note: '两个错误选项已封锁' };
      return;
    }
    if (type === 'erode') {
      active.timeLimit = Math.max(5, Math.floor(active.timeLimit / 2));
      active.remaining = active.timeLimit;
      active.bossMove = { type: 'erode', label: '侵蚀', note: '本题时限减半' };
      return;
    }
    if (type === 'soul') {
      const sh = boss.peeled.pop();
      if (sh && !run.shadows.some(s => s.uid === sh.uid)) {
        run.shadows.push(sh);
        boss.soulUsed = true;
        active.bossMove = { type: 'soul', label: '招魂', note: '一只已剥离的错影被重新唤回' };
        return;
      }
    }
    active.timeLimit = Math.max(5, Math.floor(active.timeLimit / 2));
    active.remaining = active.timeLimit;
    active.bossMove = { type: 'erode', label: '侵蚀', note: '本题时限减半' };
  }

  /* ── Card use ──────────────────────────────────────────────── */

  function cardContext() {
    if (!run) return 'none';
    if (run.phase === 'question' && run.active) return 'question';
    if (isCampPhase()) return 'camp';
    return 'none';
  }

  function canUseCard(card) {
    if (!run) return { ok: false, reason: '当前没有进行中的下潜。' };
    if (!card) return { ok: false, reason: '卡牌不存在。' };
    if (hasPending()) return { ok: false, reason: '手牌已满，先弃置一张手牌。' };
    if (run.phase === 'results' || run.phase === 'intro' || run.phase === 'feedback') {
      return { ok: false, reason: '现在无法使用卡牌。' };
    }
    const def = CARD_DEFS[card.type] || CARD_DEFS.time;
    const ctx = cardContext();
    const active = run.active;
    if (def.kind === 'time') {
      if (ctx !== 'question') return { ok: false, reason: '只能在答题时使用。' };
      if (active.usedTime) return { ok: false, reason: '本题已经使用过「时间·缓存」。' };
      return { ok: true };
    }
    if (def.kind === 'attack') {
      if (!(ctx === 'question' && active && active.stage === 'boss')) {
        return { ok: false, reason: '只能在守层者战中使用。' };
      }
      const boss = run.layer.boss;
      if (!boss || boss.hp <= 0) return { ok: false, reason: '守层者已无生命，先剥离错影护盾。' };
      return { ok: true };
    }
    if (ctx !== 'question' && ctx !== 'camp') return { ok: false, reason: '现在无法使用卡牌。' };
    if (def.kind === 'heal') {
      if (run.hp >= CONFIG.maxHp) return { ok: false, reason: '生命已满。' };
      return { ok: true };
    }
    if (def.kind === 'shield') {
      if (run.shield >= CONFIG.maxShield) return { ok: false, reason: '护盾已满。' };
      return { ok: true };
    }
    return { ok: false, reason: '这张卡暂时无法使用。' };
  }

  function setCardModal(uid) {
    openModal({ type: 'card', uid });
    Sound.play('click');
  }

  function useFirstCard() {
    if (!run || hasPending()) return;
    const card = normalCards()[0];
    if (!card) return;
    tryUseCard(card.uid);
  }

  function tryUseCard(uid) {
    if (!run) return false;
    const card = run.cards.find(c => c.uid === uid);
    if (!card) return false;
    const check = canUseCard(card);
    if (!check.ok) {
      toast(check.reason, 'warn');
      return false;
    }
    const def = CARD_DEFS[card.type] || CARD_DEFS.time;
    const idx = run.cards.findIndex(c => c.uid === uid);
    if (idx < 0) return false;
    run.cards.splice(idx, 1);
    closeModal();
    const active = run.active;
    if (def.kind === 'time') {
      active.timeLimit += CONFIG.timeCardBonus;
      active.remaining += CONFIG.timeCardBonus;
      active.usedTime = true;
      Sound.play('card');
      toast('时间·缓存 · 本题时限 +8 秒', 'gold');
      saveState();
      updateTimerDom();
      renderScreen({ quiet: true, preserveScroll: true });
      return true;
    }
    if (def.kind === 'attack') {
      const boss = run.layer.boss;
      const halved = run.shadows.length > 0;
      const dealt = Math.max(0, Math.floor(def.value * (halved ? 0.5 : 1)));
      boss.hp = Math.max(0, boss.hp - dealt);
      Sound.play('bossHit');
      scene && scene.pulse('boss');
      toast(`${def.name} · 守层者 −${dealt}${halved ? ' · 错影护盾减半' : ''}`, 'warm');
      if (boss.hp <= 0 && run.shadows.length === 0) {
        saveState();
        enterLayerClear();
      } else {
        saveState();
        renderScreen({ quiet: true, preserveScroll: true });
      }
      return true;
    }
    if (def.kind === 'heal') {
      const healed = heal(def.value);
      Sound.play('level');
      toast(`${def.name} · 生命 +${healed}`, 'gold');
      saveState();
      renderScreen({ quiet: true, preserveScroll: true });
      return true;
    }
    if (def.kind === 'shield') {
      const gained = addShield(def.value);
      Sound.play('card');
      toast(`${def.name} · 护盾 +${gained}`, 'gold');
      saveState();
      renderScreen({ quiet: true, preserveScroll: true });
      return true;
    }
    return false;
  }

  function submitSingle(pos) {
    if (!run || run.phase !== 'question' || !run.active || modal) return;
    const q = currentQuestion();
    if (!q || q.type !== 'single') return;
    if (run.active.disabled.includes(pos)) return;
    const source = run.active.order[pos];
    if (source == null) return;
    run.active.selected = {
      kind: 'single',
      pos,
      sourceIndex: source,
      text: q.options[source].text,
    };
    const correct = source === q.answer.charCodeAt(0) - 65;
    Sound.play('select');
    resolveCurrent(correct, {});
  }

  function submitJudge(value) {
    if (!run || run.phase !== 'question' || !run.active || modal) return;
    const q = currentQuestion();
    if (!q || q.type !== 'judge') return;
    run.active.selected = { kind: 'judge', value };
    const correct = q.answer === value;
    Sound.play('select');
    resolveCurrent(correct, {});
  }

  function submitFill() {
    if (!run || run.phase !== 'question' || !run.active || modal) return;
    const q = currentQuestion();
    if (!q || q.type !== 'blank') return;
    const active = run.active;
    if (active.placed.some((id, i) => !id)) {
      toast('还有空位没有填满。', 'warn');
      return;
    }
    const values = active.placed.map(id => {
      const w = active.words.find(x => x.id === id);
      return w ? w.text : '';
    });
    const correct = q.blanks.every((b, i) => b.aliases.includes(values[i]));
    active.selected = { kind: 'blank', values, correct };
    Sound.play('select');
    resolveCurrent(correct, {});
  }

  function timeoutCurrent() {
    if (!run || run.phase !== 'question' || !run.active) return;
    if (run.active.answered) return;
    const active = run.active;
    active.remaining = 0;
    active.timedOut = true;
    active.selected = null;
    resolveCurrent(false, { timedOut: true });
  }

  function heal(amount) {
    const before = run.hp;
    run.hp = Math.min(CONFIG.maxHp, run.hp + amount);
    return run.hp - before;
  }

  function applyDamage(amount) {
    const total = Math.max(0, Number(amount) || 0);
    const beforeHp = run.hp;
    const beforeShield = run.shield;
    const absorbed = Math.min(beforeShield, total);
    run.shield = beforeShield - absorbed;
    run.hp = Math.max(0, beforeHp - (total - absorbed));
    return { total, absorbed, hpLoss: beforeHp - run.hp };
  }

  function addShield(amount) {
    const before = run.shield;
    run.shield = Math.min(CONFIG.maxShield, before + Math.max(0, Number(amount) || 0));
    return run.shield - before;
  }

  function addShadow(q, stage, damageAmount) {
    run.shadowSeq = (run.shadowSeq || 0) + 1;
    const shadow = {
      uid: 's' + run.shadowSeq,
      qid: q.id,
      createdAt: Date.now(),
      stage,
      layer: run.layer.chapter,
      damage: damageAmount,
    };
    run.shadows.push(shadow);
    return shadow;
  }

  function pickDropType() {
    const total = CARD_DROP_TABLE.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = Math.random() * total;
    for (const [type, weight] of CARD_DROP_TABLE) {
      roll -= weight;
      if (roll < 0) return type;
    }
    return 'time';
  }

  function grantCorrectDrops(q) {
    const cards = [];
    // Every correct answer now yields one combat card, so the 1000-HP boss
    // can be fought with the cards the layer itself produces.
    const c = makeCard(pickDropType(), q);
    acquireCard(c);
    cards.push(c);
    if (run.streak > 0 && run.streak % CONFIG.streakCardEvery === 0) {
      const bonus = makeCard(pickDropType(), q, { bonus: true });
      bonus.bonus = true;
      acquireCard(bonus);
      cards.push(bonus);
    }
    return cards;
  }

  function resolveCurrent(correct, meta = {}) {
    if (!run || run.phase !== 'question' || !run.active) return;
    const active = run.active;
    const q = currentQuestion();
    const stage = active.stage;
    const now = Date.now();
    const elapsed = clamp(active.timeLimit - Math.max(0, active.remaining), 0, active.timeLimit);
    const boss = stage === 'boss' ? run.layer.boss : null;

    active.answered = true;
    active.timedOut = !!meta.timedOut;
    active.elapsed = elapsed;

    const fb = {
      qid: q.id,
      stage,
      correct: !!correct,
      timedOut: !!meta.timedOut,
      selected: active.selected ? clone(active.selected) : null,
      scoreGain: 0,
      hpBefore: run.hp,
      hpAfter: run.hp,
      shieldBefore: run.shield,
      shieldAfter: run.shield,
      shieldLost: 0,
      heal: 0,
      damage: 0,
      shadowAdded: null,
      shadowRemoved: false,
      bossDamage: 0,
      bossHpBefore: boss ? boss.hp : null,
      bossHpAfter: boss ? boss.hp : null,
      bossShieldPeeled: false,
      bossDefeated: false,
      bossAttack: 0,
      bossAttackAbsorbed: 0,
      bossAttackHpLoss: 0,
      cardDrops: [],
      autoAt: null,
      unlockAt: 0,
      failed: false,
      disputed: false,
      extraHeal: 0,
      at: now,
    };

    run.stats.answered += 1;
    run.layer.stats.answered += 1;
    profile.totalAnswered += 1;
    run.stats.totalElapsed += elapsed;
    run.layer.stats.totalElapsed += elapsed;

    if (correct) {
      run.stats.correct += 1;
      run.layer.stats.correct += 1;
      profile.totalCorrect += 1;
      run.streak += 1;
      if (run.streak > run.maxStreak) run.maxStreak = run.streak;
      const scoreGain = 100 + Math.floor(Math.max(0, active.remaining)) * 4 + run.streak * 20;
      run.score += scoreGain;
      run.stats.gainedScore += scoreGain;
      run.layer.stats.gainedScore += scoreGain;
      fb.scoreGain = scoreGain;
      run.nextTimeBonus = run.streak % CONFIG.streakTimeEvery === 0 ? CONFIG.streakTimeBonus : 0;

      const healAmount = stage === 'organize' ? CONFIG.correctHeal + CONFIG.organizeExtraHeal : CONFIG.correctHeal;
      fb.heal = heal(healAmount);
      if (stage === 'organize') {
        fb.extraHeal = CONFIG.organizeExtraHeal;
        if (active.targetShadowId && removeShadow(active.targetShadowId)) fb.shadowRemoved = true;
      }
      if (stage === 'boss') {
        if (active.targetShadowId) {
          const removed = removeShadow(active.targetShadowId);
          if (removed) {
            boss.peeled.push(removed);
            fb.shadowRemoved = true;
            fb.bossShieldPeeled = true;
          }
        }
        const hitBase = boss.streak >= 1 ? CONFIG.bossComboHit : CONFIG.bossHit;
        boss.streak += 1;
        const factor = run.shadows.length > 0 ? 0.5 : 1;
        const hit = Math.floor(hitBase * factor);
        fb.bossHpBefore = boss.hp;
        boss.hp = Math.max(0, boss.hp - hit);
        fb.bossDamage = hit;
        fb.bossHpAfter = boss.hp;
        fb.bossDefeated = boss.hp <= 0 && run.shadows.length === 0;

        // The boss strikes at the end of every round it survives. The player
        // can pre-empt it with shield cards during the question.
        if (!fb.bossDefeated) {
          const bossAttack = Number(boss.attack) || 0;
          if (bossAttack > 0 && run.hp > 0) {
            const hitBack = applyDamage(bossAttack);
            fb.bossAttack = bossAttack;
            fb.bossAttackAbsorbed = hitBack.absorbed;
            fb.bossAttackHpLoss = hitBack.hpLoss;
          }
        }
      }

      run.failed = run.hp <= 0;
      fb.failed = run.failed;
      // A dying player does not get a new card; the result screen is next.
      if (run.hp > 0) {
        const drops = grantCorrectDrops(q);
        fb.cardDrops = drops.map(c => ({ name: c.name, type: c.type, code: c.code }));
      }
      fb.hpAfter = run.hp;
      fb.shieldAfter = run.shield;
      if (!fb.failed && !hasPending()) {
        fb.autoAt = now + (stage === 'boss' && fb.bossDefeated ? 1100 : CONFIG.correctAutoDelay);
      }
      Sound.play(stage === 'boss' ? 'bossHit' : 'correct');
      scene && scene.pulse(stage === 'boss' ? 'boss' : 'correct');
    } else {
      run.stats.wrong += 1;
      run.layer.stats.wrong += 1;
      run.streak = 0;
      run.nextTimeBonus = 0;
      if (boss) boss.streak = 0;

      const canAddShadow = stage === 'gate' || stage === 'boss';
      const full = canAddShadow && run.shadows.length >= CONFIG.maxShadows;
      let baseDmg;
      if (full) baseDmg = CONFIG.fullShadowDamage;
      else if (stage === 'boss') baseDmg = CONFIG.bossWrongDamage;
      else baseDmg = CONFIG.wrongDamage;
      if (stage === 'organize') baseDmg = CONFIG.wrongDamage;

      let shadowAdded = null;
      if (canAddShadow && !full) shadowAdded = addShadow(q, stage, baseDmg);
      const hit = applyDamage(baseDmg);
      fb.damage = hit.hpLoss;
      fb.shieldLost = hit.absorbed;
      fb.shadowAdded = shadowAdded ? { uid: shadowAdded.uid, qid: shadowAdded.qid } : null;

      if (boss && run.hp > 0) {
        const bossAttack = Number(boss.attack) || 0;
        if (bossAttack > 0) {
          const hitBack = applyDamage(bossAttack);
          fb.bossAttack = bossAttack;
          fb.bossAttackAbsorbed = hitBack.absorbed;
          fb.bossAttackHpLoss = hitBack.hpLoss;
        }
      }

      fb.hpAfter = run.hp;
      fb.shieldAfter = run.shield;
      run.failed = run.hp <= 0;
      fb.failed = run.failed;
      fb.unlockAt = now + CONFIG.wrongReadDelay;
      const event = {
        seq: ++run.wrongSeq,
        qid: q.id,
        stage,
        layer: run.layer.chapter,
        layerName: run.layer.name,
        damage: hit.total,
        hpLoss: hit.hpLoss,
        shieldAbsorbed: hit.absorbed,
        bossAttack: fb.bossAttack,
        shadowUid: shadowAdded ? shadowAdded.uid : null,
        timedOut: !!meta.timedOut,
        at: now,
        answer: q.correctText,
        knowledge: q.knowledge,
        sourceNumber: q.sourceNumber,
        sourceLabel: q.sourceLabel,
      };
      run.wrongs.push(event);
      run.layer.wrongs.push(event);
      Sound.play(meta.timedOut ? 'timeout' : 'wrong');
      scene && scene.pulse(stage === 'boss' ? 'bossWrong' : 'wrong');
    }

    fb.hpAfter = run.hp;
    fb.shieldAfter = run.shield;
    fb.disputed = false;
    run.phase = 'feedback';
    run.feedback = fb;
    active.answered = true;
    saveState();
    renderScreen({ feedbackScroll: !correct });
  }

  function startGate(index) {
    const q = QMAP[run.layer.gateIds[index]];
    if (!q) return;
    prepareActive(q, 'gate', { gateIndex: index });
    run.layer.gateIndex = index;
    run.phase = 'question';
    run.feedback = null;
    saveState();
    renderScreen();
  }

  function advanceAfterFeedback(force = false) {
    if (!run || run.phase !== 'feedback') return;
    if (hasPending() || modal) return;
    const fb = run.feedback;
    if (!force && fb && fb.unlockAt && Date.now() < fb.unlockAt) return;
    const stage = fb ? fb.stage : (run.active && run.active.stage);

    if (run.hp <= 0) {
      finalizeResults(false);
      return;
    }

    if (stage === 'gate') {
      run.layer.gatesDone += 1;
      run.feedback = null;
      run.active = null;
      if (run.layer.gatesDone >= CONFIG.gateCount) {
        enterOrganize();
      } else {
        startGate(run.layer.gatesDone);
      }
      return;
    }

    if (stage === 'organize') {
      run.phase = 'organize';
      run.feedback = null;
      run.active = null;
      saveState();
      renderScreen();
      return;
    }

    if (stage === 'boss') {
      run.feedback = null;
      run.active = null;
      const boss = run.layer.boss;
      if (boss && boss.hp <= 0 && run.shadows.length === 0) {
        enterLayerClear();
      } else {
        beginBossRound();
      }
      return;
    }

    run.feedback = null;
    run.phase = 'organize';
    saveState();
    renderScreen();
  }

  function enterOrganize() {
    if (!run.layer.recycleGranted) {
      run.layer.recycleGranted = true;
      const card = makeCard('recycle', null, {
        sourceLabel: '整理节点',
        knowledge: '整理节点 · 护盾',
        answerText: '获得 70 点护盾',
      });
      acquireCard(card);
    }
    run.layer.organizeEntered = true;
    run.phase = 'organize';
    run.active = null;
    run.feedback = null;
    saveState();
    renderScreen();
    Sound.play('card');
    if (hasPending()) toast('回收站·护盾卡已凝结 · 手牌已满，请先整理手牌', 'gold');
    else toast('回收站 · 护盾卡已加入手牌', 'gold');
  }

  function organizePurify(shadowUid) {
    if (!run || run.phase !== 'organize' || hasPending() || run.layer.organizeAttempted) return;
    const shadow = run.shadows.find(s => s.uid === shadowUid);
    if (!shadow) return;
    const q = QMAP[shadow.qid];
    if (!q) return;
    run.layer.organizeAttempted = true;
    prepareActive(q, 'organize', { targetShadowId: shadow.uid });
    run.phase = 'question';
    run.feedback = null;
    saveState();
    renderScreen();
  }

  function enterBossIntro() {
    if (!run || run.phase !== 'organize' || hasPending()) return;
    if (!run.layer.boss) {
      run.layer.boss = {
        hp: CONFIG.bossHp,
        maxHp: CONFIG.bossHp,
        attack: CONFIG.bossAttackBase + CONFIG.bossAttackPerLayer * run.layer.chapter,
        round: 0,
        streak: 0,
        peeled: [],
        soulUsed: false,
        started: false,
      };
    }
    if (!run.layer.boss.attack) {
      run.layer.boss.attack = CONFIG.bossAttackBase + CONFIG.bossAttackPerLayer * run.layer.chapter;
    }
    run.phase = 'bossIntro';
    run.active = null;
    run.feedback = null;
    saveState();
    renderScreen();
    Sound.play('boss');
  }

  function startBossFight() {
    if (!run || run.phase !== 'bossIntro' || hasPending()) return;
    run.layer.boss.started = true;
    beginBossRound();
  }

  function beginBossRound() {
    if (!run || !run.layer.boss) return;
    const boss = run.layer.boss;
    if (!boss.attack) boss.attack = CONFIG.bossAttackBase + CONFIG.bossAttackPerLayer * run.layer.chapter;
    if (boss.hp <= 0 && run.shadows.length === 0) {
      enterLayerClear();
      return;
    }
    let targetShadow = null;
    let q = null;
    if (run.shadows.length) {
      const idx = Math.floor(Math.random() * run.shadows.length);
      targetShadow = run.shadows[idx];
      q = QMAP[targetShadow.qid];
    }
    if (!q) {
      const used = new Set(run.layer.usedIds);
      q = chooseFromChapter(run.layer.chapter, used);
    }
    if (!q) return;
    boss.round += 1;
    const active = prepareActive(q, 'boss', {
      targetShadowId: targetShadow ? targetShadow.uid : null,
    });
    active.bossRound = boss.round;
    applyBossMove(active, q);
    run.phase = 'question';
    run.feedback = null;
    saveState();
    renderScreen();
    if (active.bossMove) Sound.play('bossMove');
  }

  function enterLayerClear() {
    if (!run) return;
    run.phase = 'layerClear';
    run.active = null;
    run.feedback = null;
    run.layer.cleared = true;
    saveState();
    renderScreen();
    Sound.play('level');
    scene && scene.pulse('correct');
  }

  function nextLayer() {
    if (!run || run.phase !== 'layerClear' || hasPending()) return;
    if (run.layerPos + 1 >= run.layers.length) {
      finalizeResults(true);
      return;
    }
    run.layerPos += 1;
    const layerNo = run.layers[run.layerPos];
    prepareLayer(layerNo);
    saveState();
    renderScreen();
  }

  function finalizeResults(victory) {
    if (!run) return;
    if (hasPending()) return;
    // If a run was retried, this is the completion of the current attempt.
    const unused = normalCards().length;
    let finalScore;
    let bonusHp = 0;
    let bonusCards = 0;
    if (victory) {
      bonusHp = run.hp * 10;
      bonusCards = unused * 50;
      finalScore = run.score + bonusHp + bonusCards;
    } else {
      finalScore = Math.floor(run.score * 0.5);
    }
    archiveRun(run);
    const previousBest = profile.bestScore || 0;
    const newRecord = finalScore > previousBest;
    if (newRecord) profile.bestScore = finalScore;
    if (victory) profile.completedRuns += 1;
    const answered = run.stats.answered;
    const accuracy = answered ? run.stats.correct / answered : 0;
    const avgTime = answered ? run.stats.totalElapsed / answered : 0;
    run.final = {
      win: !!victory,
      finalScore,
      rawScore: run.score,
      bonusHp,
      bonusCards,
      unusedCards: unused,
      newRecord,
      previousBest,
      accuracy,
      avgTime,
      maxStreak: run.maxStreak,
      answered,
      correct: run.stats.correct,
      wrong: run.stats.wrong,
      completedAt: Date.now(),
    };
    run.finished = true;
    run.phase = 'results';
    closeModal();
    screen = 'results';
    saveState();
    syncLive();
    renderScreen();
    Sound.play(victory ? 'victory' : 'fail');
    if (scene) scene.pulse(victory ? 'correct' : 'wrong');
  }

  function finalizeFailureAfterFeedback() {
    finalizeResults(false);
  }

  function retryLayer() {
    if (!run || !run.final || run.final.win) return;
    const cp = run.checkpoint;
    if (!cp) return;
    const layerNo = run.layers[run.layerPos];
    run.hp = CONFIG.maxHp;
    run.score = cp.score;
    run.maxStreak = cp.maxStreak;
    run.streak = 0;
    run.nextTimeBonus = 0;
    run.cards = clone(cp.cards);
    run.pendingCards = [];
    run.shield = Number(cp.shield) || 0;
    run.shadows = clone(cp.shadows);
    run.wrongs = clone(cp.wrongs);
    run.stats = clone(cp.stats);
    run.shadowSeq = cp.shadowSeq;
    run.cardSeq = cp.cardSeq;
    run.wrongSeq = cp.wrongSeq;
    run.selectedEnding = null;
    run.failed = false;
    run.finished = false;
    run.final = null;
    run.retryCount = (run.retryCount || 0) + 1;
    run.archived = false;
    run.phase = 'intro';
    screen = 'game';
    closeModal();
    prepareLayer(layerNo);
    saveState();
    renderScreen();
    Sound.play('card');
  }

  function continueSavedRun() {
    if (!run) return;
    closeModal();
    screen = run.phase === 'results' ? 'results' : 'game';
    resumeRunTiming();
    saveState();
    renderScreen();
    Sound.play('click');
  }

  function resumeRunTiming() {
    if (!run) return;
    if (run.phase === 'intro') run.introUntil = Date.now() + 900;
    if (run.phase === 'question' && run.active) {
      if (!(run.active.remaining > 0.05)) run.active.remaining = Math.max(0.5, run.active.timeLimit * 0.12);
    }
    if (run.phase === 'feedback' && run.feedback) {
      run.feedback.unlockAt = 0;
      if (run.feedback.correct) {
        run.feedback.autoAt = hasPending() ? null : Date.now() + 900;
      } else {
        run.feedback.autoAt = null;
      }
    }
  }

  function returnToTitle(opts = {}) {
    const abandon = !!opts.abandon;
    const fromResults = screen === 'results' || (run && run.phase === 'results');
    if (!abandon && !fromResults && run) {
      // preserve an in-progress run for "继续下潜"
      closeModal();
      screen = 'title';
      saveState();
      renderScreen();
      return;
    }
    if (run && !fromResults && abandon) archiveRun(run);
    // Leaving a finished result or abandoning clears the active run.
    run = null;
    closeModal();
    screen = 'title';
    saveState();
    renderScreen();
    Sound.play('click');
  }

  function startNewRun(mode, start, skipConfirm = false) {
    if (!modeAvailable(mode, start)) {
      toast('三层潜行需要从第 1–4 层启程。', 'warn');
      return;
    }
    if (!skipConfirm && run && run.phase !== 'results') {
      pendingNew = { mode, start };
      openModal({ type: 'confirm-new' });
      return;
    }
    if (run && run.phase !== 'results' && !run.archived) archiveRun(run);
    const old = run;
    run = newRun(mode, start);
    run.runId = (old && old.runId) ? 'r' + Date.now().toString(36) + Math.floor(Math.random() * 999) : run.runId;
    screen = 'game';
    closeModal();
    prepareLayer(run.layers[0]);
    saveState();
    renderScreen();
    Sound.play('level');
    if (scene) scene.pulse('correct');
  }

  function requestStartMode(mode) {
    if (!run) {
      startNewRun(mode, ui.selectedStart);
      return;
    }
    if (run.phase === 'results') {
      // A finished run is kept only to view its results. Starting a new run
      // discards it after its mistakes have already been archived.
      startNewRun(mode, ui.selectedStart, true);
      return;
    }
    startNewRun(mode, ui.selectedStart);
  }

  function newRunAgain() {
    if (!run) return;
    const mode = run.mode;
    const start = run.startLayer;
    // Archive is already done for finished runs. Clear the results screen.
    run = null;
    startNewRun(mode, start, true);
  }

  /* ── Archive helpers / meta ────────────────────────────────── */

  function seenCount() {
    return Object.keys(profile.seen).length;
  }

  function archiveCount() {
    return Object.keys(profile.archive).length;
  }

  function chapterRecommendations(wrongs) {
    const groups = new Map();
    for (const w of wrongs) {
      const q = QMAP[w.qid];
      if (!q) continue;
      if (!groups.has(q.chapter)) {
        groups.set(q.chapter, { chapter: q.chapter, questions: new Map() });
      }
      groups.get(q.chapter).questions.set(q.id, q);
    }
    return Array.from(groups.values())
      .map(g => {
        const qs = Array.from(g.questions.values()).sort((a, b) => a.sourceNumber - b.sourceNumber);
        return {
          chapter: g.chapter,
          name: LAYER_INFO[g.chapter].name,
          total: qs.length,
          numbers: qs.map(q => q.sourceNumber).sort((a, b) => a - b),
        };
      })
      .sort((a, b) => b.total - a.total || a.chapter - b.chapter);
  }

  /* ── Render helpers ────────────────────────────────────────── */

  function cardGlyph(card) {
    const def = CARD_DEFS[card.type] || CARD_DEFS.time;
    return icon(def.glyph || 'spark');
  }

  function cardFaceHtml(card, discardMode = false) {
    const def = CARD_DEFS[card.type] || CARD_DEFS.time;
    const action = discardMode ? 'discard-card' : 'card';
    const answerSummary = card.sourceQid && card.answerText ? stripMarkup(card.answerText) : '';
    return `<button type="button" class="card" data-action="${action}" data-uid="${attr(card.uid)}" data-card-type="${attr(card.type)}" aria-label="${attr(def.name)}：${attr(def.effect)}${answerSummary ? '；正解：' + attr(answerSummary) : ''}" title="${attr(def.name)}${answerSummary ? ' · 正解：' + attr(answerSummary) : ''}">
      <span class="card-top"><span class="card-glyph">${cardGlyph(card)}</span><span class="card-code">${attr(def.code)}</span></span>
      <span class="card-name">${esc(def.name)}</span>
      <span class="card-tag">${esc(def.short)}</span>
      ${answerSummary ? `<span class="card-answer">正解 · ${rich(card.answerText)}</span>` : ''}
      <span class="card-source">${esc(card.knowledge || card.sourceLabel || '')}</span>
    </button>`;
  }

  function pendingNames() {
    if (!hasPending()) return '';
    const names = run.pendingCards.map(c => c.name);
    return names.join('、');
  }

  function handDockHtml(compact = false) {
    if (!run) return '';
    const held = normalCards();
    const limit = handLimit();
    const pending = run.pendingCards || [];
    if (compact && !pending.length) {
      return `<section class="hand-dock is-compact" aria-label="手牌">
        <div class="hand-head">
          <div class="hand-title"><span>手牌</span><strong>${held.length} / ${limit}</strong></div>
          <div class="hand-sub">解析中 · 下一步可用</div>
        </div>
      </section>`;
    }
    const discardMode = pending.length > 0;
    const cards = [];
    held.forEach(c => cards.push(cardFaceHtml(c, discardMode)));
    const empties = Math.max(0, limit - held.length);
    for (let i = 0; i < empties; i++) cards.push(`<div class="card-slot" aria-hidden="true">空</div>`);
    const sub = discardMode
      ? '手牌已满 · 先弃一张，才能收下新卡'
      : '点击卡牌阅读 · 阅读时暂停计时';
    return `<section class="hand-dock" aria-label="手牌">
      <div class="hand-head">
        <div class="hand-title"><span>手牌</span><strong>${held.length} / ${limit}</strong></div>
        <div class="hand-sub ${discardMode ? 'is-pending' : ''}">${sub}</div>
      </div>
      ${pending.length ? `<div class="pending-row"><span>待收下</span><span class="pending-card-name">「${esc(pendingNames())}」</span><span>· 弃一张手牌后自动入手${pending.length > 1 ? '（共 ' + pending.length + ' 张）' : ''}</span></div>` : ''}
      <div class="hand-cards ${discardMode ? 'card-discard-mode' : ''}">${cards.join('')}</div>
    </section>`;
  }

  function timerHtml() {
    if (!run || !run.active) return '';
    const active = run.active;
    const locked = run.phase === 'feedback';
    const pct = clamp((active.remaining / active.timeLimit) * 100, 0, 100);
    return `<div class="timer-dock ${locked ? 'is-locked' : ''} ${active.remaining <= 8 ? 'is-low' : ''}" data-timer role="progressbar" aria-label="本题剩余时间" aria-valuemin="0" aria-valuemax="${Math.round(active.timeLimit)}" aria-valuenow="${Math.ceil(active.remaining)}">
      <div class="timer-head"><span>${locked ? 'TIME · LOCKED' : 'TIME'}</span><strong data-timer-num>${active.remaining.toFixed(1)}s</strong></div>
      <div class="timer-track"><div class="timer-fill" data-timer-fill style="width:${pct.toFixed(2)}%"></div></div>
    </div>`;
  }

  function statusBarHtml() {
    const hpPct = clamp((run.hp / CONFIG.maxHp) * 100, 0, 100);
    const shieldPct = clamp((run.shield / CONFIG.maxShield) * 100, 0, 100);
    const low = run.hp <= 25;
    const shadows = Array.from({ length: CONFIG.maxShadows }, (_, i) => `<span class="shadow-slot${i < run.shadows.length ? ' is-filled' : ''}" aria-hidden="true"></span>`).join('');
    return `<div class="status-bar" aria-label="玩家状态">
      <div class="player-vitals">
        <div class="vital vital-hp ${low ? 'is-low' : ''}">
          <div class="vital-head"><span class="vital-name">${icon('heart')}生命</span><span class="vital-num">${run.hp} / ${CONFIG.maxHp}</span></div>
          <div class="vital-track"><div class="vital-fill hp-fill" style="--v:${hpPct.toFixed(1)}%"></div></div>
        </div>
        <div class="vital vital-shield ${run.shield > 0 ? 'has-shield' : ''}">
          <div class="vital-head"><span class="vital-name">${icon('shield')}护盾</span><span class="vital-num">${run.shield} / ${CONFIG.maxShield}</span></div>
          <div class="vital-track"><div class="vital-fill shield-fill" style="--v:${shieldPct.toFixed(1)}%"></div></div>
        </div>
      </div>
      <div class="status-meta">
        <div class="status-unit">
          <span class="status-label">连对</span><strong>${run.streak}</strong>
        </div>
        <div class="status-unit" aria-label="错影槽 ${run.shadows.length} / ${CONFIG.maxShadows}">
          <span class="status-label">错影</span><div class="shadow-slots">${shadows}</div>
        </div>
        <div class="status-unit">
          <span class="status-label">手牌</span><strong>${normalCards().length}/${handLimit()}</strong>
        </div>
      </div>
    </div>`;
  }

  function hudHtml() {
    const layerNo = currentLayerNumber();
    const info = LAYER_INFO[layerNo];
    const pips = run.layers.map((_, pos) => {
      const cls = pos < run.layerPos ? 'is-done' : pos === run.layerPos ? (run.phase === 'layerClear' ? 'is-done' : 'is-current') : '';
      return `<span class="hud-pip ${cls}"></span>`;
    }).join('');
    return `<header class="game-hud">
      <div class="hud-brand">
        <span class="brand-mark">${icon('abyss')}</span>
        <span class="brand-name">结构深渊</span>
      </div>
      <div class="hud-center">
        <div class="hud-depth"><span>DEPTH</span><strong>${String(layerNo).padStart(2, '0')}</strong><span>/ 06</span></div>
        <span class="hud-layer-name">${esc(info.name)}</span>
        <div class="hud-depth-pips" aria-hidden="true">${pips}</div>
      </div>
      <div class="hud-right">
        <div class="hud-score"><span>SCORE</span><strong>${formatInt(run.score)}</strong></div>
        <button type="button" class="icon-button" data-action="toggle-sound" aria-label="${profile.settings.sound ? '关闭音效' : '开启音效'}" title="${profile.settings.sound ? '关闭音效' : '开启音效'}">${icon(profile.settings.sound ? 'soundOn' : 'soundOff')}</button>
        <button type="button" class="icon-button" data-action="open-pause" aria-label="暂停" title="暂停">${icon('pause')}</button>
      </div>
    </header>`;
  }

  function layerIntroHtml() {
    const layerNo = run.layers[run.layerPos];
    const info = LAYER_INFO[layerNo];
    const routePos = run.layerPos + 1;
    const routeLen = run.layers.length;
    return `<div class="game-screen is-quiet" data-layer-intro>
      <section class="layer-intro">
        <div class="layer-intro-inner">
          <div class="layer-intro-numeral" aria-hidden="true">${info.roman}</div>
          <div class="layer-intro-copy">
            <div class="layer-intro-kicker">DEPTH ${String(layerNo).padStart(2, '0')} · ${esc(info.en)}</div>
            <h1 class="layer-intro-title">${esc(info.name)}</h1>
            <p class="layer-intro-theme">${esc(info.theme)}</p>
            <div class="layer-intro-rule"></div>
            <div class="layer-intro-meta">
              <span>${CONFIG.gateCount} 道题门</span>
              <span>1 个整理节点</span>
              <span>1 位守层者</span>
              <span>${routePos} / ${routeLen} 层</span>
            </div>
            <div class="layer-intro-bottom">
              <button type="button" class="button button-primary" data-action="intro-enter">踏入此层 ${icon('arrowRight')}</button>
              <span class="layer-intro-auto"><span class="auto-line"></span>自动进入 · 按 Enter 跳过</span>
            </div>
          </div>
        </div>
      </section>
    </div>`;
  }

  function pollutionChipHtml(fb) {
    if (!run.active || !run.active.pollution || run.phase === 'feedback') return '';
    const p = run.active.pollution;
    const title = p.effect === 'hide' ? '错影附着 · 遮蔽三成题干' : p.effect === 'shuffle' ? '错影附着 · 选项次序被打乱' : '错影附着 · 时限缩短 5 秒';
    return `<div class="q-pollution-row"><span class="q-pollution-chip" title="${title}">${icon('eye')}错影污染 · ${esc(p.label)}</span></div>`;
  }

  function optionIsCode(text) {
    return looksCode(text);
  }

  function singleAnswerHtml(q, active, feedback) {
    const correctSource = q.answer.charCodeAt(0) - 65;
    return `<div class="option-grid" role="group" aria-label="选项">
      ${active.order.map((source, pos) => {
        const opt = q.options[source];
        const isCorrect = source === correctSource;
        const isSelected = active.selected && active.selected.kind === 'single' && active.selected.pos === pos;
        const isWrong = feedback && isSelected && !isCorrect;
        const classes = ['option-btn'];
        if (optionIsCode(opt.text)) classes.push('is-code');
        if (active.disabled.includes(pos) && !feedback) classes.push('is-locked');
        if (feedback && isCorrect) classes.push('is-correct');
        if (isWrong) classes.push('is-wrong');
        if (isSelected) classes.push('is-chosen');
        if (feedback) classes.push('is-feedback-disabled');
        const locked = active.disabled.includes(pos) && !feedback;
        const letter = String.fromCharCode(65 + pos);
        return `<button type="button" class="${classes.join(' ')}" data-action="choose-single" data-pos="${pos}" ${feedback ? 'disabled' : ''} aria-label="选项 ${letter} ${attr(stripMarkup(opt.text))}">
          <span class="option-key">${letter}</span>
          <span class="option-text">${rich(opt.text)}</span>
          ${locked ? '<span class="lock-tag">封锁</span>' : ''}
        </button>`;
      }).join('')}
    </div>`;
  }

  function judgeAnswerHtml(q, active, feedback) {
    const selected = active.selected && active.selected.kind === 'judge' ? active.selected.value : null;
    const make = (value, label, symbol, cls) => {
      const correct = q.answer === value;
      const classes = ['judge-btn'];
      if (cls) classes.push(cls);
      if (feedback && correct) classes.push('is-correct');
      if (feedback && selected === value && !correct) classes.push('is-wrong');
      if (selected === value) classes.push('is-chosen');
      if (feedback) classes.push('is-feedback-disabled');
      return `<button type="button" class="${classes.join(' ')}" data-action="choose-judge" data-value="${value}" ${feedback ? 'disabled' : ''} aria-label="${label}">
        <span class="judge-symbol">${symbol}</span>
        <span class="judge-text">${label}</span>
        <span class="judge-key">按 ${value === '对' ? '1' : '2'}</span>
      </button>`;
    };
    return `<div class="judge-grid" role="group" aria-label="判断题">${make('对', '正确', '对', 'is-true')}${make('错', '错误', '错', 'is-false')}</div>`;
  }

  function fillAnswerHtml(q, active, feedback) {
    if (feedback) {
      return `<div class="fill-instruction">已提交。空位中的词卡与下方解析对应。</div>`;
    }
    const unplaced = active.words.filter(w => !active.placed.includes(w.id));
    const complete = active.placed.every(Boolean);
    return `<div class="word-tray ${unplaced.length ? '' : 'is-empty'}" role="group" aria-label="词卡">
        ${unplaced.map(w => `<button type="button" class="word-card${active.selectedWordId === w.id ? ' is-selected' : ''}" data-action="fill-word" data-word="${w.id}" draggable="true" aria-label="词卡：${attr(w.text)}">${esc(w.text)}</button>`).join('')}
      </div>
      <div class="fill-actions">
        <span class="fill-instruction"><strong>点选词卡</strong>再点空位；桌面也可以直接拖拽。全部填满后按 <strong>Enter</strong>。</span>
        <button type="button" class="button button-primary fill-submit" data-action="submit-fill" ${complete ? '' : 'disabled'}>锁定答案</button>
      </div>`;
  }

  function feedbackTitle(q, fb) {
    if (fb.timedOut) return '时间耗尽';
    if (fb.stage === 'boss' && fb.failed) return '被守层者反击';
    if (!fb.correct) {
      if (fb.stage === 'organize') return '错影仍在';
      if (fb.stage === 'boss') return '被守层者反噬';
      return '答案错误';
    }
    if (fb.stage === 'organize') return '错影消散';
    if (fb.stage === 'boss') return '命中守层者';
    return '答案正确';
  }

  function selectedAnswerText() {
    const s = run.active.selected;
    if (!s) return '';
    if (s.kind === 'single') return s.text;
    if (s.kind === 'judge') return s.value;
    if (s.kind === 'blank') return (s.values || []).join('；');
    return '';
  }

  function feedbackNoteItems(q, fb) {
    const items = [];
    if (fb.timedOut) items.push('时间耗尽，按错误判定。');
    if (!fb.correct && (fb.damage > 0 || fb.shieldLost > 0)) {
      const absorbed = fb.shieldLost > 0 ? `，护盾吸收 ${fb.shieldLost}` : '';
      items.push(`本次失误造成 ${fb.damage + fb.shieldLost} 点伤害${absorbed}。`);
    }
    if (fb.stage === 'boss' && fb.bossDamage > 0) {
      items.push(`守层者受到 ${fb.bossDamage} 点伤害${fb.bossShieldPeeled ? '，并剥离一只错影护盾' : ''}。`);
    }
    if (fb.stage === 'boss' && fb.bossAttack > 0) {
      const absorbed = fb.bossAttackAbsorbed > 0 ? `，护盾吸收 ${fb.bossAttackAbsorbed}` : '';
      const hp = fb.bossAttackHpLoss > 0 ? `，生命 −${fb.bossAttackHpLoss}` : '';
      items.push(`守层者反击 ${fb.bossAttack} 点${absorbed}${hp}。`);
    }
    if (fb.stage === 'boss' && run.layer.boss && run.layer.boss.hp <= 0 && run.shadows.length > 0) {
      items.push('守层者生命已归零，但错影护盾仍在。继续答对对应原题，才能彻底贯穿。');
    }
    if (fb.stage === 'boss' && fb.bossDefeated) items.push('守层者已被贯穿。');
    if (fb.shadowAdded) items.push('错影 +1。它会在本层守层者前成为护盾；趁还能整理时处理它。');
    if (fb.stage === 'organize' && fb.shadowRemoved) items.push('错影已消解。');
    if (fb.stage === 'organize' && fb.extraHeal > 0 && fb.correct) items.push(`净化回复额外 +${fb.extraHeal} 生命。`);
    if (fb.failed) items.push('生命耗尽，本次下潜结束。');
    if (fb.cardDrops && fb.cardDrops.length) {
      items.push(`新卡：${fb.cardDrops.map(c => `「${c.name}」`).join('、')}。`);
    }
    if (hasPending()) items.push('手牌已满：先弃置一张手牌，才能收下新卡并继续。');
    if (q.type === 'single') items.push(`原卷标答：${q.answer}`);
    return items;
  }

  function feedbackHtml(q, active, fb) {
    const correct = fb.correct;
    const timeout = fb.timedOut;
    const cls = ['feedback-sheet'];
    if (!correct) cls.push(timeout ? 'is-timeout' : 'is-wrong');
    else if (fb.failed) cls.push('is-wrong');
    const title = feedbackTitle(q, fb);
    const kicker = fb.failed ? 'RUN INTERRUPTED' : correct ? 'ANSWER ACCEPTED' : timeout ? 'TIME OUT' : 'ANSWER REJECTED';
    const rewardChips = [];
    if (fb.scoreGain > 0) rewardChips.push(`<span class="reward-chip is-score">+${fb.scoreGain} 分</span>`);
    if (fb.heal > 0) rewardChips.push(`<span class="reward-chip is-heal">+${fb.heal} 生命</span>`);
    if (fb.damage > 0) rewardChips.push(`<span class="reward-chip is-damage">−${fb.damage} 生命</span>`);
    if (fb.shieldLost > 0) rewardChips.push(`<span class="reward-chip">护盾 −${fb.shieldLost}</span>`);
    if (fb.stage === 'boss' && fb.bossDamage > 0) rewardChips.push(`<span class="reward-chip is-damage">守层者 −${fb.bossDamage}</span>`);
    if (fb.stage === 'boss' && fb.bossDamage === 0 && fb.bossHpAfter === 0 && fb.shadowRemoved) rewardChips.push('<span class="reward-chip">最后护盾</span>');
    if (fb.bossAttack > 0) rewardChips.push(`<span class="reward-chip is-damage">反击 ${fb.bossAttack}</span>`);
    if (fb.bossAttackAbsorbed > 0) rewardChips.push(`<span class="reward-chip">护盾抵消 ${fb.bossAttackAbsorbed}</span>`);
    if (fb.bossAttackHpLoss > 0) rewardChips.push(`<span class="reward-chip is-damage">−${fb.bossAttackHpLoss} 生命</span>`);
    if (fb.shadowAdded) rewardChips.push('<span class="reward-chip is-damage">错影 +1</span>');
    if (fb.shadowRemoved) rewardChips.push('<span class="reward-chip">错影 消解</span>');
    if (fb.cardDrops && fb.cardDrops.length) rewardChips.push(`<span class="reward-chip is-card">新卡 ×${fb.cardDrops.length}</span>`);
    const notes = feedbackNoteItems(q, fb).map(item => `<div>${esc(item)}</div>`).join('');
    const yourAnswer = !correct && !timeout && selectedAnswerText();
    const removed = fb.cardDrops ? ' · ' + fb.cardDrops.map(c => c.name).join('、') : '';
    const selectedBlock = yourAnswer ? `<div class="feedback-answer-row"><span class="feedback-label">你的答案</span><span class="feedback-answer">${rich(selectedAnswerText())}</span></div>` : '';
    const sourceTail = fb.cardDrops && fb.cardDrops.length ? `已入手${removed}` : '';
    return `<section class="${cls.join(' ')}" role="status" aria-live="polite">
      <div class="feedback-head">
        <div class="feedback-title-group">
          <div class="feedback-kicker">${kicker}</div>
          <h2 class="feedback-title">${esc(title)}</h2>
        </div>
        <div class="feedback-reward">${rewardChips.join('')}</div>
      </div>
      <div class="feedback-body">
        ${selectedBlock}
        <div class="feedback-answer-row"><span class="feedback-label">正确答案</span><span class="feedback-answer is-answer">${rich(q.correctText)}</span></div>
        <div class="feedback-answer-row"><span class="feedback-label">考点</span><span class="feedback-answer">${esc(q.knowledge)}</span></div>
        <div class="feedback-note">${notes}${sourceTail ? `<br>${sourceTail}` : ''}<br><span style="color:var(--faint)">${esc(sourceLine(q))}</span></div>
      </div>
      <div class="feedback-actions">
        <button type="button" class="feedback-dispute" data-action="dispute" ${fb.disputed ? 'disabled' : ''}>${icon('info')}${fb.disputed ? '已记录存疑' : '这题判错了？标记存疑'}</button>
        <div class="feedback-next">
          ${fb.autoAt ? '<span class="feedback-auto">自动继续</span>' : (hasPending() ? '<span class="feedback-auto">先整理手牌</span>' : (correct ? '<span class="feedback-auto">点击继续</span>' : '<span class="feedback-auto">阅读解析</span>'))}
          <button type="button" class="button button-primary feedback-continue" data-action="continue-feedback" ${!correct && (fb.unlockAt && Date.now() < fb.unlockAt) ? 'disabled' : ''}>${fb.failed ? '查看结算' : '继续下潜'} ${icon('chevronRight')}</button>
        </div>
      </div>
    </section>`;
  }

  function stripMarkup(text) {
    return String(text || '').replace(/\{\^([^}]*)\}/g, '$1').replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function bossPanelHtml() {
    const boss = run.layer && run.layer.boss;
    if (!boss) return '';
    const info = LAYER_INFO[run.layer.chapter];
    const hpPct = clamp((boss.hp / boss.maxHp) * 100, 0, 100);
    const shieldCount = run.shadows.length;
    const active = run.active;
    return `<section class="boss-panel" aria-label="守层者 ${esc(info.boss)}">
      <div class="boss-sigil" aria-hidden="true"><span class="boss-eye"></span></div>
      <div class="boss-main">
        <div class="boss-title-row"><strong>守层者 · ${esc(info.boss)}</strong><span>${esc(info.bossTitle)}</span></div>
        <div class="boss-bar-row">
          <div class="boss-hp-track" role="progressbar" aria-label="守层者生命" aria-valuemin="0" aria-valuemax="${boss.maxHp}" aria-valuenow="${boss.hp}"><div class="boss-hp-fill" style="--boss-hp:${hpPct.toFixed(1)}%"></div></div>
          <span class="boss-hp-num">${boss.hp} / ${boss.maxHp}</span>
          <span class="boss-shield">${icon('shield')}错影护盾 ${shieldCount} × ${CONFIG.shieldPerShadow}</span>
        </div>
        <div class="boss-meta-row">
          <span class="boss-round">ROUND ${String(boss.round).padStart(2, '0')}</span>
          <span class="boss-attack">${icon('bolt')}每回合反击 ${boss.attack}</span>
          ${active && active.bossMove ? `<span class="boss-move-chip">${icon('flame')}出招 · ${esc(active.bossMove.label)} · ${esc(active.bossMove.note)}</span>` : '<span class="boss-move-chip" style="border-color:var(--line);background:rgba(5,18,22,.42);color:var(--muted)">守层者蓄势</span>'}
        </div>
      </div>
    </section>`;
  }

  function questionPlayHtml() {
    const active = run.active;
    const q = currentQuestion();
    if (!q || !active) return '';
    const feedback = run.phase === 'feedback';
    const stage = active.stage;
    const poll = pollutionChipHtml(feedback);
    const stageLabel = stage === 'gate'
      ? `题门 ${run.layer.gatesDone + 1} / ${CONFIG.gateCount}`
      : stage === 'organize'
        ? '整理节点'
        : `守层者 · 回合 ${run.layer.boss.round}`;
    const progress = stage === 'gate'
      ? `${run.layer.gatesDone + 1} / ${CONFIG.gateCount}`
      : stage === 'boss'
        ? `HP ${run.layer.boss.hp}`
        : 'ONE';
    const answerHtml = q.type === 'single'
      ? singleAnswerHtml(q, active, feedback)
      : q.type === 'judge'
        ? judgeAnswerHtml(q, active, feedback)
        : fillAnswerHtml(q, active, feedback);
    const note = q.note ? `<div class="q-note"><strong>原题注</strong><span>${rich(q.note)}</span></div>` : '';
    const hint = q.hint ? `<div class="q-hint"><strong>原题提示</strong><span>${rich(q.hint)}</span></div>` : '';
    const image = q.imageData ? `<figure class="q-image">
      <button type="button" class="q-image-zoom" data-action="zoom-image" aria-label="放大查看原题表格">
        <img src="${q.imageData}" alt="${attr(sourceLine(q))} 表格图" loading="eager">
      </button>
      <figcaption>${esc(sourceLine(q))} · 表 2 <span>点击放大</span></figcaption>
    </figure>` : '';
    const tip = q.type === 'single' ? '点击选项或按 1–4，立即判定' : q.type === 'judge' ? '点击按钮，或按 1 / 2' : '把词卡放入空位，全部填满后按 Enter';
    const metaKicker = stage === 'boss' && feedback ? '守层者回合结算' : 'ANSWER';
    return `${stage === 'boss' ? bossPanelHtml() : ''}
      <section class="question-shell" aria-label="答题区">
        <div class="q-topline">
          <div class="q-topline-left">
            <span class="q-type-pill">${esc(stageLabel)}</span>
            <span class="q-type-pill" style="border-color:rgba(147,223,211,.22);color:var(--muted)">${esc(typeName(q.type))}</span>
            <span class="q-source">${esc(sourceLine(q))}</span>
          </div>
          <span class="q-progress">${esc(progress)}</span>
        </div>
        ${poll}
        <div class="q-stem">${stemHtml(q, active, feedback)}</div>
        ${image}
        ${note}
        ${hint}
        <div class="q-answer-meta">
          <span class="q-answer-label">${metaKicker}</span>
          <span class="q-answer-tip">${feedback ? '已锁定' : esc(tip)}</span>
        </div>
        <div class="answer-area">${answerHtml}</div>
        ${feedback ? feedbackHtml(q, active, run.feedback) : ''}
      </section>`;
  }

  function organizeHtml() {
    const layer = run.layer;
    const info = LAYER_INFO[layer.chapter];
    const shadows = run.shadows;
    const attempted = layer.organizeAttempted;
    const pending = hasPending();
    const shadowRows = shadows.map(s => {
      const q = QMAP[s.qid];
      if (!q) return '';
      return `<div class="shadow-row">
        <span class="shadow-mark" aria-hidden="true"></span>
        <div class="shadow-copy"><strong>${esc(q.knowledge)}</strong><span>${esc(sourceLine(q))} · ${esc(stripMarkup(q.stem).slice(0, 46))}…</span></div>
        ${!attempted ? `<button type="button" class="button button-primary camp-wide-button" data-action="organize-purify" data-shadow="${attr(s.uid)}" ${pending ? 'disabled' : ''}>净化</button>` : '<span class="kicker">已整理</span>'}
      </div>`;
    }).join('');
    const empty = !shadows.length
      ? `<div class="camp-empty"><span class="camp-empty-glyph">${icon('shield')}</span><span>错影槽是空的。回收站仍会凝结成一张护盾卡。</span></div>`
      : '';
    const statusText = attempted
      ? '本次整理已完成。'
      : shadows.length
        ? (pending ? '先整理手牌，再开始净化。' : '选择一只错影净化，或保留它们直接进入守层者。')
        : '这里没有需要净化的错影。';
    return `<section class="camp-card glass">
      <div class="camp-head">
        <div>
          <div class="camp-kicker">REST NODE · 整理节点</div>
          <h2 class="camp-title">整理节点</h2>
          <p class="camp-desc">在这里，你可以消解 <strong>1 只错影</strong>。重新答对原题，错影消散并额外回复 <strong>5 点生命</strong>；答错，错影保留并扣除 <strong>12 点生命</strong>。整理节点必定凝结一张「回收站」护盾卡。</p>
        </div>
      </div>
      <div class="camp-reward">
        <span class="camp-reward-glyph">${icon('recycle')}</span>
        <div class="camp-reward-copy"><strong>回收站 · 已加入手牌</strong><span>使用后获得 70 点护盾 · 可在后续手牌中留用</span></div>
      </div>
      <div class="camp-section-label"><span>错影槽 · ${shadows.length} / ${CONFIG.maxShadows}</span><span>${esc(statusText)}</span></div>
      ${shadowRows || empty}
      <div class="camp-actions">
        <div class="camp-actions-copy">未被净化的错影会进入本层守层者，成为护盾。答错原题会再添一只错影。你只有一次净化机会。</div>
        <div class="camp-actions-buttons">
          <button type="button" class="button button-primary" data-action="enter-boss" ${pending ? 'disabled' : ''}>进入守层者 ${icon('arrowRight')}</button>
        </div>
      </div>
    </section>`;
  }

  function bossIntroHtml() {
    const boss = run.layer.boss;
    const info = LAYER_INFO[run.layer.chapter];
    const pending = hasPending();
    return `<section class="boss-intro glass">
      <div>
        <div class="boss-intro-kicker">${icon('flag')}LORD OF THE LAYER · 守层者</div>
        <h2 class="boss-intro-title">${esc(info.boss)}</h2>
        <p class="boss-intro-sub">${esc(info.bossTitle)} · 第 ${run.layer.chapter} 层</p>
        <p class="boss-intro-copy">它由本层的题目与你的错影共同构成。<strong>错影护盾未破时，守层者只受一半伤害；每一只错影，都必须用对应的原题来剥离。</strong>它每回合都会反击，护盾卡与回血卡能让你撑到最后一击；攻击卡则能在答题回合直接贯穿它。</p>
        <div class="boss-intro-stats">
          <div class="boss-stat"><span>守层者生命</span><strong>${boss.hp} / ${boss.maxHp}</strong></div>
          <div class="boss-stat"><span>每回合反击</span><strong>${boss.attack}</strong></div>
          <div class="boss-stat"><span>错影护盾</span><strong>${run.shadows.length} × ${CONFIG.shieldPerShadow}</strong></div>
          <div class="boss-stat"><span>手牌上限</span><strong>${handLimit()}</strong></div>
        </div>
        <div class="boss-intro-actions">
          <button type="button" class="button button-primary" data-action="boss-start" ${pending ? 'disabled' : ''}>迎战 ${icon('arrowRight')}</button>
          <span class="kicker">1000 生命 · 每回合反击 · 护盾需逐题剥离</span>
        </div>
      </div>
      <div class="boss-intro-orb" aria-hidden="true"><span class="orb-rings"></span><span class="orb-eye"></span></div>
    </section>`;
  }

  function layerClearHtml() {
    const layer = run.layer;
    const info = LAYER_INFO[layer.chapter];
    const isFinal = run.layerPos + 1 >= run.layers.length;
    const pending = hasPending();
    const stats = layer.stats;
    return `<section class="clear-card glass">
      <div class="clear-kicker">DEPTH ${String(layer.chapter).padStart(2, '0')} · CLEARED</div>
      <h2 class="clear-title">${isFinal ? '贯穿' : '层已贯穿'}</h2>
      <p class="clear-sub">${esc(info.name)} · ${esc(info.theme)}。${isFinal ? '深渊的最底层已经亮起，所有结构都在你的答案里重新成形。' : '守层者已倒下。带着剩下的生命、护盾与手牌，继续向下。'}</p>
      <div class="clear-stats">
        <div class="clear-stat"><span>本层正确</span><strong>${stats.correct}</strong></div>
        <div class="clear-stat"><span>本层失误</span><strong>${stats.wrong}</strong></div>
        <div class="clear-stat"><span>本层得分</span><strong>${formatInt(stats.gainedScore)}</strong></div>
        <div class="clear-stat"><span>剩余生命</span><strong>${run.hp}</strong></div>
      </div>
      <div class="clear-actions">
        <div class="clear-action-copy">${isFinal ? '离开深渊时将结算剩余生命与未使用手牌。' : '生命、护盾与手牌会继承到下一层；连对数归零。'}</div>
        <div class="clear-action-buttons">
          <button type="button" class="button ${isFinal ? 'button-primary' : 'button-primary'}" data-action="${isFinal ? 'finish-run' : 'next-layer'}" ${pending ? 'disabled' : ''}>${isFinal ? '离开深渊 · 查看结算' : `继续下潜 · 第 ${run.layers[run.layerPos + 1]} 层`} ${icon('arrowRight')}</button>
        </div>
      </div>
    </section>`;
  }

  function playContentHtml() {
    if (run.phase === 'organize') return organizeHtml();
    if (run.phase === 'bossIntro') return bossIntroHtml();
    if (run.phase === 'layerClear') return layerClearHtml();
    return questionPlayHtml();
  }

  function gameHtml(opts = {}) {
    if (run.phase === 'intro') return layerIntroHtml();
    const quiet = !!opts.quiet;
    const content = playContentHtml();
    const hasTimer = run.active && ['question', 'feedback'].includes(run.phase);
    const compactHand = run.phase === 'feedback' && !hasPending();
    return `<div class="game-screen${quiet ? ' is-quiet' : ''}">
      <div class="top-chrome">${hudHtml()}${statusBarHtml()}</div>
      <div class="play-scroll"><div class="play-stage">${content}</div></div>
      <div class="bottom-dock"><div class="bottom-inner">${handDockHtml(compactHand)}${hasTimer ? timerHtml() : ''}</div></div>
    </div>`;
  }

  /* ── Title ─────────────────────────────────────────────────── */

  function titleHtml() {
    const start = ui.selectedStart || 1;
    const triOk = modeAvailable('tri', start);
    const active = run;
    const continueCard = active ? `<button type="button" class="continue-card" data-action="continue-run">
      <span class="continue-glyph">${icon(active.phase === 'results' ? 'flag' : 'play')}</span>
      <span class="continue-main"><strong>${active.phase === 'results' ? '查看上次结算' : '继续下潜'}</strong><span>${esc(runProgressLabel())} · 生命 ${active.hp}${active.shield ? ` · 护盾 ${active.shield}` : ''}</span></span>
      <span class="continue-arrow">${icon('arrowRight')}</span>
    </button>` : '';
    const layerChoices = [1, 2, 3, 4, 5, 6].map(i => {
      const info = LAYER_INFO[i];
      return `<button type="button" class="layer-choice${i === start ? ' is-selected' : ''}" data-action="select-layer" data-layer="${i}" aria-pressed="${i === start}">
        <span class="layer-num">${String(i).padStart(2, '0')}</span><span class="layer-name">${esc(info.name)}</span><span class="layer-dot"></span>
      </button>`;
    }).join('');
    const modeButton = (key) => {
      const m = MODES[key];
      const disabled = key === 'tri' && !triOk;
      let detail = m.short;
      if (key === 'single') detail = `只打第 ${start} 层 · 约 10 题 · 6 分钟`;
      if (key === 'tri') detail = triOk ? `第 ${start} → ${start + 2} 层 · 约 32 题 · 18 分钟` : '需从第 1–4 层启程';
      if (key === 'full') detail = '贯穿 6 层 · 约 64 题 · 35 分钟';
      return `<button type="button" class="mode-button${m.featured ? ' is-featured' : ''}" data-action="start-mode" data-mode="${key}" ${disabled ? 'disabled' : ''} title="${disabled ? '三层潜行需从第 1–4 层启程' : ''}">
        <span class="mode-icon">${icon(m.icon)}</span>
        <span class="mode-copy"><strong>${esc(m.label)}${m.featured ? '<span class="mode-badge">主推</span>' : ''}</strong><small>${esc(detail)}</small></span>
        <span class="mode-arrow">${icon('chevronRight')}</span>
      </button>`;
    };
    const note = triOk
      ? `当前起点：第 ${start} 层 · ${LAYER_INFO[start].name}。三层模式会连续经过 ${start} → ${start + 2} 层。`
      : `当前起点：第 ${start} 层。三层模式需从第 1–4 层启程；可改选起点，或使用单层 / 全程。`;
    return `<div class="title-screen">
      <header class="title-top">
        <div class="wordmark">Structure Abyss</div>
        <div class="top-actions">
          <button type="button" class="icon-button" data-action="open-help" aria-label="玩法说明" title="玩法说明">${icon('help')}</button>
          <button type="button" class="icon-button" data-action="toggle-sound" aria-label="${profile.settings.sound ? '关闭音效' : '开启音效'}" title="${profile.settings.sound ? '关闭音效' : '开启音效'}">${icon(profile.settings.sound ? 'soundOn' : 'soundOff')}</button>
        </div>
      </header>
      <div class="title-grid">
        <section class="hero">
          <div class="eyebrow-row"><span class="eyebrow-line"></span><span class="eyebrow">错题 Roguelike · 数据结构期末复习</span></div>
          <h1 class="hero-title"><span class="title-line">结构</span><span class="title-line">深渊</span></h1>
          <div class="hero-en">ST<span>R</span>UCTURE / ABYSS</div>
          <p class="hero-copy"><em>答对的题，会成为你的武器。</em><br><em>答错的题，会回来找你。</em></p>
          <div class="hero-stats">
            <div class="hero-stat"><strong>133</strong><span>原题库</span></div>
            <div class="hero-stat"><strong>${archiveCount()}</strong><span>错影档案</span></div>
            <div class="hero-stat"><strong>${formatInt(profile.bestScore || 0)}</strong><span>最高分</span></div>
            <div class="hero-stat"><strong>${profile.completedRuns || 0}</strong><span>通关次数</span></div>
          </div>
          ${continueCard}
        </section>
        <section class="launch-panel glass" aria-label="开始下潜">
          <div class="launch-head">
            <div><h2>选择下潜方式</h2><p class="launch-sub">从六层结构深渊中，挑一条属于今晚的路线。</p></div>
            <span class="mono-label">SELECT DEPTH</span>
          </div>
          <div class="layer-map" role="group" aria-label="选择起始层">${layerChoices}</div>
          <div class="mode-list">${modeButton('single')}${modeButton('tri')}${modeButton('full')}</div>
          <p class="launch-note">${esc(note)}</p>
          <div class="launch-foot">
            <button type="button" class="archive-link" data-action="open-archive">${icon('archive')}错影档案<span class="archive-count">${archiveCount()}</span></button>
            <span class="launch-version">v2.0 · 原卷题库</span>
          </div>
        </section>
      </div>
      <footer class="title-foot">
        <div class="keys"><span><kbd>1</kbd>–<kbd>4</kbd> 选择</span><span><kbd>Enter</kbd> 提交 / 继续</span><span><kbd>Space</kbd> 使用首张手牌</span><span><kbd>Esc</kbd> 暂停</span></div>
        <div>题目与答案逐条取自《数据结构期末复习题（二版）》 · 133 道</div>
      </footer>
    </div>`;
  }

  /* ── Results ───────────────────────────────────────────────── */

  function resultsHtml() {
    const final = run && run.final;
    if (!final) return '';
    const win = final.win;
    const layerNo = currentLayerNumber();
    const recommendations = chapterRecommendations(run.wrongs);
    const wrongRows = run.wrongs.map((w, idx) => {
      const q = QMAP[w.qid];
      if (!q) return '';
      const summary = stripMarkup(q.stem);
      const shortSummary = summary.length > 68 ? summary.slice(0, 68) + '…' : summary;
      return `<div class="wrong-row">
        <span class="wrong-index">${String(idx + 1).padStart(2, '0')}</span>
        <div class="wrong-copy"><strong>${esc(shortSummary)}</strong><span>正确答案：<b>${rich(q.correctText)}</b> · ${esc(q.knowledge)}</span></div>
        <div class="wrong-meta"><strong>${esc(LAYER_INFO[q.chapter].name)}</strong>第 ${q.sourceNumber} 题</div>
      </div>`;
    }).join('');
    const suggestions = recommendations.slice(0, 4).map((g, i) => `<div class="suggestion">
      <span class="suggestion-index">${String(i + 1).padStart(2, '0')}</span>
      <div class="suggestion-copy"><strong>${esc(LAYER_INFO[g.chapter].name)}</strong> · 共 ${g.total} 题 · 原卷题号 <span class="suggestion-range">${g.numbers.map(n => '第' + n + '题').join('、')}</span><br>建议回到这个章节，先重新阅读题干，再遮住选项复述答案。</div>
    </div>`).join('');
    const accuracyPct = Math.round((final.accuracy || 0) * 1000) / 10;
    const avg = final.avgTime || 0;
    const scoreBreakdown = win
      ? `<span class="result-breakdown-chip">题分 <strong>${formatInt(final.rawScore)}</strong></span><span class="result-breakdown-chip">生命奖励 <strong>+${formatInt(final.bonusHp)}</strong></span><span class="result-breakdown-chip">未用卡牌 <strong>+${formatInt(final.bonusCards)}</strong></span>`
      : `<span class="result-breakdown-chip">题分 <strong>${formatInt(final.rawScore)}</strong></span><span class="result-breakdown-chip">失败结算 <strong>× 0.5</strong></span>`;
    return `<div class="results-screen">
      <div class="results-top"><div class="wordmark">Structure Abyss</div><div class="top-actions"><button type="button" class="icon-button" data-action="toggle-sound" aria-label="${profile.settings.sound ? '关闭音效' : '开启音效'}">${icon(profile.settings.sound ? 'soundOn' : 'soundOff')}</button></div></div>
      <div class="results-shell">
        <section class="result-hero glass ${win ? '' : 'is-failure'}">
          <div class="result-kicker">${win ? 'RUN COMPLETE · 下潜完成' : 'SIGNAL LOST · 下潜中断'}</div>
          <h1 class="result-title">${win ? '深渊，已贯穿。' : '生命，耗尽。'}</h1>
          <p class="result-copy">${win ? '所有结构最终都回到你的答案里。错影已写入档案，下一次抽题时，它们会占一半权重。' : '这不是永久死亡。错影会被写进档案，你可以从本层重新下潜，把没接住的题接回来。'}</p>
          <div class="result-score-row">
            <div class="result-score ${final.newRecord ? 'is-best' : ''}"><span>${win ? 'FINAL SCORE' : 'FINAL SCORE · 折扣结算'}</span><strong>${formatInt(final.finalScore)}</strong></div>
            ${final.newRecord ? '<span class="result-record">NEW RECORD · 新纪录</span>' : ''}
            <div class="result-score-breakdown">${scoreBreakdown}</div>
          </div>
        </section>
        <div class="result-stat-grid">
          <div class="result-stat"><span>正确率</span><strong>${accuracyPct}%</strong></div>
          <div class="result-stat"><span>作答</span><strong>${final.answered}</strong></div>
          <div class="result-stat"><span>平均用时</span><strong>${avg.toFixed(1)}s</strong></div>
          <div class="result-stat"><span>最高连对</span><strong>${final.maxStreak}</strong></div>
        </div>
        <div class="results-grid">
          <section class="result-section glass">
            <div class="result-section-head"><div><h2 class="result-section-title">错影清单</h2><p class="result-section-sub">题号对应原卷 · 可直接翻回 Word 文档定位</p></div><span class="result-count">${run.wrongs.length} 题</span></div>
            ${wrongRows ? `<div class="wrong-list">${wrongRows}</div>` : '<div class="result-empty">本局没有错影留下。你答对的每一道题，都成了这一路的结构。</div>'}
          </section>
          <section class="result-section glass">
            <div class="result-section-head"><div><h2 class="result-section-title">复习建议</h2><p class="result-section-sub">按错题数量排序</p></div></div>
            ${suggestions ? `<div class="review-suggestions">${suggestions}</div>` : '<div class="result-empty">没有需要回看的章节。如果想再压一次强度，可以尝试全程深潜，或把答题节奏再加快一点。</div>'}
          </section>
        </div>
        <div class="result-actions">
          <div class="result-actions-copy">${win ? `本局最后一层：第 ${layerNo} 层 · 使用与未使用的卡牌都已结算。` : '重打本层会恢复 100 生命；手牌、护盾与错影回到本层起点，错影档案保留。'}</div>
          <div class="result-action-buttons">
            ${win
              ? `<button type="button" class="button" data-action="return-title">回到标题 ${icon('home')}</button><button type="button" class="button button-primary" data-action="new-run-again">再潜一次 ${icon('restart')}</button>`
              : `<button type="button" class="button" data-action="return-title">回到标题 ${icon('home')}</button><button type="button" class="button button-primary" data-action="retry-layer">重打本层 ${icon('restart')}</button>`}
          </div>
        </div>
      </div>
    </div>`;
  }

  /* ── Modals ────────────────────────────────────────────────── */

  function modalShell(title, subtitle, body, opts = {}) {
    const close = opts.locked ? '' : `<button type="button" class="icon-button modal-close" data-action="close-modal" aria-label="关闭">${icon('close')}</button>`;
    return `<div class="modal-panel${opts.narrow ? ' is-narrow' : ''}${opts.wide ? ' is-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
      <div class="modal-head"><div><h2 id="modal-title">${title}</h2>${subtitle ? `<p class="modal-sub">${subtitle}</p>` : ''}</div>${close}</div>
      ${body}
    </div>`;
  }

  function imageModalHtml() {
    const q = QMAP[modal.qid];
    if (!q || !q.imageData) return '';
    return modalShell('原题表格', esc(sourceLine(q)), `
      <div class="image-zoom-wrap"><img src="${q.imageData}" alt="${attr(sourceLine(q))} 表格图"></div>
      <p class="modal-text image-zoom-note">若屏幕较窄，可左右滑动查看完整表格。</p>
      <div class="modal-actions"><button type="button" class="button button-primary" data-action="close-modal">返回题目 ${icon('check')}</button></div>
    `, { wide: true });
  }

  function pauseModalHtml() {
    const layerNo = currentLayerNumber();
    return modalShell('暂停下潜', `${esc(LAYER_INFO[layerNo].name)} · 计时已暂停`, `
      <div class="pause-stats">
        <div class="pause-stat"><span>生命</span><strong>${run.hp} / ${CONFIG.maxHp}</strong></div>
        <div class="pause-stat"><span>护盾</span><strong>${run.shield} / ${CONFIG.maxShield}</strong></div>
        <div class="pause-stat"><span>错影</span><strong>${run.shadows.length} / ${CONFIG.maxShadows}</strong></div>
      </div>
      <div class="pause-actions">
        <button type="button" class="button button-primary" data-action="pause-resume"><span class="pause-icon">${icon('play')}</span><span class="button-copy"><strong>继续下潜</strong><span>回到当前题目</span></span><span class="button-arrow">${icon('chevronRight')}</span></button>
        <button type="button" class="button" data-action="pause-title"><span class="pause-icon">${icon('home')}</span><span class="button-copy"><strong>暂存并返回标题</strong><span>进度会保留，可继续上次下潜</span></span><span class="button-arrow">${icon('chevronRight')}</span></button>
        <button type="button" class="button button-danger" data-action="pause-abandon"><span class="pause-icon">${icon('x')}</span><span class="button-copy"><strong>放弃本局</strong><span>错影写入档案，当前进度不保留</span></span><span class="button-arrow">${icon('chevronRight')}</span></button>
      </div>
      <div class="pause-help"><div><kbd>1</kbd>–<kbd>4</kbd> 选项</div><div><kbd>Enter</kbd> 提交 / 继续</div><div><kbd>Space</kbd> 使用首张手牌</div><div><kbd>Esc</kbd> 暂停 / 关闭</div></div>
    `, { narrow: true });
  }

  function confirmNewHtml() {
    const target = pendingNew ? MODES[pendingNew.mode].label : '';
    return modalShell('覆盖当前下潜？', '深渊里还留着一段没有走完的路', `
      <p class="confirm-copy">开始「${esc(target)}」会覆盖当前未完成的下潜。<small>当前进度不会保留，但其中的错影会写入档案，留在下一局。也可以继续上次的进度。</small></p>
      <div class="modal-actions">
        <button type="button" class="button button-ghost" data-action="close-modal">取消</button>
        <button type="button" class="button" data-action="continue-run">继续上次</button>
        <button type="button" class="button button-primary" data-action="confirm-new">开始新局</button>
      </div>
    `, { narrow: true });
  }

  function confirmAbandonHtml() {
    return modalShell('放弃本局？', '当前进度不会保留', `
      <p class="confirm-copy">错影会被写进档案，作为下一次抽题的权重；当前生命、护盾、手牌与尚未完成的层数会消失。<small>如果只是暂时离开，选择「暂存并返回标题」即可。</small></p>
      <div class="modal-actions">
        <button type="button" class="button button-ghost" data-action="close-modal">继续保留</button>
        <button type="button" class="button button-danger" data-action="confirm-abandon">确认放弃</button>
      </div>
    `, { narrow: true });
  }

  function cardModalHtml() {
    const card = run.cards.find(c => c.uid === modal.uid);
    if (!card) return '';
    const def = CARD_DEFS[card.type] || CARD_DEFS.time;
    const check = canUseCard(card);
    const sourceInfo = card.sourceLabel ? `凝自 ${esc(card.sourceLabel)}` : '整理节点';
    return modalShell('手牌 · 微型复习', `${esc(def.limit)}`, `
      <div class="card-preview">
        <div class="card-preview-art" style="--card-accent:${def.color}">${cardGlyph(card)}<strong>${esc(def.name)}</strong></div>
        <div class="card-preview-copy">
          <div class="card-preview-kicker">${esc(card.code)} · ${esc(def.limit)}</div>
          <h3>${esc(def.name)}</h3>
          <p class="card-preview-effect">${esc(def.effect)}</p>
          <div class="card-preview-meta"><div><strong>${sourceInfo}</strong></div>${card.knowledge ? `<div>考点：${esc(card.knowledge)}</div>` : ''}</div>
          ${card.answerText ? `<div class="card-preview-answer"><strong>正解 · 这张卡记住的事</strong>${rich(card.answerText)}</div>` : ''}
          ${!check.ok ? `<div class="card-preview-reason">${esc(check.reason)}</div>` : ''}
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="button button-ghost" data-action="close-modal">返回</button>
        <button type="button" class="button button-primary" data-action="use-card" data-uid="${attr(card.uid)}" ${check.ok ? '' : 'disabled'}>使用卡牌 ${icon('spark')}</button>
      </div>
    `);
  }

  function helpModalHtml() {
    return modalShell('怎么下潜', '结构深渊 · 规则速览', `
      <div class="help-grid">
        <section class="help-section"><h3>下潜结构</h3><p>每一层有 <strong>4 道题门</strong>、<strong>1 个整理节点</strong>与<strong>1 场守层者战</strong>。玩家生命 <strong>100</strong>、护盾上限 <strong>100</strong>。答对回复 5 点生命，并必定凝成 1 张卡；答错扣除 12 点生命，并留下一只错影。连对 3 题，下一题 +5 秒；连对 5 题，额外掉落 1 张卡。</p></section>
        <section class="help-section"><h3>错影与污染</h3><p>错影槽最多 5 只。带着错影进入下一道题门时，有 40% 概率附着：遮蔽三成题干、打乱选项顺序，或令本题时限 −5 秒。错影不会改变题目内容与答案。</p></section>
        <section class="help-section"><h3>整理节点</h3><p>每层一次。重新答对一只错影的原题即可消解它，并额外回复 5 点生命；答错则错影保留并扣 12 点生命。整理节点必定凝结一张「回收站」护盾卡。</p></section>
        <section class="help-section"><h3>守层者</h3><p>守层者生命 <strong>1000</strong>，每回合结束都会<strong>反击</strong>：第 1 层 17 点，逐层递增，第 6 层 32 点。护盾会先吸收伤害，溢出的部分扣生命。每只未消解错影提供 40 点错影护盾；有错影护盾时它只受一半伤害，必须答对对应原题逐只剥离。前 3 层每两回合出招一次，后 3 层每回合出招：封锁两个选项、侵蚀时间，或招魂。</p></section>
        <section class="help-section"><h3>卡牌</h3><p>每答对一题掉落 1 张卡，五连对额外掉落 1 张。手牌上限 4。<strong>时间·缓存</strong> +8 秒；<strong>剪枝 / 弹栈 / 最短路</strong> 分别对守层者造成 120 / 180 / 240 点伤害，只能在守层者战使用；<strong>层序 / 回溯</strong> 回复 22 / 35 点生命；<strong>扩容 / 回收站</strong> 获得 45 / 70 点护盾。攻击、回血与护盾卡不消耗时间，阅读手牌时计时暂停。</p></section>
        <section class="help-section"><h3>操作</h3><p><kbd>1</kbd>–<kbd>4</kbd> 选择单选 / 判断题；<kbd>Enter</kbd> 提交填空或继续；<kbd>Space</kbd> 使用第一张手牌；<kbd>Esc</kbd> 暂停。填空题可点选词卡再点空位，桌面端可拖拽。</p></section>
      </div>
      <div class="modal-actions"><button type="button" class="button button-primary" data-action="close-modal">明白了 ${icon('check')}</button></div>
    `);
  }

  function archiveModalHtml() {
    const tab = archiveTab;
    const summary = `<div class="archive-summary"><span>已见题目 <b>${seenCount()} / ${QUESTIONS.length}</b></span><span>历史作答 <b>${profile.totalAnswered}</b></span><span>历史正确率 <b>${profile.totalAnswered ? Math.round((profile.totalCorrect / profile.totalAnswered) * 100) + '%' : '—'}</b></span><span>通关 <b>${profile.completedRuns}</b></span></div>`;
    let body = '';
    if (tab === 'stats') {
      body = `<div class="archive-list">
        <div class="archive-row"><span class="archive-mark" style="border-color:var(--line-strong);background:rgba(46,230,192,.1)"></span><div class="archive-copy"><strong>最高分</strong><span>${formatInt(profile.bestScore || 0)}</span></div></div>
        <div class="archive-row"><span class="archive-mark" style="border-color:var(--line-strong);background:rgba(46,230,192,.1)"></span><div class="archive-copy"><strong>历史作答 / 正确</strong><span>${profile.totalAnswered} / ${profile.totalCorrect}</span></div></div>
        <div class="archive-row"><span class="archive-mark" style="border-color:var(--line-strong);background:rgba(46,230,192,.1)"></span><div class="archive-copy"><strong>错影档案</strong><span>${archiveCount()} 道题会在下一局抽取时占一半权重</span></div></div>
        <div class="archive-row"><span class="archive-mark" style="border-color:var(--gold);background:rgba(230,198,122,.12)"></span><div class="archive-copy"><strong>存疑记录</strong><span>${profile.disputes.length} 条 · 只记录，不影响本局计分</span></div></div>
      </div>`;
    } else {
      const entries = Object.entries(profile.archive)
        .map(([qid, a]) => ({ q: QMAP[qid], a }))
        .filter(x => x.q)
        .sort((a, b) => (b.a.count - a.a.count) || ((b.a.lastAt || 0) - (a.a.lastAt || 0)));
      body = entries.length
        ? `<div class="archive-list">${entries.map(({ q, a }) => `<div class="archive-row">
            <span class="archive-mark" aria-hidden="true"></span>
            <div class="archive-copy"><strong>${esc(stripMarkup(q.stem).slice(0, 52))}${stripMarkup(q.stem).length > 52 ? '…' : ''}</strong><span>${esc(LAYER_INFO[q.chapter].name)} · 第 ${q.sourceNumber} 题 · 正确答案：<b>${rich(q.correctText)}</b> · ${esc(q.knowledge)}</span></div>
            <span class="archive-count">×${a.count}</span>
          </div>`).join('')}</div>`
        : '<div class="archive-empty">错影档案还是空的。答错的题目会在局末写进这里，并在下一次抽题时占一半权重。</div>';
    }
    return modalShell('错影档案', '答错过的题，会以一半的权重再次出现', `
      ${summary}
      <div class="archive-tabs">
        <button type="button" class="archive-tab ${tab === 'mistakes' ? 'is-active' : ''}" data-action="archive-tab" data-tab="mistakes">错影清单</button>
        <button type="button" class="archive-tab ${tab === 'stats' ? 'is-active' : ''}" data-action="archive-tab" data-tab="stats">长线统计</button>
      </div>
      ${body}
      <div class="modal-actions"><button type="button" class="button button-ghost" data-action="close-modal">返回</button><button type="button" class="button button-primary" data-action="close-modal">关 闭</button></div>
    `);
  }

  function renderModal() {
    if (!modal) {
      modalRoot.classList.remove('is-open');
      modalRoot.setAttribute('aria-hidden', 'true');
      modalRoot.innerHTML = '';
      if (modalPreviouslyFocused && modalPreviouslyFocused.isConnected) modalPreviouslyFocused.focus({ preventScroll: true });
      modalPreviouslyFocused = null;
      return;
    }
    if (!modalPreviouslyFocused) modalPreviouslyFocused = document.activeElement;
    let html = '';
    if (modal.type === 'pause') html = pauseModalHtml();
    else if (modal.type === 'card') html = cardModalHtml();
    else if (modal.type === 'archive') html = archiveModalHtml();
    else if (modal.type === 'help') html = helpModalHtml();
    else if (modal.type === 'confirm-new') html = confirmNewHtml();
    else if (modal.type === 'confirm-abandon') html = confirmAbandonHtml();
    else if (modal.type === 'image') html = imageModalHtml();
    if (!html) {
      modal = null;
      renderModal();
      return;
    }
    modalRoot.innerHTML = html;
    modalRoot.classList.add('is-open');
    modalRoot.setAttribute('aria-hidden', 'false');
    const panel = $('.modal-panel', modalRoot);
    if (panel) {
      const focusable = $('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])', panel);
      (focusable || panel).focus({ preventScroll: true });
    }
  }

  function openModal(next) {
    if (!next) {
      closeModal();
      return;
    }
    modal = next;
    renderModal();
  }

  function closeModal() {
    if (!modal) return;
    modal = null;
    cardPreviewUid = null;
    renderModal();
  }

  function toast(message, tone = '') {
    if (!toastRoot) return;
    const el = document.createElement('div');
    el.className = 'toast' + (tone ? ` is-${tone}` : '');
    el.textContent = message;
    toastRoot.appendChild(el);
    while (toastRoot.children.length > 3) {
      toastRoot.firstElementChild.remove();
    }
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 280);
    }, 2300);
  }

  /* ── Rendering ─────────────────────────────────────────────── */

  function renderScreen(opts = {}) {
    if (!appNode) return;
    const preserveScroll = !!opts.preserveScroll;
    const scrollEl = preserveScroll ? $('.play-scroll') : null;
    const scrollTop = scrollEl ? scrollEl.scrollTop : (preserveScroll ? window.scrollY : 0);
    const feedbackScroll = opts.feedbackScroll;

    if (scene) {
      if (screen === 'title') scene.setMode('title');
      else if (screen === 'results') scene.setMode('results', currentLayerNumber(), 1);
      else scene.setMode('layer', currentLayerNumber(), layerProgress());
    }

    let html;
    if (screen === 'title') html = titleHtml();
    else if (screen === 'results') html = resultsHtml();
    else html = gameHtml({ quiet: !!opts.quiet });

    appNode.dataset.screen = screen;
    document.body.dataset.screen = screen;
    if (toastRoot && (screen === 'results' || screen === 'title')) toastRoot.innerHTML = '';
    appNode.innerHTML = html;

    if (preserveScroll) {
      if (screen === 'title') window.scrollTo(0, scrollTop);
      else {
        const newScroll = $('.play-scroll');
        if (newScroll) newScroll.scrollTop = scrollTop;
      }
    } else {
      window.scrollTo(0, 0);
    }
    if (feedbackScroll) {
      requestAnimationFrame(() => {
        const sheet = $('.feedback-sheet');
        if (sheet) sheet.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
    updateTimerDom();
    updateFeedbackControls();
    syncLive();
    if (scene && screen === 'title') scene.setMode('title');
  }

  function updateTimerDom() {
    if (!run || !run.active) return;
    const dock = $('[data-timer]');
    if (!dock) return;
    const active = run.active;
    const remaining = Math.max(0, active.remaining);
    const pct = clamp((remaining / active.timeLimit) * 100, 0, 100);
    const fill = $('[data-timer-fill]', dock);
    const num = $('[data-timer-num]', dock);
    if (fill) fill.style.width = pct.toFixed(2) + '%';
    if (num) num.textContent = remaining.toFixed(1) + 's';
    dock.classList.toggle('is-low', remaining <= 8);
    dock.classList.toggle('is-locked', run.phase === 'feedback');
    dock.setAttribute('aria-valuenow', String(Math.ceil(remaining)));
  }

  function updateFeedbackControls() {
    const btn = $('[data-action="continue-feedback"]');
    if (!btn || !run || run.phase !== 'feedback') return;
    const fb = run.feedback;
    const ready = !modal && !hasPending() && !document.hidden && (!fb.unlockAt || Date.now() >= fb.unlockAt);
    btn.disabled = !ready;
  }

  /* ── Actions ───────────────────────────────────────────────── */

  function handleAction(action, el, event) {
    if (!action) return;
    Sound.ensure();
    switch (action) {
      case 'select-layer': {
        const value = Number(el.dataset.layer);
        if (value >= 1 && value <= 6) {
          ui.selectedStart = value;
          profile.settings.selectedStart = value;
          saveState();
          renderScreen({ preserveScroll: true, quiet: true });
          Sound.play('click');
        }
        break;
      }
      case 'start-mode': {
        const mode = el.dataset.mode;
        if (!MODES[mode] || !modeAvailable(mode, ui.selectedStart)) return;
        Sound.play('click');
        requestStartMode(mode);
        break;
      }
      case 'continue-run': {
        closeModal();
        continueSavedRun();
        break;
      }
      case 'open-archive': {
        archiveTab = 'mistakes';
        openModal({ type: 'archive' });
        Sound.play('click');
        break;
      }
      case 'open-help': {
        openModal({ type: 'help' });
        Sound.play('click');
        break;
      }
      case 'toggle-sound': {
        profile.settings.sound = !profile.settings.sound;
        Sound.enabled = profile.settings.sound;
        if (Sound.enabled) Sound.play('click');
        saveState();
        updateSoundButtons();
        break;
      }
      case 'open-pause': {
        if (screen === 'game' && run) {
          openModal({ type: 'pause' });
          Sound.play('click');
        }
        break;
      }
      case 'close-modal': {
        closeModal();
        break;
      }
      case 'pause-resume': {
        closeModal();
        Sound.play('click');
        break;
      }
      case 'pause-title': {
        closeModal();
        returnToTitle();
        break;
      }
      case 'pause-abandon': {
        openModal({ type: 'confirm-abandon' });
        break;
      }
      case 'confirm-abandon': {
        closeModal();
        returnToTitle({ abandon: true });
        break;
      }
      case 'confirm-new': {
        if (!pendingNew) { closeModal(); break; }
        const pending = pendingNew;
        pendingNew = null;
        closeModal();
        startNewRun(pending.mode, pending.start, true);
        break;
      }
      case 'intro-enter': {
        if (run && run.phase === 'intro') {
          run.introUntil = 0;
          startGate(0);
          Sound.play('click');
        }
        break;
      }
      case 'choose-single': {
        submitSingle(Number(el.dataset.pos));
        break;
      }
      case 'choose-judge': {
        submitJudge(el.dataset.value);
        break;
      }
      case 'fill-word': {
        onWordClick(el.dataset.word);
        break;
      }
      case 'fill-blank': {
        onBlankClick(Number(el.dataset.blank));
        break;
      }
      case 'submit-fill': {
        submitFill();
        break;
      }
      case 'continue-feedback': {
        if (run && run.phase === 'feedback') {
          if (hasPending() || modal) return;
          if (run.feedback && run.feedback.unlockAt && Date.now() < run.feedback.unlockAt) return;
          advanceAfterFeedback();
        }
        break;
      }
      case 'dispute': {
        if (run && run.feedback) {
          run.feedback.disputed = true;
          run.disputes.push({ qid: run.feedback.qid, at: Date.now() });
          profile.disputes.push({ qid: run.feedback.qid, at: Date.now() });
          saveState();
          renderScreen({ quiet: true, preserveScroll: true });
          toast('已记录为存疑题 · 本次计分不受影响', 'gold');
        }
        break;
      }
      case 'card': {
        const uid = el.dataset.uid;
        if (hasPending()) {
          toast('手牌已满，先弃置一张手牌。', 'warn');
          break;
        }
        const card = run && run.cards.find(c => c.uid === uid);
        if (card) setCardModal(uid);
        break;
      }
      case 'zoom-image': {
        if (run && run.active && QMAP[run.active.qid] && QMAP[run.active.qid].imageData) {
          openModal({ type: 'image', qid: run.active.qid });
          Sound.play('click');
        }
        break;
      }
      case 'discard-card': {
        discardCard(el.dataset.uid);
        break;
      }
      case 'use-card': {
        tryUseCard(el.dataset.uid);
        break;
      }
      case 'organize-purify': {
        organizePurify(el.dataset.shadow);
        break;
      }
      case 'enter-boss': {
        enterBossIntro();
        break;
      }
      case 'boss-start': {
        startBossFight();
        break;
      }
      case 'next-layer': {
        nextLayer();
        break;
      }
      case 'finish-run': {
        if (run && run.phase === 'layerClear' && !hasPending()) finalizeResults(true);
        break;
      }
      case 'retry-layer': {
        retryLayer();
        break;
      }
      case 'new-run-again': {
        newRunAgain();
        break;
      }
      case 'return-title': {
        returnToTitle();
        break;
      }
      case 'archive-tab': {
        archiveTab = el.dataset.tab === 'stats' ? 'stats' : 'mistakes';
        renderModal();
        Sound.play('click');
        break;
      }
      case 'noop':
        break;
      default:
        break;
    }
  }

  function handleClick(event) {
    if (event.target === modalRoot) {
      if (modal && modal.type !== 'confirm-new' && modal.type !== 'confirm-abandon') closeModal();
      return;
    }
    const el = event.target.closest('[data-action]');
    if (!el) return;
    if (el.disabled) return;
    event.preventDefault();
    handleAction(el.dataset.action, el, event);
  }

  function onWordClick(wordId) {
    if (!run || run.phase !== 'question' || !run.active) return;
    const active = run.active;
    if (active.answered) return;
    const emptyIndexes = active.placed.map((id, i) => (id ? -1 : i)).filter(i => i >= 0);
    if (!emptyIndexes.length) {
      toast('所有空位都已填满。', '');
      return;
    }
    if (active.selectedWordId === wordId) {
      active.selectedWordId = null;
      renderScreen({ quiet: true, preserveScroll: true });
      Sound.play('click');
      return;
    }
    active.selectedWordId = wordId;
    renderScreen({ quiet: true, preserveScroll: true });
    Sound.play('click');
  }

  function onBlankClick(index) {
    if (!run || run.phase !== 'question' || !run.active) return;
    const active = run.active;
    if (active.answered) return;
    if (active.placed[index]) {
      unplaceWord(index);
      return;
    }
    if (!active.selectedWordId) {
      toast('先点一张词卡，再放进空位。', '');
      return;
    }
    placeWord(active.selectedWordId, index);
  }

  function placeWord(wordId, index) {
    if (!run || run.phase !== 'question' || !run.active) return;
    const active = run.active;
    if (!active.words.some(w => w.id === wordId)) return;
    if (active.placed.includes(wordId)) return;
    if (active.placed[index]) {
      // Return the old word to the tray, then place the new one.
      active.placed[index] = wordId;
    } else {
      active.placed[index] = wordId;
    }
    active.selectedWordId = null;
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    Sound.play('click');
  }

  function unplaceWord(index) {
    if (!run || run.phase !== 'question' || !run.active) return;
    run.active.placed[index] = null;
    run.active.selectedWordId = null;
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    Sound.play('click');
  }

  function updateSoundButtons() {
    $$('[data-action="toggle-sound"]').forEach(btn => {
      btn.innerHTML = icon(profile.settings.sound ? 'soundOn' : 'soundOff');
      const label = profile.settings.sound ? '关闭音效' : '开启音效';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    });
  }

  /* ── Keyboard / pointer ────────────────────────────────────── */

  function handleKeydown(event) {
    const key = event.key;
    if (key === 'Tab' && modal) {
      const focusables = $$('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])', modalRoot)
        .filter(el => el.offsetParent !== null);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (key === 'Escape') {
      if (modal) {
        event.preventDefault();
        if (modal.type !== 'confirm-new' && modal.type !== 'confirm-abandon') closeModal();
        else {
          pendingNew = null;
          closeModal();
        }
        return;
      }
      if (screen === 'game' && run) {
        event.preventDefault();
        openModal({ type: 'pause' });
        Sound.play('click');
      }
      return;
    }
    if (modal) {
      if (key === 'Enter' && (modal.type === 'confirm-new' || modal.type === 'confirm-abandon') && document.activeElement && document.activeElement.dataset.action) {
        // Let focused button activate natively.
      }
      return;
    }
    if (screen === 'title') {
      return;
    }
    if (screen === 'results') {
      if (key === 'Enter') {
        const primary = $('.result-actions .button-primary');
        if (primary) primary.click();
      }
      return;
    }
    if (!run) return;
    if (event.repeat) return;

    if (run.phase === 'intro') {
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        startGate(0);
      }
      return;
    }
    if (run.phase === 'feedback') {
      if (key === 'Enter' || key === ' ') {
        if (hasPending()) return;
        if (run.feedback && run.feedback.unlockAt && Date.now() < run.feedback.unlockAt) return;
        event.preventDefault();
        advanceAfterFeedback();
      }
      return;
    }
    if (run.phase === 'bossIntro') {
      if (key === 'Enter' || key === ' ') {
        if (hasPending()) return;
        event.preventDefault();
        startBossFight();
      }
      return;
    }
    if (run.phase === 'layerClear') {
      if (key === 'Enter') {
        if (hasPending()) return;
        event.preventDefault();
        nextLayer();
      }
      return;
    }
    if (run.phase !== 'question') return;
    const q = currentQuestion();
    if (!q) return;
    if (key === ' ') {
      event.preventDefault();
      useFirstCard();
      return;
    }
    if (q.type === 'single' && ['1', '2', '3', '4'].includes(key)) {
      event.preventDefault();
      submitSingle(Number(key) - 1);
      return;
    }
    if (q.type === 'judge') {
      if (key === '1' || key === 'ArrowLeft') { event.preventDefault(); submitJudge('对'); return; }
      if (key === '2' || key === 'ArrowRight') { event.preventDefault(); submitJudge('错'); return; }
    }
    if (q.type === 'blank' && key === 'Enter') {
      event.preventDefault();
      submitFill();
    }
  }

  function handleDragStart(event) {
    const card = event.target.closest('.word-card');
    if (!card) return;
    if (!run || run.phase !== 'question' || !run.active || run.active.answered) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData('text/plain', card.dataset.word || '');
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('is-dragging');
  }

  function handleDragEnd(event) {
    const card = event.target.closest('.word-card');
    if (card) card.classList.remove('is-dragging');
  }

  function handleDragOver(event) {
    const blank = event.target.closest('[data-blank]');
    if (!blank) return;
    if (!run || run.phase !== 'question') return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  function handleDrop(event) {
    const blank = event.target.closest('[data-blank]');
    if (!blank) return;
    event.preventDefault();
    const wordId = event.dataTransfer.getData('text/plain');
    if (!wordId) return;
    placeWord(wordId, Number(blank.dataset.blank));
  }

  /* ── Main loop ─────────────────────────────────────────────── */

  function tick(now) {
    const dt = Math.min(0.25, (now - lastFrame) / 1000);
    lastFrame = now;
    if (screen === 'game' && run) {
      if (run.phase === 'question' && run.active && !isBlocked()) {
        run.active.remaining = Math.max(0, run.active.remaining - dt);
        updateTimerDom();
        if (run.active.remaining <= 0) {
          timeoutCurrent();
        } else if (now - lastTimerSave > 1800) {
          lastTimerSave = now;
          saveState();
        }
      }
      if (run.phase === 'intro' && run.introUntil && Date.now() >= run.introUntil && !modal) {
        startGate(0);
      }
      if (run.phase === 'feedback' && run.feedback) {
        updateFeedbackControls();
        if (run.feedback.autoAt && Date.now() >= run.feedback.autoAt && !modal && !hasPending() && !document.hidden) {
          advanceAfterFeedback();
        }
      }
    }
    requestAnimationFrame(tick);
  }

  function visibilityChanged() {
    if (document.hidden) {
      if (screen === 'game' && run) saveState();
      if (Sound.ctx && Sound.ctx.state === 'running') Sound.ctx.suspend().catch(() => {});
    } else {
      lastFrame = performance.now();
      if (Sound.enabled) Sound.ensure();
    }
  }

  /* ── Boot / debug ──────────────────────────────────────────── */

  function debugSnapshot() {
    if (!run) return { screen, run: null };
    return {
      screen,
      mode: run.mode,
      phase: run.phase,
      hp: run.hp,
      shield: run.shield,
      score: run.score,
      layerPos: run.layerPos,
      layer: run.layer && run.layer.chapter,
      gatesDone: run.layer && run.layer.gatesDone,
      cards: run.cards.map(c => ({ type: c.type, uid: c.uid })),
      pending: run.pendingCards.map(c => c.type),
      shadows: run.shadows.map(s => ({ qid: s.qid, uid: s.uid })),
      boss: run.layer && run.layer.boss ? { hp: run.layer.boss.hp, maxHp: run.layer.boss.maxHp, attack: run.layer.boss.attack, round: run.layer.boss.round, peeled: run.layer.boss.peeled.length } : null,
      active: run.active ? {
        qid: run.active.qid,
        type: QMAP[run.active.qid] ? QMAP[run.active.qid].type : null,
        stage: run.active.stage,
        remaining: run.active.remaining,
        timeLimit: run.active.timeLimit,
        disabled: run.active.disabled,
        order: run.active.order,
        pollution: run.active.pollution,
        usedTime: run.active.usedTime,
        answered: run.active.answered,
      } : null,
      feedback: run.feedback ? {
        qid: run.feedback.qid,
        correct: run.feedback.correct,
        autoAt: run.feedback.autoAt,
        unlockAt: run.feedback.unlockAt,
        failed: run.feedback.failed,
      } : null,
      final: run.final,
    };
  }

  function debugCorrect() {
    if (!run || run.phase !== 'question' || !run.active) return false;
    const q = currentQuestion();
    if (!q) return false;
    if (q.type === 'single') {
      const correctSource = q.answer.charCodeAt(0) - 65;
      const pos = run.active.order.indexOf(correctSource);
      submitSingle(pos);
      return true;
    }
    if (q.type === 'judge') {
      submitJudge(q.answer);
      return true;
    }
    const used = new Set();
    for (let i = 0; i < q.blanks.length; i++) {
      const target = q.blanks[i].answer;
      const word = run.active.words.find(w => w.text === target && !used.has(w.id));
      if (!word) return false;
      run.active.placed[i] = word.id;
      used.add(word.id);
    }
    submitFill();
    return true;
  }

  function debugWrong() {
    if (!run || run.phase !== 'question' || !run.active) return false;
    const q = currentQuestion();
    if (!q) return false;
    const active = run.active;
    if (q.type === 'single') {
      const positions = wrongDisplayPositions(active, q).filter(pos => !active.disabled.includes(pos));
      if (positions.length) {
        active.selected = {
          kind: 'single',
          pos: positions[0],
          sourceIndex: active.order[positions[0]],
          text: q.options[active.order[positions[0]]].text,
        };
        resolveCurrent(false, {});
        return true;
      }
      return false;
    }
    if (q.type === 'judge') {
      active.selected = { kind: 'judge', value: q.answer === '对' ? '错' : '对' };
      resolveCurrent(false, {});
      return true;
    }
    const used = new Set();
    for (let i = 0; i < q.blanks.length; i++) {
      let word = active.words.find(w => !used.has(w.id) && w.correctFor == null);
      if (!word) word = active.words.find(w => w.text !== q.blanks[i].answer && !used.has(w.id));
      if (!word) return false;
      active.placed[i] = word.id;
      used.add(word.id);
    }
    active.selected = {
      kind: 'blank',
      values: active.placed.map(id => (active.words.find(w => w.id === id) || {}).text || ''),
      correct: false,
    };
    resolveCurrent(false, {});
    return true;
  }

  function debugContinue(force = true) {
    if (run && run.phase === 'feedback') {
      if (hasPending()) return false;
      if (run.feedback && run.feedback.unlockAt) run.feedback.unlockAt = 0;
      advanceAfterFeedback(force);
      return true;
    }
    return false;
  }

  function debugUseCard(type) {
    if (!run) return false;
    const card = normalCards().find(c => c.type === type);
    if (!card) return false;
    return tryUseCard(card.uid);
  }

  function debugDiscard() {
    if (!hasPending()) return false;
    const card = normalCards()[0];
    if (!card) return false;
    return discardCard(card.uid);
  }

  function debugDiscardType(type) {
    if (!hasPending()) return false;
    const card = normalCards().find(c => c.type === type);
    if (!card) return false;
    return discardCard(card.uid);
  }

  function debugAddCards(type, count = 1) {
    if (!run) return false;
    for (let i = 0; i < count; i++) {
      const c = makeCard(type || 'time', currentQuestion() || QUESTIONS[0]);
      acquireCard(c);
    }
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    return true;
  }

  function debugSetHand(types) {
    if (!run) return false;
    run.cards = [];
    run.pendingCards = [];
    for (const type of (types || [])) {
      if (!CARD_DEFS[type]) continue;
      run.cards.push(makeCard(type, currentQuestion() || QUESTIONS[0]));
    }
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    return true;
  }

  function debugForceHp(value) {
    if (!run) return;
    run.hp = clamp(Number(value) || 0, 0, CONFIG.maxHp);
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
  }

  function debugForceShield(value) {
    if (!run) return;
    run.shield = clamp(Number(value) || 0, 0, CONFIG.maxShield);
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
  }

  function debugForceBossHp(value) {
    if (!run || !run.layer || !run.layer.boss) return false;
    run.layer.boss.hp = clamp(Number(value) || 0, 0, run.layer.boss.maxHp);
    saveState();
    renderScreen({ quiet: true, preserveScroll: true });
    return true;
  }

  function debugStart(mode, start) {
    run = null;
    screen = 'game';
    startNewRun(mode, start, true);
  }

  function debugChooseOrganize(index = 0) {
    if (!run || run.phase !== 'organize') return false;
    if (hasPending()) return false;
    const sh = run.shadows[index];
    if (!sh) return false;
    organizePurify(sh.uid);
    return true;
  }

  function debugForceQuestion(qid) {
    if (!run || !QMAP[qid]) return false;
    if (hasPending()) return false;
    run.active = null;
    run.feedback = null;
    prepareActive(QMAP[qid], 'gate', { gateIndex: run.layer.gatesDone || 0 });
    run.phase = 'question';
    saveState();
    renderScreen();
    return true;
  }

  function installDebug() {
    window.Abyss = {
      version: '2.0',
      snapshot: debugSnapshot,
      debug: {
        start: debugStart,
        correct: debugCorrect,
        wrong: debugWrong,
        timeout() { if (run && run.phase === 'question') { timeoutCurrent(); return true; } return false; },
        continue: debugContinue,
        useCard: debugUseCard,
        useFirstCard() { useFirstCard(); },
        discard: debugDiscard,
        discardType: debugDiscardType,
        addCards: debugAddCards,
        setHand: debugSetHand,
        forceHp: debugForceHp,
        forceShield: debugForceShield,
        forceBossHp: debugForceBossHp,
        organizeChoose: debugChooseOrganize,
        forceQuestion: debugForceQuestion,
        save: () => saveState(),
        getRun: () => run ? clone(run) : null,
        getProfile: () => clone(profile),
        getQuestions: () => QUESTION_META,
        clearStorage() { try { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(LIVE_KEY); } catch (e) {} window.location.reload(); },
      },
    };
  }

  const QUESTION_META = { total: QUESTIONS.length, byType: BANK.meta ? BANK.meta.byType : null, byChapter: BANK.meta ? BANK.meta.byChapter : null };

  function boot() {
    appNode = $('#app');
    modalRoot = $('#modal-root');
    toastRoot = $('#toast-root');
    Sound.enabled = true;
    profile = defaultProfile();
    run = null;
    loadState();
    Sound.enabled = profile.settings.sound !== false;
    ui.selectedStart = profile.settings.selectedStart || 1;
    archiveTab = 'mistakes';
    if (window.AbyssScene) {
      const canvas = $('#abyss-canvas');
      if (canvas) scene = new window.AbyssScene(canvas);
    }

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('dragend', handleDragEnd);
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('drop', handleDrop);
    document.addEventListener('visibilitychange', visibilityChanged);

    document.addEventListener('pointerdown', event => {
      if (event.target.closest('[data-action]')) Sound.ensure();
    }, { passive: true });

    const live = liveFlag();
    if (run && live) {
      screen = run.phase === 'results' ? 'results' : 'game';
      if (run.phase === 'results') {
        // results are restored exactly; stats and archive were saved.
      } else {
        resumeRunTiming();
      }
    } else {
      screen = 'title';
      if (run) run.phase = run.phase === 'results' ? 'results' : run.phase;
    }

    installDebug();
    renderScreen();
    if (run && live && run.phase !== 'results') {
      toast(`已恢复：${runProgressLabel()}`.trim(), '');
    }
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
