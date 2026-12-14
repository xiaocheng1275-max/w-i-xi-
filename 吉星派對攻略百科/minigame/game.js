// ===== 1. 游戏数据 =====
const MAX_ROUNDS = 10;

// 棋盘：环形路线，每格一种类型
const tileTypes = [
  "start", "blue", "blue", "red", "event", "blue",
  "star", "blue", "red", "blue", "event", "blue",
  "red", "blue", "star", "blue"
];
const tileIcons = { start: "🏁", blue: "+3", red: "-3", star: "⭐", event: "❓" };

// 环形路线在 6x4 网格中的坐标 [行, 列]
const path = [
  [1,1],[1,2],[1,3],[1,4],[1,5],[1,6],
  [2,6],[3,6],[4,6],[4,5],[4,4],[4,3],[4,2],[4,1],
  [3,1],[2,1]
];

const players = [
  { name: "玩家1", icon: "🔴", pos: 0, coins: 10, stars: 0 },
  { name: "玩家2", icon: "🔵", pos: 0, coins: 10, stars: 0 },
  { name: "玩家3", icon: "🟢", pos: 0, coins: 10, stars: 0 },
  { name: "玩家4", icon: "🟡", pos: 0, coins: 10, stars: 0 },
];

let current = 0;
let round = 1;

// ===== 2. 绘制界面 =====
const boardEl = document.getElementById("board");
const rollBtn = document.getElementById("rollBtn");
const diceEl = document.getElementById("dice");

function render() {
  boardEl.innerHTML = "";
  path.forEach(([r, c], i) => {
    const tile = document.createElement("div");
    tile.className = "tile " + tileTypes[i];
    tile.style.gridRow = r;
    tile.style.gridColumn = c;
    tile.innerHTML = tileIcons[tileTypes[i]];
    const here = players.filter(p => p.pos === i).map(p => p.icon).join("");
    tile.innerHTML += `<div class="tokens">${here}</div>`;
    boardEl.appendChild(tile);
  });

  document.getElementById("turn").textContent =
    `第 ${round}/${MAX_ROUNDS} 回合 — 轮到 ${players[current].icon}${players[current].name}`;
  document.getElementById("players").innerHTML = players
    .map(p => `<span class="player-stat">${p.icon} ⭐${p.stars} 🪙${p.coins}</span>`)
    .join("");
}

function log(msg) {
  const el = document.getElementById("log");
  el.innerHTML = `<div>${msg}</div>` + el.innerHTML;
}

// ===== 3. 游戏逻辑 =====
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function takeTurn() {
  rollBtn.disabled = true;
  const p = players[current];

  // 掷骰子动画
  diceEl.classList.add("rolling");
  await sleep(300);
  diceEl.classList.remove("rolling");
  const steps = Math.floor(Math.random() * 6) + 1;
  diceEl.textContent = ["⚀","⚁","⚂","⚃","⚄","⚅"][steps - 1];
  log(`${p.icon}${p.name} 掷出了 ${steps}`);

  // 一步一步移动
  for (let s = 0; s < steps; s++) {
    p.pos = (p.pos + 1) % path.length;
    if (p.pos === 0) { p.coins += 5; log(`${p.name} 经过起点，+5 金币`); }
    render();
    await sleep(250);
  }

  landOn(p);
  nextPlayer();
}

function landOn(p) {
  switch (tileTypes[p.pos]) {
    case "blue":
      p.coins += 3; log(`蓝格！${p.name} +3 金币`); break;
    case "red":
      p.coins = Math.max(0, p.coins - 3); log(`红格！${p.name} -3 金币`); break;
    case "star":
      if (p.coins >= 20) {
        p.coins -= 20; p.stars++; log(`⭐ ${p.name} 花 20 金币买到一颗星星！`);
      } else log(`${p.name} 金币不足 20，买不起星星`);
      break;
    case "event": randomEvent(p); break;
  }
}

function randomEvent(p) {
  const events = [
    () => { p.coins += 10; log(`❓ 天降红包！${p.name} +10 金币`); },
    () => { p.coins = Math.max(0, p.coins - 5); log(`❓ 被偷了！${p.name} -5 金币`); },
    () => {
      const other = players[(current + 1) % players.length];
      [p.pos, other.pos] = [other.pos, p.pos];
      log(`❓ 位置交换！${p.name} 与 ${other.name} 换了位置`);
    },
    () => { p.stars++; log(`❓ 幸运之星！${p.name} 直接获得一颗星星`); },
  ];
  events[Math.floor(Math.random() * events.length)]();
}

function nextPlayer() {
  current++;
  if (current >= players.length) {
    current = 0;
    round++;
  }
  render();
  if (round > MAX_ROUNDS) return endGame();
  rollBtn.disabled = false;
}

function endGame() {
  const ranking = [...players].sort((a, b) => b.stars - a.stars || b.coins - a.coins);
  const w = ranking[0];
  document.getElementById("turn").textContent = `🎉 游戏结束！冠军：${w.icon}${w.name}`;
  log(`🏆 最终排名：` + ranking.map((p, i) => `${i + 1}.${p.name}(⭐${p.stars} 🪙${p.coins})`).join("  "));
  rollBtn.textContent = "再来一局";
  rollBtn.disabled = false;
  rollBtn.onclick = () => location.reload();
}

rollBtn.onclick = takeTurn;
render();
