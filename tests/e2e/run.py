# Teste ponta a ponta (Playwright, Python). Requer: servidor em http://localhost:3100 iniciado com ALLOW_CONSOLE_SMS=1,
# registo do servidor em /tmp/server.log e acesso psql à base nhonga em /tmp. Corra com uma base de dados de teste vazia.
import re, subprocess, sys, time
from playwright.sync_api import sync_playwright, expect
BASE = "http://localhost:3100"
LOG = "/tmp/server.log"
results = []
def check(name, cond):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name)
def last_otp(phone_tail):
    time.sleep(0.5)
    txt = open(LOG).read()
    m = re.findall(r"\+258" + phone_tail + r": .*? (\d{6})\b", txt)
    return m[-1] if m else None
def psql(q):
    return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    pg = ctx.new_page()
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    pg.goto(BASE + "/registar")
    pg.fill("#displayName", "Catarina Teste")
    pg.fill("#phone", "84 765 4321")
    pg.fill("#pin", "123456"); pg.fill("#pinConfirm", "123456")
    pg.check("input[name=terms]")
    pg.click("button[type=submit]")
    check("registo recusa PIN sequencial", pg.get_by_text("sequência").is_visible() or pg.wait_for_selector("text=sequência", timeout=5000))
    check("hidratação funciona sob CSP (sem erros CSP)", not any("Content Security Policy" in e for e in errors))
    pg.fill("#pin", "482915"); pg.fill("#pinConfirm", "482915")
    pg.click("button[type=submit]")
    pg.wait_for_url("**/verificar", timeout=10000)
    check("página de verificação mascara o número", pg.get_by_text("+258 84 *** **21").count() > 0)
    check("PIN guardado só como argon2id", psql("select pin_hash like '$argon2id$%' and pin_hash not like '%482915%' from users where phone='+258847654321'") == "t")
    pg.fill("#code", "000000"); pg.get_by_role("button", name="Confirmar número").click()
    pg.wait_for_selector("text=Código incorreto", timeout=5000); check("código errado recusado", True)
    code = last_otp("847654321")
    check("OTP enviado (consola de desenvolvimento)", code is not None)
    pg.fill("#code", code); pg.get_by_role("button", name="Confirmar número").click()
    pg.wait_for_url("**/conta?bemvindo=1", timeout=10000)
    check("conta ativa e sessão criada", pg.get_by_text("Bem-vindo à Nhonga").is_visible())
    cookies = {c["name"]: c for c in ctx.cookies()}
    sc = cookies.get("__Host-nhonga_session")
    check("cookie de sessão HttpOnly+Secure+SameSite=Lax", sc and sc["httpOnly"] and sc["secure"] and sc["sameSite"] == "Lax")
    check("token de sessão não está na BD em claro", psql(f"select count(*) from sessions where token_hash = '{sc['value']}'") == "0")

    # anúncio
    pg.goto(BASE + "/anuncios/novo")
    pg.fill("#title", "Loja <script>alert(1)</script> Shopify")
    pg.select_option("#categoryId", label="Lojas Shopify")
    pg.fill("#price", "30 000")
    pg.fill("#description", "Loja online com domínio próprio, 200 produtos e fornecedores. <img src=x onerror=alert(1)>")
    pg.fill("#deliveryConditions", "Transferência da conta Shopify e do domínio em 3 dias.")
    pg.get_by_role("button", name="Enviar para revisão").click()
    pg.wait_for_url(re.compile(r".*/anuncios/[0-9a-f-]{36}\?novo=1"), timeout=10000)
    lid = re.search(r"/anuncios/([0-9a-f-]{36})", pg.url).group(1)
    check("anúncio criado em revisão", pg.get_by_text("Em revisão").count() > 0)
    check("XSS no título/descrição mostrado como texto", pg.locator("script:has-text('alert(1)')").count() == 0 and pg.get_by_text("<script>alert(1)</script>", exact=False).count() > 0 and pg.locator("img[src=x]").count() == 0)
    check("preço guardado em centavos", psql(f"select price_cents from listings where id='{lid}'") == "3000000")

    # anónimo não vê anúncio por publicar (IDOR)
    anon = b.new_context().new_page()
    r = anon.goto(f"{BASE}/anuncios/{lid}")
    check("anónimo não vê anúncio em revisão (404)", r.status == 404)
    out = subprocess.run(["npm","run","-s","review","--",lid,"publicar"],cwd="/home/claude/nhonga-seguro",capture_output=True,text=True)
    check("revisão por CLI publica e regista auditoria", "published" in out.stdout and psql(f"select count(*) from audit_logs where entity_id='{lid}' and action='listing.published'") == "1")
    r = anon.goto(f"{BASE}/anuncios/{lid}"); check("anúncio publicado visível a todos", r.status == 200)
    anon.goto(BASE + "/marketplace?categoria=websites-negocios"); check("marketplace filtra por categoria-mãe", anon.get_by_text("Shopify").count() > 0)

    # injeção
    for path in ["/marketplace?q=' OR '1'='1", "/marketplace?categoria=' OR 1=1--", "/marketplace?ordem=price; DROP TABLE users", "/marketplace?pagina=-1", "/marketplace?q=%25", "/anuncios/' OR '1'='1", "/anuncios/00000000-0000-0000-0000-000000000000", "/entrar?next=//evil.com"]:
        rr = anon.goto(BASE + path)
        check(f"sem erro 500: {path}", rr.status in (200, 404))
    anon.goto(BASE + "/marketplace?q=%25"); check("'%' é pesquisa literal (sem resultados)", anon.get_by_text("Ainda não há anúncios").count() > 0)
    check("tabela users intacta", psql("select count(*) from users") != "")

    # força bruta
    lg = b.new_context().new_page()
    for i in range(6):
        lg.goto(BASE + "/entrar"); lg.fill("#phone", "847654321"); lg.fill("#pin", "999999")
        lg.get_by_role("button", name="Entrar", exact=True).click()
        lg.wait_for_selector("text=/incorreto|Demasiadas/", timeout=5000)
    check("bloqueio após 5 tentativas erradas", lg.get_by_text("Demasiadas tentativas").count() > 0)
    lg.goto(BASE + "/entrar"); lg.fill("#phone", "847654321"); lg.fill("#pin", "482915")
    lg.get_by_role("button", name="Entrar", exact=True).click(); lg.wait_for_selector("text=/incorreto|Demasiadas/", timeout=5000)
    check("bloqueio mantém-se mesmo com PIN certo", lg.get_by_text("Demasiadas tentativas").count() > 0)
    lg.goto(BASE + "/entrar"); lg.fill("#phone", "861111111"); lg.fill("#pin", "482915")
    lg.get_by_role("button", name="Entrar", exact=True).click(); lg.wait_for_selector("text=/incorreto|Demasiadas/", timeout=5000)
    check("número sem conta: mesma mensagem genérica", lg.get_by_text("Número ou PIN incorreto").count() > 0)
    check("tentativas falhadas registadas", int(psql("select count(*) from security_events where type='login_failed'")) >= 5)

    # recuperar PIN (desbloqueia e termina sessões)
    rp = b.new_context().new_page()
    rp.goto(BASE + "/recuperar-pin"); rp.fill("#phone", "847654321"); rp.get_by_role("button", name="Enviar código").click()
    rp.wait_for_url("**/recuperar-pin/novo", timeout=10000)
    code = last_otp("847654321")
    rp.fill("#code", code); rp.fill("#pin", "739204"); rp.fill("#pinConfirm", "739204")
    rp.get_by_role("button", name="Alterar PIN").click(); rp.wait_for_url("**/entrar?pin=alterado", timeout=10000)
    check("PIN alterado", True)
    r = pg.goto(BASE + "/conta"); check("sessão antiga terminada após mudar o PIN", "/entrar" in pg.url)
    rp.fill("#phone", "847654321"); rp.fill("#pin", "739204"); rp.get_by_role("button", name="Entrar", exact=True).click()
    rp.wait_for_url("**/conta", timeout=10000); check("entra com novo PIN", True)

    # reutilizar OTP
    check("OTP não reutilizável", psql("select count(*) from otp_codes where consumed_at is null and phone='+258847654321'") == "0")

    # visual
    rp.goto(BASE + "/"); rp.screenshot(path="/home/claude/e2e/home-mobile.png", full_page=True)
    d = b.new_context(viewport={"width": 1440, "height": 900}).new_page()
    d.goto(BASE + "/"); d.screenshot(path="/home/claude/e2e/home-desktop.png")
    d.goto(f"{BASE}/anuncios/{lid}"); d.screenshot(path="/home/claude/e2e/listing-desktop.png")
    m = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    m.goto(BASE + "/entrar"); m.fill("#phone", "847654321"); m.fill("#pin", "739204")
    m.get_by_role("button", name="Entrar", exact=True).click(); m.wait_for_url("**/conta", timeout=10000)
    for path in ["/conta", "/", "/marketplace", "/anuncios/novo", f"/anuncios/{lid}"]:
        m.goto(BASE + path); check(f"sem scroll horizontal a 390px: {path}", m.evaluate("document.documentElement.scrollWidth") <= 390)
    b.close()
fails = [n for n, ok in results if not ok]
print(f"\n{len(results)-len(fails)}/{len(results)} passaram"); 
if fails: print("Falharam:", fails)
