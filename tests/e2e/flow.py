import re, subprocess, sys, time
from playwright.sync_api import sync_playwright
B = "http://localhost:3100"
R = []
def check(n, c):
    R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n)
def psql(q): return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()
PNG = "/home/claude/nhonga-seguro/public/icons/icon-192.png"

def login(b, email, w=390):
    ctx = b.new_context(viewport={"width": w, "height": 900}); p = ctx.new_page()
    p.goto(B + "/entrar"); p.fill("input[name=email]", email); p.get_by_role("button", name="Entrar como teste").click()
    p.wait_for_url("**/conta**"); return p
def profile(p, username, phone):
    p.goto(B + "/perfil"); p.fill("#username", username); p.fill("#contactPhone", phone)
    p.get_by_role("button", name="Guardar perfil").click(); p.wait_for_selector("text=Perfil guardado")
def act(p, name, wait_text=None):
    p.get_by_role("button", name=name, exact=True).first.click()
    if wait_text: p.wait_for_selector(f"text={wait_text}", timeout=15000)
def status(ref): return psql(f"select status from transactions where ref='{ref}'")

def pick_user(p, username):
    p.get_by_role("button", name="Selecionar…").click()
    p.get_by_label("Procurar utilizador").fill(username.lstrip("@"))
    p.locator("[role=option]", has_text=username.lstrip("@")).first.click()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    sel = login(b, "vend@teste.com"); profile(sel, "vendedora", "84 123 4567")
    buy = login(b, "comp@teste.com"); profile(buy, "comprador", "85 222 2222")
    adm = login(b, "admin@teste.com", 1280)
    check("admin vê link Admin", adm.get_by_role("link", name="Admin").count() > 0)
    r = buy.goto(B + "/admin"); check("não-admin recebe 404 em /admin", r.status == 404)

    # anúncio + publicação pelo admin
    sel.goto(B + "/anuncios/novo"); sel.fill("#title", "Página de Instagram de culinária")
    sel.select_option("#categoryId", label="Páginas de Instagram"); sel.fill("#price", "30 000")
    sel.fill("#description", "Página com 20 mil seguidores reais, receitas moçambicanas, sem bots.")
    sel.fill("#deliveryConditions", "Transferência do e-mail e acesso de administrador em 2 dias.")
    sel.get_by_role("button", name="Enviar para revisão").click(); sel.wait_for_url(re.compile(r".*/anuncios/[0-9a-f-]{36}.*"))
    lid = re.search(r"/anuncios/([0-9a-f-]{36})", sel.url).group(1)
    adm.goto(B + "/admin"); adm.get_by_role("button", name="Publicar").first.click(); time.sleep(2)
    check("admin publicou anúncio", psql(f"select status from listings where id='{lid}'") == "published")

    # comprador inicia a partir do anúncio
    buy.goto(f"{B}/anuncios/{lid}"); buy.get_by_role("link", name="INICIAR NHONGA").click(); buy.wait_for_url("**/iniciar?anuncio=*")
    buy.get_by_role("button", name="Criar sala e enviar convite").click(); buy.wait_for_url(re.compile(r".*/t/NHONGA-\d{4}-\d{6}$"))
    ref = buy.url.rsplit("/", 1)[1]; check(f"sala criada {ref}", status(ref) == "invitation_pending")
    check("referência no formato NHONGA-AAAA-000001", re.fullmatch(r"NHONGA-2026-000001", ref) is not None)

    # isolamento
    out = login(b, "intruso@teste.com")
    check("terceiro não abre a sala (404)", out.goto(f"{B}/t/{ref}").status == 404)
    check("vendedor não abre a página de pagamento (404)", sel.goto(f"{B}/t/{ref}/pagar").status == 404)

    # vendedor aceita convite e propõe v2
    sel.goto(B + "/notificacoes"); check("vendedor recebeu notificação do convite", sel.get_by_text("Recebeste um convite").count() > 0)
    sel.goto(f"{B}/t/{ref}"); act(sel, "Aceitar convite"); sel.wait_for_url(f"**/t/{ref}")
    check("convite aceite -> negociação", status(ref) == "negotiation")
    sel.get_by_text("Propor alteração (nova versão)").click()
    sel.fill("#p-amount", "32 000"); act(sel, "Enviar nova versão", "Versão 2 enviada")
    buy.goto(f"{B}/t/{ref}"); check("comprador vê versão 2", buy.get_by_text("Acordo · versão 2").count() > 0)
    buy.check("input[name=rules]"); act(buy, "ACEITAR ACORDO"); buy.wait_for_selector("text=Fatura")
    check("acordo aceite por ambos -> aguardando pagamento", status(ref) == "awaiting_payment")
    inv = psql(f"select total_cents, commission_cents, seller_receives_cents from invoices i join transactions t on t.id=i.tx_id where t.ref='{ref}'")
    check(f"fatura 32 000 MT, comissão 20% = 6 400, vendedor recebe 25 600 ({inv})", inv == "3200000|640000|2560000")

    # pagamento
    buy.get_by_role("link", name="EFETUAR PAGAMENTO").click(); buy.wait_for_url(f"**/t/{ref}/pagar")
    check("mostra M-Pesa 85 580 8993", buy.get_by_text("+258 85 580 8993").count() > 0)
    check("mostra e-Mola 86 330 4061", buy.get_by_text("+258 86 330 4061").count() > 0)
    buy.select_option("#provider", "mpesa"); buy.fill("#providerRef", "8KJ2ABC123"); buy.fill("#amount", "30 000"); buy.fill("#paidAt", "hoje 14h")
    buy.set_input_files("#receipt", PNG); act(buy, "SUBMETER COMPROVATIVO", "O valor tem de ser exatamente")
    check("valor errado recusado", True)
    buy.fill("#amount", "32 000"); buy.set_input_files("#receipt", "/home/claude/e2e/flow.py")
    act(buy, "SUBMETER COMPROVATIVO", "Só aceitamos JPG"); check("ficheiro que não é imagem recusado (assinatura)", True)
    buy.set_input_files("#receipt", PNG); act(buy, "SUBMETER COMPROVATIVO"); buy.wait_for_url(f"**/t/{ref}")
    check("comprovativo submetido -> em verificação", status(ref) == "payment_under_review")
    fid = psql(f"select receipt_file_id from payments p join transactions t on t.id=p.tx_id where t.ref='{ref}'")
    check("anexo: parte vê (200)", buy.goto(f"{B}/api/ficheiros/{fid}").status == 200)
    check("anexo: terceiro não vê (404)", out.goto(f"{B}/api/ficheiros/{fid}").status == 404)
    sel.goto(f"{B}/t/{ref}"); check("vendedor não vê 'Submeter entrega' antes da confirmação", sel.get_by_role("button", name="Submeter entrega").count() == 0)

    # admin confirma
    adm.goto(B + "/admin"); check("admin vê tarefa 'Verificar comprovativo'", adm.get_by_text("Verificar comprovativo").count() > 0)
    adm.goto(f"{B}/t/{ref}"); act(adm, "Confirmar pagamento", "Confirme que viu o dinheiro")
    check("confirmar sem marcar a caixa é recusado", status(ref) == "payment_under_review")
    adm.check("input[name=checked]"); act(adm, "Confirmar pagamento"); time.sleep(1.5)
    check("pagamento confirmado -> execução", status(ref) == "execution")
    sel.goto(B + "/notificacoes"); check("vendedor recebe 'Pagamento confirmado. Já pode iniciar a execução'", sel.get_by_text("Pagamento confirmado. Já pode iniciar a execução").count() > 0)

    # entrega, confirmação, libertação
    sel.goto(f"{B}/t/{ref}"); sel.fill("#note", "Enviei o e-mail e a senha da página por mensagem privada."); act(sel, "Submeter entrega"); time.sleep(1.5)
    check("entrega submetida", status(ref) == "delivery_submitted")
    buy.goto(f"{B}/t/{ref}"); act(buy, "Confirmar receção"); time.sleep(1.5)
    check("comprador confirmou -> libertação pendente", status(ref) == "release_pending")
    adm.goto(f"{B}/t/{ref}"); check("número do vendedor pré-preenchido", adm.input_value("#po-n") == "+258 84 123 4567")
    adm.fill("#po-r", "MP-REL-0001"); act(adm, "Registar transferência feita"); time.sleep(1.5)
    check("transação concluída", status(ref) == "completed")
    check("payout 25 600 + comissão 6 400 registados", psql(f"select amount_cents, commission_cents from payouts p join transactions t on t.id=p.tx_id where t.ref='{ref}'") == "2560000|640000")
    try:
        psql(f"delete from payouts")
        check("payouts não podem ser apagados (trigger)", psql("select count(*) from payouts") == "1")
    except Exception: pass

    # ---- Transação 2: convite por link + cancelamento
    sel.goto(B + "/iniciar"); sel.locator("label:has-text('Vendedor')").click()
    sel.fill("#title", "Logotipo profissional"); sel.fill("#description", "Criação de logotipo com 3 propostas.")
    sel.fill("#amount", "5 000"); sel.fill("#deliveryTerms", "Entrega dos ficheiros PNG e SVG por anexo.")
    act(sel, "Criar sala e enviar convite"); sel.wait_for_url(re.compile(r".*/t/NHONGA-.*\?convite=.*"))
    link = sel.locator("code").inner_text(); ref2 = re.search(r"/t/(NHONGA-[\d-]+)", sel.url).group(1)
    check("link de convite mostrado", "/convite/" in link)
    buy.goto(link); act(buy, "Aceitar convite"); buy.wait_for_url(f"**/t/{ref2}")
    check("comprador entrou pelo link", psql(f"select (buyer_id is not null)::text from transactions where ref='{ref2}'") == "true")
    out.goto(link); check("link não pode ser reutilizado", out.get_by_text("já não é válido").count() > 0)
    buy.goto(f"{B}/t/{ref2}"); buy.locator("summary", has_text="Cancelar transação").click(); buy.fill("#c-reason", "Mudei de ideias"); act(buy, "Confirmar cancelamento"); time.sleep(1.5)
    check("cancelada antes do pagamento", status(ref2) == "cancelled")

    # ---- Transação 3: convite por nome, referência repetida, disputa e reembolso
    buy.goto(B + "/iniciar"); pick_user(buy, "@vendedora"); buy.fill("#title", "Website WordPress")
    buy.fill("#description", "Website de 5 páginas para restaurante."); buy.fill("#amount", "10 000"); buy.fill("#deliveryTerms", "Website publicado e acessos entregues.")
    act(buy, "Criar sala e enviar convite"); buy.wait_for_url(re.compile(r".*/t/NHONGA-[\d-]+$")); ref3 = buy.url.rsplit("/", 1)[1]
    sel.goto(f"{B}/t/{ref3}"); act(sel, "Aceitar convite"); sel.wait_for_url(f"**/t/{ref3}"); sel.check("input[name=rules]"); act(sel, "ACEITAR ACORDO"); time.sleep(1.5)
    check("tx3 aguarda pagamento", status(ref3) == "awaiting_payment")
    buy.goto(f"{B}/t/{ref3}/pagar"); buy.select_option("#provider", "mpesa"); buy.fill("#providerRef", "8kj2abc123"); buy.fill("#amount", "10 000"); buy.fill("#paidAt", "ontem"); buy.set_input_files("#receipt", PNG)
    act(buy, "SUBMETER COMPROVATIVO", "já foi submetida"); check("referência M-Pesa repetida recusada (maiúsc./minúsc.)", True)
    buy.fill("#providerRef", "8KJ2XYZ999"); buy.set_input_files("#receipt", PNG); act(buy, "SUBMETER COMPROVATIVO"); buy.wait_for_url(f"**/t/{ref3}")
    check("comprovativo repetido sinalizado ao admin", "ATENÇÃO" in psql(f"select coalesce(review_note,'') from payments p join transactions t on t.id=p.tx_id where t.ref='{ref3}'"))
    adm.goto(f"{B}/t/{ref3}"); adm.check("input[name=checked]"); act(adm, "Confirmar pagamento"); time.sleep(1.5)
    buy.goto(f"{B}/t/{ref3}"); buy.locator("summary", has_text="Abrir disputa").click(); buy.select_option("#d-reason", "O vendedor não entregou")
    buy.fill("#d-details", "Passaram os dias combinados e o vendedor não responde às mensagens."); act(buy, "Abrir disputa"); time.sleep(1.5)
    check("disputa aberta", status(ref3) == "dispute_open")
    adm.goto(f"{B}/t/{ref3}"); adm.select_option("#dd", "reembolso"); adm.fill("#dn", "O vendedor não entregou no prazo nem apresentou provas de entrega.")
    act(adm, "Registar decisão"); time.sleep(1.5); check("decisão: reembolso pendente", status(ref3) == "refund_pending")
    adm.goto(f"{B}/t/{ref3}"); adm.fill("#po-r", "MP-REF-0001"); act(adm, "Registar transferência feita"); time.sleep(1.5)
    check("reembolsada", status(ref3) == "refunded")
    check("reembolso total, sem comissão", psql(f"select amount_cents, commission_cents from payouts p join transactions t on t.id=p.tx_id where t.ref='{ref3}'") == "1000000|0")

    # ataques diretos
    check("ref inválida na URL -> 404", buy.goto(f"{B}/t/' OR 1=1--").status == 404)
    check("mensagens imutáveis (trigger)", "Registo só de acrescento" in subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-c","update tx_events set body='x'"],capture_output=True,text=True).stderr)
    # visual
    buy.goto(f"{B}/t/{ref}"); buy.screenshot(path="/home/claude/e2e/sala-390.png", full_page=True)
    check("sem scroll horizontal na sala (390px)", buy.evaluate("document.documentElement.scrollWidth") <= 390)
    adm.goto(B + "/admin"); adm.screenshot(path="/home/claude/e2e/admin.png", full_page=True)
    buy.goto(f"{B}/t/{ref3}"); buy.screenshot(path="/home/claude/e2e/sala3-390.png", full_page=True)
    m = b.new_context(viewport={"width":390,"height":844}).new_page(); m.goto(B+"/entrar"); m.screenshot(path="/home/claude/e2e/entrar.png")
    r = m.goto(B + "/manifest.webmanifest"); check("manifest da app servido", r.status == 200 and "Nhonga" in r.text())
    check("service worker servido", m.goto(B + "/sw.js").status == 200)
    b.close()
f = [n for n, ok in R if not ok]
print(f"\n{len(R)-len(f)}/{len(R)} passaram"); print("Falharam:", f) if f else None
