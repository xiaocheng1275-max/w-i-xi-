/* 吉星派對攻略百科：互動邏輯 */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式等情況忽略 */ } }
  };

  const CH = DATA.characters;
  const byId = new Map(CH.map((c) => [c.id, c]));

  /* BWIKI 原文頁面名稱（簡體） */
  const WIKI_PAGE = {
    101: "帕露南", 102: "芬妮", 103: "阿兰娜", 104: "小町", 105: "派德曼", 106: "帕帕拉", 107: "恋", 108: "米米",
    109: "Z3000", 110: "潘大猛", 111: "墨影", 112: "璐璐", 113: "姬梦枫", 114: "蓝海晴", 115: "美咲", 116: "娜蒂斯",
    117: "茉莉", 118: "阿尔", 119: "星魅琉华", 120: "南希露", 121: "凛", 122: "梅加斯", 123: "姬梦朝", 124: "照",
    125: "摩西", 126: "真梦梓", 127: "邦妮", 128: "玲玲", 129: "赛克斯", 130: "苍鲤", 301: "超绝最可爱天使酱",
    302: "主播女孩", 303: "吉尔·斯汀雷", 304: "多萝西·海兹", 305: "远野汉娜", 306: "橘雪莉", 307: "二阶堂希罗", 308: "樱羽艾玛"
  };
  const wikiUrl = (id) => "https://wiki.biligame.com/starengine/" + encodeURIComponent(WIKI_PAGE[id] || "");

  /* 技能特徵：依技能文字關鍵字自動標示 */
  const TAGS = [
    ["💰 星幣", /星幣/],
    ["💗 回復", /回復|恢復|治癒/],
    ["🤝 輔助隊友", /友方/],
    ["⚔️ 傷害", /傷害 \+|造成|攻擊力 \+/],
    ["🃏 卡牌", /卡牌|手牌|效果牌|戰鬥牌/],
    ["👟 移動", /移動速度|傳送|移動方向|衝鋒/],
    ["🛡️ 防守", /反擊|防禦力 \+|受到傷害 -|免疫|閃避/]
  ];
  const skillText = (c) => [c.active.pvp, c.active.pve, c.passive.pvp, c.passive.pve, c.coop?.desc].filter(Boolean).join(" ");
  const coopText = (c) => [c.active.pve || c.active.pvp, c.passive.pve || c.passive.pvp, c.coop?.desc].filter(Boolean).join(" ");
  CH.forEach((c) => { c.tags = TAGS.filter(([, re]) => re.test(skillText(c))).map(([t]) => t); });

  const imgUrl = (c) => IMG_BASE + c.img + ".png";
  const avatar = (c, cls = "") =>
    `<img class="${cls}" src="${imgUrl(c)}" alt="${esc(c.name)}" loading="lazy" referrerpolicy="no-referrer" data-ph="${esc(c.name.slice(0, 1))}">`;
  // 圖片載入失敗時改顯示文字頭像
  document.addEventListener("error", (e) => {
    const t = e.target;
    if (t.tagName === "IMG" && t.dataset.ph) {
      const d = document.createElement("div");
      d.className = "ph " + t.className;
      d.textContent = t.dataset.ph;
      t.replaceWith(d);
    }
  }, true);

  const toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.tm);
    toast.tm = setTimeout(() => t.classList.remove("show"), 2000);
  };

  /* 日期 */
  const DAY = 864e5;
  const toDate = (s, end) => new Date(s + (end ? "T23:59:59+08:00" : "T00:00:00+08:00"));
  const statusOf = (start, end) => {
    const now = Date.now(), s = toDate(start), e = toDate(end, true);
    if (now < s) return { key: "soon", label: `即將開始・${Math.ceil((s - now) / DAY)} 天後`, pct: 0 };
    if (now > e) return { key: "over", label: "已結束", pct: 100 };
    return { key: "live", label: `進行中・剩 ${Math.ceil((e - now) / DAY)} 天`, pct: Math.round(((now - s) / (e - s)) * 100) };
  };
  const fmt = (d) => d.replace(/-/g, "/");

  /* 通用 chips */
  function chips(el, options, state, key, onChange, multi = false) {
    el.innerHTML = options.map((o) => `<button class="chip" data-v="${esc(o)}">${esc(o)}</button>`).join("");
    const sync = () => $$(".chip", el).forEach((b) => {
      const v = b.dataset.v;
      b.classList.toggle("on", multi ? state[key].includes(v) : state[key] === v);
    });
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      const v = b.dataset.v;
      if (multi) state[key] = state[key].includes(v) ? state[key].filter((x) => x !== v) : [...state[key], v];
      else state[key] = v;
      sync();
      onChange();
    });
    sync();
    return sync;
  }

  /* ================= 首頁 ================= */
  function renderHome() {
    const live = DATA.current.items.filter((i) => statusOf(i.start, i.end).key !== "over");
    const skillCount = buildSkills().length;
    $("#homeStats").innerHTML = [
      [CH.length, "收錄角色"], [skillCount, "技能條目"], [live.length, "本期活動／卡池"], [DATA.tiles.length, "地塊效果"]
    ].map(([n, t]) => `<div class="stat"><b data-count="${n}">0</b><span>${t}</span></div>`).join("");
    $$("#homeStats b").forEach((b) => {
      const n = +b.dataset.count; let i = 0;
      const step = () => { i = Math.min(n, i + Math.ceil(n / 20)); b.textContent = i; if (i < n) requestAnimationFrame(step); };
      step();
    });
    $("#homeEvents").innerHTML = live.map(eventCard).join("") || `<p class="muted">目前沒有進行中的活動資料。</p>`;
    const pick = () => {
      const box = $("#pickResult");
      box.classList.add("rolling");
      let n = 0;
      const tick = () => {
        const c = CH[Math.floor(Math.random() * CH.length)];
        box.innerHTML = `<div class="pick-card" data-id="${c.id}">${avatar(c)}<b>${esc(c.name)}</b><span class="muted">${esc(c.title)}</span></div>`;
        if (++n < 12) setTimeout(tick, 70);
        else box.classList.remove("rolling");
      };
      tick();
    };
    $("#pickBtn").onclick = pick;
    $("#pickResult").onclick = (e) => { const p = e.target.closest(".pick-card"); if (p) openChar(+p.dataset.id); };
    $("#pickResult").innerHTML = `<p class="muted">🎲 按下按鈕開始！</p>`;
  }

  /* ================= 遊戲介紹 ================= */
  function renderIntro() {
    const I = DATA.intro;
    $("#introPitch").innerHTML = I.pitch.map((p) => `<li>${esc(p)}</li>`).join("");
    $("#introFacts").innerHTML = [["名稱", I.names.join("／")], ...I.facts].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    $("#introModes").innerHTML = I.modes.map((m) => `<div class="mode"><div class="mi">${m.icon}</div><h3>${esc(m.name)}</h3><p>${esc(m.desc)}</p></div>`).join("");
    const keys = Object.keys(I.maps);
    const tabs = $("#mapTabs");
    tabs.innerHTML = keys.map((k, i) => `<button class="tab" role="tab" aria-selected="${i === 0}" data-k="${esc(k)}">${esc(k)}（${I.maps[k].length}）</button>`).join("");
    const show = (k) => {
      $$(".tab", tabs).forEach((t) => t.setAttribute("aria-selected", t.dataset.k === k));
      $("#mapList").innerHTML = I.maps[k].map(([n, d]) => `<div class="map-card"><b>🗺 ${esc(n)}</b><span>${esc(d)}</span></div>`).join("");
    };
    tabs.onclick = (e) => { const t = e.target.closest(".tab"); if (t) show(t.dataset.k); };
    show(keys[0]);
  }

  /* ================= 規則 ================= */
  function renderRules() {
    $("#ruleList").innerHTML = DATA.rules.map((r, i) =>
      `<details class="rule" id="rule-${i}" ${i < 2 ? "open" : ""}><summary><span>${r.icon}</span>${esc(r.title)}</summary><ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`
    ).join("");
    const draw = () => {
      const q = $("#tileSearch").value.trim();
      const list = DATA.tiles.filter(([n, d]) => !q || (n + d).includes(q));
      const hl = (s) => q ? esc(s).split(esc(q)).join(`<mark>${esc(q)}</mark>`) : esc(s);
      $("#tileList").innerHTML = list.map(([n, d]) => `<div class="tile" id="tile-${esc(n)}"><b>${hl(n)}</b><span>${hl(d)}</span></div>`).join("") || `<p class="empty">找不到符合的地塊 (｡•́︿•̀｡)</p>`;
      $("#tileCount").textContent = `共 ${list.length} 種`;
    };
    $("#tileSearch").oninput = draw;
    draw();
  }

  /* ================= 角色圖鑑 ================= */
  const favs = new Set(store.get("apw-fav", []));
  const compare = new Set();
  const cf = { q: "", gender: "全部", era: "全部", tags: [], org: "", sort: "id", fav: false };
  let visibleIds = CH.map((c) => c.id);

  const eraOf = (c) => c.era || "其他";
  function charCard(c) {
    return `<article class="ccard" data-id="${c.id}" tabindex="0" role="button" aria-label="${esc(c.name)}・${esc(c.title)}">
      <div class="pic">${avatar(c)}<span class="badge era-${esc(eraOf(c))}">${esc(c.era || "No." + c.id)}</span>
        <button class="fav ${favs.has(c.id) ? "on" : ""}" data-fav="${c.id}" aria-label="收藏">♥</button></div>
      <div class="info">
        <div class="t">${esc(c.title)}</div>
        <h3 class="n">${esc(c.name)}</h3>
        <div class="stats"><span class="st atk">攻 ${c.atk}</span><span class="st def">防 ${c.def}</span><span class="st hp">血 ${c.hp}</span></div>
        <div class="tags">${c.tags.slice(0, 3).map((t) => `<span class="tag">${t}</span>`).join("")}</div>
        <button class="cmp-btn ${compare.has(c.id) ? "on" : ""}" data-cmp="${c.id}">${compare.has(c.id) ? "✓ 已加入比較" : "＋ 加入比較"}</button>
      </div></article>`;
  }

  function renderChars() {
    const q = cf.q.toLowerCase();
    let list = CH.filter((c) => {
      if (cf.gender !== "全部" && c.gender !== cf.gender) return false;
      if (cf.era !== "全部" && eraOf(c) !== cf.era) return false;
      if (cf.org && !c.orgs.includes(cf.org)) return false;
      if (cf.fav && !favs.has(c.id)) return false;
      if (cf.tags.length && !cf.tags.every((t) => c.tags.includes(t))) return false;
      if (q) {
        const hay = [c.name, c.title, c.full, c.orgs.join(" "), c.active.name, c.active.pveName, c.passive.name, c.coop?.name, skillText(c)].join(" ").toLowerCase();
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    const s = cf.sort;
    list = [...list].sort((a, b) => s === "id" ? a.id - b.id : s === "release" ? b.release.localeCompare(a.release) || a.id - b.id : b[s] - a[s] || a.id - b.id);
    visibleIds = list.map((c) => c.id);
    $("#charCount").textContent = `找到 ${list.length} 位角色 ✦`;
    $("#charGrid").innerHTML = list.map(charCard).join("") || `<p class="empty">沒有符合條件的角色 (｡•́︿•̀｡)<br>試試調整篩選條件吧！</p>`;
  }

  function initChars() {
    const syncG = chips($("#fGender"), ["全部", "女", "男"], cf, "gender", renderChars);
    const syncE = chips($("#fEra"), ["全部", "第一期", "第二期", "第三期", "聯動", "其他"], cf, "era", renderChars);
    const syncT = chips($("#fTag"), TAGS.map(([t]) => t), cf, "tags", renderChars, true);
    const orgs = [...new Set(CH.flatMap((c) => c.orgs))].filter((o) => o !== "未知").sort((a, b) => a.localeCompare(b, "zh-Hant"));
    $("#charOrg").insertAdjacentHTML("beforeend", orgs.map((o) => `<option>${esc(o)}</option>`).join(""));
    $("#charSearch").oninput = (e) => { cf.q = e.target.value.trim(); renderChars(); };
    $("#charSort").onchange = (e) => { cf.sort = e.target.value; renderChars(); };
    $("#charOrg").onchange = (e) => { cf.org = e.target.value; renderChars(); };
    $("#favOnly").onchange = (e) => { cf.fav = e.target.checked; renderChars(); };
    $("#resetFilters").onclick = () => {
      Object.assign(cf, { q: "", gender: "全部", era: "全部", tags: [], org: "", sort: "id", fav: false });
      $("#charSearch").value = ""; $("#charSort").value = "id"; $("#charOrg").value = ""; $("#favOnly").checked = false;
      syncG(); syncE(); syncT(); renderChars();
    };
    $("#charGrid").addEventListener("click", (e) => {
      const fav = e.target.closest("[data-fav]");
      if (fav) { e.stopPropagation(); toggleFav(+fav.dataset.fav); return; }
      const cmp = e.target.closest("[data-cmp]");
      if (cmp) { e.stopPropagation(); toggleCompare(+cmp.dataset.cmp); return; }
      const card = e.target.closest(".ccard");
      if (card) openChar(+card.dataset.id);
    });
    $("#charGrid").addEventListener("keydown", (e) => {
      const card = e.target.closest(".ccard");
      if (card && e.target === card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openChar(+card.dataset.id); }
    });
    renderChars();
  }

  function toggleFav(id) {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    store.set("apw-fav", [...favs]);
    toast(favs.has(id) ? `♥ 已收藏 ${byId.get(id).name}` : `已取消收藏 ${byId.get(id).name}`);
    renderChars();
    if ($("#charModal").open && currentChar === id) openChar(id, true);
  }

  function toggleCompare(id) {
    if (compare.has(id)) compare.delete(id);
    else if (compare.size >= 4) { toast("最多比較 4 位角色喔！"); return; }
    else compare.add(id);
    renderChars();
    renderCompareBar();
    if ($("#charModal").open && currentChar === id) openChar(id, true);
  }

  function renderCompareBar() {
    const bar = $("#compareBar");
    bar.hidden = compare.size === 0;
    $("#compareAvatars").innerHTML = [...compare].map((id) => avatar(byId.get(id))).join("");
  }

  function openCompare() {
    const list = [...compare].map((id) => byId.get(id));
    if (list.length < 2) { toast("請至少選擇 2 位角色"); return; }
    const rows = [["攻擊力", "atk"], ["防禦力", "def"], ["生命值", "hp"]];
    const best = (k) => Math.max(...list.map((c) => c[k]));
    $("#compareBody").innerHTML = `<button class="close-x" data-close aria-label="關閉">✕</button><h2>📊 角色數值比較</h2>
      <div class="cmp-scroll"><table class="cmp-table">
        <thead><tr><th></th>${list.map((c) => `<th class="cmp-head">${avatar(c)}${esc(c.name)}</th>`).join("")}</tr></thead>
        <tbody>
        ${rows.map(([l, k]) => `<tr><td>${l}</td>${list.map((c) => `<td class="${c[k] === best(k) ? "best" : ""}">${c[k]}${c[k] === best(k) ? " ★" : ""}</td>`).join("")}</tr>`).join("")}
        <tr><td>主動 CD</td>${list.map((c) => `<td>${c.active.cd}${c.active.pveCd ? `（合作 ${c.active.pveCd}）` : ""}</td>`).join("")}</tr>
        <tr><td>主動技能</td>${list.map((c) => `<td>${esc(c.active.name)}</td>`).join("")}</tr>
        <tr><td>被動技能</td>${list.map((c) => `<td>${esc(c.passive.name)}</td>`).join("")}</tr>
        <tr><td>潛能激發</td>${list.map((c) => `<td>${c.potential ? "有" : "—"}</td>`).join("")}</tr>
        </tbody></table></div>
      <p class="muted small">★ 為該項目最高值。數值為角色基礎屬性。</p>`;
    $("#compareModal").showModal();
  }

  /* 角色詳情 */
  let currentChar = null;
  let charMode = "pvp";
  let hashBeforeModal = "#characters";
  function skillBox(kind, kcls, name, cd, text, extra = "") {
    return `<div class="skill-box ${kcls}-s"><h4><span class="kind k-${kcls}">${kind}</span>${esc(name)}${cd ? `<span class="cd">⏱ 冷卻 ${cd}</span>` : ""}${extra}</h4><p>${esc(text)}</p></div>`;
  }
  function openChar(id, keepMode = false) {
    const c = byId.get(id);
    if (!c) return;
    currentChar = id;
    const hasCoop = !!(c.active.pve || c.passive.pve || c.coop);
    if (!keepMode || !hasCoop) charMode = "pvp";
    const coop = charMode === "pve";
    const A = c.active, P = c.passive;
    const aText = coop && A.pve ? A.pve : A.pvp;
    const pText = coop && P.pve ? P.pve : P.pvp;
    const aName = coop && A.pveName ? A.pveName : A.name;
    const aCd = coop && A.pveCd ? A.pveCd : A.cd;
    const diffTag = (has) => coop && has ? `<span class="diff">合作專屬效果</span>` : "";
    const idx = visibleIds.indexOf(id);
    const order = idx >= 0 ? visibleIds : CH.map((x) => x.id);
    const i = order.indexOf(id);
    const prev = byId.get(order[(i - 1 + order.length) % order.length]);
    const next = byId.get(order[(i + 1) % order.length]);
    const evs = DATA.current.items.filter((e) => e.chars?.includes(id));
    const bar = (label, v, max, color) => `<div class="sb"><span>${label}</span><div class="bar"><i style="width:${Math.max(4, (v / max) * 100)}%;background:${color}"></i></div><span>${v}</span></div>`;

    $("#charModalBody").innerHTML = `
      <button class="close-x" data-close aria-label="關閉">✕</button>
      <div class="cm-head">
        <div class="cm-pic">${avatar(c)}</div>
        <div>
          <div class="t">「${esc(c.title)}」・No.${c.id}${c.era ? "・" + esc(c.era) : ""}</div>
          <h2 id="cmName">${esc(c.name)}</h2>
          ${c.full !== c.name ? `<div class="muted">${esc(c.full)}</div>` : ""}
          <div class="statbars">
            ${bar("攻擊力", c.atk, 4, "#ff6b81")}
            ${bar("防禦力", c.def, 4, "#6aa9ff")}
            ${bar("生命值", c.hp, 14, "#4cd39b")}
          </div>
          <div class="tags">${c.tags.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
          <div class="cm-actions">
            <button class="btn btn-small ${favs.has(id) ? "btn-pink" : "btn-white"}" data-act="fav">♥ ${favs.has(id) ? "已收藏" : "收藏"}</button>
            <button class="btn btn-small btn-white" data-act="cmp">${compare.has(id) ? "✓ 比較中" : "📊 加入比較"}</button>
            <button class="btn btn-small btn-white" data-act="team">🤝 加入隊伍</button>
            <a class="btn btn-small btn-white" href="${wikiUrl(id)}" target="_blank" rel="noopener">📄 BWIKI 原文</a>
          </div>
        </div>
      </div>
      ${hasCoop ? `<div class="mode-switch" role="tablist"><button class="${coop ? "" : "on"}" data-mode="pvp">⚔️ 標準對戰</button><button class="${coop ? "on" : ""}" data-mode="pve">🤝 合作挑戰</button></div>`
        : `<p class="muted small" style="margin-top:16px">此角色的技能在 BWIKI 未分列對戰／合作版本。</p>`}
      ${skillBox("主動", "active", aName, aCd, aText, diffTag(A.pve))}
      ${skillBox("被動", "passive", P.name, null, pText, diffTag(P.pve))}
      ${coop && c.coop ? skillBox("合作被動", "coop", c.coop.name, null, c.coop.desc) : ""}
      ${c.potential ? skillBox("潛能激發", "pot", "潛能激發效果", null, c.potential) : ""}
      ${c.note ? `<p class="muted small">📝 ${esc(c.note)}</p>` : ""}
      ${c.buffs?.length ? `<div class="ta-box"><h4>📘 狀態說明</h4><ul>${c.buffs.map(([n, d]) => `<li><b>【${esc(n)}】</b>${esc(d)}</li>`).join("")}</ul></div>` : ""}
      <h3 style="margin-top:20px">🎀 人物檔案</h3>
      <dl class="profile">
        <dt>生日</dt><dd>${esc(c.birthday)}</dd>
        <dt>喜歡的食物</dt><dd>${esc(c.food)}</dd>
        <dt>所屬</dt><dd>${esc(c.orgs.join("、"))}</dd>
        ${c.events.length ? `<dt>事件經歷</dt><dd>${esc(c.events.join("、"))}</dd>` : ""}
        <dt>上線日期</dt><dd>${fmt(c.release)}</dd>
      </dl>
      ${c.bio.map((b) => `<p>${esc(b)}</p>`).join("")}
      ${evs.length ? `<div class="ta-box ok"><h4>📢 本期相關活動</h4><ul>${evs.map((e) => `<li>${esc(e.name)}（${fmt(e.start)}～${fmt(e.end)}）</li>`).join("")}</ul></div>` : ""}
      <div class="cm-nav">
        <button class="btn btn-small btn-white" data-go="${prev.id}">← ${esc(prev.name)}</button>
        <button class="btn btn-small btn-white" data-go="${next.id}">${esc(next.name)} →</button>
      </div>`;
    const m = $("#charModal");
    if (!m.open) {
      hashBeforeModal = location.hash.startsWith("#characters") ? "#characters" : (location.hash || "#home");
      m.showModal();
    }
    if (!keepMode) requestAnimationFrame(() => { m.scrollTop = 0; });
    const want = "#characters/" + id;
    if (location.hash !== want) history.replaceState(null, "", want);
  }

  function initCharModal() {
    const m = $("#charModal");
    m.addEventListener("click", (e) => {
      const md = e.target.closest("[data-mode]");
      if (md) { charMode = md.dataset.mode; openChar(currentChar, true); return; }
      const go = e.target.closest("[data-go]");
      if (go) { openChar(+go.dataset.go); m.scrollTop = 0; return; }
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "fav") toggleFav(currentChar);
      if (act === "cmp") toggleCompare(currentChar);
      if (act === "team") { addToTeam(currentChar); }
    });
    m.addEventListener("close", () => {
      if (location.hash.startsWith("#characters/")) history.replaceState(null, "", hashBeforeModal);
    });
  }

  /* ================= 技能一覽 ================= */
  function buildSkills() {
    const out = [];
    CH.forEach((c) => {
      const A = c.active, P = c.passive;
      if (A.pve) {
        out.push({ c, kind: "主動", mode: "對戰", name: A.name, cd: A.cd, text: A.pvp });
        out.push({ c, kind: "主動", mode: "合作", name: A.pveName || A.name, cd: A.pveCd || A.cd, text: A.pve });
      } else out.push({ c, kind: "主動", mode: "通用", name: A.name, cd: A.cd, text: A.pvp });
      if (P.pve) {
        out.push({ c, kind: "被動", mode: "對戰", name: P.name, text: P.pvp });
        out.push({ c, kind: "被動", mode: "合作", name: P.name, text: P.pve });
      } else out.push({ c, kind: "被動", mode: "通用", name: P.name, text: P.pvp });
      if (c.coop) out.push({ c, kind: "合作被動", mode: "合作", name: c.coop.name, text: c.coop.desc });
      if (c.potential) out.push({ c, kind: "潛能激發", mode: "潛能", name: "潛能激發", text: c.potential });
    });
    return out;
  }
  const SK = { q: "", mode: "全部", kind: "全部", cd: "全部" };
  function renderSkills() {
    const all = buildSkills();
    const q = SK.q;
    const list = all.filter((s) => {
      if (SK.mode === "對戰" && !["對戰", "通用", "潛能"].includes(s.mode)) return false;
      if (SK.mode === "合作" && !["合作", "通用", "潛能"].includes(s.mode)) return false;
      if (SK.kind !== "全部" && s.kind !== SK.kind) return false;
      if (SK.cd !== "全部" && String(s.cd) !== SK.cd.replace(" 回合", "")) return false;
      if (q && !q.split(/\s+/).every((w) => (s.name + s.text + s.c.name + s.c.title).includes(w))) return false;
      return true;
    });
    const hl = (t) => {
      let h = esc(t);
      q.split(/\s+/).filter(Boolean).forEach((w) => { h = h.split(esc(w)).join(`<mark>${esc(w)}</mark>`); });
      return h;
    };
    const kcls = { "主動": "active", "被動": "passive", "合作被動": "coop", "潛能激發": "pot" };
    $("#skillCount").textContent = `共 ${list.length} 筆技能 ✦`;
    $("#skillList").innerHTML = list.map((s) => `
      <div class="srow">
        <div class="av" data-id="${s.c.id}" title="查看 ${esc(s.c.name)}">${avatar(s.c)}</div>
        <div>
          <h4><span class="kind k-${kcls[s.kind]}">${s.kind}</span>${hl(s.name)}
            ${s.mode === "合作" || s.mode === "對戰" ? `<span class="tag">${s.mode === "合作" ? "🤝 合作" : "⚔️ 對戰"}</span>` : ""}
            ${s.cd ? `<span class="cd">⏱ ${s.cd}</span>` : ""}</h4>
          <div class="who">${esc(s.c.name)}・${esc(s.c.title)}</div>
          <p>${hl(s.text)}</p>
        </div>
      </div>`).join("") || `<p class="empty">找不到符合的技能 (｡•́︿•̀｡)</p>`;
  }
  function initSkills() {
    chips($("#sMode"), ["全部", "對戰", "合作"], SK, "mode", renderSkills);
    chips($("#sKind"), ["全部", "主動", "被動", "合作被動", "潛能激發"], SK, "kind", renderSkills);
    chips($("#sCd"), ["全部", "2 回合", "3 回合", "4 回合"], SK, "cd", renderSkills);
    $("#skillSearch").oninput = (e) => { SK.q = e.target.value.trim(); renderSkills(); };
    $("#skillList").onclick = (e) => { const a = e.target.closest(".av"); if (a) openChar(+a.dataset.id); };
    renderSkills();
  }

  /* ================= 活動 ================= */
  function charFaces(ids) {
    if (!ids?.length) return "";
    return `<div class="echars">${ids.map((id) => { const c = byId.get(id); return c ? `<button data-id="${id}" title="${esc(c.name)}">${avatar(c)}</button>` : ""; }).join("")}</div>`;
  }
  function eventCard(e) {
    const st = statusOf(e.start, e.end);
    return `<div class="ecard">
      <div class="etop"><span class="etype">${esc(e.type)}</span><span class="status ${st.key}">${st.label}</span></div>
      <h3>${esc(e.name)}</h3>
      <div class="edate">📅 ${fmt(e.start)} ～ ${fmt(e.end)}</div>
      ${st.key === "live" ? `<div class="progress" title="活動進度 ${st.pct}%"><i style="width:${st.pct}%"></i></div>` : ""}
      <p>${esc(e.desc)}</p>
      ${charFaces(e.chars)}
    </div>`;
  }
  const EV = { status: "全部", type: "全部", year: "全部", htype: "全部" };
  function renderEvents() {
    const list = DATA.current.items.filter((e) => {
      const st = statusOf(e.start, e.end).key;
      if (EV.status === "進行中" && st !== "live") return false;
      if (EV.status === "即將開始" && st !== "soon") return false;
      if (EV.status === "已結束" && st !== "over") return false;
      if (EV.type !== "全部" && e.type !== EV.type) return false;
      return true;
    });
    $("#eventList").innerHTML = list.map(eventCard).join("") || `<p class="empty">沒有符合條件的活動</p>`;
  }
  function renderHistory() {
    const list = DATA.history.filter((h) =>
      (EV.year === "全部" || h[4].startsWith(EV.year)) && (EV.htype === "全部" || h[2] === EV.htype)
    ).sort((a, b) => b[4].localeCompare(a[4]));
    $("#histCount").textContent = `共 ${list.length} 項`;
    $("#historyList").innerHTML = list.map(([no, name, type, extra, s, e]) => {
      const st = statusOf(s, e);
      return `<li class="t-${esc(type)}"><div class="tl-top"><span class="etype">${esc(type)}</span><b>${esc(name)}</b>
        ${no.includes("R") ? `<span class="rerun">復刻</span>` : ""}${st.key !== "over" ? `<span class="status ${st.key}">${st.label}</span>` : ""}</div>
        <div class="edate">📅 ${fmt(s)} ～ ${fmt(e)}${extra ? `　✦ ${esc(extra)}` : ""}</div></li>`;
    }).join("") || `<p class="empty">沒有符合條件的活動</p>`;
  }
  function initEvents() {
    $("#eventsVersion").textContent = DATA.current.version;
    chips($("#eStatus"), ["全部", "進行中", "即將開始", "已結束"], EV, "status", renderEvents);
    chips($("#eType"), ["全部", ...new Set(DATA.current.items.map((e) => e.type))], EV, "type", renderEvents);
    chips($("#hYear"), ["全部", "2024", "2025", "2026"], EV, "year", renderHistory);
    chips($("#hType"), ["全部", ...Object.keys(DATA.activityTypes)], EV, "htype", renderHistory);
    $("#balanceList").innerHTML = DATA.current.balance.map((b) => `<li>${esc(b)}</li>`).join("");
    $("#rewardNote").textContent = "🎁 " + DATA.current.reward;
    $("#typeList").innerHTML = Object.entries(DATA.activityTypes).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    document.addEventListener("click", (e) => {
      const b = e.target.closest(".echars button");
      if (b) openChar(+b.dataset.id);
    });
    renderEvents();
    renderHistory();
  }

  /* ================= 隊伍推薦 ================= */
  const COMBOS = [
    { name: "🌸 姬家姊妹", ids: [113, 123], desc: "姬夢楓與姬夢朝在合作挑戰中互相指名的姊妹組合。" },
    { name: "💕 主播女孩", ids: [301, 302], desc: "超天醬與糖糖的「一心同體」：技能說明寫著組隊時「會有神奇的事情發生」，具體效果請在遊戲內確認。" },
    { name: "🔮 魔女審判四人組", ids: [308, 307, 306, 305], desc: "四位聯動角色剛好組成一支 4 人隊，櫻羽艾瑪可在開場一次強化另外三人。" },
    { name: "🐉 天川家", ids: [130, 126], desc: "溺愛型姑姑蒼鯉的葫蘆飲／仙釀能幫姪女真夢梓累積【覺醒】。" }
  ];
  let team = (() => {
    const m = location.hash.match(/t=([\d,]+)/);
    const fromUrl = m ? m[1].split(",").map(Number).filter((id) => byId.has(id)) : null;
    return [...new Set(fromUrl || store.get("apw-team", []))].slice(0, 4);
  })();
  const synergyLines = (ids) => {
    const set = new Set(ids), lines = [];
    ids.forEach((id) => {
      const c = byId.get(id);
      if (!c.coop) return;
      const hit = c.coop.partners.filter((p) => set.has(p));
      if (c.coop.partners.length === 0) lines.push({ c, hit: [], text: c.coop.desc, self: true });
      else if (hit.length) lines.push({ c, hit, text: c.coop.desc });
    });
    return lines;
  };
  function renderCombos() {
    $("#comboList").innerHTML = COMBOS.map((cb) => {
      const lines = synergyLines(cb.ids).filter((l) => !l.self);
      return `<div class="combo">
        <h3>${cb.name}</h3><p class="muted small">${esc(cb.desc)}</p>
        <div class="combo-faces">${cb.ids.map((id, i) => { const c = byId.get(id); return `${i ? `<span class="heart">♥</span>` : ""}<button data-id="${id}">${avatar(c)}${esc(c.name)}</button>`; }).join("")}</div>
        <ul>${lines.map((l) => `<li><b>${esc(l.c.name)}【${esc(l.c.coop.name)}】</b>${esc(l.text)}</li>`).join("")}</ul>
        <button class="btn btn-small btn-pink" data-load="${cb.ids.join(",")}">🛠 載入組隊模擬器</button>
      </div>`;
    }).join("");
    $("#comboList").onclick = (e) => {
      const l = e.target.closest("[data-load]");
      if (l) { team = l.dataset.load.split(",").map(Number).slice(0, 4); saveTeam(); $("#teamSlots").scrollIntoView({ block: "center" }); toast("已載入隊伍 ✦"); return; }
      const f = e.target.closest("[data-id]");
      if (f) openChar(+f.dataset.id);
    };
  }
  function saveTeam() { store.set("apw-team", team); renderTeam(); }
  function addToTeam(id) {
    if (team.includes(id)) { toast("已經在隊伍裡囉！"); return; }
    if (team.length >= 4) { toast("隊伍已滿 4 人"); return; }
    team.push(id);
    saveTeam();
    toast(`🤝 ${byId.get(id).name} 加入隊伍`);
  }
  function renderTeam() {
    $("#teamSlots").innerHTML = [0, 1, 2, 3].map((i) => {
      const c = byId.get(team[i]);
      return c ? `<div class="slot filled">${avatar(c)}<span class="nm">${esc(c.name)}</span><button class="rm" data-rm="${c.id}" aria-label="移除 ${esc(c.name)}">✕</button></div>`
        : `<div class="slot">＋ 空位</div>`;
    }).join("");
    const members = team.map((id) => byId.get(id));
    const ana = $("#teamAnalysis");
    if (!members.length) { ana.innerHTML = `<p class="muted">從下方選擇角色加入隊伍，即可查看合作模式技能與羈絆效果 ♪</p>`; }
    else {
      const lines = synergyLines(team);
      const hints = [];
      members.forEach((c) => c.coop?.partners.forEach((p) => {
        if (!team.includes(p)) hints.push(`加入 <b>${esc(byId.get(p).name)}</b> 可觸發 ${esc(c.name)}【${esc(c.coop.name)}】`);
      }));
      const sum = (k) => members.reduce((a, c) => a + c[k], 0);
      const tagCount = {};
      members.forEach((c) => TAGS.forEach(([t, re]) => { if (re.test(coopText(c))) tagCount[t] = (tagCount[t] || 0) + 1; }));
      ana.innerHTML = `
        <div class="ta-box ${lines.length ? "ok" : ""}"><h4>💞 已觸發的合作專屬被動</h4>
          ${lines.length ? `<ul>${lines.map((l) => `<li><b>${esc(l.c.name)}【${esc(l.c.coop.name)}】</b>${l.hit.length ? `→ ${l.hit.map((h) => esc(byId.get(h).name)).join("、")}：` : ""}${esc(l.text)}</li>`).join("")}</ul>` : `<p class="muted">目前沒有觸發指名隊友的被動技能。</p>`}
          ${hints.length ? `<p class="small">💡 ${[...new Set(hints)].join("<br>💡 ")}</p>` : ""}
        </div>
        <div class="ta-box"><h4>📊 隊伍基礎數值合計</h4>
          <div class="stats"><span class="st atk">攻 ${sum("atk")}</span><span class="st def">防 ${sum("def")}</span><span class="st hp">血 ${sum("hp")}</span></div>
          <p class="small muted" style="margin:6px 0 0">合作技能特徵：${Object.entries(tagCount).map(([t, n]) => `${t}×${n}`).join("　") || "—"}</p>
        </div>
        <div class="ta-box"><h4>📝 成員合作模式技能</h4><ul>
          ${members.map((c) => `<li><b>${esc(c.name)}</b>　主動【${esc(c.active.pveName || c.active.name)}】${esc(c.active.pve || c.active.pvp)}<br>被動【${esc(c.passive.name)}】${esc(c.passive.pve || c.passive.pvp)}</li>`).join("")}
        </ul></div>`;
    }
    const q = $("#teamSearch").value.trim();
    $("#teamPicker").innerHTML = CH.filter((c) => !q || (c.name + c.title + c.full).includes(q)).map((c) =>
      `<button class="mini ${team.includes(c.id) ? "in" : ""}" data-pick="${c.id}">${avatar(c)}${esc(c.name)}${c.coop ? `<span class="heart-dot">● 合作被動</span>` : ""}</button>`
    ).join("") || `<p class="empty">找不到角色</p>`;
  }
  function initTeams() {
    renderCombos();
    $("#teamSlots").onclick = (e) => { const r = e.target.closest("[data-rm]"); if (r) { team = team.filter((id) => id !== +r.dataset.rm); saveTeam(); } };
    $("#teamPicker").onclick = (e) => {
      const p = e.target.closest("[data-pick]");
      if (!p) return;
      const id = +p.dataset.pick;
      if (team.includes(id)) { team = team.filter((x) => x !== id); saveTeam(); } else addToTeam(id);
    };
    $("#teamSearch").oninput = renderTeam;
    $("#teamClear").onclick = () => { team = []; saveTeam(); };
    $("#teamShare").onclick = async () => {
      if (!team.length) { toast("隊伍還是空的喔"); return; }
      const url = location.href.split("#")[0] + "#teams?t=" + team.join(",");
      try { await navigator.clipboard.writeText(url); toast("🔗 已複製分享連結！"); }
      catch { prompt("複製這個連結分享隊伍：", url); }
    };
    renderTeam();
  }

  /* ================= 全站搜尋 ================= */
  let INDEX = [];
  function buildIndex() {
    const go = (view, after) => () => { location.hash = view; if (after) setTimeout(after, 60); };
    INDEX = [
      ...CH.map((c) => ({ g: "🌸 角色", t: `${c.name}「${c.title}」`, s: `${c.full}・${c.orgs.join("、")}`, k: [c.name, c.title, c.full, c.orgs.join(" ")].join(" "), run: () => { location.hash = "#characters"; setTimeout(() => openChar(c.id), 60); } })),
      ...buildSkills().map((s) => ({ g: "✨ 技能", t: `${s.name}（${s.c.name}${s.kind === "潛能激發" ? "" : "・" + s.kind}${s.mode === "合作" ? "・合作" : s.mode === "對戰" ? "・對戰" : ""}）`, s: s.text, k: s.name + s.text + s.c.name, run: () => { location.hash = "#characters"; setTimeout(() => { if (s.mode === "合作") charMode = "pve"; openChar(s.c.id, s.mode === "合作"); }, 60); } })),
      ...DATA.tiles.map(([n, d]) => ({ g: "🧩 地塊", t: n, s: d, k: n + d, run: go("#rules", () => { $("#tileSearch").value = n; $("#tileSearch").dispatchEvent(new Event("input")); $("#tileList").scrollIntoView({ block: "center" }); }) })),
      ...DATA.rules.flatMap((r, i) => r.items.map((it) => ({ g: "🎲 規則", t: r.title, s: it, k: r.title + it, run: go("#rules", () => { const d = $("#rule-" + i); d.open = true; d.scrollIntoView({ block: "start" }); }) }))),
      ...Object.entries(DATA.intro.maps).flatMap(([cat, ms]) => ms.map(([n, d]) => ({ g: "🗺 地圖", t: `${n}（${cat}）`, s: d, k: n + d + cat, run: go("#intro", () => { $(`#mapTabs [data-k="${cat}"]`)?.click(); $("#mapList").scrollIntoView({ block: "center" }); }) }))),
      ...DATA.intro.modes.map((m) => ({ g: "🎮 模式", t: m.name, s: m.desc, k: m.name + m.desc, run: go("#intro") })),
      ...DATA.current.items.map((e) => ({ g: "🎀 本期活動", t: e.name, s: `${fmt(e.start)}～${fmt(e.end)}・${e.desc}`, k: e.name + e.desc + e.type, run: go("#events") })),
      ...DATA.history.map((h) => ({ g: "🗓 歷年活動", t: h[1], s: `${h[2]}・${fmt(h[4])}～${fmt(h[5])}${h[3] ? "・" + h[3] : ""}`, k: h.join(" "), run: go("#events", () => $("#historyList").scrollIntoView({ block: "start" })) }))
    ];
  }
  let srSel = 0, srList = [];
  function doSearch() {
    const q = $("#globalSearch").value.trim().toLowerCase();
    const box = $("#searchResults");
    if (!q) {
      box.innerHTML = `<p class="muted" style="padding:12px">試試看：<b>星幣</b>、<b>反擊</b>、<b>商店</b>、<b>聯動</b>、<b>戀</b>、<b>星選者</b> ♪</p>`;
      srList = [];
      return;
    }
    const words = q.split(/\s+/);
    srList = INDEX.filter((x) => words.every((w) => x.k.toLowerCase().includes(w) || x.t.toLowerCase().includes(w))).slice(0, 60);
    srSel = 0;
    let lastG = "";
    box.innerHTML = srList.map((x, i) => {
      const head = x.g !== lastG ? `<div class="sr-group">${x.g}</div>` : "";
      lastG = x.g;
      return `${head}<button class="sr-item ${i === 0 ? "sel" : ""}" data-i="${i}"><b>${esc(x.t)}</b><span>${esc(x.s)}</span></button>`;
    }).join("") || `<p class="muted" style="padding:12px">找不到「${esc(q)}」相關內容 (｡•́︿•̀｡)</p>`;
  }
  function runResult(i) {
    const r = srList[i];
    if (!r) return;
    $("#searchModal").close();
    r.run();
  }
  function initSearch() {
    buildIndex();
    const m = $("#searchModal");
    const open = () => { $$("dialog[open]").forEach((d) => d.close()); m.showModal(); $("#globalSearch").select(); doSearch(); };
    $("#searchOpen").onclick = open;
    $("#globalSearch").oninput = doSearch;
    $("#globalSearch").onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        srSel = Math.max(0, Math.min(srList.length - 1, srSel + (e.key === "ArrowDown" ? 1 : -1)));
        $$(".sr-item").forEach((b) => b.classList.toggle("sel", +b.dataset.i === srSel));
        $(`.sr-item[data-i="${srSel}"]`)?.scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter") runResult(srSel);
    };
    $("#searchResults").onclick = (e) => { const b = e.target.closest(".sr-item"); if (b) runResult(+b.dataset.i); };
    document.addEventListener("keydown", (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
      if (!typing && (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"))) { e.preventDefault(); open(); }
    });
  }

  /* ================= 路由 / 共用 ================= */
  const VIEWS = ["home", "intro", "rules", "characters", "skills", "events", "teams"];
  function route() {
    const h = location.hash.slice(1);
    const [path] = h.split("?");
    const [view, sub] = path.split("/");
    const v = VIEWS.includes(view) ? view : "home";
    const prev = $(".view.active");
    $$(".view").forEach((el) => el.classList.toggle("active", el.id === "view-" + v));
    $$("[data-view]").forEach((a) => a.classList.toggle("active", a.dataset.view === v));
    $("#moreBtn").classList.toggle("active", ["intro", "skills", "teams"].includes(v));
    document.title = `${$("#view-" + v).dataset.title}｜吉星派對攻略百科`;
    $("#moreSheet").hidden = true;
    if (prev?.id !== "view-" + v) window.scrollTo(0, 0);
    if (v === "characters" && sub && byId.has(+sub)) openChar(+sub);
    if (v === "teams" && h.includes("t=")) {
      const ids = h.match(/t=([\d,]+)/)[1].split(",").map(Number).filter((id) => byId.has(id));
      if (ids.length) { team = [...new Set(ids)].slice(0, 4); saveTeam(); }
    }
  }

  function initCommon() {
    // 主題
    const theme = store.get("apw-theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const setTheme = (t) => { document.documentElement.dataset.theme = t; $("#themeToggle").textContent = t === "dark" ? "☀️" : "🌙"; store.set("apw-theme", t); };
    setTheme(theme);
    $("#themeToggle").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    // 關閉 dialog
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) e.target.closest("dialog")?.close();
      if (e.target.tagName === "DIALOG") e.target.close(); // 點擊背景
    });
    // 比較
    $("#compareOpen").onclick = openCompare;
    $("#compareClear").onclick = () => { compare.clear(); renderCompareBar(); renderChars(); };
    // 手機「更多」
    $("#moreBtn").onclick = (e) => { e.stopPropagation(); $("#moreSheet").hidden = !$("#moreSheet").hidden; };
    document.addEventListener("click", (e) => { if (!e.target.closest("#moreSheet, #moreBtn")) $("#moreSheet").hidden = true; });
    // 回到頂端
    const tt = $("#toTop");
    addEventListener("scroll", () => tt.classList.toggle("show", scrollY > 500), { passive: true });
    tt.onclick = () => scrollTo({ top: 0, behavior: "smooth" });
    // 頁尾
    $("#sourceLinks").innerHTML = DATA.meta.sources.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join("、");
    $("#updated").textContent = fmt(DATA.meta.updated);
  }

  initCommon();
  renderHome();
  renderIntro();
  renderRules();
  initChars();
  initCharModal();
  initSkills();
  initEvents();
  initTeams();
  initSearch();
  addEventListener("hashchange", route);
  route();
})();
