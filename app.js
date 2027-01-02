(function () {
  "use strict";
  const $ = id => document.getElementById(id), X = JSON.parse($("tx").textContent), DAY = 86400, WEEK = 604800;
  const has = v => v !== null && v !== undefined, esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const put = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const memo = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

  // numbers
  const RU = X.loc === "ru", DOT = RU ? "," : ".", NB = "\u202f", MINUS = "\u2212";
  const num = (x, d) => { const s = Math.abs(x).toFixed(d).split("."); s[0] = s[0].replace(/\B(?=(\d{3})+$)/g, RU ? NB : ","); return (x < 0 ? MINUS : "") + s.join(DOT); };
  const sig = (x, n) => num(x, Math.min(12, Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x) || 1)))));
  const short = x => { for (const [k, u] of X.units) if (x >= k * 0.9995) return sig(x / k, 3) + u; return x ? sig(x, 3) : "0"; };
  const tidy = s => { const i = s.indexOf(DOT); if (i < 0) return s; const m = /^\d*/.exec(s.slice(i + 1))[0], z = m.replace(/0+$/, ""); return s.slice(0, i) + (z ? DOT + z : "") + s.slice(i + 1 + m.length); };
  const cur = x => put(X.cur, { x: short(x) });
  const price = x => sig(x, x >= 1000 ? 5 : 4);
  const pct = (x, n, plus) => (plus && x > 0 ? "+" : "") + sig(x * 100, n) + (RU ? NB : "") + "%";
  const whole = x => num(x * 100, 0) + (RU ? NB : "") + "%";
  const day = t => new Date(t * 1000).toLocaleDateString(X.loc, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).replace(/\s?г\.$/, "");
  const moment = t => new Date(t * 1000).toLocaleString(X.loc, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  // colours come from the style sheet, so both themes share one program
  let ink = {};
  const rgb = s => { const h = s.trim().slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  function theme() { const c = getComputedStyle(document.documentElement); for (const k of ["paper", "rule", "ink", "soft", "bid", "ask", "s0", "s1", "up", "down", "bar"]) ink[k] = c.getPropertyValue("--" + k).trim(); ink.a = rgb(ink.s0); ink.b = rgb(ink.s1); }
  const shade = v => "rgb(" + ink.a.map((x, i) => Math.round(x + (ink.b[i] - x) * v / 100)) + ")";

  // table
  let T = null, sort = memo.get("sort") || "n", dir = +memo.get("dir") || 1, query = "", open = null, pane = null;
  const none = '<span class="q">–</span>', val = (v, f) => has(v) ? f(v) : none;
  function strip(h) {
    const n = 52, off = n - h.length, z = [];
    for (let i = 0; i < n; i++) { const v = h[i - off]; z.push(`${has(v) ? shade(v) : "transparent"} ${(i / n * 100).toFixed(2)}% ${((i + 1) / n * 100).toFixed(2)}%`); }
    return `linear-gradient(90deg,${z.join(",")})`;
  }
  const COLS = [
    ["n", "n", r => r.no, r => r.no, 1],
    ["s", "s c", r => r.s, r => `<button type="button" aria-expanded="${r.i === open}"><b>${esc(r.s)}</b><i>${esc(r.n)}</i></button>`, 1],
    ["p", "p", r => r.p, r => price(r.p), -1],
    ["w", "w", r => r.w, r => val(r.w, v => pct(v, 2, 1)), -1],
    ["b", "b", r => r.b, r => val(r.b, short), -1],
    ["x", "x", r => r.sh, r => has(r.sh) ? `<div class="sp" role="img" aria-label="${put(X.share, { b: whole(r.sh), a: whole(1 - r.sh) })}" title="${put(X.share, { b: whole(r.sh), a: whole(1 - r.sh) })}"><span style="width:${(r.sh * 100).toFixed(1)}%"></span><span style="width:${(100 - r.sh * 100).toFixed(1)}%"></span></div>` : "", -1],
    ["a", "a", r => r.a, r => val(r.a, short), -1],
    ["r", "r_", r => r.r, r => val(r.r, v => pct(v, 2)), -1],
    ["k", "k", r => r.k, r => val(r.k, v => pct(v, 2)), -1],
    ["d", "d", r => r.d, r => val(r.d, v => v), -1],
    ["h", "h", null, r => r.h.some(has) ? `<span class="st" role="img" aria-label="${put(X.strip, { d: has(r.d) ? r.d : "–" })}" style="background:${strip(r.h)}"></span>` : "", 0]
  ];
  let shown = COLS;
  function heads() {
    shown = COLS.filter(c => c[0] !== "w" || T.rows.filter(r => has(r.w)).length > T.rows.length / 2);
    $("t").classList.toggle("week", shown.length === COLS.length);
    $("cols").innerHTML = shown.map(([k, c, f]) => {
      const on = sort === k, name = k === "x" ? `<em>${X.cols.x[0]}</em><em>${X.cols.x[1]}</em>` : k === "n" ? "#" : X.cols[k];
      return `<th scope="col" class="${c.replace(" c", "")}"${on ? ` aria-sort="${dir > 0 ? "ascending" : "descending"}"` : ""}>` + (f ? `<button type="button" data-k="${k}"${X.tip[k] ? ` title="${esc(X.tip[k])}"` : ""}>${k === "x" ? name : `<span>${name}</span>`}</button>` : `<div>${name}</div>`) + "</th>";
    }).join("");
  }
  function list() {
    const f = COLS.find(c => c[0] === sort)[2], q = query.trim().toLowerCase();
    const z = T.rows.filter(r => !q || r.s.toLowerCase().startsWith(q) || r.n.toLowerCase().includes(q));
    z.sort((a, b) => { const x = f(a), y = f(b); if (!has(x) || !has(y)) return has(x) ? -1 : has(y) ? 1 : a.no - b.no; return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir || a.no - b.no; });
    return z;
  }
  function draw() {
    heads();
    const z = list();
    $("rows").innerHTML = z.map((r, i) => `<tr class="r${i % 10 > 4 ? " g" : ""}${r.i === open ? " on" : ""}" data-i="${esc(r.i)}">` + shown.map(([, c, , h]) => `<td class="${c}">${h(r)}</td>`).join("") + "</tr>").join("");
    $("empty").hidden = z.length > 0;
    if (!z.length) $("empty").textContent = put(X.none, { q: query.trim() });
    if (pane) { const tr = rowOf(open); if (tr) { tr.after(pane.tr); pane.fit(); } }
  }
  const rowOf = i => [...$("rows").children].find(e => e.dataset.i === i);
  function head() {
    const q = { b: cur(T.b), a: cur(T.a), n: T.rows.length }, late = Date.now() / 1000 - T.t > 2.5 * T.every;
    $("h1").textContent = put(X.h1, q); $("sub").textContent = put(X.sub, q); $("hint").textContent = X.hint;
    $("state").textContent = put(late ? X.late : X.upd, { t: moment(T.t) }); $("state").classList.toggle("late", late);
  }
  $("cols").onclick = e => {
    const b = e.target.closest("button[data-k]"); if (!b) return;
    const k = b.dataset.k, d = COLS.find(c => c[0] === k)[4];
    dir = sort === k ? -dir : d; sort = k; memo.set("sort", k); memo.set("dir", dir); draw(); $("cols").querySelector(`[data-k="${k}"]`).focus();
  };
  $("rows").onclick = e => { const tr = e.target.closest("tr.r"); if (tr && !String(getSelection())) toggle(tr.dataset.i); };
  $("find").oninput = e => { query = e.target.value; draw(); };

  function toggle(i, keep) {
    const was = open, el = document.activeElement && document.activeElement.closest && document.activeElement.closest("tr.r");
    if (pane) { pane.end(); pane.tr.remove(); pane = null; }
    open = i === was && !keep ? null : i;
    for (const tr of $("rows").querySelectorAll("tr.r")) { const on = tr.dataset.i === open; tr.classList.toggle("on", on); tr.querySelector("button").setAttribute("aria-expanded", on); }
    if (open) { pane = panel(T.rows.find(r => r.i === open)); const tr = rowOf(open); if (tr) { tr.after(pane.tr); pane.fit(); } }
    if (el && !keep) el.querySelector("button").focus({ preventScroll: true });
    history.replaceState(null, "", open ? "#" + open : location.pathname + location.search);
  }

  // open coin
  function panel(r) {
    const tr = document.createElement("tr"), td = tr.appendChild(document.createElement("td")); tr.className = "o";
    const seg = (k, name, o, on) => `<fieldset class="seg" data-k="${k}"><legend>${name}</legend>${o.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === on}">${n}</button>`).join("")}</fieldset>`;
    const facts = () => { const c = X.cols; return [[r.n, ""], [c.p, price(r.p)], [c.a, val(r.a, short)], [c.w, has(r.w) ? pct(r.w, 2, 1) : ""], [c.r, val(r.r, v => pct(v, 2))], [c.k, val(r.k, v => pct(v, 2))]].filter(q => q[1]).map(q => `<dt>${q[0]}</dt><dd>${q[1]}</dd>`).join(""); };
    td.innerHTML = `<p class="msg" role="status">${X.load}</p>`;
    let D = null, span = memo.get("span") || "3", scale = memo.get("scale") === "log" ? "log" : "lin", src = null, live = true, ro = null, W = 0, H = 0, V = null, at = null, P = [], cv, ov, g, o, reads;
    const AX = 76, BT = 24, GAP = 30;
    const px = t => (t - V.a) / (V.b - V.a) * (W - AX);
    const weekAt = x => { const t = V.a + x / (W - AX) * (V.b - V.a), k = Math.floor((t - D.w.t) / WEEK); return k < 0 || k >= D.w.p.length ? null : k; };
    const near = k => { // reading of the orders pane for week k
      const S = D[src]; if (!S) return null; const st = src === "f" ? WEEK : DAY, end = D.w.t + (k + 1) * WEEK;
      for (let j = Math.min(S.b.length - 1, Math.ceil((end - S.t) / st) - 1); j >= 0 && S.t + j * st >= end - WEEK; j--) if (has(S.b[j])) return { t: S.t + j * st, b: S.b[j], a: S.a[j] };
      return null;
    };
    fetch(X.up + "data/c/" + encodeURIComponent(r.i) + ".json", { cache: "no-cache" }).then(q => { if (!q.ok) throw 0; return q.json(); }).then(d => { if (live) { D = d; build(); } }).catch(() => { if (live) td.innerHTML = `<p class="msg" role="status">${X.coinfail}</p>`; });

    function build() {
      if (!D.w) { td.innerHTML = `<p class="msg">${X.nodens}</p>`; return; }
      const own = D.s ? D.s.b.filter(has).length : 0, both = [["s", X.src.s], ["f", X.src.f]].filter(q => D[q[0]]);
      src = D.f && own < 60 ? "f" : D.s ? "s" : "f";
      td.innerHTML = `<dl class="facts">${facts()}</dl><div class="ctl">${seg("span", X.span_name, [["1", X.span[1]], ["3", X.span[3]], ["0", X.span[0]]], span)}${seg("scale", X.scale_name, [["lin", X.scale.lin], ["log", X.scale.log]], scale)}${both.length > 1 ? seg("src", X.src_name, both, src) : ""}</div>` +
        `<div class="stage" tabindex="0" role="img" aria-label="${esc(put(X.chart, { s: r.s }))}"><canvas></canvas><canvas></canvas><p class="read"></p><p class="read"></p><p class="read"></p></div><p class="key"><span class="up">${X.week_up}</span><span class="down">${X.week_down}</span></p>` +
        `<details><summary>${X.table}</summary><table class="wk"></table></details>`;
      const st = td.querySelector(".stage"); [cv, ov] = st.querySelectorAll("canvas"); g = cv.getContext("2d"); o = ov.getContext("2d"); reads = st.querySelectorAll(".read");
      td.querySelectorAll(".seg").forEach(s => s.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (s.dataset.k === "span") { span = b.dataset.v; memo.set("span", span); range(); } else if (s.dataset.k === "scale") { scale = b.dataset.v; memo.set("scale", scale); } else src = b.dataset.v; s.querySelectorAll("button").forEach(q => q.setAttribute("aria-pressed", q === b)); paint(); weeks(); });
      ov.onpointermove = ov.onpointerdown = e => { at = e.offsetX <= W - AX ? weekAt(e.offsetX) : null; read(); };
      ov.onpointerleave = e => { if (e.pointerType === "mouse") { at = null; read(); } };
      st.onkeydown = e => {
        const n = D.w.p.length - 1, first = Math.max(0, Math.ceil((V.a - D.w.t) / WEEK)), k = at === null ? n : at, to = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: first, End: n }[e.key];
        if (e.key === "Escape") at = null; else if (to === undefined) return; else at = Math.min(n, Math.max(first, to)); e.preventDefault(); read();
      };
      range(); weeks(); ro = new ResizeObserver(paint); ro.observe(st);
    }
    function range() { const b = D.w.t + (D.w.p.length + .5) * WEEK, a = D.w.t - WEEK / 2; V = { a: +span ? Math.max(a, b - span * 365.25 * DAY) : a, b }; at = null; }
    const steps = (hi, n) => { const q = hi / n, p = 10 ** Math.floor(Math.log10(q)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= q) * p, z = []; for (let v = 0; v <= hi * 1.0001; v += s) z.push(+v.toPrecision(12)); return z; };
    function even(lo, hi) { const q = (hi - lo) / 4, p = 10 ** Math.floor(Math.log10(q)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= q) * p, z = []; for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) z.push(+v.toPrecision(12)); return z; }
    function logs(lo, hi) {
      let z = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.log10(hi); e++) for (const k of [1, 2, 5]) { const v = +(k * 10 ** e).toPrecision(3); if (v >= lo && v <= hi) z.push(v); }
      while (z.length > 6) z = z.filter((_, i) => i % 2 === 0);
      return z.length < 3 ? even(lo, hi) : z;
    }
    const turn = k => { const p = D.w.p, v = p[k]; let j = k - 1; while (j >= 0 && !has(p[j])) j--; return j < 0 || !has(v) ? null : v / p[j] - 1; }; // price against the week before
    const tint = k => { const c = turn(k); return c === null || c === 0 ? ink.soft : c > 0 ? ink.up : ink.down; };
    const plain = v => tidy(sig(v, v >= 1000 ? 1 + Math.floor(Math.log10(v)) : 3));
    function paint() {
      if (!D || !D.w || !cv.isConnected) return;
      const R = devicePixelRatio || 1, box = cv.parentElement.getBoundingClientRect(); W = box.width; H = box.height; if (!W) return;
      for (const c of [cv, ov]) { c.width = W * R; c.height = H * R; c.style.width = W + "px"; c.style.height = H + "px"; c.getContext("2d").setTransform(R, 0, 0, R, 0, 0); }
      const w = D.w, h = H - BT, part = [.48, .23, .29]; let y = 0;
      P = part.map(k => { const q = { y0: y + GAP, y1: y + h * k - 9 }; y += h * k; return q; });
      g.font = "15px " + getComputedStyle(td).fontFamily; g.textBaseline = "middle"; g.lineWidth = 1;
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      const axis = (p, z, f) => { g.textAlign = "left"; for (const v of z) { const q = Math.round(p.Y(v)) + .5; if (q < p.y0 - 9 || q > p.y1 + 1) continue; g.strokeStyle = ink.rule; g.globalAlpha = .6; line(0, q, W - AX, q); g.globalAlpha = 1; g.fillStyle = ink.soft; g.fillText(f(v), W - AX + 8, q); } };
      for (const q of P.slice(1)) { const s = Math.round(q.y0 - GAP) + .5; g.strokeStyle = ink.rule; line(0, s, W, s); }
      // time
      const months = (V.b - V.a) / DAY / 30.44, every = [1, 2, 3, 6, 12, 24, 48].find(k => months / k * 62 <= W - AX) || 48, d0 = new Date(V.a * 1000);
      g.textAlign = "center";
      for (let m = d0.getUTCFullYear() * 12 + d0.getUTCMonth(); ; m++) {
        if (m % every) continue; const t = Date.UTC(Math.floor(m / 12), m % 12, 1) / 1000; if (t > V.b) break; const x = Math.round(px(t)) + .5; if (x < 0) continue;
        g.strokeStyle = ink.rule; g.globalAlpha = .6; line(x, GAP - 6, x, H - BT); g.globalAlpha = 1; g.fillStyle = ink.soft;
        if (x > 20 && x < W - AX - 12) g.fillText(m % 12 ? new Date(t * 1000).toLocaleDateString(X.loc, { month: "short", timeZone: "UTC" }).replace(".", "") : Math.floor(m / 12), x, H - BT / 2 + 2);
      }
      const inside = f => { g.save(); g.beginPath(); g.rect(0, 0, W - AX, H); g.clip(); f(); g.restore(); };
      const idx = (S, st, v) => { const z = []; for (let i = Math.max(0, Math.floor((V.a - S.t) / st) - 1); i < v.length; i++) if (has(v[i]) && S.t + i * st < V.b) z.push(i); return z; };
      // price
      let p = P[0], I = idx(w, WEEK, w.p);
      if (I.length) {
        let lo = Math.min(...I.map(i => w.p[i])), hi = Math.max(...I.map(i => w.p[i])); 
        if (scale === "log") {
          const k = Math.max(.02, Math.log(hi / lo) * .05); lo *= Math.exp(-k); hi *= Math.exp(k);
          p.Y = v => p.y1 - Math.log(v / lo) / Math.log(hi / lo) * (p.y1 - p.y0); axis(p, logs(lo, hi), plain);
        } else {
          const k = Math.max((hi - lo) * .05, hi * .01); hi += k; lo = lo < hi * .4 ? 0 : lo - k;
          p.Y = v => p.y1 - (v - lo) / (hi - lo) * (p.y1 - p.y0); axis(p, even(lo, hi), plain);
        }
        inside(() => { g.strokeStyle = ink.bid; g.lineWidth = 2; g.lineJoin = g.lineCap = "round"; g.beginPath(); let prev = -9; for (const i of I) { g[i - prev === 1 ? "lineTo" : "moveTo"](px(w.t + (i + .5) * WEEK), P[0].Y(w.p[i])); prev = i; } g.stroke(); });
      }
      const bars = (q, S, st, v, top, col) => {
        const J = idx(S, st, v), slot = st / (V.b - V.a) * (W - AX), bw = Math.max(1, Math.min(16, slot - (slot > 5 ? 2 : slot > 2.5 ? 1 : 0)));
        inside(() => { for (const i of J) { const x = px(S.t + (i + .5) * st) - bw / 2, y0 = Math.min(q.Y(v[i]), q.y1 - 1), c = Math.min(3, bw / 3, (q.y1 - y0) / 2); g.fillStyle = col(i); g.beginPath(); g.roundRect(x, y0, bw, q.y1 - y0, [c, c, 0, 0]); g.fill(); } });
      };
      // orders
      const S = D[src], st = src === "f" ? WEEK : DAY, q = P[1];
      if (S) { const J = idx(S, st, S.b), hi = Math.max(...J.map(i => S.b[i]), 0) * 1.05; if (hi) { q.Y = v => q.y1 - v / hi * (q.y1 - q.y0); axis(q, steps(hi, 3), v => tidy(short(v))); bars(q, S, st, S.b, hi, () => ink.bar); } }
      // density
      const u = P[2]; u.Y = v => u.y1 - v / 100 * (u.y1 - u.y0); axis(u, [0, 50, 100], v => v); bars(u, w, WEEK, w.i, 100, tint);
      const m = Math.round(u.Y(50)) + .5; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.strokeStyle = ink.soft; line(0, m, W - AX, m); g.setLineDash([]); g.lineWidth = 1;
      P.forEach((z, i) => { reads[i].style.top = z.y0 - GAP + 3 + "px"; });
      read();
    }
    function read() {
      const w = D.w, k = at === null ? w.p.length - 1 : at, c = turn(k), q = near(k), S = D[src], l = at === null && S ? S.b.length - 1 : -1, s = l >= 0 && has(S.b[l]) ? { b: S.b[l], a: S.a[l] } : q;
      reads[0].innerHTML = `${X.cols.p}<b>${has(w.p[k]) ? price(w.p[k]) : "–"}</b>${c === null ? "" : `<i class="${c < 0 ? "down" : "up"}">${pct(c, 2, 1)}</i>`}<span>${W < 520 ? day(w.t + k * WEEK) : put(X.week, { t: day(w.t + k * WEEK) })}</span>`;
      reads[1].innerHTML = `${X.cols.b}<b>${s ? short(s.b) : "–"}</b><span>${X.note[src]}</span>` + (s && has(s.a) ? `<span>${put(X.above, { a: short(s.a) })}</span>` : "") + (src === "s" && (!s || S.b.length < 60) ? `<span>${put(X.noord, { t: day(S.t) })}</span>` : "");
      reads[2].innerHTML = `${X.dens}<b>${has(w.i[k]) ? w.i[k] : "–"}</b><span>${w.i.some(has) ? X.usual : X.nodens}</span>`;
      o.clearRect(0, 0, W, H); if (at === null || !P[0].Y || !has(w.p[k])) return;
      const x = Math.round(px(w.t + (k + .5) * WEEK)) + .5; o.strokeStyle = ink.soft; o.beginPath(); o.moveTo(x, GAP - 6); o.lineTo(x, H - BT); o.stroke();
      o.fillStyle = ink.bid; o.strokeStyle = ink.paper; o.lineWidth = 2; o.beginPath(); o.arc(x, P[0].Y(w.p[k]), 5, 0, 7); o.fill(); o.stroke(); o.lineWidth = 1;
    }
    function weeks() {
      const w = D.w, n = w.p.length, z = []; for (let k = n - 1; k >= Math.max(0, n - 26); k--) { const q = near(k); z.push(`<tr><td>${day(w.t + k * WEEK)}</td><td>${has(w.p[k]) ? price(w.p[k]) : "–"}</td><td>${q ? short(q.b) : "–"}</td><td>${has(w.i[k]) ? w.i[k] : "–"}</td></tr>`); }
      td.querySelector(".wk").innerHTML = `<tr><th scope="col">${X.date}</th><th scope="col">${X.cols.p}</th><th scope="col">${X.cols.b}</th><th scope="col">${X.dens}</th></tr>` + z.join("");
    }
    return { tr, id: r.i, fit() { td.colSpan = [...$("cols").children].filter(e => getComputedStyle(e).display !== "none").length; if (D && cv) paint(); }, paint: () => D && cv && paint(), end() { live = false; if (ro) ro.disconnect(); } };
  }

  // life of the page
  async function load(first) {
    try {
      const q = await fetch(X.up + "data/table.json", { cache: "no-cache" }); if (!q.ok) throw 0; const d = await q.json();
      if (T && d.t === T.t) { head(); return; }
      d.rows.forEach((r, i) => { r.no = i + 1; r.sh = r.b && r.a ? r.b / (r.b + r.a) : null; }); T = d;
      if (!COLS.some(c => c[0] === sort && c[2])) sort = "n";
      if (open && !T.rows.some(r => r.i === open)) { if (pane) pane.end(); pane = open = null; }
      head(); draw();
      const h = decodeURIComponent(location.hash.slice(1)); if (first && T.rows.some(r => r.i === h)) { toggle(h, true); rowOf(h).scrollIntoView({ block: "center" }); }
    } catch (e) { if (!T) { $("state").textContent = X.fail; $("state").classList.add("late"); } else head(); }
  }
  const dark = matchMedia("(prefers-color-scheme:dark)"), recolour = () => { theme(); if (T) { draw(); if (pane) pane.paint(); } };
  $("theme").onclick = () => { const now = document.documentElement.dataset.theme || (dark.matches ? "dark" : "light"), next = now === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = next; memo.set("theme", next); recolour(); };
  dark.addEventListener("change", recolour);
  let width = innerWidth; addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; if (pane) pane.fit(); } });
  document.addEventListener("click", e => { const b = e.target.closest("[data-copy]"); if (!b) return; navigator.clipboard.writeText(b.dataset.copy).then(() => { const s = b.textContent; b.textContent = X.copied; setTimeout(() => { b.textContent = s; }, 1600); }, () => { getSelection().selectAllChildren(b.previousElementSibling); }); });
  theme(); load(true); setInterval(() => { if (!document.hidden) load(); }, 300000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  if (document.fonts) document.fonts.ready.then(() => pane && pane.paint());
})();
