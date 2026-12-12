# Fotos de perfil: utilizador mete/remove foto; admin aparece com o símbolo; foto aparece no anúncio, marketplace e sala.
import re, subprocess, time
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; R=[]
def check(n,c): R.append((n,bool(c))); print(("PASS " if c else "FAIL ")+n)
def psql(q): return subprocess.run(["psql","-h","/tmp","-U","postgres","-d","nhonga","-tAc",q],capture_output=True,text=True).stdout.strip()
def login(b,email,w=390):
    p=b.new_context(viewport={"width":w,"height":900}).new_page(); p.goto(B+"/entrar"); p.fill("input[name=email]",email)
    p.get_by_role("button",name="Entrar como teste").click(); p.wait_for_url("**/conta**"); return p
with sync_playwright() as pw:
    b=pw.chromium.launch(); errs=[]
    u=login(b,"foto@teste.com"); u.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    u.goto(B+"/perfil"); check("secção 'Foto de perfil' no perfil", u.get_by_text("Foto de perfil").count()>0)
    u.set_input_files("label:has-text('Escolher foto') input[type=file]","/tmp/rosto.jpg")
    u.wait_for_selector("img[alt='Pré-visualização']", timeout=8000)
    u.get_by_role("button",name="Guardar foto").click(); u.wait_for_selector("text=Foto de perfil guardada", timeout=10000)
    uid=psql("select id from users where email='foto@teste.com'")
    check("foto guardada (versão 1)", psql(f"select avatar_version from users where id='{uid}'")=="1")
    r=b.new_context().new_page().goto(f"{B}/api/avatar/{uid}?v=1")
    check("foto servida em webp", r.status==200 and r.headers["content-type"]=="image/webp")
    u.reload(); check("foto aparece no cabeçalho", u.locator(f"header img[src='/api/avatar/{uid}?v=1']").count()==1)
    u.screenshot(path="/home/claude/e2e/perfil-conta.png", full_page=True)
    # anúncio publicado com a foto do vendedor
    u.goto(B+"/anuncios/novo"); u.fill("#title","Conta de Netflix com foto de perfil"); u.select_option("#categoryId",label="Domínios"); u.fill("#price","2 000")
    u.fill("#description","Descrição do anúncio de teste com mais de trinta caracteres."); u.fill("#deliveryConditions","Entrega em 24 horas por e-mail.")
    u.get_by_role("button",name="Enviar para revisão").click(); u.wait_for_url(re.compile(r".*/anuncios/[0-9a-f-]{36}.*"),timeout=20000)
    lid=re.search(r"/anuncios/([0-9a-f-]{36})",u.url).group(1)
    adm=login(b,"admin@teste.com",1280)
    check("admin: símbolo Nhonga no cabeçalho", adm.locator("header [title='Nhonga Seguro']").count()==1)
    adm.goto(B+"/conta"); check("admin: conta só de administração", adm.get_by_text("Esta é a conta de administração").count()==1)
    adm.screenshot(path="/home/claude/e2e/perfil-admin.png")
    adm.goto(B+"/admin"); adm.get_by_role("button",name="Publicar").first.click(); time.sleep(2)
    an=b.new_context(viewport={"width":390,"height":900}).new_page()
    an.goto(f"{B}/anuncios/{lid}"); check("foto do vendedor no anúncio", an.locator(f"img[src='/api/avatar/{uid}?v=1']").count()==1)
    an.goto(B+"/marketplace"); check("foto do vendedor no marketplace", an.locator(f"img[src='/api/avatar/{uid}?v=1']").count()>=1)
    an.screenshot(path="/home/claude/e2e/perfil-market.png", full_page=True)
    # sala: comprador sem foto (iniciais) e vendedor com foto
    comp=login(b,"compra.foto@teste.com"); comp.goto(f"{B}/iniciar?anuncio={lid}")
    comp.fill("#amount","2 000") if comp.locator("#amount").count() else None
    try:
        comp.get_by_role("button",name="Criar sala e enviar convite").click(); comp.wait_for_url("**/t/**", timeout=15000)
        check("sala mostra foto do vendedor", comp.locator(f"img[src='/api/avatar/{uid}?v=1']").count()>=1)
        comp.screenshot(path="/home/claude/e2e/perfil-sala.png", full_page=True)
    except Exception as e:
        print("sala:", str(e)[:200]); comp.screenshot(path="/home/claude/e2e/perfil-sala-erro.png", full_page=True); check("sala mostra foto do vendedor", False)
    # admin não pode mudar a foto (servidor)
    # remover
    u.goto(B+"/perfil"); u.get_by_role("button",name="Remover foto").click(); u.wait_for_url("**foto=removida", timeout=10000)
    check("foto removida", psql(f"select avatar is null and avatar_version=0 from users where id='{uid}'")=="t")
    check("sem foto: 404", b.new_context().new_page().goto(f"{B}/api/avatar/{uid}?v=1").status==404)
    # ficheiro falso
    u.goto(B+"/perfil"); u.evaluate("""()=>{const i=document.querySelector('input[name=avatar]');const dt=new DataTransfer();dt.items.add(new File(['<svg onload=alert(1)>'],'x.jpg',{type:'image/jpeg'}));i.files=dt.files;}""")
    u.get_by_role("button",name="Guardar foto").click(); u.wait_for_selector("text=Só aceitamos fotos", timeout=8000); check("ficheiro falso recusado", True)
    check("sem scroll horizontal (390px)", u.evaluate("document.documentElement.scrollWidth")<=390)
    check("sem erros CSP", not any("Content Security Policy" in x for x in errs))
    b.close()
f=[n for n,ok in R if not ok]; print(f"\n{len(R)-len(f)}/{len(R)} passaram", f or "")
