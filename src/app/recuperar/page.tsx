import { AuthShell, inputCls } from "@/components/ui";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { recoveryRequestAction } from "@/server/recovery-actions";

export const metadata = { title: "Recuperar conta" };
const ta = `${inputCls} h-auto py-3 leading-relaxed`;

export default function Recuperar() {
  return (
    <AuthShell title="Recuperar conta" subtitle="A sua conta Nhonga está ligada a uma conta Google. Escolha o seu caso.">
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-ink-900 p-4">
        <p className="font-bold text-white">1. Esqueceu a senha do Google ou perdeu o telemóvel</p>
        <p className="text-sm text-snow">Recupere primeiro a conta Google. Depois entre na Nhonga normalmente: a sua conta, anúncios e Nhongas continuam lá.</p>
        <a href="https://accounts.google.com/signin/recovery" target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-brand-bright">Abrir a recuperação do Google →</a>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-ink-900 p-4">
        <p className="font-bold text-white">2. Perdeu de vez a conta Google</p>
        <p className="text-sm text-snow">Envie este pedido. A equipa Nhonga confirma a sua identidade pelo contacto que indicar e liga a sua conta a um novo e-mail. Nunca lhe pedimos senhas nem códigos.</p>
        <ActionForm action={recoveryRequestAction} submit="Enviar pedido de recuperação" pending="A enviar…" resetOnSuccess>
          <label htmlFor="email" className="text-[13px] font-semibold">E-mail Google que usava na Nhonga</label>
          <input id="email" name="email" type="email" className={inputCls} />
          <FieldError name="email" />
          <label htmlFor="username" className="text-[13px] font-semibold">Nome de utilizador na Nhonga (se se lembrar)</label>
          <input id="username" name="username" placeholder="@" className={inputCls} />
          <FieldError name="username" />
          <label htmlFor="contact" className="text-[13px] font-semibold">Telefone ou outro e-mail para o contactarmos</label>
          <input id="contact" name="contact" className={inputCls} />
          <FieldError name="contact" />
          <label htmlFor="details" className="text-[13px] font-semibold">O que aconteceu? (ajude-nos a confirmar que a conta é sua: anúncios, Nhongas, datas…)</label>
          <textarea id="details" name="details" rows={4} maxLength={2000} className={ta} />
          <FieldError name="details" />
        </ActionForm>
      </div>
      <p className="text-sm text-snow">Lembrou-se? <a href="/entrar" className="font-bold text-brand-bright">Iniciar sessão</a></p>
    </AuthShell>
  );
}
