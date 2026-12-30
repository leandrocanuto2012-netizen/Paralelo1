import type { Metadata } from 'next';
import { TEXTO_RODAPE } from '../../lib/types';

export const metadata: Metadata = {
  title: 'Política de Privacidade — Rede Social ParaLelo',
  description:
    'Política de privacidade da Rede Social ParaLelo: quais dados tratamos, para quê, e seus direitos pela LGPD.',
};

const EMAIL_CONTATO = 'leandrocanuto2025@gmail.com';

export default function PoliticaPrivacidade() {
  return (
    <>
      <header className="header">
        <div className="header-inner">
          <a className="logo logo-canto" href="/" aria-label="Voltar para a Rede Social ParaLelo">
            <img className="logo-icone" src="/favicon.svg" alt="" width={512} height={512} />
            <span className="logo-escrita">
              <span className="logo-nome">Universo ParaLelo</span>
              <span className="logo-tag">Rede Social ParaLelo — inclusão, mobilidade e acessibilidade</span>
            </span>
          </a>
        </div>
      </header>

      <main className="privacidade-pagina">
        <article className="card privacidade-card" aria-labelledby="privacidade-titulo">
          <h1 id="privacidade-titulo">Política de Privacidade — Rede Social ParaLelo</h1>
          <p className="card-sub">Última atualização: 30 de dezembro de 2026.</p>

          <p>
            A Rede Social ParaLelo (&ldquo;ParaLelo&rdquo;), do Universo ParaLelo, em São José dos
            Pinhais (PR), é uma rede social acessível. Conta pessoal só entra com convite; conta
            empresarial ou de clínica passa por cadastro completo e validação da administração
            antes de ser ativada. Esta política explica, em linguagem simples, quais dados
            tratamos, para quê, e quais são os seus direitos pela Lei Geral de Proteção de Dados
            (LGPD, Lei nº 13.709/2018).
          </p>

          <section aria-labelledby="privacidade-dados">
            <h2 id="privacidade-dados">1. Quais dados coletamos</h2>
            <ul>
              <li>
                <strong>Dados de conta:</strong> nome, nome de usuário (@), e-mail e/ou telefone,
                foto de perfil e senha (guardada de forma protegida, nunca em texto puro).
              </li>
              <li>
                <strong>Login com Google, Facebook, Instagram via Meta, LinkedIn ou X:</strong> quando você escolhe entrar com uma
                dessas contas, recebemos apenas os dados básicos que a entrada compartilha com a sua
                autorização, como nome, e-mail e foto. Não recebemos sua senha dessas plataformas, nem
                acessamos suas publicações, amigos ou mensagens nelas.
              </li>
              <li>
                <strong>Conteúdo que você publica:</strong> textos, fotos (sempre com descrição
                obrigatória, para acessibilidade), Momentos, publicações em fóruns e comunidades e
                mensagens no Direct.
              </li>
              <li>
                <strong>Dados de uso e segurança:</strong> registros de acesso, convites emitidos e
                aceitos, denúncias e ações de moderação, necessários para operar a rede e impedir
                abuso.
              </li>
              <li>
                <strong>Conta empresarial ou de clínica:</strong> dados cadastrais da empresa ou
                clínica informados no cadastro, usados só para validação pela administração e
                exibição do perfil aprovado.
              </li>
              <li>
                <strong>Dados no seu aparelho:</strong> parte das suas preferências de
                acessibilidade e dados de uso da rede pode ficar guardada no próprio aparelho.
                Permissões do aparelho, como microfone, câmera, tela, contatos e notificações, só
                são pedidas quando você autoriza e usa o recurso correspondente; a escolha de um
                contato na configuração de permissões não é guardada pelo ParaLelo.
              </li>
            </ul>
            <p>
              Não coletamos localização precisa por GPS. Um lugar só aparece quando você mesmo
              informa ou autoriza mostrar. Não vendemos dados pessoais e não usamos seus dados
              para publicidade de terceiros.
            </p>
          </section>

          <section aria-labelledby="privacidade-uso">
            <h2 id="privacidade-uso">2. Para que usamos</h2>
            <ul>
              <li>Criar e manter sua conta e permitir o login (inclusive com provedor oficial autorizado por você).</li>
              <li>
                Fazer a rede funcionar: feed, Momentos, fóruns, comunidades, Direct, busca de
                amigos e de áreas (farmácias, clínicas, médicos, mentores) apenas entre cadastros
                reais e aprovados.
              </li>
              <li>
                Acessibilidade: descrição de fotos, leitura em voz alta e recursos de
                acessibilidade da plataforma.
              </li>
              <li>
                Segurança e moderação: convites com limite por usuário, análise de denúncias,
                bloqueio e remoção de conteúdo ou contas que violem as regras.
              </li>
              <li>Cumprir obrigações legais.</li>
            </ul>
          </section>

          <section aria-labelledby="privacidade-compartilhamento">
            <h2 id="privacidade-compartilhamento">3. Com quem compartilhamos</h2>
            <p>
              Apenas com os fornecedores necessários para operar o serviço, que tratam os dados em
              nosso nome: serviços necessários para operar a rede (
              nuvem). Quando você escolhe entrar com um provedor oficial, abrir o WhatsApp ou usar
              um recurso externo de acessibilidade, esse serviço recebe apenas os dados necessários
              para aquela ação que você pediu. Nenhum dado é vendido ou cedido para marketing.
              Dados só são fornecidos a autoridades quando houver obrigação legal.
            </p>
          </section>

          <section aria-labelledby="privacidade-prazo">
            <h2 id="privacidade-prazo">4. Por quanto tempo guardamos</h2>
            <p>
              Mantemos seus dados enquanto sua conta existir. Você pode apagar os dados guardados
              neste aparelho em Perfil, na opção &ldquo;Apagar dados deste aparelho&rdquo;, e pode
              pedir a exclusão da conta e dos dados pessoais do ParaLelo pelo e-mail de contato
              abaixo. Ao excluir a conta, apagamos ou anonimizamos seus dados pessoais, exceto o
              que a lei obrigar a guardar por prazo determinado (por exemplo, registros de acesso).
            </p>
          </section>

          <section aria-labelledby="privacidade-direitos">
            <h2 id="privacidade-direitos">5. Seus direitos (LGPD)</h2>
            <p>
              Você pode pedir, a qualquer momento, pelo e-mail de contato abaixo: confirmação de
              tratamento; acesso aos seus dados; correção de dados incompletos ou desatualizados;
              anonimização, bloqueio ou eliminação de dados desnecessários; portabilidade;
              informação sobre compartilhamentos; exclusão da conta; e revogação de consentimento.
              Também pode bloquear, deixar de seguir e denunciar outros usuários dentro da própria
              rede.
            </p>
          </section>

          <section aria-labelledby="privacidade-criancas">
            <h2 id="privacidade-criancas">6. Crianças e adolescentes</h2>
            <p>
              O ParaLelo não é destinado a menores de 13 anos. Contas de adolescentes devem contar
              com supervisão dos responsáveis, conforme a legislação.
            </p>
          </section>

          <section aria-labelledby="privacidade-seguranca">
            <h2 id="privacidade-seguranca">7. Segurança</h2>
            <p>
              Usamos controle de acesso por usuário, convites assinados e
              registrados, e permissões separadas para administração. Nenhum sistema é 100%
              seguro; se ocorrer incidente relevante, avisaremos os usuários afetados e a ANPD,
              como manda a LGPD.
            </p>
          </section>

          <section aria-labelledby="privacidade-contato">
            <h2 id="privacidade-contato">8. Contato</h2>
            <p>
              Para exercer seus direitos ou tirar dúvidas sobre privacidade:{' '}
              <a href={`mailto:${EMAIL_CONTATO}`}>{EMAIL_CONTATO}</a>.
            </p>
          </section>

          <section aria-labelledby="privacidade-mudancas">
            <h2 id="privacidade-mudancas">9. Mudanças nesta política</h2>
            <p>
              Se esta política mudar, a nova versão será publicada nesta página com a data de
              atualização. Mudanças relevantes serão avisadas dentro da rede.
            </p>
          </section>

          <p className="privacidade-voltar">
            <a className="btn secundario" href="/">
              Voltar para o ParaLelo
            </a>
          </p>
        </article>
      </main>

      <footer className="rodape-tela">
        {TEXTO_RODAPE} · <a href="/privacidade">Política de Privacidade</a>
      </footer>
    </>
  );
}
