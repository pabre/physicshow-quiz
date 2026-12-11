/* 피직쇼 이알백 단원 평가 — 문항 그리기, 쪽 나누기, 채점, 해설, OMR */
(function () {
  'use strict';
  var E = window.EXAM;
  if (!E || !E.questions) return;
  var Q = E.questions, N = Q.length;
  var KEY = 'pq200:' + E.id;
  var CIRC = ['①', '②', '③', '④', '⑤'];
  var BK = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'];
  var TOTAL = Q.reduce(function (s, q) { return s + q.points; }, 0);
  var paper = document.getElementById('paper');
  var head = document.getElementById('xhead');
  var notice = document.getElementById('notice');
  var scoreCell = document.getElementById('scoreCell');

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function H(s) { return String(s == null ? '' : s).replace(/<보\s?기>/g, '<span class="nb">&lt;보기&gt;</span>'); }
  function svgMark(kind) {
    var d = kind === 'o'
      ? 'M52 9 C25 5 7 24 8 49 C9 76 29 94 54 92 C79 90 95 71 92 47 C89 24 70 7 43 10'
      : 'M84 8 L18 94';
    return '<svg class="gmark" viewBox="0 0 100 100" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  /* ---------- 상태 ---------- */
  function fresh() { return { ans: Q.map(function () { return 0; }), lock: Q.map(function () { return false; }), graded: false, score: null, first: null, best: null, tries: 0 }; }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.ans && s.ans.length === N && s.sig === E.sig) return s;
    } catch (e) {}
    return null;
  }
  function save() { try { state.sig = E.sig; localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  var state = load() || fresh();
  var kept = null;
  try { kept = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (kept && kept.best != null && state.best == null && kept.sig === E.sig) state.best = kept.best;

  /* ---------- 문항 그리기 ---------- */
  var qEls = [];
  function buildQ(q, i) {
    var a = el('article', 'q'); a.id = 'q' + (i + 1);
    var pts = ' <span class="pts">[' + q.points + '점]</span>';
    var stem = el('div', 'q-stem');
    stem.appendChild(el('span', 'q-no', (i + 1) + '.'));
    stem.appendChild(el('span', 'q-text', H(q.stem) + (q.ask ? '' : pts)));
    a.appendChild(stem);
    var body = el('div', 'q-body');
    if (q.fig) { var f = el('figure', 'q-fig', q.fig + (q.figCap ? '<figcaption>' + H(q.figCap) + '</figcaption>' : '')); f.style.margin = '10px 0 4px'; body.appendChild(f); }
    if (q.passage) {
      var pz = el('div', 'q-passage', H(q.passage)), ps = pz.querySelectorAll('p');
      for (var z = 0; z < ps.length; z++) if (/^\s*(\([가-힣]\)|[㉠-㉭]|[ⓐ-ⓩ]|\([A-Z]\))\s/.test(ps[z].textContent)) ps[z].className += ' hang';
      body.appendChild(pz);
    }
    if (q.table) {
      var t = '<table class="q-table">';
      if (q.table.head) t += '<thead><tr>' + q.table.head.map(function (c) { return '<th>' + H(c) + '</th>'; }).join('') + '</tr></thead>';
      t += '<tbody>' + q.table.rows.map(function (r) {
        return '<tr>' + r.map(function (c, j) { return (j === 0 && q.table.rowHead ? '<th>' : '<td>') + H(c) + (j === 0 && q.table.rowHead ? '</th>' : '</td>'); }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
      if (q.table.cap) t += '<div class="q-cap">' + H(q.table.cap) + '</div>';
      body.appendChild(el('div', 'q-tablewrap', t));
    }
    if (q.ask) body.appendChild(el('div', 'q-ask', H(q.ask) + pts));
    if (q.bogi) {
      var b = el('div', 'bogi', '<span class="bogi-cap">&lt;보 기&gt;</span><ul>' + q.bogi.map(function (s, k) {
        return '<li><span class="bk">' + BK[k] + '.</span><span>' + H(s) + '</span></li>';
      }).join('') + '</ul>');
      body.appendChild(b);
    }
    var isPair = Array.isArray(q.choices[0]);
    if (isPair) {
      var cols = q.choices[0].length;
      var tb = '<table class="ctable">';
      if (q.choiceHead) tb += '<thead><tr><th><span class="ct" style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:6px;margin-left:1.8em">' + q.choiceHead.map(function (h) { return '<span>' + H(h) + '</span>'; }).join('') + '</span></th></tr></thead>';
      tb += '<tbody>' + q.choices.map(function (row, c) {
        return '<tr><td><button type="button" class="ch" data-c="' + (c + 1) + '"><span class="cn">' + (c + 1) + '</span><span class="ct" style="grid-template-columns:repeat(' + cols + ',1fr)">' + row.map(function (x) { return '<span>' + H(x) + '</span>'; }).join('') + '</span></button></td></tr>';
      }).join('') + '</tbody></table>';
      body.appendChild(el('div', 'choices-wrap', tb));
    } else {
      var maxLen = Math.max.apply(null, q.choices.map(function (s) { return String(s).replace(/<[^>]+>/g, '').length; }));
      var cls = 'choices' + (maxLen <= 3 ? ' grid5' : maxLen <= 9 ? ' grid' : '');
      var ul = el('ul', cls, q.choices.map(function (s, c) {
        return '<li><button type="button" class="ch" data-c="' + (c + 1) + '"><span class="cn">' + (c + 1) + '</span><span class="ct">' + H(s) + '</span></button></li>';
      }).join(''));
      body.appendChild(ul);
    }
    a.appendChild(body);
    a.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.ch') : null;
      if (!btn) return;
      setAns(i, +btn.getAttribute('data-c'));
    });
    return a;
  }
  for (var i = 0; i < N; i++) qEls.push(buildQ(Q[i], i));

  function chBtns(i) { return qEls[i].querySelectorAll('.ch'); }
  function paintSel(i) {
    var bs = chBtns(i);
    for (var c = 0; c < bs.length; c++) {
      var on = state.ans[i] === c + 1;
      bs[c].classList.toggle('sel', on);
      bs[c].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function setAns(i, c) {
    if (state.graded || state.lock[i]) return;
    state.ans[i] = state.ans[i] === c ? 0 : c;
    paintSel(i); syncOmr(); updateBar(); save();
  }

  /* ---------- 해설 ---------- */
  function sceneHtml(q) {
    if (!q.scene) return '';
    var t = q.scene.t || '', name = q.scene.name || '';
    var label = '영상 ' + (t ? t + ' ' : '') + '「' + name + '」';
    if (E.video) {
      var p = String(t).split(':').map(Number), sec = p.length === 2 ? p[0] * 60 + p[1] : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0;
      var url = E.video + (sec ? (E.video.indexOf('?') >= 0 ? '&' : '?') + 't=' + sec + 's' : '');
      return '<div class="expl-scene">다시 볼 곳: <a href="' + url + '" target="_blank" rel="noopener">' + label + '</a></div>';
    }
    return '<div class="expl-scene">다시 볼 곳: ' + label + '</div>';
  }
  function buildExpl(q, i) {
    var ok = state.ans[i] === q.answer;
    var h = '<div class="expl-head"><span class="lab">정답</span><span class="ansno">' + CIRC[q.answer - 1] + '</span>' +
      '<span class="mine">' + (state.ans[i] ? '내가 고른 답 ' + CIRC[state.ans[i] - 1] : '답하지 않음') + '</span>' +
      '<span class="got">' + (ok ? '+' + q.points + '점' : '0점') + '</span></div>';
    h += '<div class="expl-body">' + H(q.explain) + '</div>';
    if (q.notes && q.notes.length) {
      h += '<ul class="expl-notes">' + q.notes.map(function (n) {
        return '<li class="' + (n.ok ? 'o' : 'x') + '"><span class="k">' + H(n.k) + (/^[ㄱ-ㅎ]$/.test(n.k) ? '.' : '') + '</span><span class="ox">' + (n.ok ? '○' : '×') + '</span><span>' + H(n.t) + '</span></li>';
      }).join('') + '</ul>';
    }
    if (q.key) h += '<div class="expl-key"><span class="lab2">이것만 지켜라</span><span>' + H(q.key) + '</span></div>';
    h += sceneHtml(q);
    return el('div', 'expl', h);
  }
  function clearGrade(i) {
    var a = qEls[i];
    a.classList.remove('graded', 'ok', 'no', 'locked');
    var ms = a.querySelectorAll('.gmark, .expl');
    for (var k = 0; k < ms.length; k++) ms[k].parentNode.removeChild(ms[k]);
    var bs = chBtns(i);
    for (var c = 0; c < bs.length; c++) bs[c].classList.remove('right', 'wrongsel');
  }
  function applyGrade(i) {
    clearGrade(i);
    var q = Q[i], a = qEls[i], ok = state.ans[i] === q.answer;
    a.classList.add('graded', 'locked', ok ? 'ok' : 'no');
    a.querySelector('.q-no').insertAdjacentHTML('beforeend', svgMark(ok ? 'o' : 'x'));
    var bs = chBtns(i);
    bs[q.answer - 1].classList.add('right');
    if (!ok) {
      bs[q.answer - 1].querySelector('.cn').insertAdjacentHTML('beforeend', svgMark('o'));
      if (state.ans[i]) bs[state.ans[i] - 1].classList.add('wrongsel');
    }
    a.querySelector('.q-body').appendChild(buildExpl(q, i));
  }

  /* ---------- 결과 상자 ---------- */
  var resultEl = el('section', 'result'); resultEl.hidden = true; resultEl.id = 'result';
  function wrongList() { var w = []; for (var i = 0; i < N; i++) if (state.ans[i] !== Q[i].answer) w.push(i); return w; }
  function paintResult() {
    if (!state.graded) { resultEl.hidden = true; scoreCell.textContent = ''; return; }
    var w = wrongList(), sc = state.score;
    scoreCell.textContent = sc;
    var msg;
    if (sc === TOTAL) msg = '100점입니다. 이 강의의 기준은 완전히 잡았어요. 다음 강의로 넘어가도 좋습니다.';
    else if (sc >= 80) msg = '거의 다 왔어요. 틀린 문항의 해설에서 「이것만 지켜라」 한 줄을 다시 읽고, 틀린 문제만 다시 풀어 보세요. 기준 한 줄이 잡히면 같은 유형은 다시 틀리지 않습니다.';
    else if (sc >= 50) msg = '틀린 문항마다 해설 아래에 영상의 어느 부분인지 적어 두었어요. 그 부분만 다시 보고 틀린 문제를 다시 풀면 됩니다. 전부 다시 볼 필요는 없어요.';
    else msg = '괜찮아요. 지금 틀리는 것은 시험에서 안 틀리려고 하는 일이에요. 영상을 한 번 더 보고 다시 풀어 보세요. 기준이 잡히면 점수는 금방 오릅니다.';
    var h = '<h2>채점 결과</h2><div class="big"><b>' + sc + '</b>점 / ' + TOTAL + '점 · ' + N + '문항 중 ' + (N - w.length) + '문항 정답';
    if (state.first != null && state.tries > 1) h += ' <small>(처음 점수 ' + state.first + '점)</small>';
    h += '</div>';
    if (w.length) h += '<div class="wr">틀린 문항 ' + w.map(function (i) { return '<a href="#q' + (i + 1) + '">' + (i + 1) + '번</a>'; }).join('') + '</div>';
    h += '<p class="msg">' + msg + '</p><div class="acts noprint">';
    if (w.length) h += '<button type="button" class="btn pri" data-act="retry">틀린 문제만 다시 풀기</button>';
    h += '<button type="button" class="btn" data-act="reset">처음부터 다시 풀기</button>';
    if (E.video) h += '<a class="btn" href="' + E.video + '" target="_blank" rel="noopener">영상 다시 보기</a>';
    h += '<a class="btn" href="../">전체 목록</a><button type="button" class="btn" data-act="print">인쇄</button></div>';
    resultEl.innerHTML = h; resultEl.hidden = false;
  }
  var endEl = el('div', 'q endblk', '<p class="endmark">- 끝 -</p><p class="endnote noprint">답을 모두 고른 뒤 아래의 [답안 제출]을 누르면 채점 결과와 해설이 나옵니다.</p>');

  /* ---------- 쪽 나누기 ---------- */
  var mq = window.matchMedia('(min-width: 960px)');
  var printing = false;
  var runTitle = E.subject + ' 단원 평가 · ' + E.no + '강 ' + E.title;
  function layout() {
    var paged = mq.matches && !printing;
    var y = window.scrollY, anchor = null, off = 0;
    for (var i = 0; i < N; i++) { var r = qEls[i].getBoundingClientRect(); if (r.bottom > 0) { anchor = qEls[i]; off = r.top; break; } }
    paper.classList.toggle('paged', paged);
    paper.classList.toggle('wide', paged || printing);
    while (paper.firstChild) paper.removeChild(paper.firstChild);
    var blocks = qEls.concat([endEl]);
    var rule = el('hr', 'rule2');
    if (!paged) {
      var pg = el('div', 'page'), cols = el('div', 'cols'), col = el('div', 'col');
      pg.appendChild(head); pg.appendChild(resultEl); pg.appendChild(notice); pg.appendChild(rule);
      blocks.forEach(function (b) { col.appendChild(b); });
      cols.appendChild(col); pg.appendChild(cols);
      pg.appendChild(el('div', 'pfoot', '<span>' + runTitle + '</span><b>피직쇼 이알백</b>'));
      paper.appendChild(pg);
    } else {
      var pages = [], page, cur, Hh, L, R;
      var newPage = function (first) {
        page = el('div', 'page');
        if (first) { page.appendChild(head); page.appendChild(resultEl); page.appendChild(notice); page.appendChild(rule); }
        else page.appendChild(el('div', 'runhead', '<span>' + runTitle + '</span>'));
        var cols = el('div', 'cols'); L = el('div', 'col'); R = el('div', 'col');
        L.appendChild(el('div', 'col-in')); R.appendChild(el('div', 'col-in'));
        cols.appendChild(L); cols.appendChild(R); page.appendChild(cols);
        var foot = el('div', 'pfoot'); page.appendChild(foot);
        paper.appendChild(page);
        Hh = cols.getBoundingClientRect().height; cur = L; pages.push(foot);
      };
      newPage(true);
      blocks.forEach(function (b) {
        var box = cur.firstChild; box.appendChild(b);
        if (box.offsetHeight > Hh + 1 && box.children.length > 1) {
          box.removeChild(b);
          if (cur === L) cur = R; else newPage(false);
          cur.firstChild.appendChild(b);
        }
      });
      pages.forEach(function (f, k) {
        f.innerHTML = '<span>' + E.subject + ' (' + E.no + '강)</span><span class="pno">' + (k + 1) + ' / ' + pages.length + ' 쪽</span><b>피직쇼 이알백</b>';
      });
    }
    if (anchor && y > 40) { var nr = anchor.getBoundingClientRect(); window.scrollBy(0, nr.top - off); }
  }

  /* ---------- 아래 막대, OMR, 확인 ---------- */
  var bar = el('div', 'bar noprint'); var barIn = el('div', 'bar-in'); bar.appendChild(barIn); document.body.appendChild(bar);
  var omr = el('div', 'omr noprint'); omr.hidden = true; document.body.appendChild(omr);
  var ask = el('div', 'ask noprint'); ask.hidden = true; document.body.appendChild(ask);
  function openCount() { var n = 0; for (var i = 0; i < N; i++) if (!state.lock[i]) n++; return n; }
  function doneCount() { var n = 0; for (var i = 0; i < N; i++) if (!state.lock[i] && state.ans[i]) n++; return n; }
  function updateBar() {
    if (state.graded) {
      var w = wrongList().length;
      barIn.innerHTML = '<div class="prog"><b>' + state.score + '점</b> · ' + N + '문항 중 ' + (N - w) + '문항 정답</div>' +
        (w ? '<button type="button" class="btn pri" data-act="retry">틀린 문제 다시</button>' : '<a class="btn pri" href="../">전체 목록</a>') +
        '<button type="button" class="btn" data-act="reset">처음부터</button>';
    } else {
      var oc = openCount();
      barIn.innerHTML = '<div class="prog">' + (oc < N ? '다시 푸는 문항 ' : '답한 문항 ') + '<b>' + doneCount() + '</b> / ' + oc + '</div>' +
        '<button type="button" class="btn" data-act="omr">OMR 답안지</button>' +
        '<button type="button" class="btn pri" data-act="submit">답안 제출</button>';
    }
  }
  function buildOmr() {
    var h = '<div class="omr-in"><div class="omr-top"><h2>OMR 답안지</h2><small>' + E.subject + ' ' + E.no + '강 · 번호를 누르면 그 문항으로 갑니다</small></div><table><thead><tr><th>문항</th><th colspan="5">답 란</th></tr></thead><tbody>';
    for (var i = 0; i < N; i++) {
      h += '<tr><td class="n"><a href="#q' + (i + 1) + '" data-go="' + i + '">' + (i + 1) + '</a></td>';
      for (var c = 1; c <= 5; c++) h += '<td><button type="button" class="ob" data-q="' + i + '" data-c="' + c + '" aria-label="' + (i + 1) + '번 ' + c + '"><i>' + c + '</i></button></td>';
      h += '</tr>';
    }
    h += '</tbody></table><div class="acts"><button type="button" class="btn" data-act="omr">닫기</button><button type="button" class="btn pri" data-act="submit">답안 제출</button></div></div>';
    omr.innerHTML = h;
  }
  function syncOmr() {
    var bs = omr.querySelectorAll('.ob');
    for (var k = 0; k < bs.length; k++) {
      var i = +bs[k].getAttribute('data-q'), c = +bs[k].getAttribute('data-c');
      bs[k].classList.toggle('on', state.ans[i] === c);
      bs[k].disabled = !!(state.graded || state.lock[i]);
    }
  }
  function toggleOmr(force) { omr.hidden = force != null ? !force : !omr.hidden; if (!omr.hidden) { syncOmr(); ask.hidden = true; } }
  function submit() {
    var miss = []; for (var i = 0; i < N; i++) if (!state.lock[i] && !state.ans[i]) miss.push(i + 1);
    if (miss.length) {
      omr.hidden = true;
      ask.innerHTML = '<div class="ask-in"><p>아직 답하지 않은 문항이 있습니다: <b>' + miss.join(', ') + '번</b>. 답하지 않은 문항은 틀린 것으로 채점합니다.</p><div class="acts"><button type="button" class="btn pri" data-act="askgo" data-q="' + (miss[0] - 1) + '">' + miss[0] + '번으로 가서 계속 풀기</button><button type="button" class="btn red" data-act="grade">그대로 제출</button></div></div>';
      ask.hidden = false; return;
    }
    grade();
  }
  function grade() {
    ask.hidden = true; omr.hidden = true;
    var sc = 0; for (var i = 0; i < N; i++) if (state.ans[i] === Q[i].answer) sc += Q[i].points;
    state.graded = true; state.score = sc; state.tries = (state.tries || 0) + 1;
    if (state.first == null) state.first = sc;
    if (state.best == null || sc > state.best) state.best = sc;
    state.date = new Date().toISOString().slice(0, 10);
    for (var j = 0; j < N; j++) { state.lock[j] = true; applyGrade(j); }
    save(); paintResult(); updateBar(); layout();
    window.scrollTo(0, 0);
  }
  function retry() {
    var w = wrongList(); if (!w.length) return;
    state.graded = false; state.score = null;
    for (var i = 0; i < N; i++) state.lock[i] = true;
    w.forEach(function (i) { state.lock[i] = false; state.ans[i] = 0; clearGrade(i); paintSel(i); });
    save(); paintResult(); updateBar(); syncOmr(); layout();
    qEls[w[0]].scrollIntoView();
  }
  function reset() {
    var best = state.best; state = fresh(); state.best = best;
    for (var i = 0; i < N; i++) { clearGrade(i); paintSel(i); }
    save(); paintResult(); updateBar(); syncOmr(); layout(); window.scrollTo(0, 0);
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('[data-act],[data-go],.ob') : null;
    if (!t) return;
    if (t.classList.contains('ob')) { setAns(+t.getAttribute('data-q'), +t.getAttribute('data-c')); return; }
    if (t.hasAttribute('data-go')) { ev.preventDefault(); omr.hidden = true; qEls[+t.getAttribute('data-go')].scrollIntoView(); return; }
    var act = t.getAttribute('data-act');
    if (act === 'omr') toggleOmr();
    else if (act === 'submit') submit();
    else if (act === 'grade') grade();
    else if (act === 'askgo') { ask.hidden = true; qEls[+t.getAttribute('data-q')].scrollIntoView(); }
    else if (act === 'retry') retry();
    else if (act === 'reset') reset();
    else if (act === 'print') window.print();
  });

  /* ---------- 시작 ---------- */
  buildOmr();
  for (var k = 0; k < N; k++) { paintSel(k); if (state.graded || state.lock[k]) applyGrade(k); }
  paintResult(); updateBar(); syncOmr(); layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  var rt = null, lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastW) return; lastW = window.innerWidth;
    clearTimeout(rt); rt = setTimeout(layout, 150);
  });
  window.addEventListener('beforeprint', function () { printing = true; layout(); });
  window.addEventListener('afterprint', function () { printing = false; layout(); });
  window.__exam = { state: function () { return state; }, layout: layout };
})();
