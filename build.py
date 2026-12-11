# -*- coding: utf-8 -*-
"""피직쇼 이알백 단원 평가 사이트를 만든다.
  python build.py            : src/qNN.json 을 읽어 NN/index.html 과 index.html, 링크목록.md 를 만든다
  python build.py 3 4        : 3강, 4강 페이지만 다시 만든다(목록은 건드리지 않는다)
  python build.py --check 3  : 문항 검사만 한다(파일은 쓰지 않는다)
  python build.py --strip 3  : 3강 문항을 정답·해설 없이 출력한다(검토용)
문항 형식은 src/문항작성_지침.md 를 본다.
"""
import hashlib, html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
CFG = json.loads((SRC / "units.json").read_text(encoding="utf-8"))
SITE, PARTS, UNITS = CFG["site"], {p["id"]: p["name"] for p in CFG["parts"]}, CFG["units"]
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link href="https://fonts.googleapis.com/css2?family=Nanum+Pen+Script&family=Noto+Sans+KR:wght@400;500;700;900&family=Noto+Serif+KR:wght@400;700&display=swap" rel="stylesheet">')
CIRC = "①②③④⑤"


def plain(s):
    return re.sub(r"<[^>]+>", "", str(s))


def load(no):
    p = SRC / f"q{no:02d}.json"
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:  # 쓰는 중이거나 형식이 깨진 파일
        return {"_broken": f"JSON을 읽지 못함: {e}"}


# 부정 발문: "옳지 않은 것", "아닌 것"처럼 '것' 바로 앞에 올 때만 (구아닌, 마찰이 없는 수평면은 아님)
NEG = re.compile(r"(않은|아닌|없는|틀린)\s*것")


def check(no, d):
    """문항 검사. 오류 목록과 주의 목록을 돌려준다."""
    err, warn = [], []
    if d.get("_broken"):
        return [d["_broken"]], []
    qs = d.get("questions", [])
    if len(qs) != 10:
        err.append(f"문항 수 {len(qs)} (10이어야 함)")
    tot = sum(q.get("points", 0) for q in qs)
    if tot != 100:
        err.append(f"배점 합 {tot} (100이어야 함)")
    dist = [0] * 6
    for i, q in enumerate(qs, 1):
        tag = f"{i}번"
        for k in ("stem", "choices", "answer", "points", "explain"):
            if k not in q or q[k] in ("", None, []):
                err.append(f"{tag}: {k} 없음")
        ch = q.get("choices", [])
        if len(ch) != 5:
            err.append(f"{tag}: 선지 {len(ch)}개")
        a = q.get("answer", 0)
        if a not in (1, 2, 3, 4, 5):
            err.append(f"{tag}: 정답 {a}")
        else:
            dist[a] += 1
        if ch and not isinstance(ch[0], list) and len(set(plain(c).strip() for c in ch)) != len(ch):
            err.append(f"{tag}: 같은 선지가 있음")
        raw = q.get("stem", "") + q.get("ask", "")
        text = plain(raw.replace("<보기>", "〈보기〉"))
        if "보기" in text and not q.get("bogi"):
            err.append(f"{tag}: 발문에 <보기>가 있는데 bogi 없음")
        if q.get("bogi"):
            if "보기" not in text:
                warn.append(f"{tag}: bogi가 있는데 발문에 <보기> 없음")
            keys = [n.get("k") for n in q.get("notes", [])]
            want = list("ㄱㄴㄷㄹㅁ"[: len(q["bogi"])])
            if keys != want:
                err.append(f"{tag}: notes가 보기 {want}와 맞지 않음 {keys}")
            else:
                # 보기형: 옳은 보기의 조합이 정답 선지와 같은지 본다
                right = [n["k"] for n in q["notes"] if n.get("ok")]
                if a in (1, 2, 3, 4, 5) and not isinstance(ch[a - 1], list):
                    got = re.findall("[ㄱ-ㅁ]", plain(ch[a - 1]))
                    if got and got != right:
                        err.append(f"{tag}: 정답 선지 {got} ≠ 옳은 보기 {right}")
        elif q.get("notes"):
            keys = [n.get("k") for n in q["notes"]]
            if keys == list(CIRC):
                oks = [j + 1 for j, n in enumerate(q["notes"]) if n.get("ok")]
                neg = bool(NEG.search(text))
                if not neg and oks != [a]:
                    err.append(f"{tag}: notes에서 옳은 선지 {oks} ≠ 정답 {a}")
                if neg and [j + 1 for j, n in enumerate(q["notes"]) if not n.get("ok")] != [a]:
                    err.append(f"{tag}: '옳지 않은' 문항인데 notes의 틀린 선지가 정답 {a}와 다름")
        if NEG.search(text) and "<u>" not in q.get("stem", "") + q.get("ask", ""):
            warn.append(f"{tag}: 부정 발문에 밑줄(<u>) 없음")
        if not q.get("key"):
            warn.append(f"{tag}: key(이것만 지켜라) 없음")
        if not q.get("scene"):
            warn.append(f"{tag}: scene(다시 볼 곳) 없음")
        for bad in ("학교마다", "교과서마다", "학교 교과서", "이알백"):
            if bad in json.dumps(q, ensure_ascii=False):
                err.append(f"{tag}: 쓰지 않는 표현 '{bad}'")
    if max(dist) > 3:
        warn.append(f"정답 번호 쏠림 {dist[1:]}")
    if 0 in dist[1:] and len(qs) == 10:
        warn.append(f"한 번도 정답이 아닌 번호가 있음 {dist[1:]}")
    return err, warn


def page(title, desc, body, depth, extra=""):
    up = "../" * depth
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='8' fill='%23fff'/%3E%3Cpath d='M33 7C16 5 6 17 7 32c1 16 12 26 27 25 15-1 24-12 23-27C56 16 46 6 29 8' fill='none' stroke='%23d6111e' stroke-width='6' stroke-linecap='round'/%3E%3C/svg%3E">
{FONTS}
<link rel="stylesheet" href="{up}assets/exam.css?v={VER}">
</head>
<body>
{body}
{extra}
</body>
</html>
"""


def head_html(line2, meta):
    return f"""<header class="xhead" id="xhead">
  <div class="xh-brand"><b>피직쇼 이알백</b><span>이것만 알면 100점</span></div>
  <div class="xh-title"><strong>{SITE['subject']} 단원 평가</strong><span>{line2}</span></div>
  <div class="xh-id">
    <div class="k">학년</div><div>1</div><div class="k">반</div><div></div><div class="k">번호</div><div></div>
    <div class="k kn">이름</div><div class="name"></div><div class="k ks">점수</div><div class="score"><span id="scoreCell"></span></div>
  </div>
  <div class="xh-meta">{meta}</div>
</header>"""


def unit_page(u, d):
    no, title = u["no"], u["title"]
    sig = hashlib.md5(json.dumps(d["questions"], ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:8]
    exam = {"id": f"u{no:02d}", "no": no, "title": title, "subject": SITE["subject"], "part": PARTS[u["part"]],
            "video": u.get("video", ""), "sig": sig, "questions": d["questions"]}
    data = json.dumps(exam, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    minutes = d.get("minutes", 15)
    head = head_html(f"{no}강 {html.escape(title)} <i>({PARTS[u['part']]})</i>",
                     f"<span>선택형 <b>10문항</b></span><span><b>100점</b> 만점</span><span>권장 시간 <b>{minutes}분</b></span><span>영상을 본 뒤에 응시</span>")
    body = f"""<main class="paper" id="paper">
<div class="page">
{head}
<ul class="notice" id="notice">
  <li>문항마다 배점이 다르므로, 각 물음 끝에 표시된 배점을 참고하시오.</li>
  <li>각 문항의 답을 하나만 골라 번호를 누르시오. 다른 번호를 누르면 답이 바뀝니다.</li>
  <li>답을 모두 고른 뒤 [답안 제출]을 누르면 바로 채점되고, 문항마다 해설이 나옵니다.</li>
</ul>
<noscript><p>이 문제지는 자바스크립트를 켜야 풀 수 있습니다.</p></noscript>
</div>
</main>"""
    extra = f'<script>window.EXAM={data};</script>\n<script src="../assets/exam.js?v={VER}"></script>'
    return page(f"{no}강 {title} · 단원 평가 | 피직쇼 이알백",
                f"피직쇼 이알백 {SITE['subject']} {no}강 「{title}」 영상을 본 뒤에 푸는 확인 문제. 10문항, 바로 채점되고 해설이 나옵니다.", body, 1, extra)


def index_page(ready):
    rows = []
    for pid, pname in PARTS.items():
        rows.append(f'<tr class="part"><th colspan="4">{pname}</th></tr>')
        for u in UNITS:
            if u["part"] != pid:
                continue
            no, t = u["no"], html.escape(u["title"])
            if no in ready:
                rows.append(f'<tr data-u="u{no:02d}"><td class="no">{no}강</td><td class="t"><a href="{no:02d}/">{t}</a></td>'
                            f'<td class="sc">-</td><td class="go"><a href="{no:02d}/">응시</a></td></tr>')
            else:
                rows.append(f'<tr class="soon"><td class="no">{no}강</td><td class="t">{t}</td><td class="sc">-</td><td class="go">준비 중</td></tr>')
    head = head_html("응시 안내 · 강의별 문제지", f"<span>강의마다 선택형 <b>10문항</b></span><span><b>100점</b> 만점</span><span>영상을 본 뒤에 응시</span>")
    body = f"""<main class="paper" id="paper">
<div class="page">
{head}
<ul class="notice">
  <li>영상을 한 편 본 뒤, 그 강의의 문제지를 푸시오. 영상에서 짚은 기준과 시험 함정이 그대로 나옵니다.</li>
  <li>답안을 제출하면 바로 채점되고, 문항마다 해설과 영상에서 다시 볼 곳이 나옵니다.</li>
  <li>점수는 이 기기에만 저장됩니다. 틀린 문제만 다시 풀 수도 있습니다.</li>
</ul>
<hr class="rule2">
<p class="idx-sum" id="idxSum"></p>
<table class="idx-table">
<thead><tr><th>강</th><th>시험 범위</th><th>내 점수</th><th>문제지</th></tr></thead>
<tbody>
{chr(10).join(rows)}
</tbody>
</table>
<p class="endmark">- 끝 -</p>
<div class="pfoot"><span>{SITE['subject']} 단원 평가</span><b>피직쇼 이알백</b></div>
</div>
</main>"""
    extra = """<script>
(function(){var paper=document.getElementById('paper'),mq=window.matchMedia('(min-width: 960px)');
function fit(){paper.classList.toggle('paged',mq.matches);paper.classList.toggle('wide',mq.matches);}fit();if(mq.addEventListener)mq.addEventListener('change',fit);else window.addEventListener('resize',fit);
window.addEventListener('beforeprint',function(){paper.classList.remove('paged');paper.classList.add('wide');});window.addEventListener('afterprint',fit);
var rows=document.querySelectorAll('tr[data-u]'),done=0,full=0;
for(var i=0;i<rows.length;i++){var s=null;try{s=JSON.parse(localStorage.getItem('pq200:'+rows[i].getAttribute('data-u'))||'null');}catch(e){}
 if(s&&s.best!=null){done++;if(s.best>=100)full++;rows[i].querySelector('.sc').innerHTML='<b>'+s.best+'</b>점';rows[i].querySelector('.go a').textContent='다시 풀기';}}
 var el=document.getElementById('idxSum');if(el&&rows.length)el.textContent='응시한 강의 '+done+' / '+rows.length+(full?' · 100점 '+full+'개':'');
})();
</script>"""
    return page("통합과학1 단원 평가 | 피직쇼 이알백",
                "피직쇼 이알백 통합과학1 강의별 확인 문제. 영상을 본 뒤 10문항을 풀면 바로 채점되고 해설이 나옵니다.", body, 0, extra)


def strip(no):
    d = load(no)
    out = []
    for i, q in enumerate(d["questions"], 1):
        out.append(f"[{i}번] {plain(q['stem'])}")
        if q.get("fig"):
            out.append("(그림) " + re.sub(r"\s+", " ", plain(re.sub(r"<(text|title|desc)[^>]*>", " ", q["fig"])))[:600])
        if q.get("figDesc"):
            out.append("(그림 설명) " + q["figDesc"])
        if q.get("passage"):
            out.append("(자료) " + plain(q["passage"]))
        if q.get("table"):
            t = q["table"]
            if t.get("head"):
                out.append(" | ".join(plain(c) for c in t["head"]))
            out += [" | ".join(plain(c) for c in r) for r in t["rows"]]
        if q.get("ask"):
            out.append(plain(q["ask"]))
        for k, b in zip("ㄱㄴㄷㄹㅁ", q.get("bogi", [])):
            out.append(f"  {k}. {plain(b)}")
        if q.get("choiceHead"):
            out.append("   " + " / ".join(plain(h) for h in q["choiceHead"]))
        for j, c in enumerate(q["choices"]):
            out.append(f"  {CIRC[j]} " + (" / ".join(plain(x) for x in c) if isinstance(c, list) else plain(c)))
        out.append("")
    return "\n".join(out)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if "--strip" in sys.argv:
        print(strip(int(sys.argv[sys.argv.index("--strip") + 1])))
        sys.exit(0)
    only = [int(a) for a in sys.argv[1:] if a.isdigit()]
    ready, bad = [], False
    files = [ROOT / "assets/exam.css", ROOT / "assets/exam.js"]
    VER = hashlib.md5(b"".join(f.read_bytes() for f in files)).hexdigest()[:8]
    for u in UNITS:
        d = load(u["no"])
        if d is None:
            continue
        err, warn = check(u["no"], d)
        if (not only or u["no"] in only) and (err or warn):
            print(f"[{u['no']}강]" + "".join(f"\n  오류: {e}" for e in err) + "".join(f"\n  주의: {w}" for w in warn))
        if err:
            bad = True
            continue
        ready.append(u["no"])
        if "--check" not in sys.argv and (not only or u["no"] in only):
            out = ROOT / f"{u['no']:02d}"
            out.mkdir(exist_ok=True)
            (out / "index.html").write_text(unit_page(u, d), encoding="utf-8")
    if "--check" not in sys.argv and not only:
        (ROOT / "index.html").write_text(index_page(set(ready)), encoding="utf-8")
        (ROOT / ".nojekyll").write_text("", encoding="utf-8")
        base = SITE.get("base", "").rstrip("/")
        lines = ["# 영상 설명글에 넣을 링크", "", f"기준 주소: {base or '(아직 올리지 않음 — src/units.json 의 site.base 에 주소를 적고 다시 build)'}", "",
                 f"- 전체 목록(메인): {base}/", ""]
        for u in UNITS:
            if u["no"] in ready:
                lines.append(f"- {u['no']}강 {u['title']}: {base}/{u['no']:02d}/")
        lines += ["", "## 설명글 문구(예)", ""]
        for u in UNITS:
            if u["no"] in ready:
                lines.append(f"{u['no']}강 | 영상을 다 봤다면 확인 문제 10개 (바로 채점 · 해설): {base}/{u['no']:02d}/")
        (ROOT / "링크목록.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"만든 강의 {len(ready)}개: {ready}" + ("  (오류 있는 강의는 건너뜀)" if bad else ""))
