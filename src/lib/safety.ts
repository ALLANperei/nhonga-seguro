/** Regras de segurança da Nhonga Seguro — fonte única, usada na página /seguranca e nos avisos de cada passo. */

export const RULES_ALL = [
  { t: "Pague e receba só dentro da Nhonga", d: "Qualquer acordo, pagamento ou entrega feito fora da sala não tem proteção. Se alguém pedir para pagar \"por fora\", é sinal de burla." },
  { t: "A Nhonga nunca pede o seu PIN, senha ou código SMS", d: "O PIN do M-Pesa, e-Mola ou BIM só se escreve no seu próprio telemóvel, quando o pedido aparece no ecrã. Ninguém da equipa lho vai pedir." },
  { t: "Fale só pela sala da Nhonga", d: "Conversas no WhatsApp, Facebook ou chamadas não ficam registadas e não servem de prova numa disputa." },
  { t: "Desconfie da pressa", d: "\"Só hoje\", \"tem de ser já\", \"envia primeiro\" — quem tem pressa a mais quer que salte passos. Na Nhonga, os passos não se saltam." },
  { t: "Confirme o endereço do site", d: "Entre sempre por nhonga-seguro.onrender.com. O pagamento abre só em pay.riha.co.mz. Outro endereço é falso." },
];

export const RULES_BUYER = [
  { t: "Leia o acordo antes de aceitar", d: "O que está escrito no acordo é o que conta numa disputa: o que vai receber, em quanto tempo e em que condições." },
  { t: "Pague só pelo botão \"Pagar agora\" da sala", d: "O pagamento é confirmado automaticamente. Nunca transfira para o número pessoal do vendedor." },
  { t: "Verifique tudo antes de confirmar a entrega", d: "Entre na conta, mude a senha e o e-mail, teste o que comprou. Confirmar a entrega liberta o dinheiro ao vendedor e não se desfaz." },
  { t: "Algo correu mal? Abra disputa, não confirme", d: "Enquanto não confirmar, o dinheiro continua guardado pela Nhonga." },
];

export const RULES_SELLER = [
  { t: "Só entregue depois de ver \"Pagamento confirmado\" na sala", d: "Prints, SMS ou mensagens do comprador a dizer que pagou não contam. Quem confirma é a Nhonga." },
  { t: "Entregue tudo pela sala e guarde provas", d: "Envie os dados de acesso e as capturas de ecrã na entrega. Isso protege-o numa disputa." },
  { t: "Descreva o anúncio com verdade", d: "Seguidores, idade da conta, ganhos e problemas conhecidos. Informação falsa leva a reembolso e à suspensão da conta." },
  { t: "Indique o seu número para receber", d: "Recebe por M-Pesa ou e-Mola no número do seu perfil, depois de o comprador confirmar (comissão já descontada)." },
];

export const SCAM_SIGNS = [
  "Pede para pagar ou falar fora da Nhonga.",
  "Envia um link de pagamento que não é pay.riha.co.mz.",
  "Manda um \"comprovativo\" e pede para entregar já.",
  "Pede o seu PIN, senha, código SMS ou código de verificação.",
  "Preço muito abaixo do normal, com pressa para fechar.",
  "Diz ser \"da equipa Nhonga\" por mensagem privada.",
];
