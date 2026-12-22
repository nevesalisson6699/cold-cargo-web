"""QA automatico do Cold Cargo (Playwright / Python). Nao altera arquivos do jogo.

Uso:  python qa_check.py [--url http://127.0.0.1:8000/?qa=1] [--headed]
Requer: servidor rodando (python -m http.server 8000) e `pip install playwright`.
Sai com codigo 1 se algum item falhar.
"""
import argparse
import sys
import time

from playwright.sync_api import sync_playwright

VIEWPORTS = [(1280, 720), (660, 415)]
MIN_FPS = 0.0
IGNORED_CONSOLE = ("favicon", "GL Driver Message")  # ruido do driver GL/software


def snap(page):
    return page.evaluate("() => { const s = window.__COLD_CARGO__; return s ? JSON.parse(JSON.stringify({started:s.started,paused:s.paused,introActive:s.introActive,armor:s.armor,stamina:s.stamina,playerHP:s.playerHP,mapOpen:s.mapOpen,sectorStatus:s.sectorStatus,timeSec:s.stats.timeSec,playerPos:s.playerPos,currentSector:s.currentSector,qaMode:s.qaMode,gameOver:s.gameOver,weapon:s.weapon,ownedWeapons:s.ownedWeapons,ammo:s.ammo,reserveAmmo:s.reserveAmmo,hasTeleport:typeof s.teleportToSector==='function'})) : null; }")


def parse_weapon_pickups():
    """Le WEAPON_ITEM_SPECS em puzzles.js e devolve [(id, weaponId, x, z)] dos pickups type:'weapon'."""
    import os
    import re
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "puzzles.js")
    txt = open(path, encoding="utf-8").read()
    out = []
    for m in re.finditer(r"id: '([^']+)', type: 'weapon', weaponId: '([^']+)', x: (-?[\d.]+), z: (-?[\d.]+)", txt):
        out.append((m.group(1), m.group(2), float(m.group(3)), float(m.group(4))))
    return out


def run_viewport(browser, url, w, h):
    results = []  # (name, ok, detail)
    errors = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), detail))

    ctx = browser.new_context(viewport={"width": w, "height": h})
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
    page.on("requestfailed", lambda r: errors.append(f"[requestfailed] {r.url}"))

    page.goto(url, wait_until="load")
    page.wait_for_function("() => !!window.__COLD_CARGO__", timeout=15000)
    page.click("#btn-start")
    page.wait_for_function("() => window.__COLD_CARGO__.started === true", timeout=10000)
    # pula a intro, se ativa
    for _ in range(10):
        if not snap(page)["introActive"]:
            break
        page.keyboard.press("Space")
        page.wait_for_timeout(400)
    page.wait_for_timeout(500)

    s = snap(page)
    check("inicio: started/qaMode", s["started"] and s["qaMode"] and not s["introActive"], f"started={s['started']} qa={s['qaMode']} intro={s['introActive']}")
    check("HUD: armor/stamina/hp iniciais", s["armor"] > 0 and s["stamina"] > 0 and s["playerHP"] > 0,
          f"hp={s['playerHP']} armor={s['armor']} stamina={s['stamina']}")
    hint_visible = page.evaluate("() => { const e=document.getElementById('controls-hint'); return !!e && e.offsetParent!==null; }")
    check("HUD: #controls-hint oculto", not hint_visible)

    # God mode para nao morrer durante o teste
    page.evaluate("() => window.__COLD_CARGO__.setGodMode && window.__COLD_CARGO__.setGodMode(true)")

    # Stamina: Shift+W
    st0 = snap(page)["stamina"]
    page.keyboard.down("Shift")
    page.keyboard.down("w")
    page.wait_for_timeout(2500)
    st1 = snap(page)["stamina"]
    page.keyboard.up("w")
    page.keyboard.up("Shift")
    page.wait_for_timeout(2500)
    st2 = snap(page)["stamina"]
    check("stamina drena com Shift+W", st1 < st0 - 2, f"{st0} -> {st1}")
    check("stamina regenera ao soltar", st2 > st1 + 2 or st2 >= 99.9, f"{st1} -> {st2}")

    # Fase 8: troca de armas Faca (1) <-> Pistola (2)
    w0 = snap(page)
    check("armas iniciais: faca + pistola", w0["weapon"] == "pistol" and {"knife", "pistol"} <= set(w0["ownedWeapons"]) and "shotgun" not in w0["ownedWeapons"],
          f"weapon={w0['weapon']} owned={w0['ownedWeapons']}")
    page.keyboard.press("1")
    page.wait_for_timeout(250)
    check("tecla 1 -> faca", snap(page)["weapon"] == "knife", f"weapon={snap(page)['weapon']}")
    hud_knife = page.evaluate("() => ({ name: document.getElementById('weapon-name')?.textContent, ammo: document.getElementById('ammo-current')?.textContent })")
    check("HUD faca: nome + municao infinita", "FACA" in (hud_knife["name"] or "") and hud_knife["ammo"] == "∞", str(hud_knife))
    page.keyboard.press("2")
    page.wait_for_timeout(250)
    w2 = snap(page)
    check("tecla 2 -> pistola", w2["weapon"] == "pistol", f"weapon={w2['weapon']}")
    page.keyboard.press("3")
    page.wait_for_timeout(200)
    check("tecla 3 bloqueada ate achar shotgun", snap(page)["weapon"] == "pistol")

    # Pickups de arma: alcancaveis e coletaveis (teleporta ate eles e usa E)
    if snap(page)["hasTeleport"]:
        specs = parse_weapon_pickups()
        for pid, wid, x, z in specs:
            pos = page.evaluate("([x, z]) => window.__COLD_CARGO__.teleportTo(x, z)", [x, z])
            moved = abs(pos["x"] - x) + abs(pos["z"] - z)
            page.wait_for_timeout(250)
            page.keyboard.press("e")
            page.wait_for_timeout(300)
            sn = snap(page)
            check(f"pickup {wid} coletavel", wid in sn["ownedWeapons"] and sn["weapon"] == wid and moved < 0.05,
                  f"moved={moved:.2f} owned={sn['ownedWeapons']} weapon={sn['weapon']} mag={sn['ammo']}/{sn['reserveAmmo']}")
        for key, wid in (("3", "shotgun"), ("4", "smg"), ("2", "pistol")):
            page.keyboard.press(key)
            page.wait_for_timeout(250)
            check(f"tecla {key} -> {wid}", snap(page)["weapon"] == wid)
        page.evaluate("() => window.__COLD_CARGO__.teleportToSector('A')")
        page.wait_for_timeout(300)

    # Mapa M
    page.keyboard.press("m")
    page.wait_for_timeout(400)
    m = snap(page)
    check("M abre o mapa", m["mapOpen"] is True)
    t_a, p_a = m["timeSec"], m["playerPos"]
    page.keyboard.down("w")
    page.wait_for_timeout(1200)
    page.keyboard.up("w")
    m2 = snap(page)
    frozen = abs(m2["timeSec"] - t_a) < 0.2 and abs(m2["playerPos"]["x"] - p_a["x"]) + abs(m2["playerPos"]["z"] - p_a["z"]) < 0.01
    check("mapa congela tempo/posicao", frozen, f"t {t_a}->{m2['timeSec']}")
    ss = m2["sectorStatus"] or {}
    states = {k: v["state"] for k, v in ss.items()}
    check("sectorStatus presente (setor atual pendente=vermelho)", bool(ss) and states.get(m2["currentSector"]) == "pending", str(states))
    page.keyboard.press("m")
    page.wait_for_timeout(400)
    c = snap(page)
    check("M fecha o mapa", c["mapOpen"] is False)
    t_b = c["timeSec"]
    page.wait_for_timeout(1000)
    check("tempo volta a correr", snap(page)["timeSec"] > t_b, "")

    # Visita todos os setores e procura algum 'complete' (verde)
    if c["hasTeleport"]:
        for letter in "ABCDE":
            page.evaluate("(l) => window.__COLD_CARGO__.teleportToSector(l)", letter)
            page.wait_for_timeout(250)
        final = snap(page)["sectorStatus"]
        fs = {k: (v["state"], v["remainingCount"]) for k, v in final.items()}
        greens = [k for k, v in fs.items() if v[0] == "complete"]
        visited_all = all(v["visited"] for v in final.values())
        check("fog: todos visitados apos teleporte", visited_all, str(fs))
        # verde so ocorre quando o setor nao tem pendencias; informativo
        results.append(("verde (setor completo) observado", bool(greens), f"complete={greens} estados={fs}" + ("" if greens else " (nenhum setor limpavel via hooks; limpe itens manualmente)")))
    else:
        check("hooks ?qa=1 (teleporte)", False, "teleportToSector ausente")

    # FPS
    page.evaluate("() => window.__COLD_CARGO__.setGodMode && window.__COLD_CARGO__.setGodMode(true)")
    fps = page.evaluate("""() => new Promise(res => { let n=0; const t0=performance.now();
        function f(){ n++; if (performance.now()-t0 >= 3000) res(n/((performance.now()-t0)/1000)); else requestAnimationFrame(f);} requestAnimationFrame(f); })""")
    # Headless usa renderizacao por software (SwiftShader): FPS e so indicativo. Use --min-fps para exigir.
    results.append(("FPS aproximado" if MIN_FPS <= 0 else f"FPS >= {MIN_FPS}", fps >= MIN_FPS, f"{fps:.1f} fps (software render)"))

    ctx.close()
    return results, errors


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000/?qa=1")
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--min-fps", type=float, default=0.0, help="FPS minimo exigido (0 = apenas informativo)")
    args = ap.parse_args()
    global MIN_FPS
    MIN_FPS = args.min_fps

    failed = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed, args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for (w, h) in VIEWPORTS:
            print(f"\n=== {w}x{h} ===")
            try:
                results, errors = run_viewport(browser, args.url, w, h)
            except Exception as e:  # noqa: BLE001
                print(f"FAIL  execucao abortada: {e}")
                failed += 1
                continue
            for name, ok, detail in results:
                tag = "PASS" if ok else ("INFO" if name.startswith("verde") else "FAIL")
                if name == "FPS aproximado":
                    tag = "INFO"
                if tag == "FAIL":
                    failed += 1
                print(f"{tag}  {name}" + (f"  [{detail}]" if detail else ""))
            ignorable = [e for e in errors if any(k in e for k in IGNORED_CONSOLE)]
            real = [e for e in errors if e not in ignorable]
            print(f"{'PASS' if not real else 'FAIL'}  console sem erros/warnings  ({len(real)} real, {len(ignorable)} ruido GL/favicon ignorado)")
            for e in real:
                print("   ", e)
            failed += 1 if real else 0
        browser.close()
    print("\nRESULTADO:", "OK" if failed == 0 else f"{failed} falha(s)")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
