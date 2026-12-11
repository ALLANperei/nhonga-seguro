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
| Login com Google | Não feito: aparece só quando estiver configurado |
| Imagens nos anúncios | Não feito: precisa de armazenamento seguro de ficheiros (próxima fase) |
| Iniciar Nhonga, salas, acordos, pagamentos, disputas, painel admin | Fases 3 a 7 |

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
