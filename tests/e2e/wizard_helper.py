"""Preenche o assistente "Iniciar Nhonga" (8 passos) nos testes."""
import re

KIND_LABEL = {"conta": "Conta de rede social", "servico": "Outro serviço", "servico_redes": "Serviço de redes sociais", "dominio": "Nome de domínio",
              "website": "Website", "promocao": "Promoção paga", "outro": "Outro item ou ativo"}

def seguinte(p): p.get_by_role("button", name="SEGUINTE", exact=True).click()

def wizard(p, B, counterpart=None, role="buyer", kind="servico", title="Serviço de teste", desc="Descrição do serviço combinado entre as partes.",
           answers=None, days="3", terms="Entrega de todos os acessos pela sala da Nhonga.", method="M-Pesa", amount="1 000", notes="", go=True, submit=True):
    if go: p.goto(B + "/iniciar")
    # 1 Outra parte
    if counterpart:
        p.get_by_role("button", name="Selecionar…").click()
        p.get_by_label("Procurar utilizador").fill(counterpart.lstrip("@"))
        p.locator("[role=option]", has_text=counterpart.lstrip("@")).first.click()
    seguinte(p)
    # 2 Papel + tipo
    if role: p.get_by_role("radio", name=re.compile("^Comprador" if role == "buyer" else "^Vendedor")).click()
    seguinte(p)
    if kind: p.get_by_role("radio", name=re.compile("^" + re.escape(KIND_LABEL[kind]))).click()
    seguinte(p)
    # 3 Título
    if title is not None:
        p.get_by_label("Nome da Nhonga").fill(title)
    seguinte(p)
    # 4 Detalhes (+ perguntas do tipo + prazo)
    if desc is not None: p.get_by_label("Descrição").fill(desc)
    seguinte(p)
    for a in (answers or ["95"] if kind in ("servico", "servico_redes") else answers or []):
        if a in ("Sim", "Não"): p.get_by_role("radio", name=a, exact=True).click()
        else: p.locator("main input:visible, main textarea:visible").first.fill(a)
        seguinte(p)
    p.get_by_label("Dias").fill(days); p.get_by_label("Como vai ser feita a entrega").fill(terms); seguinte(p)
    # 5 Pagamento
    p.get_by_role("radio", name=re.compile("^" + re.escape(method))).click(); seguinte(p)
    # 6 Valor
    p.get_by_label("Valor em meticais").fill(amount); seguinte(p)
    # 7 Notas
    if notes: p.get_by_label("Comentários adicionais").fill(notes)
    seguinte(p)
    # 8 Confirmar
    if submit:
        p.get_by_label("Aceito").check()
        p.get_by_role("button", name="CRIAR NHONGA").click()
