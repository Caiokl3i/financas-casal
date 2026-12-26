import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';

/** E-mail do CaJu (o mesmo Gmail que manda os avisos). Trocar aqui se a conta mudar. */
export const CONTATO = 'caju.financas.site@gmail.com';
const ATUALIZADO = '18/12/2026';

function Legal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal">
      <Link to="/"><Logo className="brand" alt="CaJu" width={169} height={64} /></Link>
      <h1>{title}</h1>
      <p className="hint">Atualizado em {ATUALIZADO}</p>
      {children}
      <p className="legal-links">
        <Link to="/termos">Termos de uso</Link> · <Link to="/privacidade">Privacidade</Link> · <Link to="/">Voltar ao CaJu</Link>
      </p>
    </main>
  );
}

const Mail = () => <a href={`mailto:${CONTATO}`}>{CONTATO}</a>;

export function TermsPage() {
  return (
    <Legal title="Termos de uso">
      <h2>O que é o CaJu</h2>
      <p>
        O CaJu é um site para anotar o orçamento do mês: quanto entra, quanto sai, o que sobra e para onde vai, sozinho ou a dois.
        Ele é gratuito e feito para uso pessoal.
      </p>
      <h2>Sem garantia</h2>
      <p>
        Cuidamos do CaJu com carinho, mas ele é oferecido como está. Pode sair do ar, mudar ou deixar de existir.
        Não é um serviço financeiro, não movimenta dinheiro e não dá conselho de investimento.
      </p>
      <h2>Sua conta</h2>
      <p>
        Você é responsável pela sua senha e pelo que é feito com a sua conta. Use um e-mail que seja seu. Se dividir o espaço com
        outra pessoa, ela vê e edita tudo o que está nele.
      </p>
      <h2>Uso correto</h2>
      <p>
        Não tente acessar dados de outras pessoas, sobrecarregar o site ou usá-lo para algo ilegal. Contas que fizerem isso podem ser
        encerradas.
      </p>
      <h2>Mudanças</h2>
      <p>Estes termos podem mudar. Quando mudarem, a data no topo muda e avisamos no site.</p>
      <h2>Contato</h2>
      <p>Dúvidas: <Mail />.</p>
    </Legal>
  );
}

export function PrivacyPage() {
  return (
    <Legal title="Política de privacidade">
      <p>
        Esta política explica, em linguagem simples, o que o CaJu guarda sobre você e por quê, como pede a Lei Geral de Proteção de
        Dados (LGPD, Lei 13.709/2018).
      </p>
      <h2>Quem cuida dos dados</h2>
      <p>O CaJu é mantido pelo Caio, criador do site, que é o responsável (controlador) pelos dados. Contato: <Mail />.</p>
      <h2>O que guardamos</h2>
      <ul>
        <li>seu e-mail e sua senha (a senha fica guardada de forma que nem nós conseguimos ler);</li>
        <li>o nome e a cor que você escolhe para aparecer no quadro;</li>
        <li>o que você anota: valores e descrições de entradas e gastos, destinos da sobra, lista de compras e conquistas.</li>
      </ul>
      <h2>Para quê</h2>
      <p>
        Só para mostrar o seu orçamento para você e para quem divide o espaço com você. A base legal é a execução do serviço que você
        pediu ao criar a conta. Não vendemos, não usamos para anúncios e não compartilhamos com ninguém.
      </p>
      <h2>Quem vê</h2>
      <p>Só as pessoas do seu espaço. Cada espaço é separado no banco de dados; uma conta não enxerga os dados de outra.</p>
      <h2>Onde ficam</h2>
      <p>
        Os dados ficam no Supabase (banco de dados e login), com servidores nos Estados Unidos, e o site é publicado pela Vercel.
        Isso é uma transferência internacional de dados, feita com empresas que seguem padrões de segurança reconhecidos. Os e-mails
        de aviso (confirmar conta, senha nova) saem por uma conta do Gmail.
      </p>
      <h2>Cookies</h2>
      <p>Só o necessário para manter você logado. Não usamos cookies de rastreamento nem ferramentas de propaganda.</p>
      <h2>Seus direitos</h2>
      <ul>
        <li><b>ver e levar seus dados:</b> Ajustes → Conta → Baixar meus dados;</li>
        <li><b>corrigir:</b> edite direto no quadro ou em Ajustes;</li>
        <li><b>apagar:</b> Ajustes → Conta → Excluir conta;</li>
        <li><b>qualquer outra dúvida ou pedido:</b> <Mail />.</li>
      </ul>
      <h2>Por quanto tempo</h2>
      <p>
        Enquanto sua conta existir. Ao excluir a conta, os dados saem do banco na hora; as cópias de segurança semanais são apagadas
        sozinhas em até 90 dias.
      </p>
      <h2>Mudanças</h2>
      <p>Se esta política mudar, a data no topo muda e avisamos no site.</p>
    </Legal>
  );
}
