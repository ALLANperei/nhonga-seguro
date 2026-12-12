# Pagamentos automáticos RIHA (contra o RIHA simulado em :4010) + regras de segurança.
import json, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
B = "http://localhost:3100"; M = "http://localhost:4010"; R = []
U = str(int(time.time()))[-6:]
def check(n, c): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n)
def psql(q): return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()
def mock(path, data=None):
    req = urllib.request.Request(M + path, data=json.dumps(data).encode() if data is not None else None, headers={"Content-Type": "application/json"}, method="POST" if data is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())
def login(b, email, w=390):
    p = b.new_context(viewport={"width": w, "height": 900}).new_page()
    p.goto(B + "/entrar"); p.fill("input[name=email]", email); p.get_by_role("button", name="Entrar como teste").click(); p.wait_for_url("**/conta**"); return p
def profile(p, username, phone):
    p.goto(B + "/perfil"); p.fill("#username", username); p.fill("#contactPhone", phone)
    p.get_by_role("button", name="Guardar perfil").click(); p.wait_for_selector("text=Perfil guardado")
def act(p, name, wait_text=None):
    p.get_by_role("button", name=name, exact=True).first.click()
    if wait_text: p.wait_for_selector(f"text={wait_text}", timeout=15000)
status = lambda ref: psql(f"select status from transactions where ref='{ref}'")

def new_tx(buy, sel, title, amount, check_rules=True):
    buy.goto(B + "/iniciar"); pick_user(buy, f"@vend{U}"); buy.fill("#title", title)
    buy.fill("#description", "Descrição do serviço digital combinado entre as partes."); buy.fill("#amount", amount); buy.fill("#deliveryTerms", "Entrega de todos os acessos pela sala.")
    act(buy, "Criar sala e enviar convite"); buy.wait_for_url(re.compile(r".*/t/NHONGA-[\d-]+$")); ref = buy.url.rsplit("/", 1)[1]
    sel.goto(f"{B}/t/{ref}"); act(sel, "Aceitar convite"); sel.wait_for_url(f"**/t/{ref}")
    if check_rules: sel.check("input[name=rules]")
    act(sel, "ACEITAR ACORDO"); time.sleep(1.5)
    return ref

def pay_on_mock(p, phone=None, method="mpesa"):
    p.wait_for_url(re.compile(r"http://localhost:4010/c/cs_test_.*"), timeout=15000)
    p.select_option("select[name=method]", method)
    if phone: p.fill("input[name=phone]", phone)
    p.get_by_role("button", name="Confirmar e pagar").click()

def pick_user(p, username):
    p.get_by_role("button", name="Selecionar…").click()
    p.get_by_label("Procurar utilizador").fill(username.lstrip("@"))
    p.locator("[role=option]", has_text=username.lstrip("@")).first.click()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    sel = login(b, f"vend{U}@teste.com"); profile(sel, f"vend{U}", "84 123 4567")
    buy = login(b, f"comp{U}@teste.com"); profile(buy, f"comp{U}", "84 765 4321")
    adm = login(b, "admin@teste.com", 1280)
    errs = []; buy.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)

    # ---- regras de segurança
    buy.goto(B + "/seguranca"); check("página /seguranca", buy.get_by_role("heading", name="Regras de segurança").count() == 1 and buy.get_by_text("Sinais de burla").count() == 1)
    check("link no rodapé", buy.locator("footer a[href='/seguranca']").count() == 1)
    buy.screenshot(path="/home/claude/e2e/seguranca.png", full_page=True)
    sel.goto(B + "/anuncios/novo"); check("regras para vendedor ao criar anúncio", sel.get_by_text("Regras de segurança para quem vende").count() == 1)

    # aceitar acordo sem marcar as regras é recusado
    buy.goto(B + "/iniciar"); pick_user(buy, f"@vend{U}"); buy.fill("#title", "Gestão de página Facebook")
    buy.fill("#description", "Descrição do serviço digital combinado entre as partes."); buy.fill("#amount", "3 000"); buy.fill("#deliveryTerms", "Entrega de todos os acessos pela sala.")
    act(buy, "Criar sala e enviar convite"); buy.wait_for_url(re.compile(r".*/t/NHONGA-[\d-]+$")); ref = buy.url.rsplit("/", 1)[1]
    sel.goto(f"{B}/t/{ref}"); act(sel, "Aceitar convite"); sel.wait_for_url(f"**/t/{ref}")
    check("vendedor vê regras antes do pagamento", sel.get_by_text("Regras de segurança para quem vende").count() == 1)
    act(sel, "ACEITAR ACORDO", "Confirme que leu as regras"); check("aceitar sem regras é recusado", status(ref) == "negotiation")
    sel.check("input[name=rules]"); act(sel, "ACEITAR ACORDO"); time.sleep(1.5)
    check("com regras -> aguarda pagamento", status(ref) == "awaiting_payment")
    sel.goto(f"{B}/t/{ref}"); check("vendedor: 'não entregue antes de Pagamento confirmado'", sel.get_by_text("Não entregue nada antes").count() == 1)

    # ---- página de pagamento
    buy.goto(f"{B}/t/{ref}"); buy.get_by_role("link", name="PAGAR AGORA").click(); buy.wait_for_url(f"**/t/{ref}/pagar")
    check("cartão RIHA em modo de teste", buy.get_by_text("Pagar com M-Pesa, e-Mola ou BIM").count() == 1 and buy.get_by_text("Teste", exact=True).count() == 1)
    check("sem caixa de regras longa no pagamento", buy.get_by_text("Regras de segurança para quem compra").count() == 0)
    check("transferência manual escondida numa alternativa", buy.locator("details:not([open]) summary", has_text="Prefere transferir").count() == 1)
    buy.screenshot(path="/home/claude/e2e/pagar-riha.png", full_page=True)
    buy.get_by_role("button", name=re.compile("PAGAR AGORA")).click(); buy.wait_for_selector("text=Confirme que leu as regras", timeout=10000)
    check("pagar sem confirmar regras é recusado", "localhost:3100" in buy.url)

    # falha: saldo insuficiente
    buy.check("input[name=rules]"); buy.get_by_role("button", name=re.compile("PAGAR AGORA")).click()
    pay_on_mock(buy, "+258841231111"); buy.wait_for_url(f"**/t/{ref}/pagar?cancelado=1", timeout=15000); time.sleep(1)
    buy.reload()
    check("falha mostrada (saldo insuficiente)", buy.get_by_text("Saldo insuficiente").count() == 1)
    check("falha não confirma nada", status(ref) == "awaiting_payment" and psql(f"select count(*) from payments p join transactions t on t.id=p.tx_id where t.ref='{ref}'") == "0")

    # sucesso com e-Mola
    buy.check("input[name=rules]"); buy.get_by_role("button", name=re.compile("PAGAR AGORA")).click()
    sid = re.search(r"/c/(cs_test_\w+)", (buy.wait_for_url(re.compile(r".*/c/cs_test_.*")) or buy.url) and buy.url).group(1)
    check("sessão nova depois da falha", psql(f"select count(*) from gateway_checkouts g join transactions t on t.id=g.tx_id where t.ref='{ref}'") == "2")
    s = [x for x in mock("/mock/state")["sessions"] if x["id"] == sid][0]
    check("sessão RIHA com valor, referência e telefone certos", s["amount"] == 300000 and s["client_reference_id"] == ref and s["customer"]["phone"] == "+258847654321")
    pay_on_mock(buy, None, "emola"); buy.wait_for_url(f"**/t/{ref}?pago=1", timeout=20000)
    check("regressa à sala com 'Pagamento recebido e confirmado'", buy.get_by_text("Pagamento recebido e confirmado").count() == 1)
    check("estado -> execução", status(ref) == "execution")
    row = psql(f"select p.provider, p.status, p.amount_cents, p.gateway_fee_cents from payments p join transactions t on t.id=p.tx_id where t.ref='{ref}'")
    check(f"pagamento RIHA confirmado com taxa 6% ({row})", row == "riha|confirmed|300000|18000")
    check("mensagem automática na sala", buy.get_by_text("confirmado automaticamente pelo RIHA").count() >= 1)
    sel.goto(B + "/notificacoes"); check("vendedor avisado: pode iniciar a execução", sel.get_by_text("Pagamento confirmado. Já pode iniciar a execução").count() >= 1)
    sel.goto(f"{B}/t/{ref}"); check("vendedor vê 'Antes de entregar'", sel.get_by_text("Antes de entregar").count() == 1)

    # ---- ataques ao webhook
    n0 = psql("select count(*) from payments where provider='riha'")
    check("webhook com assinatura errada -> 400", mock("/mock/resend", {"session": sid, "secret": "whsec_errado"})["code"] == 400)
    check("webhook antigo (replay > 5 min) -> 400", mock("/mock/resend", {"session": sid, "t": int(time.time()) - 600})["code"] == 400)
    check("webhook com corpo alterado -> 400", mock("/mock/resend", {"session": sid, "tamper": True})["code"] == 400)
    check("webhook repetido válido -> 200", mock("/mock/resend", {"session": sid})["code"] == 200)
    check("sem pagamentos duplicados", psql("select count(*) from payments where provider='riha'") == n0)
    r = urllib.request.Request(B + "/api/pagamentos/riha", data=b'{"id":"evt_x","type":"checkout.session.completed","data":{"object":{"id":"cs_test_FALSO"}}}', method="POST", headers={"Riha-Signature": "t=1,v1=00"})
    try: urllib.request.urlopen(r); code = 200
    except urllib.error.HTTPError as e: code = e.code
    check("webhook sem assinatura válida de fora -> 400", code == 400)

    # ---- valor adulterado: o RIHA devolve outro valor -> não confirma
    ref2 = new_tx(buy, sel, "Domínio .co.mz", "5 000")
    buy.goto(f"{B}/t/{ref2}/pagar"); buy.check("input[name=rules]"); buy.get_by_role("button", name=re.compile("PAGAR AGORA")).click()
    buy.wait_for_url(re.compile(r".*/c/cs_test_.*")); sid2 = re.search(r"/c/(cs_test_\w+)", buy.url).group(1)
    mock("/mock/forge", {"session": sid2, "amount": 100000})
    pay_on_mock(buy); time.sleep(2)
    check("valor diferente do pedido NÃO confirma", status(ref2) == "awaiting_payment" and psql(f"select count(*) from payments p join transactions t on t.id=p.tx_id where t.ref='{ref2}'") == "0")
    check("administração avisada do valor que não bate", int(psql("select count(*) from notifications where text like 'RIHA: pagamento com dados que não batem%'")) >= 1)

    # ---- sem webhook: confirma pelo regresso (consulta ao RIHA)
    mock("/mock/config", {"webhook": False})
    ref3 = new_tx(buy, sel, "Design de logotipo", "2 500")
    buy.goto(f"{B}/t/{ref3}/pagar"); buy.check("input[name=rules]"); buy.get_by_role("button", name=re.compile("PAGAR AGORA")).click()
    pay_on_mock(buy); buy.wait_for_url(f"**/t/{ref3}?pago=1", timeout=20000)
    check("sem webhook: confirmado no regresso", status(ref3) == "execution")
    mock("/mock/config", {"webhook": True})

    # ---- outro comprador não usa a sessão de outra pessoa
    out = login(b, f"intr{U}@teste.com"); profile(out, f"intr{U}", "84 999 9999")
    ref4 = new_tx(buy, sel, "Página Instagram", "4 000")
    r = out.goto(f"{B}/t/{ref4}/pagar?sessao={sid}"); check("intruso não abre pagamento de outro (404)", r.status == 404)
    buy.goto(f"{B}/t/{ref4}/pagar?sessao={sid}"); check("sessão de outra Nhonga não confirma esta", status(ref4) == "awaiting_payment")

    # ---- entrega, confirmação, transferência ao vendedor
    sel.goto(f"{B}/t/{ref}"); sel.fill("#note", "Entreguei os acessos de administrador da página."); act(sel, "Submeter entrega"); time.sleep(1.5)
    buy.goto(f"{B}/t/{ref}"); buy.screenshot(path="/home/claude/e2e/confirmar.png", full_page=True); check("comprador vê 'Antes de confirmar a entrega'", buy.get_by_text("Antes de confirmar a entrega").count() >= 1)
    act(buy, "Confirmar receção"); time.sleep(1.5); check("libertação pendente", status(ref) == "release_pending")
    adm.goto(f"{B}/t/{ref}"); adm.fill("#po-r", "MP-REL-RIHA1"); act(adm, "Registar transferência feita"); time.sleep(1.5)
    check("concluída: vendedor recebe 2 400 (20% de comissão)", status(ref) == "completed" and psql(f"select amount_cents, commission_cents from payouts p join transactions t on t.id=p.tx_id where t.ref='{ref}'") == "240000|60000")

    # ---- admin
    adm.goto(B + "/admin/configuracao"); check("admin: RIHA LIGADO · MODO DE TESTE", adm.get_by_text("LIGADO · MODO DE TESTE").count() == 1)
    check("admin: endereço do webhook", adm.get_by_text("/api/pagamentos/riha").count() >= 1)
    adm.uncheck("input[name=allowManual]"); adm.get_by_role("button", name="Guardar").first.click(); adm.wait_for_selector("text=Só pagamento automático")
    buy.goto(f"{B}/t/{ref4}/pagar"); check("sem pagamento manual quando desligado", buy.get_by_text("Prefere transferir").count() == 0)
    adm.check("input[name=allowManual]"); adm.get_by_role("button", name="Guardar").first.click(); adm.wait_for_selector("text=disponível como alternativa")
    adm.goto(B + "/admin"); check("admin: total de taxas RIHA", adm.get_by_text("Taxas RIHA (6%)").count() == 1)
    adm.screenshot(path="/home/claude/e2e/admin-riha.png", full_page=True)
    check("sem scroll horizontal no pagamento (390px)", buy.evaluate("document.documentElement.scrollWidth") <= 390)
    check("sem erros de CSP", not any("Content Security Policy" in x for x in errs))
    b.close()
f = [n for n, ok in R if not ok]; print(f"\n{len(R)-len(f)}/{len(R)} passaram", f or "")
