/* 후루요니 여신 성향 테스트 — app.js
 * 점수 방식: 문항 선택지의 여신 태그(g) + 성향 축 코사인 보정
 * 각 여신의 태그 점수는 여신별 평균·표준편차로 표준화해, 25명이 고르게 나오도록 보정한다.
 */
(function () {
  'use strict';

  var AXIS_KEYS = AXES.map(function (a) { return a.key; });
  var AXIS_NAME = {};
  AXES.forEach(function (a) { AXIS_NAME[a.key] = a.name; });

  var BY_ID = {};
  GODDESSES.forEach(function (g) { BY_ID[g.id] = g; });

  var TOTAL = QUESTIONS.length; // 20
  var state = { answers: new Array(TOTAL).fill(null), current: 0, result: null, shared: false };

  /* ── 유틸 ── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function vec(g) { return AXIS_KEYS.map(function (k) { return g.vec[k] || 0; }); }
  function norm(v) {
    var s = 0, i;
    for (i = 0; i < v.length; i++) s += v[i] * v[i];
    s = Math.sqrt(s);
    return s ? v.map(function (x) { return x / s; }) : v.map(function () { return 0; });
  }
  function dot(a, b) {
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  // 여신별 태그 점수의 평균/표준편차 (선택지 전체를 균등 가정한 이론값)
  var STAT = {};
  GODDESSES.forEach(function (g) {
    var mean = 0, varc = 0;
    QUESTIONS.forEach(function (q) {
      var vals = q.opts.map(function (o) { return (o.g && o.g[g.id]) || 0; });
      var m = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      var v = vals.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / vals.length;
      mean += m; varc += v;
    });
    STAT[g.id] = { mean: mean, sd: Math.sqrt(varc) || 1 };
  });

  var GNORM = {};
  GODDESSES.forEach(function (g) { GNORM[g.id] = norm(vec(g)); });

  function evaluate(answers) {
    var tags = {}, axes = {};
    AXIS_KEYS.forEach(function (k) { axes[k] = 0; });
    GODDESSES.forEach(function (g) { tags[g.id] = 0; });

    QUESTIONS.forEach(function (q, qi) {
      var oi = answers[qi];
      if (oi == null) return;
      var o = q.opts[oi];
      if (o.g) { for (var id in o.g) { if (id in tags) tags[id] += o.g[id]; } }
      if (o.w) { for (var k in o.w) { if (k in axes) axes[k] += o.w[k]; } }
    });

    var pv = norm(AXIS_KEYS.map(function (k) { return axes[k]; }));
    var ranked = GODDESSES.map(function (g) {
      var st = STAT[g.id];
      var z = (tags[g.id] - st.mean) / st.sd;
      var cos = dot(pv, GNORM[g.id]);
      return { id: g.id, z: z, cos: cos, score: z + 0.35 * cos };
    }).sort(function (a, b) { return b.score - a.score || b.cos - a.cos; });

    return { ranked: ranked, axes: axes, tags: tags };
  }

  /* ── 화면 전환 ── */
  function show(name) {
    ['intro', 'quiz', 'result'].forEach(function (s) {
      $('#screen-' + s).classList.toggle('active', s === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ── 퀴즈 ── */
  function renderQuestion() {
    var q = QUESTIONS[state.current];
    $('#q-index').textContent = 'Q' + (state.current + 1);
    $('#q-text').textContent = q.q;
    $('#q-now').textContent = String(state.current + 1);

    var done = state.current + 1;
    var pct = Math.round((done / TOTAL) * 100);
    $('#progress-bar').style.width = pct + '%';
    $('#progress').setAttribute('aria-valuenow', String(state.current + 1));

    var box = $('#options');
    box.innerHTML = '';
    q.opts.forEach(function (o, i) {
      var b = el('button', 'option');
      b.type = 'button';
      b.setAttribute('data-index', String(i));
      var ic = el('span', 'opt-icon', o.icon || '✿');
      ic.setAttribute('aria-hidden', 'true');
      b.appendChild(ic);
      b.appendChild(el('span', 'opt-text', o.t));
      var ar = el('span', 'opt-arrow', '→');
      ar.setAttribute('aria-hidden', 'true');
      b.appendChild(ar);
      b.addEventListener('click', function () { choose(i); });
      box.appendChild(b);
    });

    $('#btn-back').style.visibility = state.current === 0 ? 'hidden' : 'visible';
    $('#q-card').animate
      ? $('#q-card').animate(
          [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
          { duration: 260, easing: 'cubic-bezier(0.22,1,0.36,1)' }
        )
      : null;
  }

  function choose(i) {
    state.answers[state.current] = i;
    if (state.current < TOTAL - 1) {
      state.current += 1;
      renderQuestion();
    } else {
      finish();
    }
  }

  function finish() {
    var res = evaluate(state.answers);
    state.result = res;
    state.shared = false;
    var top = BY_ID[res.ranked[0].id];
    try {
      var url = new URL(window.location.href);
      url.searchParams.set('result', top.id);
      history.replaceState({ result: top.id }, '', url.toString());
    } catch (e) { /* noop */ }
    renderResult(top, res);
    show('result');
  }

  /* ── 결과 ── */
  function hexToRgba(hex, a) {
    if (!hex || hex[0] !== '#') return 'rgba(178,58,72,' + a + ')';
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function renderResult(g, res) {
    var root = $('#result-root');
    root.innerHTML = '';

    /* 히어로 */
    var hero = el('div', 'result-hero');

    var art = el('div', 'hero-art');
    art.style.setProperty('--glow', hexToRgba(g.color, 0.3));
    var img = el('img');
    img.src = g.img;
    img.alt = g.name + ' 공식 이미지';
    img.loading = 'eager';
    art.appendChild(img);

    var copy = el('div', 'hero-copy');
    copy.appendChild(el('p', 'result-label', state.shared ? 'SHARED RESULT' : 'YOUR GODDESS'));
    copy.appendChild(el('h1', 'hero-name', g.name));
    copy.appendChild(el('p', 'hero-name-ja', g.nameJa + ' · ' + g.weaponJa));
    copy.appendChild(el('p', 'hero-tagline', '“' + g.tagline + '”'));

    var chips = el('div', 'chips');
    var wc = el('span', 'chip weapon', '상징 무기 · ' + g.weapon);
    chips.appendChild(wc);
    g.keywords.forEach(function (k) { chips.appendChild(el('span', 'chip', '#' + k)); });
    copy.appendChild(chips);

    hero.appendChild(art);
    hero.appendChild(copy);
    root.appendChild(hero);

    /* 패널 */
    var panels = el('div', 'panels');

    // 1. 성향 분석
    var p1 = el('div', 'panel');
    p1.appendChild(panelTitle('1', '성향 분석'));
    p1.appendChild(el('p', null, g.analysis));
    panels.appendChild(p1);

    // 2. 추천 플레이 스타일
    var p2 = el('div', 'panel');
    p2.appendChild(panelTitle('2', '추천 플레이 스타일'));
    var ul = el('ul', 'play-list');
    g.play.forEach(function (t) { ul.appendChild(el('li', null, t)); });
    p2.appendChild(ul);
    panels.appendChild(p2);

    // 3. 성향 그래프
    var p3 = el('div', 'panel');
    p3.appendChild(panelTitle('3', state.shared ? '이 여신의 성향 프로필' : '당신의 결투 성향'));
    var cw = el('div', 'chart-wrap');
    var canvas = el('canvas', 'chart-canvas');
    canvas.width = 600; canvas.height = 600;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '성향 축 그래프');
    cw.appendChild(canvas);
    var list = el('div', 'axis-list');
    var maxAxis = Math.max.apply(null, AXIS_KEYS.map(function (k) { return res.axes[k]; })) || 1;
    AXIS_KEYS.forEach(function (k) {
      var val = Math.round((res.axes[k] / maxAxis) * 100);
      var row = el('div', 'axis-row');
      row.appendChild(el('span', 'name', AXIS_NAME[k]));
      var track = el('div', 'axis-track');
      var fill = el('div', 'axis-fill');
      fill.style.width = Math.max(3, val) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'val', String(val)));
      list.appendChild(row);
    });
    cw.appendChild(list);
    p3.appendChild(cw);
    panels.appendChild(p3);

    // 4. 시너지
    var p4 = el('div', 'panel');
    p4.appendChild(panelTitle('4', '함께 쓰면 강한 여신'));
    p4.appendChild(el('p', null, g.name + josa(g.name, '과', '와') + ' 실제로 시너지가 좋은 파트너입니다. 두 번째 여신을 고를 때 참고해 보세요.'));
    var grid = el('div', 'synergy-grid');
    g.synergy.forEach(function (s) {
      var p = BY_ID[s.id];
      if (!p) return;
      var card = el('div', 'synergy');
      var a = el('div', 'synergy-art');
      var im = el('img');
      im.src = p.img;
      im.alt = p.name + ' 공식 이미지';
      im.loading = 'lazy';
      a.appendChild(im);
      var body = el('div', 'synergy-body');
      body.appendChild(el('h3', null, p.name));
      body.appendChild(el('p', 'w', '상징 무기 · ' + p.weapon));
      body.appendChild(el('p', null, s.why));
      card.appendChild(a);
      card.appendChild(body);
      grid.appendChild(card);
    });
    p4.appendChild(grid);
    panels.appendChild(p4);

    root.appendChild(panels);

    requestAnimationFrame(function () { drawRadar(canvas, res.axes, g.color); });
    state.renderedGoddess = g;
    state.renderedResult = res;
  }


  // 받침 유무에 따른 조사 선택
  function josa(word, withBatchim, withoutBatchim) {
    var w = String(word || '').trim();
    if (!w) return withoutBatchim;
    var code = w.charCodeAt(w.length - 1);
    if (code < 0xac00 || code > 0xd7a3) return withoutBatchim;
    return ((code - 0xac00) % 28) ? withBatchim : withoutBatchim;
  }

  function panelTitle(num, text) {
    var h = el('h2', 'panel-title');
    h.appendChild(el('span', 'num', num));
    h.appendChild(el('span', null, text));
    return h;
  }

  /* ── 레이더 차트 ── */
  function drawRadar(canvas, axes, color) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = canvas.width, H = canvas.height;
    var cx = W / 2, cy = H / 2 + 6;
    var R = Math.min(W, H) * 0.33;
    var n = AXIS_KEYS.length;
    var dpr = window.devicePixelRatio || 1;

    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = '100%';
    ctx.scale(dpr, dpr);
    W = W; H = H;

    ctx.clearRect(0, 0, W, H);
    var maxAxis = Math.max.apply(null, AXIS_KEYS.map(function (k) { return axes[k]; })) || 1;

    function pt(i, r) {
      var ang = (Math.PI * 2 * i) / n - Math.PI / 2;
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    }

    // 격자
    for (var ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var p = pt(i, (R * ring) / 4);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.strokeStyle = ring === 4 ? 'rgba(42,38,34,0.18)' : 'rgba(42,38,34,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // 축
    for (var j = 0; j < n; j++) {
      var e = pt(j, R);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(e[0], e[1]);
      ctx.strokeStyle = 'rgba(42,38,34,0.08)'; ctx.stroke();
    }
    // 데이터
    ctx.beginPath();
    for (var k = 0; k < n; k++) {
      var v = axes[AXIS_KEYS[k]] / maxAxis;
      var q = pt(k, Math.max(0.06, v) * R);
      if (k === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    }
    ctx.closePath();
    ctx.fillStyle = hexToRgba(color, 0.22);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(color, 0.95);
    ctx.lineWidth = 2;
    ctx.stroke();
    // 점
    for (var m = 0; m < n; m++) {
      var v2 = axes[AXIS_KEYS[m]] / maxAxis;
      var d = pt(m, Math.max(0.06, v2) * R);
      ctx.beginPath(); ctx.arc(d[0], d[1], 3.4, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // 라벨
    ctx.font = '600 12px "Noto Sans KR", sans-serif';
    ctx.fillStyle = '#5c544c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var l = 0; l < n; l++) {
      var lp = pt(l, R + 24);
      ctx.fillText(AXIS_NAME[AXIS_KEYS[l]], lp[0], lp[1]);
    }
  }

  /* ── 공유 카드 이미지 (1080×1350 PNG, 외부 라이브러리 없이 canvas) ── */
  var CARD_W = 1080, CARD_H = 1350;
  var SERIF = '"Noto Serif KR", "Nanum Myeongjo", Batang, serif';
  var SANS = '"Noto Sans KR", -apple-system, "Malgun Gothic", sans-serif';

  function loadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var faces = [
      '800 84px "Noto Serif KR"', '700 33px "Noto Serif KR"',
      '600 22px "Noto Serif KR"', '500 25px "Noto Serif KR"',
      '700 22px "Noto Sans KR"', '700 19px "Noto Sans KR"',
      '500 20px "Noto Sans KR"', '400 25px "Noto Sans KR"'
    ];
    var p = Promise.all(faces.map(function (f) {
      return document.fonts.load(f, '가나다라ABC123ひみか銃刀傘簪').catch(function () { /* noop */ });
    }));
    return Promise.race([p, new Promise(function (r) { setTimeout(r, 3000); })]);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function setFont(ctx, weight, size, fam) { ctx.font = weight + ' ' + size + 'px ' + fam; }

  // 폭에 맞게 글자 크기를 줄인다
  function fitSize(ctx, str, maxW, size, min, weight, fam) {
    var s = size;
    setFont(ctx, weight, s, fam);
    while (s > min && ctx.measureText(str).width > maxW) {
      s -= 1;
      setFont(ctx, weight, s, fam);
    }
    return s;
  }

  // 어절 단위로 줄바꿈(너무 긴 어절은 글자 단위로 끊는다)
  function wrapText(ctx, str, maxW, maxLines) {
    var words = String(str).replace(/\s+/g, ' ').trim().split(' ');
    var lines = [], line = '', i, j, ch, cur;
    function wide(t) { return ctx.measureText(t).width > maxW; }
    for (i = 0; i < words.length; i++) {
      var t = line ? line + ' ' + words[i] : words[i];
      if (!wide(t)) { line = t; continue; }
      if (line) { lines.push(line); line = ''; }
      if (!wide(words[i])) { line = words[i]; continue; }
      cur = '';
      for (j = 0; j < words[i].length; j++) {
        ch = words[i][j];
        if (cur && wide(cur + ch)) { lines.push(cur); cur = ch; } else { cur += ch; }
      }
      line = cur;
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length && wide(last + '…')) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/[\s,·]+$/, '') + '…';
    }
    return lines;
  }

  // 카드마다 같은 배치가 나오도록 id로 시드를 고정
  function seededRandom(seedStr) {
    var seed = 0, i;
    for (i = 0; i < String(seedStr).length; i++) seed = (seed * 31 + String(seedStr).charCodeAt(i)) % 2147483647;
    if (seed <= 0) seed += 2147483646;
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  function drawPetal(ctx, x, y, size, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    var gd = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    gd.addColorStop(0, '#fbd3dc');
    gd.addColorStop(1, '#eb9fb0');
    ctx.fillStyle = gd;
    ctx.beginPath();
    ctx.moveTo(0, -size / 2);
    ctx.bezierCurveTo(size * 0.62, -size * 0.28, size * 0.44, size * 0.34, 0, size / 2);
    ctx.bezierCurveTo(-size * 0.44, size * 0.34, -size * 0.62, -size * 0.28, 0, -size / 2);
    ctx.fill();
    ctx.restore();
  }

  // 이미지를 상자 안에 꽉 채워(cover) 그린다 — 얼굴이 위쪽에 오도록 상단 정렬
  function drawImageCover(ctx, img, x, y, w, h, topBias) {
    if (!img || !img.width) return;
    var scale = Math.max(w / img.width, h / img.height);
    var dw = img.width * scale, dh = img.height * scale;
    var dx = x + (w - dw) / 2;
    var dy = y - (dh - h) * (topBias == null ? 0.1 : topBias);
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  // 이미지를 비율 유지로 상자 하단에 맞춰 그린다
  function drawImageContainBottom(ctx, img, bx, by, bw, bh) {
    if (!img || !img.width) return;
    var scale = Math.min(bw / img.width, bh / img.height);
    var dw = img.width * scale, dh = img.height * scale;
    ctx.drawImage(img, bx + (bw - dw) / 2, by + bh - dh, dw, dh);
  }

  function sectionHead(ctx, label, y, tint) {
    var x = 96;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.beginPath();
    ctx.moveTo(x + 5, y - 6); ctx.lineTo(x + 11, y); ctx.lineTo(x + 5, y + 6); ctx.lineTo(x - 1, y);
    ctx.closePath();
    ctx.fillStyle = tint;
    ctx.fill();
    setFont(ctx, '700', 17, SANS);
    ctx.letterSpacing = '3px';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(58,50,44,0.72)';
    ctx.fillText(label, x + 24, y + 1);
    var tw = ctx.measureText(label).width;
    ctx.letterSpacing = '0px';
    ctx.beginPath();
    ctx.moveTo(x + 40 + tw, y);
    ctx.lineTo(CARD_W - 96, y);
    ctx.strokeStyle = 'rgba(42,38,34,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function shortSummary(g, max) {
    var parts = String(g.analysis || '').split('. ');
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].trim();
      if (!s) continue;
      var cand = out ? out + ' ' + s + '.' : s + '.';
      if (out && cand.length > max) break;
      out = cand;
      if (out.length >= max * 0.72) break;
    }
    return out;
  }

  function paintCard(ctx, g, res, heroImg, thumbImgs, partners) {
    var W = CARD_W, H = CARD_H;
    var ink = '#2a2622', inkSoft = '#4a433c', faint = 'rgba(70,62,54,0.6)';
    var tint = g.color || '#b23a48';
    var rand = seededRandom(g.id);

    ctx.clearRect(0, 0, W, H);

    /* 배경 — 벚꽃빛 화지 */
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fffaf5');
    bg.addColorStop(0.46, '#fdf1ea');
    bg.addColorStop(1, '#f7e5e9');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    function glow(cx, cy, r, color) {
      var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, color);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }
    glow(W * 0.14, H * 0.01, 580, 'rgba(247,197,209,0.55)');
    glow(W * 0.95, H * 0.13, 520, 'rgba(224,231,244,0.55)');
    glow(W * 0.5, H * 1.05, 680, 'rgba(246,212,221,0.62)');

    /* 화지 결 */
    ctx.save();
    ctx.globalAlpha = 0.03;
    ctx.strokeStyle = '#7a5a42';
    ctx.lineWidth = 1;
    for (var lx = 0; lx < W; lx += 7) { ctx.beginPath(); ctx.moveTo(lx + 0.5, 0); ctx.lineTo(lx + 0.5, H); ctx.stroke(); }
    for (var ly = 0; ly < H; ly += 6) { ctx.beginPath(); ctx.moveTo(0, ly + 0.5); ctx.lineTo(W, ly + 0.5); ctx.stroke(); }
    ctx.restore();

    /* 흩날리는 꽃잎 */
    for (var p = 0; p < 22; p++) {
      var px = rand() * W, py = rand() * H;
      var ps = 24 + rand() * 42;
      drawPetal(ctx, px, py, ps, rand() * Math.PI * 2, 0.1 + rand() * 0.14);
    }

    /* 프레임 */
    ctx.save();
    roundRectPath(ctx, 34, 34, W - 68, H - 68, 30);
    ctx.strokeStyle = hexToRgba(tint, 0.22);
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRectPath(ctx, 50, 50, W - 100, H - 100, 22);
    ctx.strokeStyle = 'rgba(184,144,47,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 모서리 장식
    [[50, 50, 1, 1], [W - 50, 50, -1, 1], [50, H - 50, 1, -1], [W - 50, H - 50, -1, -1]].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0] + 26 * c[2], c[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0], c[1] + 26 * c[3]);
      ctx.strokeStyle = hexToRgba(tint, 0.45);
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    ctx.restore();

    /* 헤더 */
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '5px';
    setFont(ctx, '700', 17, SANS);
    ctx.fillStyle = 'rgba(178,58,72,0.58)';
    ctx.fillText('FURUYONI GODDESS TEST', W / 2, 110);
    ctx.letterSpacing = '0px';

    var title = '벚꽃 내리는 시대에 결투를 · 여신 성향 테스트';
    fitSize(ctx, title, W - 200, 33, 24, '700', SERIF);
    ctx.fillStyle = ink;
    ctx.fillText(title, W / 2, 160);

    // 장식선
    ctx.strokeStyle = 'rgba(184,144,47,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 74, 186); ctx.lineTo(W / 2 - 16, 186); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 + 16, 186); ctx.lineTo(W / 2 + 74, 186); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W / 2, 180); ctx.lineTo(W / 2 + 6, 186); ctx.lineTo(W / 2, 192); ctx.lineTo(W / 2 - 6, 186);
    ctx.closePath();
    ctx.fillStyle = 'rgba(184,144,47,0.85)';
    ctx.fill();
    ctx.restore();

    /* 히어로 */
    var bx = 96, by = 204, bw = 340, bh = 410;
    ctx.save();
    ctx.shadowColor = 'rgba(90,40,50,0.16)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#fffdfb';
    roundRectPath(ctx, bx, by, bw, bh, 26);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, bx, by, bw, bh, 26);
    ctx.clip();
    var hg = ctx.createLinearGradient(bx, by, bx, by + bh);
    hg.addColorStop(0, 'rgba(255,255,255,0.96)');
    hg.addColorStop(1, hexToRgba(tint, 0.12));
    ctx.fillStyle = hg;
    ctx.fillRect(bx, by, bw, bh);
    var rg2 = ctx.createRadialGradient(bx + bw / 2, by + bh * 0.4, 12, bx + bw / 2, by + bh * 0.4, bw * 0.8);
    rg2.addColorStop(0, hexToRgba(tint, 0.24));
    rg2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(bx, by, bw, bh);
    ctx.shadowColor = 'rgba(70,40,40,0.22)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    drawImageContainBottom(ctx, heroImg, bx + 12, by + 16, bw - 24, bh - 20);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, bx + 1, by + 1, bw - 2, bh - 2, 25);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRectPath(ctx, bx + 8, by + 8, bw - 16, bh - 16, 20);
    ctx.strokeStyle = hexToRgba(tint, 0.16);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* 이름 · 무기 · 키워드 */
    var tx = 488, tw = CARD_W - 96 - tx; // 496
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.letterSpacing = '4px';
    setFont(ctx, '700', 15, SANS);
    ctx.fillStyle = hexToRgba(tint, 0.8);
    ctx.fillText(state.shared ? 'SHARED RESULT' : 'YOUR GODDESS', tx, 238);
    ctx.letterSpacing = '0px';

    fitSize(ctx, g.name, tw, 86, 52, '800', SERIF);
    ctx.fillStyle = ink;
    ctx.fillText(g.name, tx, 322);

    setFont(ctx, '500', 21, SANS);
    ctx.fillStyle = faint;
    ctx.fillText(g.nameJa + ' · ' + g.weaponJa, tx, 360);

    // 상징 무기 알약
    var pill = '상징 무기 · ' + g.weapon;
    setFont(ctx, '600', 19, SANS);
    var pw = ctx.measureText(pill).width + 34;
    roundRectPath(ctx, tx, 384, pw, 42, 21);
    ctx.fillStyle = hexToRgba(tint, 0.1);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(tint, 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hexToRgba(tint, 0.95);
    ctx.textBaseline = 'middle';
    ctx.fillText(pill, tx + 17, 406);
    ctx.textBaseline = 'alphabetic';

    // 키워드 칩
    var cx0 = tx, cy0 = 446, chipH = 40, gap = 9;
    setFont(ctx, '500', 18, SANS);
    g.keywords.forEach(function (k) {
      var label = '#' + k;
      var cw = ctx.measureText(label).width + 28;
      if (cx0 + cw > CARD_W - 96 && cx0 > tx) { cx0 = tx; cy0 += chipH + gap; }
      roundRectPath(ctx, cx0, cy0, cw, chipH, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,38,34,0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = inkSoft;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx0 + 14, cy0 + chipH / 2 + 1);
      ctx.textBaseline = 'alphabetic';
      cx0 += cw + gap;
    });

    // 한 줄 문구
    var qy = Math.max(cy0 + chipH + 34, 512);
    setFont(ctx, '500', 24, SERIF);
    ctx.fillStyle = 'rgba(58,50,44,0.9)';
    var qLines = wrapText(ctx, '“' + g.tagline + '”', tw, 2);
    qLines.forEach(function (ln, i) { ctx.fillText(ln, tx, qy + i * 34); });
    ctx.restore();

    /* 성향 요약 */
    sectionHead(ctx, '성향 한눈에', 664, tint);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, '400', 24, SANS);
    ctx.fillStyle = inkSoft;
    var sum = wrapText(ctx, shortSummary(g, 112), CARD_W - 192, 3);
    sum.forEach(function (ln, i) { ctx.fillText(ln, 96, 706 + i * 37); });
    ctx.restore();

    /* 주요 성향 막대 */
    sectionHead(ctx, '주요 성향', 826, tint);
    var top = AXIS_KEYS.map(function (k) {
      return { key: k, val: res.axes[k] || 0 };
    }).sort(function (a, b) { return b.val - a.val; }).slice(0, 5);
    var mx = Math.max.apply(null, top.map(function (t) { return t.val; })) || 1;
    ctx.save();
    top.forEach(function (t, i) {
      var y = 866 + i * 40;
      var pct = Math.round((t.val / mx) * 100);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      setFont(ctx, '600', 19, SANS);
      ctx.fillStyle = inkSoft;
      ctx.fillText(AXIS_NAME[t.key], 96, y + 1);

      roundRectPath(ctx, 200, y - 6, 640, 13, 7);
      ctx.fillStyle = 'rgba(42,38,34,0.075)';
      ctx.fill();

      var fillW = Math.max(24, (pct / 100) * 640);
      var fg = ctx.createLinearGradient(200, 0, 200 + fillW, 0);
      fg.addColorStop(0, hexToRgba(tint, 0.45));
      fg.addColorStop(1, tint);
      roundRectPath(ctx, 200, y - 6, fillW, 13, 7);
      ctx.fillStyle = fg;
      ctx.fill();

      ctx.textAlign = 'right';
      setFont(ctx, '700', 18, SANS);
      ctx.fillStyle = 'rgba(70,62,54,0.72)';
      ctx.fillText(String(pct), CARD_W - 96, y + 1);
    });
    ctx.restore();

    /* 함께 쓰면 강한 여신 */
    sectionHead(ctx, '함께 쓰면 강한 여신', 1086, tint);
    var cardW = (CARD_W - 192 - 32) / 3, cardH = 96, cardY = 1104;
    ctx.save();
    partners.forEach(function (p, i) {
      var x = 96 + i * (cardW + 16);
      ctx.save();
      roundRectPath(ctx, x, cardY, cardW, cardH, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.66)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,38,34,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      var ccx = x + 50, ccy = cardY + cardH / 2, cr = 31;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ccx, ccy, cr, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#f6ecef';
      ctx.fillRect(ccx - cr, ccy - cr, cr * 2, cr * 2);
      drawImageCover(ctx, thumbImgs[i], ccx - cr, ccy - cr, cr * 2, cr * 2, 0.04);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(ccx, ccy, cr, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(p.color || '#b23a48', 0.35);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      fitSize(ctx, p.name, cardW - 110, 22, 15, '700', SERIF);
      ctx.fillStyle = ink;
      ctx.fillText(p.name, x + 92, cardY + 46);
      setFont(ctx, '500', 15, SANS);
      ctx.fillStyle = faint;
      ctx.fillText(p.weapon, x + 92, cardY + 72);
      ctx.restore();
    });
    ctx.restore();

    /* 푸터 */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(96, 1222);
    ctx.lineTo(CARD_W - 96, 1222);
    ctx.strokeStyle = 'rgba(42,38,34,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '1px';
    setFont(ctx, '700', 21, SANS);
    ctx.fillStyle = 'rgba(48,42,38,0.7)';
    ctx.fillText('dizziness0.github.io/test', W / 2, 1254);
    ctx.letterSpacing = '0px';
    setFont(ctx, '400', 15, SANS);
    ctx.fillStyle = 'rgba(70,62,54,0.48)';
    ctx.fillText('여신 이미지 © BakaFire Party · 팬이 만든 비공식 성향 테스트', W / 2, 1280);
    ctx.restore();
  }

  function buildShareCard(g, res) {
    var partners = (g.synergy || []).map(function (s) { return BY_ID[s.id]; }).filter(Boolean).slice(0, 3);
    var srcs = [g.img].concat(partners.map(function (p) { return p.img; }));
    return fontsReady()
      .then(function () {
        return Promise.all(srcs.map(loadImage));
      })
      .then(function (imgs) {
        var canvas = document.createElement('canvas');
        canvas.width = CARD_W;
        canvas.height = CARD_H;
        var ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas unavailable');
        paintCard(ctx, g, res, imgs[0], imgs.slice(1), partners);
        return canvas;
      });
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('toBlob failed')); }, 'image/png');
      } else {
        try {
          var data = canvas.toDataURL('image/png').split(',')[1];
          var bin = atob(data), arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch (e) { reject(e); }
      }
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 4000);
  }

  var cardBusy = false;
  function saveShareImage() {
    var g = state.renderedGoddess, res = state.renderedResult;
    if (!g || !res || cardBusy) return;
    var btn = $('#btn-share-image');
    cardBusy = true;
    if (btn) btn.disabled = true;
    toast('공유 카드를 만드는 중이에요…');

    buildShareCard(g, res)
      .then(canvasToBlob)
      .then(function (blob) {
        var name = 'furuyoni-result-' + g.id + '.png';
        var file = null;
        var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
          (navigator.maxTouchPoints > 1 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
        if (mobile && file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
          return navigator.share({
            files: [file],
            title: g.name + ' · 후루요니 여신 성향 테스트',
            text: g.name + ' — ' + g.tagline
          }).then(function () {
            toast('공유 카드를 보냈어요.');
          }).catch(function (err) {
            if (err && err.name === 'AbortError') { toast('공유를 취소했어요.'); return; }
            downloadBlob(blob, name);
            toast('공유 이미지를 저장했어요. (1080×1350 PNG)');
          });
        }
        downloadBlob(blob, name);
        toast('공유 이미지를 저장했어요. (1080×1350 PNG)');
        return null;
      })
      .catch(function () {
        toast('공유 이미지를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      })
      .then(function () {
        cardBusy = false;
        if (btn) btn.disabled = false;
      });
  }

  /* ── 복사 / 공유 ── */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('execCommand failed')); }
      catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }

  function shareUrl() {
    var g = state.renderedGoddess;
    var url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('result', g.id);
    return url.toString();
  }

  function resultText() {
    var g = state.renderedGoddess;
    var partners = g.synergy.map(function (s) {
      var p = BY_ID[s.id];
      return p ? p.name + '(' + p.weapon + ')' : '';
    }).filter(Boolean).join(', ');
    return [
      '🌸 후루요니 여신 성향 테스트',
      '',
      '나와 가장 잘 맞는 여신: ' + g.name + ' (' + g.weapon + ')',
      '핵심 키워드: ' + g.keywords.join(', '),
      '“' + g.tagline + '”',
      '',
      '시너지 파트너: ' + partners,
      '',
      '결과 보기 → ' + shareUrl()
    ].join('\n');
  }

  /* ── URL로 결과 열기 ── */
  function fromUrl() {
    var params = new URLSearchParams(window.location.search);
    var key = params.get('result');
    if (!key) return false;
    key = key.trim().toLowerCase();
    var g = BY_ID[key];
    if (!g) {
      var num = parseInt(key, 10);
      if (!isNaN(num)) g = GODDESSES.filter(function (x) { return x.no === num; })[0];
    }
    if (!g) {
      g = GODDESSES.filter(function (x) {
        return x.name === key || x.nameJa === key || x.name.toLowerCase() === key;
      })[0];
    }
    if (!g) return false;
    state.shared = true;
    var fake = new Array(TOTAL).fill(null);
    var res = evaluate(fake);
    // 공유 URL은 성향 축을 그 여신의 벡터로 표시한다
    var axes = {};
    AXIS_KEYS.forEach(function (k) { axes[k] = g.vec[k] || 0; });
    res.axes = axes;
    renderResult(g, res);
    show('result');
    return true;
  }

  /* ── 시작 / 초기화 ── */
  function start() {
    state.answers = new Array(TOTAL).fill(null);
    state.current = 0;
    if (window.location.search) {
      try {
        var u = new URL(window.location.href);
        u.search = '';
        history.replaceState({}, '', u.toString());
      } catch (e) { /* noop */ }
    }
    renderQuestion();
    show('quiz');
  }

  /* ── 벚꽃 ── */
  function petals() {
    var host = $('#petals');
    if (!host || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var count = window.innerWidth < 600 ? 9 : 15;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'petal';
      var size = 7 + Math.random() * 9;
      p.style.left = (Math.random() * 100) + '%';
      p.style.width = size + 'px';
      p.style.height = size + 'px';
      p.style.opacity = String(0.28 + Math.random() * 0.38);
      p.style.animationDuration = (11 + Math.random() * 12) + 's';
      p.style.animationDelay = (-Math.random() * 18) + 's';
      p.style.setProperty('--drift', (Math.random() * 160 - 70) + 'px');
      host.appendChild(p);
    }
  }

  /* ── 이벤트 ── */
  function bind() {
    $('#btn-start').addEventListener('click', start);
    $('#btn-back').addEventListener('click', function () {
      if (state.current > 0) { state.current -= 1; renderQuestion(); }
    });
    $('#btn-share-image').addEventListener('click', saveShareImage);
    $('#btn-copy-link').addEventListener('click', function () {
      copyText(shareUrl()).then(function () { toast('결과 링크를 복사했어요. 붙여넣기 해 보세요.'); },
        function () { toast('복사가 막혔어요. 주소창의 링크를 복사해 주세요.'); });
    });
    $('#btn-copy-text').addEventListener('click', function () {
      copyText(resultText()).then(function () { toast('결과 텍스트를 복사했어요.'); },
        function () { toast('복사가 막혔어요. 화면의 결과를 직접 선택해 주세요.'); });
    });
    $('#btn-retry').addEventListener('click', start);

    // 키보드 1~4로 선택
    document.addEventListener('keydown', function (e) {
      if (!$('#screen-quiz').classList.contains('active')) return;
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= 4) {
        var q = QUESTIONS[state.current];
        if (q && q.opts[n - 1]) choose(n - 1);
      } else if (e.key === 'Backspace' && state.current > 0 && e.target.tagName !== 'INPUT') {
        state.current -= 1; renderQuestion();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    petals();
    bind();
    if (!fromUrl()) show('intro');
  });
})();
