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
    p4.appendChild(el('p', null, g.name + josa(g.name, '와', '과') + ' 실제로 시너지가 좋은 파트너입니다. 두 번째 여신을 고를 때 참고해 보세요.'));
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
