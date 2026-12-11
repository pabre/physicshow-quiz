# -*- coding: utf-8 -*-
"""검사용 화면 찍기.  python tools/shot.py <출력폴더> <강 번호...> [--port 8770]
강마다 세 장: NN_a.png(데스크톱, 풀기 전), NN_b.png(데스크톱, 채점 뒤: 홀수 문항은 정답, 짝수 문항은 오답), NN_m.png(휴대폰, 채점 뒤)
"""
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
port = sys.argv[sys.argv.index("--port") + 1] if "--port" in sys.argv else "8770"
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
nos = [int(a) for a in args[1:]]
ANSWER = """() => { const E = window.EXAM; E.questions.forEach((q, i) => { const c = i % 2 === 0 ? q.answer : (q.answer % 5) + 1; document.querySelectorAll('#q' + (i + 1) + ' .ch')[c - 1].click(); }); document.querySelector('[data-act=submit]').click(); return window.__exam.state().score; }"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    for no in nos:
        url = f"http://localhost:{port}/{no:02d}/"
        errs = []
        pg = b.new_page(viewport={"width": 1280, "height": 900})
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url); pg.evaluate("localStorage.clear()"); pg.reload(); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(700)
        pg.add_style_tag(content=".bar{display:none!important}")
        pg.screenshot(path=str(out / f"{no:02d}_a.png"), full_page=True)
        sc = pg.evaluate(ANSWER); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(700)
        pg.screenshot(path=str(out / f"{no:02d}_b.png"), full_page=True)
        over = pg.evaluate("""() => Array.from(document.querySelectorAll('.q, .q-fig svg, .q-table, .bogi, .q-passage')).filter(e => { const r = e.getBoundingClientRect(), c = e.closest('.col') ; if (!c) return false; const cr = c.getBoundingClientRect(); return r.right > cr.right + 2; }).map(e => (e.closest('.q') || e).id + ':' + e.className).slice(0, 8)""")
        pg.close()
        m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m.on("pageerror", lambda e: errs.append(str(e)))
        m.goto(url); m.evaluate("document.fonts.ready"); m.wait_for_timeout(500)
        m.evaluate(ANSWER); m.wait_for_timeout(500)
        m.add_style_tag(content=".bar{display:none!important}")
        wide = m.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        m.screenshot(path=str(out / f"{no:02d}_m.png"), full_page=True)
        m.close()
        print(json.dumps({"no": no, "score": sc, "errors": errs, "overflow": over, "mobileWide": wide}, ensure_ascii=False))
    b.close()
