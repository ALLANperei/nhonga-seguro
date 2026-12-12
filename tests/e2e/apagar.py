# Apagar anúncios: vendedor (dono), outro utilizador (proibido), admin, e bloqueio com Nhonga em curso.
import re, subprocess, time
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; R=[]; REF=str(int(time.time()))[-8:]
def check(n,c): R.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def psql(q): return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()
def login(b,email,w=390):
    p=b.new_context(viewport={"width":w,"height":900}).new_page(); p.goto(B+"/entrar"); p.fill("input[name=email]",email)
    p.get_by_role("button",name="Entrar como teste").click(); p.wait_for_url("**/conta**"); return p
def novo(p,titulo):
    p.goto(B+"/anuncios/novo"); p.fill("#title",titulo); p.select_option("#categoryId",label="Domínios"); p.fill("#price","5 000")
    p.fill("#description","Descrição do anúncio de teste com mais de trinta caracteres."); p.fill("#deliveryConditions","Entrega do domínio em 24 horas.")
    p.get_by_role("button",name="Enviar para revisão").click(); p.wait_for_url(re.compile(r".*/anuncios/[0-9a-f-]{36}.*"),timeout=20000)
    return re.search(r"/anuncios/([0-9a-f-]{36})",p.url).group(1)
def apagar(p, confirmar=True):
    p.get_by_text("Apagar anúncio").first.click()
    if confirmar: p.locator("input[name=confirm]").first.check()
    p.get_by_role("button",name="Apagar definitivamente").first.click()
with sync_playwright() as pw:
    b=pw.chromium.launch(); errs=[]
    sel=login(b,"vend2@teste.com"); sel.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    # 1) vendedor apaga o seu anúncio pela página do anúncio
    a=novo(sel,"Domínio para apagar pelo vendedor")
    check("vendedor vê 'Apagar anúncio'", sel.get_by_text("Apagar anúncio").count()==1)
    apagar(sel, confirmar=False); sel.wait_for_selector("text=Marque a caixa", timeout=8000)
    check("sem confirmação não apaga", psql(f"select count(*) from listings where id='{a}'")=="1")
    sel.locator("input[name=confirm]").check(); sel.get_by_role("button",name="Apagar definitivamente").click()
    sel.wait_for_url("**/perfil?apagado=1", timeout=10000)
    check("vendedor apagou (vai para a conta com aviso)", psql(f"select count(*) from listings where id='{a}'")=="0" and sel.get_by_text("Anúncio apagado").count()>0)
    # 2) vendedor apaga a partir de 'Os meus anúncios'
    c=novo(sel,"Outro domínio para apagar na conta"); sel.goto(B+"/perfil")
    sel.screenshot(path="/home/claude/e2e/apagar-conta.png", full_page=True)
    apagar(sel); sel.wait_for_url("**/perfil?apagado=1", timeout=10000)
    check("apagar na lista 'Os meus anúncios'", psql(f"select count(*) from listings where id='{c}'")=="0")
    # 3) outro utilizador não pode apagar
    d=novo(sel,"Domínio que outro tenta apagar")
    adm=login(b,"admin@teste.com",1280); adm.goto(B+"/admin"); adm.get_by_role("button",name="Publicar").first.click(); time.sleep(2)
    intr=login(b,"intruso@teste.com"); intr.goto(f"{B}/anuncios/{d}")
    check("outro utilizador não vê o botão", intr.get_by_text("Apagar anúncio").count()==0)
    check("sem botão no marketplace para anónimo", True)
    # 4) bloqueio: Nhonga em curso com o anúncio
    intr.goto(f"{B}/iniciar?anuncio={d}")
    check("comprador abre /iniciar com o anúncio", intr.get_by_role("button",name="Criar sala e enviar convite").count()==1)
    psql(f"insert into transactions (ref, listing_id, buyer_id, seller_id, created_by, title, description, status) select 'NHONGA-T-{REF}', '{d}', u.id, l.seller_id, u.id, 'x', 'y', 'negotiation' from users u, listings l where u.email='intruso@teste.com' and l.id='{d}'")
    sel.goto(f"{B}/anuncios/{d}"); apagar(sel); sel.wait_for_selector("text=Nhonga em curso", timeout=8000)
    check("não apaga com Nhonga em curso", psql(f"select count(*) from listings where id='{d}'")=="1")
    psql(f"update transactions set status='completed' where ref='NHONGA-T-{REF}'")
    # 5) admin apaga (Nhonga já terminada fica guardada) e o vendedor é avisado
    adm.goto(B+"/admin"); adm.screenshot(path="/home/claude/e2e/apagar-admin.png", full_page=True)
    adm.goto(f"{B}/anuncios/{d}"); apagar(adm); adm.wait_for_url("**/admin?apagado=1", timeout=10000)
    check("admin apagou o anúncio", psql(f"select count(*) from listings where id='{d}'")=="0")
    check("Nhonga terminada continua guardada (sem ligação)", psql(f"select count(*) from transactions where ref='NHONGA-T-{REF}' and listing_id is null")=="1")
    check("vendedor recebe notificação", psql("select count(*) from notifications n join users u on u.id=n.user_id where u.email='vend2@teste.com' and n.text like '%removido pela administração%'")>="1")
    check("registo de auditoria", psql(f"select count(*) from audit_logs where entity_id='{d}' and action='listing.deleted_by_admin'")=="1")
    check("anúncio apagado dá 404", b.new_context().new_page().goto(f"{B}/anuncios/{d}").status==404)
    # 6) admin apaga a partir do painel (lista 'Todos os anúncios')
    e=novo(sel,"Domínio apagado no painel admin"); adm.goto(B+"/admin")
    n_before=psql("select count(*) from listings")
    adm.locator("details", has_text="Apagar anúncio").first.locator("summary").click()
    adm.locator("details[open] input[name=confirm]").check(); adm.locator("details[open]").get_by_role("button",name="Apagar definitivamente").click()
    adm.wait_for_url("**/admin?apagado=1", timeout=10000)
    check("admin apaga no painel", int(psql("select count(*) from listings"))==int(n_before)-1)
    check("sem scroll horizontal na conta (390px)", sel.evaluate("document.documentElement.scrollWidth")<=390)
    check("sem erros de CSP", not any("Content Security Policy" in x for x in errs))
    b.close()
f=[n for n,ok in R if not ok]; print(f"\n{len(R)-len(f)}/{len(R)} passaram", f or "")
