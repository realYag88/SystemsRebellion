// ボット対戦でルールとバランスを確認する
const SR = require('../src/engine.js');
const N = +process.argv[2] || 2000;

function pct(a, b) { return (100 * a / b).toFixed(1) + '%'; }

function report(label, opts, levels) {
  const s = SR.runSimulation(opts, levels, N, 777);
  console.log(`\n== ${label}  (${levels.join(' vs ')}, 開始勲章${opts.startMedals}, 手札${opts.handSize}) ==`);
  console.log(`勝率 P0 ${pct(s.wins[0], N)} / P1 ${pct(s.wins[1], N)} / 引分 ${pct(s.draws, N)}`);
  console.log(`時代 戴冠式 ${pct(s.era.night, N)} / 粛清 ${pct(s.era.day, N)} / 均衡 ${pct(s.era.even, N)}`);
  console.log(`1ゲームあたり 反逆 ${(s.rebels[0] / N).toFixed(2)} / ${(s.rebels[1] / N).toFixed(2)}  勲章 ${(s.medals[0] / N).toFixed(2)}  返り血 ${(s.blood[0] / N).toFixed(2)}  得点 ${(s.score[0] / N).toFixed(2)}`);
  return s;
}

function faceTable(s) {
  const rows = Object.values(s.faces).sort((a, b) => b.n - a.n || (a.side === 'day' ? -1 : 1));
  console.log('\n面        出た回数  勝率   勲章差/回  返り血/回');
  for (const r of rows) {
    console.log(`${(r.n + ' ' + r.name).padEnd(8, '　')} ${String(r.played).padStart(6)}  ${pct(r.won, r.played).padStart(6)}  ${(r.medal / r.played).toFixed(2).padStart(6)}  ${(r.blood / r.played).toFixed(2).padStart(6)}`);
  }
}

const base = { startMedals: 0, handSize: 2 };
const s1 = report('基本(強いCPU同士)', base, ['smart', 'smart']);
faceTable(s1);
report('強い vs ランダム', base, ['smart', 'random']);
report('強い vs 反逆しない', base, ['smart', 'never']);
report('強い vs いつも反逆', base, ['smart', 'always']);
report('開始勲章1', { startMedals: 1, handSize: 2 }, ['smart', 'smart']);
report('手札3枚', { startMedals: 0, handSize: 3 }, ['smart', 'smart']);
