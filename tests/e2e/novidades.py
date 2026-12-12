# Novidades: tema, contas (perfil/conta/recuperar/terminar sessões), admin só administra, pesquisa com sugestões,
# filtros, utilizadores, pedidos de compra, avaliações, etiquetas, notificações com nome e bloqueio de IP.
import json, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
B = "http://localhost:3100"; R = []; U = str(int(time.time()))[-6:]
def check(n, c): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n)
def psql(q): return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()
def ctx_login(b, email, w=390):
    c = b.new_context(viewport={"width": w, "height": 900}); p = c.new_page()
    p.goto(B + "/entrar"); p.fill("input[name=email]", email); p.get_by_role("button", name="Entrar como teste").click(); p.wait_for_url("**/conta**"); return c, p
def login(b, email, w=390): return ctx_login(b, email, w)[1]
def profile(p, username, phone):
    p.goto(B + "/perfil"); p.fill("#username", username); p.fill("#contactPhone", phone)
    p.get_by_role("button", name="Guardar perfil").click(); p.wait_for_selector("text=Perfil guardado")
def act(p, name, wait=None):
    p.get_by_role("button", name=name, exact=True).first.click()
    if wait: p.wait_for_selector(f"text={wait}", timeout=15000)
def get(path, headers=None):
    req = urllib.request.Request(B + path, headers=headers or {})
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()

def pick_user(p, username):
    p.get_by_role("button", name="Selecionar…").click()
    p.get_by_label("Procurar utilizador").fill(username.lstrip("@"))
    p.locator("[role=option]", has_text=username.lstrip("@")).first.click()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    # ---------- tema
    anon = b.new_context(viewport={"width": 390, "height": 900}).new_page()
    anon.goto(B + "/"); check("tema escuro por defeito", anon.evaluate("document.documentElement.dataset.theme") == "dark")
    anon.get_by_role("button", name="Mudar para o tema claro").first.click()
    check("botão muda para claro", anon.evaluate("document.documentElement.dataset.theme") == "light")
    anon.reload(); check("tema claro fica guardado", anon.evaluate("document.documentElement.dataset.theme") == "light")
    anon.screenshot(path="/home/claude/e2e/v3/anon-claro.png")
    anon.get_by_role("button", name="Mudar para o tema escuro").first.click()
    check("cabeçalho: Criar conta (vermelho)", anon.get_by_role("link", name="Criar conta").count() >= 1)
    check("barra inferior com Vender ao centro", anon.get_by_role("navigation", name="Navegação rápida").get_by_text("Vender").count() == 1)
    anon.goto(B + "/instalar"); check("'Adicionar atalho' em vez de 'Instalar app'", anon.get_by_role("heading", name=re.compile("Adicione o atalho")).count() == 1)

    # ---------- contas
    anon.goto(B + "/registar"); check("página Criar conta", anon.get_by_role("heading", name="Criar conta").count() == 1 and anon.get_by_text("Já tem conta?").count() == 1)
    anon.goto(B + "/entrar"); check("página Iniciar sessão com links", anon.get_by_role("heading", name="Iniciar sessão").count() == 1 and anon.get_by_role("link", name="Recuperar conta").count() == 1)
    anon.goto(B + "/recuperar"); anon.fill("#email", "perdi@gmail.com"); anon.fill("#contact", "84 555 1234"); anon.fill("#details", "Perdi o telemóvel e a conta Google. Tinha o anúncio de logotipos.")
    act(anon, "Enviar pedido de recuperação", "Pedido enviado"); check("pedido de recuperação guardado", psql("select count(*) from recovery_requests where email='perdi@gmail.com'") >= "1")

    sel = login(b, f"v{U}@teste.com"); profile(sel, f"v{U}", "84 123 4567")
    buy = login(b, f"c{U}@teste.com"); profile(buy, f"c{U}", "84 765 4321")
    sel.goto(B + "/perfil"); check("Perfil: foto, dados, anúncios, pedidos", all(sel.get_by_role("heading", name=h).count() == 1 for h in ["Foto de perfil", "Dados do perfil"]) and sel.get_by_text("Os meus anúncios").count() >= 1)
    sel.goto(B + "/conta"); check("Conta separada: sessões e sair, sem campos de perfil", sel.get_by_text("Sessões ativas").count() == 1 and sel.locator("#username").count() == 0 and sel.get_by_role("button", name="Sair").count() >= 1)

    # terminar sessão em todos os dispositivos (este sai logo; o outro sai em segundos)
    c1, d1 = ctx_login(b, f"x{U}@teste.com"); c2, d2 = ctx_login(b, f"x{U}@teste.com")
    d2.goto(B + "/marketplace")
    d1.goto(B + "/conta"); d1.get_by_role("button", name="Terminar sessão em todos os dispositivos").click(); d1.wait_for_url("**/entrar?terminada=1", timeout=10000)
    check("este dispositivo sai logo", d1.get_by_text("A sessão foi terminada").count() == 1)
    try:
        d2.wait_for_url("**/entrar?terminada=1", timeout=30000); ok = True
    except Exception: ok = False
    check("o outro dispositivo também sai (sem recarregar)", ok)

    # ---------- admin só administra
    adm = login(b, "admin@teste.com", 1280)
    adm.goto(B + "/anuncios/novo"); check("admin não cria anúncios", adm.get_by_role("heading", name="Só para administrar").count() == 1)
    adm.goto(B + "/iniciar"); check("admin não inicia Nhongas", adm.get_by_role("heading", name="Só para administrar").count() == 1)
    adm.goto(B + "/pedidos/novo"); check("admin não publica pedidos", adm.get_by_role("heading", name="Só para administrar").count() == 1)
    psql("update users set username='equipa_nhonga' where email='admin@teste.com'")
    buy.goto(B + "/iniciar"); buy.evaluate("document.querySelector('input[name=counterpart]').value='@equipa_nhonga'"); buy.fill("#title", "Teste admin"); buy.fill("#description", "Descrição qualquer para teste."); buy.fill("#amount", "1 000"); buy.fill("#deliveryTerms", "Entrega pela sala.")
    act(buy, "Criar sala e enviar convite", "Não é possível negociar com a conta da administração"); check("ninguém negocia com a administração", True)
    check("admin não aparece na pesquisa de utilizadores", "equipa_nhonga" not in get("/api/sugestoes?tipo=utilizadores&q=equipa")[1])

    # ---------- anúncio + destaque + verificado + vistas
    sel.goto(B + "/anuncios/novo"); sel.fill("#title", f"Página Instagram Pastelaria {U}"); sel.select_option("#categoryId", label="Páginas de Instagram"); sel.fill("#price", "12 500")
    sel.fill("#description", "Página de pastelaria com 15 mil seguidores reais de Maputo."); sel.fill("#deliveryConditions", "Entrego e-mail e senha em 24 horas.")
    sel.get_by_role("button", name="Enviar para revisão").click(); sel.wait_for_url(re.compile(r".*/anuncios/[0-9a-f-]{36}.*")); lid = re.search(r"/anuncios/([0-9a-f-]{36})", sel.url).group(1)
    adm.goto(B + "/admin"); adm.get_by_role("button", name="Publicar").first.click(); time.sleep(1.5)
    adm.goto(f"{B}/anuncios/{lid}"); act(adm, "Pôr em destaque", "Anúncio em destaque")
    adm.goto(f"{B}/u/v{U}"); act(adm, "Marcar como verificado", "Utilizador verificado")
    buy.goto(f"{B}/anuncios/{lid}"); check("etiquetas Destaque + Verificado + Novo", all(buy.get_by_text(t, exact=True).count() >= 1 for t in ["Destaque", "Vendedor verificado", "Novo"]))
    time.sleep(0.5); check("visualização contada (comprador)", psql(f"select views from listings where id='{lid}'") == "1")
    buy.reload(); check("não conta duas vezes seguidas", psql(f"select views from listings where id='{lid}'") == "1")

    # ---------- pesquisa com sugestões e histórico
    st, body = get(f"/api/sugestoes?tipo=tudo&q=P")
    items = json.loads(body)["items"]; check(f"sugestões com 'P' ({len(items)})", st == 200 and any(i["label"].lower().startswith("p") for i in items))
    buy.goto(B + "/marketplace"); box = buy.get_by_role("combobox").first
    box.click(); box.type("Pastel", delay=60); buy.wait_for_selector("[role=listbox] [role=option]", timeout=8000)
    check("lista de sugestões ao escrever", buy.locator("[role=option]", has_text=f"Pastelaria {U}").count() >= 1)
    buy.screenshot(path="/home/claude/e2e/v3/sugestoes.png")
    box.press("Enter"); buy.wait_for_url("**q=Pastel**"); check("pesquisa feita", buy.get_by_text(f"Página Instagram Pastelaria {U}").count() >= 1)
    buy.goto(B + "/marketplace"); buy.get_by_role("combobox").first.click(); buy.wait_for_selector("text=Pesquisas recentes", timeout=5000)
    check("histórico de pesquisas", buy.locator("[role=option]", has_text="Pastel").count() >= 1)
    buy.goto(B + "/utilizadores?q=" + f"v{U}"); check("pesquisa de utilizadores", buy.get_by_text(f"@v{U}").count() >= 1)
    buy.goto(B + "/pesquisa?q=Pastelaria"); check("pesquisa geral agrupada", buy.get_by_role("heading", name="Anúncios").count() == 1)

    # ---------- filtros
    buy.goto(f"{B}/marketplace?min=12000&max=13000&destaque=1&verificados=1&ordem=preco-asc"); check("filtros preço+destaque+verificado", buy.get_by_text(f"Página Instagram Pastelaria {U}").count() >= 1)
    buy.goto(f"{B}/marketplace?max=1000&q=Pastelaria%20{U}"); check("filtro de preço exclui", buy.get_by_text("Não encontrámos anúncios").count() == 1)
    buy.goto(f"{B}/marketplace?fotos=1&q=Pastelaria%20{U}"); check("filtro só com fotos exclui anúncio sem fotos", buy.get_by_text("Não encontrámos anúncios").count() == 1)
    buy.goto(B + "/categorias"); check("página de categorias com contagens", buy.get_by_text("Páginas de Instagram").count() >= 1 and buy.get_by_text(re.compile(r"\d+ anúncios")).count() >= 1)

    # ---------- pedidos de compra
    buy.goto(B + "/pedidos/novo"); buy.fill("#title", f"Procuro logotipo para restaurante {U}"); buy.select_option("#categoryId", label="Design gráfico")
    buy.fill("#budgetMin", "2 000"); buy.fill("#budgetMax", "5 000"); buy.fill("#description", "Logotipo moderno, com versões a cores e preto e branco, em 5 dias.")
    act(buy, "PUBLICAR PEDIDO"); buy.wait_for_url("**/pedidos/*?novo=1"); rid = re.search(r"/pedidos/([0-9a-f-]{36})", buy.url).group(1)
    check("pedido publicado", buy.get_by_text("Pedido publicado").count() == 1)
    sel.goto(B + "/pedidos?orcamento=4000"); check("vendedor encontra pelo preço", sel.get_by_text(f"Procuro logotipo para restaurante {U}").count() == 1)
    sel.goto(B + "/pedidos?orcamento=9000"); check("preço fora do orçamento não aparece", sel.get_by_text(f"Procuro logotipo para restaurante {U}").count() == 0)
    sel.goto(f"{B}/pedidos/{rid}"); sel.get_by_role("link", name="TENHO ISTO: PROPOR NHONGA").click(); sel.wait_for_url("**/iniciar?pedido=*")
    check("formulário preenchido a partir do pedido", sel.locator("input[name=counterpart]").input_value() == f"@c{U}" and sel.input_value("#amount") == "5000")
    sel.fill("#deliveryTerms", "Envio dos ficheiros PNG e SVG pela sala."); act(sel, "Criar sala e enviar convite"); sel.wait_for_url(re.compile(r".*/t/NHONGA-[\d-]+$")); ref = sel.url.rsplit("/", 1)[1]
    check("Nhonga criada com o vendedor e o comprador do pedido", psql(f"select (s.username='v{U}' and c.username='c{U}')::text from transactions t join users s on s.id=t.seller_id join users c on c.id=t.buyer_id where t.ref='{ref}'") == "true")

    # ---------- notificações com o nome da Nhonga
    buy.goto(B + "/notificacoes"); check("notificação mostra o título e a referência da Nhonga", buy.get_by_text(ref).count() >= 1 and buy.get_by_text(f"Procuro logotipo para restaurante {U}").count() >= 1)

    # ---------- avaliações (Nhonga concluída)
    psql(f"update transactions set status='completed' where ref='{ref}'")
    buy.goto(f"{B}/t/{ref}"); check("formulário de avaliação aparece", buy.get_by_text("Avalie o vendedor").count() == 1)
    buy.locator("label[for=r5]").click(); buy.fill("#comment", "Excelente, entregou antes do prazo!"); act(buy, "Enviar avaliação", "A sua avaliação")
    check("avaliação guardada", psql(f"select rating from reviews r join transactions t on t.id=r.tx_id where t.ref='{ref}'") == "5")
    buy.goto(f"{B}/t/{ref}"); check("não avalia duas vezes", buy.get_by_text("A sua avaliação").count() == 1 and buy.get_by_role("button", name="Enviar avaliação").count() == 0)
    buy.goto(f"{B}/u/v{U}"); check("perfil público mostra a avaliação", buy.get_by_text("Excelente, entregou antes do prazo!").count() == 1 and buy.get_by_text("Vendedor verificado").count() >= 1)
    buy.screenshot(path="/home/claude/e2e/v3/perfil-publico.png", full_page=True)
    out = login(b, f"o{U}@teste.com"); r = out.goto(f"{B}/t/{ref}"); check("terceiro não abre a Nhonga para avaliar (404)", r.status == 404)

    # ---------- bloqueio de IP (cabeçalho da Cloudflare; o servidor de teste corre com TRUST_PROXY=1)
    ip = f"203.0.113.{int(U) % 200 + 20}"
    codes = [get(p, {"CF-Connecting-IP": ip})[0] for p in ["/.env", "/wp-admin/install.php"]]
    check("robô de ataque recebe 404", codes == [404, 404])
    check("IP bloqueado depois de 2 tentativas", get("/", {"CF-Connecting-IP": ip})[0] == 403)
    check("outros IPs continuam a entrar", get("/", {"CF-Connecting-IP": "198.51.100.7"})[0] == 200)
    check("X-Forwarded-For falso não engana", get("/", {"CF-Connecting-IP": "198.51.100.8", "X-Forwarded-For": ip})[0] == 200)
    check("saúde nunca é bloqueada", get("/api/saude", {"CF-Connecting-IP": ip})[0] == 200)
    check("injeção no endereço soma pontos", get("/marketplace?q=%27%20OR%201%3D1--", {"CF-Connecting-IP": "198.51.100.9"})[0] == 404)
    adm.goto(B + "/admin/seguranca"); check("admin vê o IP bloqueado", adm.get_by_text(ip).count() >= 1)
    check("admin vê pedido de recuperação", adm.get_by_text("perdi@gmail.com").count() >= 1)
    adm.locator("li", has_text=ip).get_by_role("button", name="Desbloquear").click(); adm.locator("li", has_text=ip).get_by_role("button", name="Desbloquear").wait_for(state="detached", timeout=15000)
    time.sleep(0.5); check("depois de desbloquear volta a entrar", get("/", {"CF-Connecting-IP": ip})[0] == 200)
    check("sem scroll horizontal (390px)", buy.evaluate("document.documentElement.scrollWidth") <= 390)
    b.close()
f = [n for n, ok in R if not ok]; print(f"\n{len(R)-len(f)}/{len(R)} passaram", f or "")
