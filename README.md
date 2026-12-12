# Nhonga Seguro

Plataforma de intermediação segura de transações digitais para Moçambique.
**Negocie com confiança. Transacione com segurança.**

Este repositório cobre as **Fases 1 e 2** do plano: base técnica, design system vermelho escuro e preto,
contas (telefone + PIN + SMS), marketplace e anúncios. As transações, pagamentos e disputas vêm a seguir.

## Tecnologia

- Next.js 15 (App Router, Server Actions), React 19, TypeScript
- Tailwind CSS 4 com os tokens da marca em `src/app/globals.css`
- PostgreSQL com Drizzle ORM (consultas sempre com parâmetros)
- argon2id para o PIN, zod para validação, Vitest e Playwright para testes

## Arrancar em desenvolvimento

**No Windows:** faça duplo clique em `INICIAR.bat`. Na primeira vez instala tudo, cria a base de dados local e abre o site em http://localhost:3000.

Manualmente:

```bash
cp .env.example .env            # preencha APP_SECRET
npm install
npm run setup                   # cria as tabelas e as categorias
npm run dev                     # http://localhost:3000
```

Em desenvolvimento a base de dados é o PGlite (PostgreSQL embutido na pasta `.data/`), sem instalar nada.
Só um programa de cada vez a pode abrir: pare o site antes de correr `npm run review`.
Em produção use PostgreSQL (`DATABASE_URL=postgres://...`); o PGlite é recusado em produção.

Em desenvolvimento, os SMS aparecem no terminal (`SMS_PROVIDER=console`). Em produção isso é recusado:
é preciso ligar um fornecedor de SMS em `src/server/sms.ts`.

Os anúncios ficam "Em revisão" até alguém os aprovar. Enquanto não existe o painel de administração:

```bash
npm run review -- <id-do-anuncio> publicar      # ou duplo clique em PUBLICAR-ANUNCIO.bat
npm run review -- <id-do-anuncio> rejeitar "motivo"
```

## O que está feito

| Área | Estado |
| --- | --- |
| Registo com telefone (+258), PIN de 6 dígitos e código SMS | Feito |
| Entrar, sair, terminar sessão nos outros dispositivos | Feito |
| Recuperar PIN por SMS (termina todas as sessões) | Feito |
| Marketplace com categorias, pesquisa, ordenação e páginas | Feito |
| Criar anúncio (fica em revisão) e página do anúncio | Feito |
| Perfil com verificação de telefone e lista de anúncios | Feito |
| Entrar com Google (OAuth com PKCE e verificação do id_token) | Feito |
| Imagens nos anúncios | Não feito: precisa de armazenamento seguro de ficheiros (próxima fase) |
| Iniciar Nhonga, convites, sala, acordos com versões, fatura | Feito |
| Pagamentos M-Pesa/e-Mola manuais, verificação, libertação, reembolso, disputas | Feito |
| Painel de administração, notificações, app instalável (PWA) | Feito |

## Segurança já aplicada

- PIN guardado só como hash argon2id (parâmetros OWASP). Nunca em texto, nunca em registos.
- Códigos SMS guardados como HMAC, válidos 5 minutos, no máximo 5 tentativas, uso único (atómico).
- Limites de tentativas na base de dados: 5 PINs errados por número bloqueiam 15 min; limites por IP; limites de envio de SMS.
- Mensagens iguais exista ou não a conta (registo, login e recuperação), para não revelar números registados.
- Sessões: token aleatório de 256 bits no cookie `__Host-` (HttpOnly, Secure, SameSite=Lax); na base só o hash.
  Expiram em 30 dias ou após 7 dias sem uso; podem ser terminadas.
- Server Actions do Next.js (verificação de origem contra CSRF); nenhuma ação muda dados por GET.
- CSP com nonce por pedido, `frame-ancestors 'none'`, HSTS, nosniff, Referrer-Policy, Permissions-Policy.
- Autorização sempre no servidor: um anúncio por publicar só é visível ao próprio vendedor (404 para os outros).
- Parâmetros do URL validados com listas permitidas (ordem, categoria, página); pesquisa com `%` e `_` escapados.
- Redirecionamentos só para caminhos internos.
- Registo de auditoria (`audit_logs`) e eventos de segurança (`security_events`).

## Testes

```bash
npm test            # testes unitários (telefone, PIN, dinheiro, cookies assinados, redirecionamentos)
npm run typecheck
python3 tests/e2e/run.py   # ponta a ponta; ver instruções no topo do ficheiro
```

O teste ponta a ponta cobre registo, código errado, sessão, criação de anúncio, tentativas de XSS e SQL injection
nos URLs, acesso a anúncio de outra pessoa, bloqueio por força bruta, recuperação de PIN e ecrã de 390 px.

## Antes de usar com pessoas reais

- Contratar um fornecedor de SMS e configurá-lo em `src/server/sms.ts`.
- Utilizador próprio na base de dados, sem permissões de administrador; ligação cifrada; cópias de segurança testadas.
- Preparar com um advogado os Termos, Privacidade, Pagamentos e Reembolsos (as páginas têm só um marcador).
- Antes de aceitar dinheiro: confirmar com o Banco de Moçambique e um advogado se a Nhonga pode receber e guardar
  valores de clientes, ou se precisa de um parceiro de pagamentos autorizado.

## Publicar (gratuito): Render + Neon + Google

1. **Neon** (neon.com): crie um projeto (região Frankfurt) e copie a *connection string* (`postgresql://...sslmode=require`).
2. **Google Cloud** (console.cloud.google.com): crie um projeto, configure o ecrã de consentimento OAuth (Externo,
   nome "Nhonga Seguro") e crie um *ID de cliente OAuth* do tipo "Aplicação Web" com o URI de redirecionamento
   `https://<o-seu-site>.onrender.com/api/auth/google/callback`.
3. **GitHub**: coloque este código num repositório (privado serve).
4. **Render** (render.com): *New → Blueprint*, escolha o repositório. O `render.yaml` cria o site gratuito.
   Preencha: `DATABASE_URL` (Neon), `APP_URL` (`https://<o-seu-site>.onrender.com`), `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS` (o seu e-mail Google) e `SUPPORT_EMAIL`.
5. Ao arrancar, o site cria as tabelas, as categorias, a comissão (20%, paga pelo vendedor) e os números de
   pagamento iniciais (M-Pesa 85 580 8993, e-Mola 86 330 4061). Entre com o seu Google e complete em
   **Admin → Números de pagamento** o nome do titular de cada número.

O plano gratuito do Render adormece após 15 minutos sem visitas; a primeira visita seguinte demora ~1 minuto.

## Pagamentos automáticos: RIHA (riha.co.mz)

- Ligado quando existem `RIHA_SECRET_KEY` (sk_test_… ou sk_live_…) e `RIHA_WEBHOOK_SECRET` (whsec_…). Sem elas, fica o pagamento manual por comprovativo.
- Fluxo: `startRihaCheckoutAction` (src/server/riha-actions.ts) cria `POST /v1/checkout/sessions` com `Idempotency-Key`, `client_reference_id` = ref da Nhonga e `metadata` (tx_id, invoice_id) → o comprador paga em pay.riha.co.mz → webhook `POST /api/pagamentos/riha` (assinatura `Riha-Signature: t=…,v1=…`, HMAC-SHA256 de `t.corpo`, tolerância 5 min) e/ou regresso a `/t/[ref]/pagar?sessao=cs_…`.
- `settleSession` (src/server/riha.ts) só confirma depois de `GET /v1/checkout/sessions/:id` e `GET /v1/payments/:id`, e só se valor, moeda, referência, sessão e modo baterem certo. É idempotente (índice único na referência do pagamento). Pagamentos que chegam a uma Nhonga cancelada geram aviso à administração.
- Tabelas: `gateway_checkouts`, `gateway_events`; `payments.provider = 'riha'` com `gateway_payment_id` e `gateway_fee_cents` (6%, absorvidos pela comissão da Nhonga).
- Limites do RIHA: levantamentos só para a conta bancária do comerciante; reembolsos por API só em modo de teste. A transferência ao vendedor e os reembolsos continuam manuais (registados no painel).
- Teste local: `python3 tests/e2e/riha_mock.py` (porta 4010) e arrancar com `RIHA_SECRET_KEY=sk_test_mock123 RIHA_WEBHOOK_SECRET=whsec_mock456 RIHA_API_BASE=http://localhost:4010/v1`; depois `python3 tests/e2e/riha.py`.
- Regras de segurança: fonte única em `src/lib/safety.ts`, página `/seguranca`, componente `SafetyBox` em cada passo; aceitar o acordo e pagar exigem confirmar as regras.

## Fluxo de uma transação

Iniciar Nhonga → convite (nome de utilizador ou link) → acordo com versões → aceitação das duas partes →
fatura → pagamento M-Pesa/e-Mola + comprovativo → verificação manual pela administração → entrega →
confirmação do comprador → a administração transfere ao vendedor e regista a referência → concluída.
Cancelamento antes da entrega: reembolso total sem comissão. Disputa: decisão escrita da administração.

Registos de mensagens, auditoria e transferências são só de acrescento (protegidos por *triggers* na base de dados).
