// Systems Rebellion 〜CROWN & BLOOD〜 ルールエンジン(ルール案 v0.2)
// DOMに触らない。ブラウザでは window.SR、Nodeでは require で使う。
(function (root) {
  'use strict';

  // ---- カード定義 ----
  const CARDS = {
    7: { n: 7, color: '#c9a23a', day: { id: 'king', name: '王', short: '効果なし', text: '効果なし。' },
         night: { id: 'tyrant', name: '暴君', short: '勝ったら：勲章+1／平民に負ける', text: '勝ったら、勲章をもう1つ得る。相手が平民なら負ける。' } },
    6: { n: 6, color: '#4a6fa5', day: { id: 'knight', name: '騎士', short: '相手が夜側で勝ったら：勲章+1', text: '相手が夜側で、勝ったら、勲章をもう1つ得る。' },
         night: { id: 'executioner', name: '処刑人', short: '相手が昼側で勝ったら：勲章+1', text: '相手が昼側で、勝ったら、勲章をもう1つ得る。' } },
    5: { n: 5, color: '#cfc4a6', day: { id: 'priest', name: '僧侶', short: '返り血−1(なければ勲章+1)', text: '返り血を1つ捨てる。返り血がなければ、代わりに勲章を1つ得る。' },
         night: { id: 'torturer', name: '拷問官', short: '勝ったら：相手の勲章を1つ奪う', text: '勝ったら、相手の勲章を1つ奪う。' } },
    4: { n: 4, color: '#7a4a8f', day: { id: 'bishop', name: '司教', short: '場の夜側1枚を昼側に反転', text: '場の夜側のカード1枚を、昼側に反転する。' },
         night: { id: 'accuser', name: '告発者', short: '返り血は相手が受ける', text: 'このカードで受ける返り血は、相手が受ける。' } },
    3: { n: 3, color: '#3f8f86', day: { id: 'doctor', name: '医師', short: '相手の効果を無効', text: '相手のカードの効果を無効にする。' },
         night: { id: 'anatomist', name: '解剖医', short: '返り血−1で：数値5', text: '勝負の前に返り血を1つ捨ててもよい。捨てたら数値を5にする。' } },
    2: { n: 2, color: '#8a8580', day: { id: 'sinner', name: '罪人', short: '勲章+1・返り血+1', text: '勝ち負けに関係なく、勲章を1つ得て、返り血を1つ受ける。' },
         night: { id: 'martyr', name: '殉教者', short: '勝った方：勲章の代わりに返り血+2', text: '勝った方は、勲章を得る代わりに返り血を2つ受ける。' } },
    1: { n: 1, color: '#5d7d43', day: { id: 'commoner', name: '平民', short: '相手が暴君なら勝つ', text: '相手が暴君なら勝つ。' },
         night: { id: 'agitator', name: '先導者', short: '相手が昼側なら：相手の勲章を1つ奪う', text: '相手が昼側なら、勝ち負けに関係なく、相手の勲章を1つ奪う。' } },
  };
  const ROUNDS = 7;
  const ERA = {
    night: { name: '血塗られた戴冠式', value: 1 },
    day: { name: '暗黒の粛清', value: -1 },
    even: { name: '均衡', value: 0 },
  };

  function face(n, side) { return CARDS[n][side]; }
  function other(p) { return 1 - p; }
  function flipSide(s) { return s === 'day' ? 'night' : 'day'; }

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 再現できる乱数(シード付き)
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s += 0x6D2B79F5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- ゲームの状態 ----
  function newGame(opts, rng) {
    opts = Object.assign({ startMedals: 1, handSize: 2 }, opts || {});
    rng = rng || Math.random;
    const players = [0, 1].map(() => {
      const deck = shuffle([1, 2, 3, 4, 5, 6, 7], rng);
      const hand = deck.splice(0, opts.handSize);
      return { deck, hand, medals: opts.startMedals, blood: 0, rebels: 0 };
    });
    return {
      opts, rng, round: 1, players,
      hist: [], // {n, side, owner, round}
      cur: null,
      over: false,
      final: null,
    };
  }

  function startRound(g) {
    g.cur = { card: [null, null], coin: [null, null], side: [null, null], rebel: [false, false], anat: [false, false] };
  }

  function playCard(g, p, handIdx) {
    if (!g.cur) startRound(g);
    const hand = g.players[p].hand;
    g.cur.card[p] = hand.splice(handIdx, 1)[0];
  }

  function tossCoins(g) {
    for (const p of [0, 1]) {
      g.cur.coin[p] = g.rng() < 0.5 ? 'day' : 'night';
      g.cur.side[p] = g.cur.coin[p];
    }
  }

  // 反逆：勲章1を払って上下反転
  function applyRebels(g, wants) {
    const done = [false, false];
    for (const p of [0, 1]) {
      if (wants[p] && g.players[p].medals > 0) {
        g.players[p].medals -= 1;
        g.players[p].rebels += 1;
        g.cur.side[p] = flipSide(g.cur.side[p]);
        done[p] = true;
      }
    }
    g.cur.rebel = done;
    return done;
  }

  function canAnatomist(g, p) {
    return g.cur.card[p] === 3 && g.cur.side[p] === 'night' && g.players[p].blood >= 1;
  }

  function countEra(hist) {
    let day = 0, night = 0;
    for (const h of hist) { if (h.side === 'day') day++; else night++; }
    return { day, night };
  }

  function eraOf(c) {
    if (c.night > c.day) return 'night';
    if (c.day > c.night) return 'day';
    return 'even';
  }

  // ---- 1ラウンドの結果計算(状態を変えない) ----
  // ctx: { card:[n,n], side:[s,s], anat:[b,b], medals:[m,m], blood:[b,b], hist:[...] }
  function computeOutcome(ctx) {
    const { card, side } = ctx;
    const ev = []; // {p, t}
    const fid = [face(card[0], side[0]).id, face(card[1], side[1]).id];
    const nul = [fid[1] === 'doctor', fid[0] === 'doctor']; // 相手が医師なら自分の効果は無効
    const val = [card[0], card[1]];
    const medalGain = [0, 0], bloodGain = [0, 0];

    // ① 解剖医(医師でも無効にできない)
    for (const p of [0, 1]) {
      if (fid[p] === 'anatomist' && ctx.anat[p] && ctx.blood[p] >= 1) {
        val[p] = 5; bloodGain[p] -= 1;
        ev.push({ p, t: '解剖医：返り血を1つ捨てて、数値を5にした' });
      }
    }
    for (const p of [0, 1]) {
      if (nul[p]) ev.push({ p, t: '効果は医師に無効にされた' });
    }

    // ② 勝負
    let winner = null;
    for (const p of [0, 1]) {
      const q = other(p);
      if (fid[p] === 'commoner' && fid[q] === 'tyrant' && !nul[p]) { winner = p; ev.push({ p, t: '平民：相手が暴君なので勝った' }); }
    }
    if (winner === null) {
      if (val[0] > val[1]) winner = 0; else if (val[1] > val[0]) winner = 1;
    }
    if (winner !== null) medalGain[winner] += 1;

    // ④ 効果
    const steal = [false, false];
    for (const p of [0, 1]) {
      if (nul[p]) continue;
      const q = other(p), win = winner === p;
      switch (fid[p]) {
        case 'tyrant': if (win) { medalGain[p] += 1; ev.push({ p, t: '暴君：勲章をもう1つ得た' }); } break;
        case 'knight': if (win && side[q] === 'night') { medalGain[p] += 1; ev.push({ p, t: '騎士：相手が夜側なので、勲章をもう1つ得た' }); } break;
        case 'executioner': if (win && side[q] === 'day') { medalGain[p] += 1; ev.push({ p, t: '処刑人：相手が昼側なので、勲章をもう1つ得た' }); } break;
        case 'priest':
          if (ctx.blood[p] + bloodGain[p] > 0) { bloodGain[p] -= 1; ev.push({ p, t: '僧侶：返り血を1つ捨てた' }); }
          else { medalGain[p] += 1; ev.push({ p, t: '僧侶：返り血がないので、勲章を1つ得た' }); }
          break;
        case 'sinner': medalGain[p] += 1; bloodGain[p] += 1; ev.push({ p, t: '罪人：勲章を1つ得て、返り血を1つ受けた' }); break;
        case 'torturer': if (win) steal[p] = true; break;
      }
    }
    // 殉教者：勝者の勲章をすべて返り血2に
    const martyr = [0, 1].some(p => fid[p] === 'martyr' && !nul[p]);
    if (martyr && winner !== null) {
      const w = winner;
      medalGain[w] = 0; steal[w] = false; bloodGain[w] += 2;
      ev.push({ p: w, t: '殉教者：勝った方は、勲章の代わりに返り血を2つ受けた' });
    }
    // 拷問官：奪う
    for (const p of [0, 1]) {
      if (!steal[p]) continue;
      const q = other(p);
      if (ctx.medals[q] + medalGain[q] > 0) { medalGain[q] -= 1; medalGain[p] += 1; ev.push({ p, t: '拷問官：相手の勲章を1つ奪った' }); }
      else ev.push({ p, t: '拷問官：相手に勲章がなく、奪えなかった' });
    }
    // 先導者：相手が昼側なら、勝ち負けに関係なく奪う
    for (const p of [0, 1]) {
      const q = other(p);
      if (fid[p] !== 'agitator' || nul[p] || side[q] !== 'day') continue;
      if (ctx.medals[q] + medalGain[q] > 0) { medalGain[q] -= 1; medalGain[p] += 1; ev.push({ p, t: '先導者：相手が昼側なので、勲章を1つ奪った' }); }
      else ev.push({ p, t: '先導者：相手に勲章がなく、奪えなかった' });
    }
    // 夜の返り血(医師でも無効にできない)。告発者は相手へ
    for (const p of [0, 1]) {
      if (side[p] !== 'night') continue;
      if (fid[p] === 'accuser' && !nul[p]) { bloodGain[other(p)] += 1; ev.push({ p, t: '告発者：返り血は相手が受けた' }); }
      else bloodGain[p] += 1;
    }
    // ⑤ 反転
    const flips = [];
    for (const p of [0, 1]) {
      if (nul[p]) continue;
      if (fid[p] === 'bishop') flips.push({ p, from: 'night', to: 'day' });
    }
    return { winner, val, medalGain, bloodGain, flips, ev, fid, nul };
  }

  // 反転の対象を選ぶ(数えるのは全体の昼夜の数だけなので、どれを選んでも結果は同じ)。
  // 相手の新しいカードから優先して選ぶ。自分自身(今出したカード)は除く。
  function pickFlipTarget(hist, p, from, selfEntry) {
    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i];
      if (h === selfEntry || h.side !== from) continue;
      if (h.owner !== p) return h;
    }
    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i];
      if (h !== selfEntry && h.side === from) return h;
    }
    return null;
  }

  function resolve(g) {
    const P = g.players, c = g.cur;
    const out = computeOutcome({
      card: c.card, side: c.side, anat: c.anat,
      medals: [P[0].medals, P[1].medals], blood: [P[0].blood, P[1].blood],
    });
    for (const p of [0, 1]) {
      P[p].medals = Math.max(0, P[p].medals + out.medalGain[p]);
      P[p].blood = Math.max(0, P[p].blood + out.bloodGain[p]);
    }
    const entries = [0, 1].map(p => ({ n: c.card[p], side: c.side[p], owner: p, round: g.round, flipped: false }));
    g.hist.push(entries[0], entries[1]);
    out.flipped = [];
    for (const f of out.flips) {
      const tgt = pickFlipTarget(g.hist, f.p, f.from, entries[f.p]);
      if (tgt) {
        tgt.side = f.to; tgt.flipped = true;
        out.flipped.push({ p: f.p, target: tgt });
        out.ev.push({ p: f.p, t: `${face(c.card[f.p], c.side[f.p]).name}：場の${face(tgt.n, flipSide(f.to)).name}(${tgt.n})を${f.to === 'day' ? '昼側' : '夜側'}に反転した` });
      } else {
        out.ev.push({ p: f.p, t: `${face(c.card[f.p], c.side[f.p]).name}：反転できるカードがない` });
      }
    }
    // 引く
    for (const p of [0, 1]) {
      const pl = P[p];
      if (pl.deck.length) pl.hand.push(pl.deck.shift());
    }
    out.round = g.round;
    out.card = c.card.slice(); out.side = c.side.slice(); out.coin = c.coin.slice(); out.rebel = c.rebel.slice();
    g.last = out;
    g.round += 1;
    g.cur = null;
    if (g.round > ROUNDS) { g.over = true; g.final = finalScore(g); }
    return out;
  }

  function finalScore(g) {
    const c = countEra(g.hist);
    const era = eraOf(c);
    const v = ERA[era].value;
    const score = g.players.map(pl => pl.medals + pl.blood * v);
    let winner = null;
    if (score[0] !== score[1]) winner = score[0] > score[1] ? 0 : 1;
    else if (g.players[0].blood !== g.players[1].blood) winner = g.players[0].blood < g.players[1].blood ? 0 : 1;
    return { era, eraName: ERA[era].name, eraValue: v, count: c, score, winner };
  }

  // ---- CPUの思考 ----
  // 返り血1つの見込みの価値(-1〜+1)。終盤ほど現在の昼夜差で確定に近づく。
  function bloodEstimate(day, night, remaining) {
    const d = night - day;
    if (remaining <= 0) return d > 0 ? 1 : d < 0 ? -1 : 0;
    return Math.tanh(d / (1 + remaining * 0.35)) * 0.9;
  }

  // 結果を自分(p)目線で評価する
  function evalOutcome(g, p, ctx, out, extraCost) {
    const q = other(p);
    const c = countEra(g.hist);
    let day = c.day, night = c.night;
    for (const s of ctx.side) { if (s === 'day') day++; else night++; }
    for (const f of out.flips) {
      // 反転対象があるかだけ見る
      const pool = f.from === 'day' ? day - (ctx.side[f.p] === 'day' ? 1 : 0) : night - (ctx.side[f.p] === 'night' ? 1 : 0);
      if (pool > 0) { if (f.from === 'day') { day--; night++; } else { night--; day++; } }
    }
    const remaining = 14 - (g.hist.length + 2);
    const est = bloodEstimate(day, night, remaining);
    const m = [ctx.medals[0] + out.medalGain[0], ctx.medals[1] + out.medalGain[1]];
    const b = [ctx.blood[0] + out.bloodGain[0], ctx.blood[1] + out.bloodGain[1]];
    // 返り血の今の評価に加え、昼夜の差が自分の返り血に有利かどうかも見る
    return (m[p] - m[q]) + est * (b[p] - b[q]) - (extraCost || 0);
  }

  // 相手の手札の候補(山札＋手札。相手から見えない札全部)
  function unknownPool(g, p) {
    const pl = g.players[other(p)];
    return pl.hand.concat(pl.deck);
  }

  function aiChooseCard(g, p, level) {
    const hand = g.players[p].hand;
    if (level === 'random' || hand.length === 1) return Math.floor(g.rng() * hand.length);
    const q = other(p), P = g.players;
    const pool = unknownPool(g, p);
    let best = -Infinity, bestIdx = 0;
    hand.forEach((n, idx) => {
      let sum = 0, cnt = 0;
      for (const m of pool) {
        for (const s0 of ['day', 'night']) for (const s1 of ['day', 'night']) {
          const card = [], side = [];
          card[p] = n; card[q] = m; side[p] = s0; side[q] = s1;
          const ctx = { card, side, anat: [true, true], medals: [P[0].medals, P[1].medals], blood: [P[0].blood, P[1].blood] };
          const out = computeOutcome(ctx);
          sum += evalOutcome(g, p, ctx, out); cnt++;
        }
      }
      const v = sum / cnt + (g.rng() - 0.5) * 0.15;
      if (v > best) { best = v; bestIdx = idx; }
    });
    return bestIdx;
  }

  // 反逆するか(コインの結果と両者のカードが見えた状態で判断)
  function aiRebel(g, p, level) {
    const P = g.players, q = other(p);
    if (P[p].medals <= 0) return false;
    if (level === 'random' || level === 'never') return false;
    if (level === 'always') return true;
    const c = g.cur;
    const oppRate = P[q].medals > 0 ? 0.3 : 0;
    const score = (mine) => {
      let total = 0;
      for (const theirs of [false, true]) {
        const w = theirs ? oppRate : 1 - oppRate;
        if (w === 0) continue;
        const side = c.side.slice();
        const medals = [P[0].medals, P[1].medals];
        if (mine) { side[p] = flipSide(side[p]); medals[p] -= 1; }
        if (theirs) { side[q] = flipSide(side[q]); medals[q] -= 1; }
        const ctx = { card: c.card, side, anat: [true, true], medals, blood: [P[0].blood, P[1].blood] };
        total += w * evalOutcome(g, p, ctx, computeOutcome(ctx));
      }
      return total;
    };
    return score(true) > score(false) + 0.05;
  }

  function aiAnatomist(g, p) {
    if (!canAnatomist(g, p)) return false;
    const P = g.players, c = g.cur;
    const mk = (use) => {
      const anat = c.anat.slice(); anat[p] = use;
      const ctx = { card: c.card, side: c.side, anat, medals: [P[0].medals, P[1].medals], blood: [P[0].blood, P[1].blood] };
      return evalOutcome(g, p, ctx, computeOutcome(ctx));
    };
    return mk(true) > mk(false);
  }

  // ボット同士で1ゲーム通す(シミュレーション用)
  function playBotGame(opts, levels, rng, stats) {
    const g = newGame(opts, rng);
    while (!g.over) {
      startRound(g);
      const idx = [aiChooseCard(g, 0, levels[0]), aiChooseCard(g, 1, levels[1])];
      playCard(g, 0, idx[0]); playCard(g, 1, idx[1]);
      tossCoins(g);
      const wants = [aiRebel(g, 0, levels[0]), aiRebel(g, 1, levels[1])];
      applyRebels(g, wants);
      g.cur.anat = [aiAnatomist(g, 0), aiAnatomist(g, 1)];
      const out = resolve(g);
      if (stats) recordRound(stats, out);
    }
    return g;
  }

  function recordRound(stats, out) {
    stats.faces = stats.faces || {};
    for (const p of [0, 1]) {
      const f = face(out.card[p], out.side[p]);
      const s = stats.faces[f.id] || (stats.faces[f.id] = { name: f.name, n: out.card[p], side: out.side[p], played: 0, won: 0, medal: 0, blood: 0 });
      s.played++;
      if (out.winner === p) s.won++;
      s.medal += out.medalGain[p] - out.medalGain[1 - p];
      s.blood += out.bloodGain[p];
    }
  }

  function runSimulation(opts, levels, games, seed) {
    const rng = makeRng(seed || 12345);
    const stats = { games, wins: [0, 0], draws: 0, era: { day: 0, night: 0, even: 0 }, rebels: [0, 0], medals: [0, 0], blood: [0, 0], score: [0, 0], faces: {} };
    for (let i = 0; i < games; i++) {
      const g = playBotGame(opts, levels, rng, stats);
      const f = g.final;
      if (f.winner === null) stats.draws++; else stats.wins[f.winner]++;
      stats.era[f.era]++;
      for (const p of [0, 1]) {
        stats.rebels[p] += g.players[p].rebels;
        stats.medals[p] += g.players[p].medals;
        stats.blood[p] += g.players[p].blood;
        stats.score[p] += f.score[p];
      }
    }
    return stats;
  }

  const SR = {
    CARDS, ROUNDS, ERA, face, other, flipSide, makeRng,
    newGame, startRound, playCard, tossCoins, applyRebels, canAnatomist,
    computeOutcome, resolve, finalScore, countEra, eraOf,
    aiChooseCard, aiRebel, aiAnatomist, playBotGame, runSimulation,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SR;
  else root.SR = SR;
})(typeof window !== 'undefined' ? window : this);
