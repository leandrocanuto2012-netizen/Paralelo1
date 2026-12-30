# Segurança, privacidade e acessibilidade do ParaLelo

Sim: por ser uma rede social, o ParaLelo deve seguir um protocolo de
segurança proporcional ao risco. Este documento é o checklist vivo do
projeto, inspirado em LGPD, OWASP ASVS, práticas de NIST/ISO 27001 e
WCAG. **Não é certificação nem declaração de conformidade.** Conformidade
só pode ser afirmada depois de auditoria, evidências e testes no banco e
nos aparelhos reais.

## Princípios que não negociam

1. **Sem dado mentiroso:** sucesso, conexão, aprovação, contagem e
   “salvo” só aparecem depois de confirmação real no banco/serviço.
2. **Banco é a fonte da verdade:** perfil, post, amizade, comunidade,
   Direct, convite, visibilidade e moderação não nascem de seed nem de
   armazenamento do navegador.
3. **Menor privilégio:** usuário comum só acessa o próprio e o que foi
   autorizado; Admin é validado no banco; somente
   `leandrocanuto2012@gmail.com` deve ter poder Admin no ParaLelo.
4. **Privacidade por padrão:** visibilidade na rede nasce desmarcada;
   contato só é localizável com autorização e correspondência exata.
5. **Segredo fora do repo e fora do chat:** senhas, Client Secrets,
   chaves de API, tokens e connection strings ficam no provedor,
   Environment do Render ou cofre seguro.
6. **Acessibilidade é segurança:** aviso, erro, denúncia, bloqueio e
   exclusão precisam funcionar por toque, teclado, voz e leitura de tela.

## Estado e checklist

Legenda: `[x]` implementado no código/SQL versionado; `[ ]` pendente de
configuração, execução no banco, teste real ou auditoria. Marcar `[x]`
não substitui reteste do Leandro.

### Identidade, sessão e autorização

- [x] Login por e-mail/senha, link de e-mail e provedores oficiais do
  Supabase Auth: Google, Facebook/Meta, LinkedIn OIDC e X.
- [x] Instagram declarado como entrada pela conta Meta/Facebook, sem
  fingir provedor separado.
- [x] Convite pessoal assinado, válido por 12 horas nos convites novos;
  aceite permanece; expirado sem cadastro cancela/libera vaga; recusado
  aparece para quem convidou; revogar só antes do cadastro.
- [x] Empresarial/clínica/médico/farmácia/terapias sem convite, com
  cadastro exigente e nascimento pendente até validação do Admin.
- [x] F5/reabrir restaura sessão/perfil/aba; timeout não cai para login
  nem apaga conta; sessão realmente vencida pede entrada de novo.
- [x] Botão/área Admin só para Admin validado no banco.
- [ ] LinkedIn: criar app no LinkedIn Developer, ativar
  “Sign In with LinkedIn using OpenID Connect”, cadastrar callback do
  Supabase e colar Client ID/Secret direto no provedor LinkedIn (OIDC)
  do Supabase. Depois testar login real, convite, perfil e Admin.
- [ ] Revisar periodicamente `public.admins`, sessões, provedores
  ligados e contas empresariais aprovadas.
- [ ] Avaliar MFA para Admin e alertas de novo login/dispositivo.

### Banco, RLS e permissões

- [x] SQL versionado em `sql/`, com ordem e estado em `sql/README.md`.
- [x] RLS por dono na v2; Direct só entre participantes; feed filtra
  privado, só-amigos, comunidade, invisível, bloqueado, empresa não
  aprovada e mídia retida.
- [x] Busca de pessoas/áreas respeita visibilidade/aprovação; e-mail e
  telefone não são expostos na busca.
- [ ] Executar e retestar `sql/paralelo-convite-ciclo.sql`,
  `sql/paralelo-feed-publico.sql` e
  `sql/paralelo-seguranca-protocolo.sql` no Supabase do ParaLelo.
- [ ] Confirmar individualmente SQL de visibilidade, saúde, Tanko/Admin
  e moderação; registrar resultado no Hub.
- [ ] Teste de permissão negativa em cada tabela crítica: anon, outro
  usuário, invisível, bloqueado, empresa pendente e Admin.
- [ ] **Risco residual conhecido:** metadados de convite ainda usam
  leitura/inserção pública em SQL histórico porque as rotas usam chave
  publicável. Planejar migração para RPC/função segura ou chave de
  serviço só no servidor, sem quebrar convite/aceite/recusa/revogação.
- [ ] Revisar grants, funções `security definer`, `search_path`,
  triggers e políticas duplicadas a cada SQL novo.

### LGPD, retenção e direitos da pessoa

- [x] Política de privacidade pública em `/privacidade`.
- [x] Consentimento/autorização de gravação e termo em linguagem simples,
  Libras e leitura.
- [x] Visibilidade única no cadastro, alterável no perfil/cadastro sem
  duplicar ticks contraditórios.
- [x] Dados sensíveis de saúde/receita não devem ir para feed, busca
  pública, espelho ou armazenamento do navegador.
- [ ] Mapa de dados: finalidade, base legal, categoria, onde fica,
  quem acessa, retenção e exclusão para conta, perfil, posts, Direct,
  mídia, saúde, laudo, logs e convites.
- [ ] Processo testado de acesso, correção, exportação, revogação de
  consentimento e exclusão de conta/dados, com prazo e responsável.
- [ ] Retenção definida para denúncias, moderação, acessos, convites
  expirados/recusados, mídia rejeitada e backups.
- [ ] Revisão jurídica/DPO proporcional antes de piloto público maior.
- [ ] Menores e pessoas vulneráveis: regra de idade/consentimento,
  responsável quando aplicável, linguagem simples, denúncia fácil,
  bloqueio rápido e moderação prioritária. Não coletar dado além do
  necessário.

### Conteúdo, moderação e abuso

- [x] Descrição obrigatória de foto; foto/vídeo passa por filtro e,
  sem provedor configurado, fica retido para moderação humana.
- [x] Denúncia, bloqueio, desfazer amizade e fila Admin de moderação.
- [x] Post privado/só-amigos/comunidade não vaza no feed público.
- [ ] Configurar provedor real de filtro de mídia por variáveis fora do
  chat e testar explícito, ambíguo/clínico, erro e timeout.
- [ ] Completar republicação automática após aprovação de mural,
  momento, tópico e grupo, sempre com leitura de volta no banco.
- [ ] Política de moderação escrita: prazos, reincidência, recurso,
  conteúdo sexual/violento/ódio, spam, golpe, automutilação e crise.
- [x] Rate limit nas rotas próprias do app (convite, OAuth, WhatsApp,
  filtro) e tamanho máximo de corpo; SQL de rate limit para
  post/comentário/momento/Direct versionado.
- [ ] Executar SQL de segurança e configurar limites do Supabase Auth
  para login/cadastro/recuperação; testar abuso sem travar uso normal.
- [x] Upload com tipo/tamanho validados (foto PNG/JPG/WEBP/GIF, vídeo
  MP4/WEBM/OGG/MOV, laudo PDF/imagem permitida; SVG fora).
- [ ] Varredura antivírus/links e validação de assinatura real do arquivo.

### Aplicação e infraestrutura

- [x] Segredos de convite, WhatsApp, Meta/X e filtro ficam em variáveis
  de servidor; `.env.example` só tem nomes/placeholders.
- [x] Service worker não deve cachear API, autenticação, convite, token
  ou código.
- [x] Mensagem técnica de banco/provedor não aparece para usuário comum;
  diagnóstico detalhado é só Admin e sem token/senha/contato.
- [x] Cabeçalhos de segurança/CSP, `no-store` em API, redirect OAuth
  manual restrito à origem do app e entrada limitada nas rotas.
- [ ] Revisar CORS/cookies/domínios autorizados a cada provedor novo e
  testar CSP com VLibras, mapa, live, PWA e login social.
- [ ] Dependências: atualizar com teste, acompanhar Dependabot e
  vulnerabilidades; fixar versões quando necessário.
- [ ] Backup do Supabase, teste de restauração e plano de volta de
  deploy/SQL. Backup nunca testado não conta como recuperação.
- [ ] Logs/auditoria: login Admin, aprovação/rejeição, moderação,
  exclusão, revogação, alteração de permissão e incidente, sem guardar
  senha/token/conteúdo íntimo.
- [ ] Monitoramento de disponibilidade, erro 5xx, fila de moderação e
  falha de provedor, com alerta para o responsável.

### Incidentes

1. Conter: desligar provedor/rota afetada, revogar segredo comprometido
   e preservar evidências mínimas.
2. Avaliar: quais contas/dados, período, origem e se houve acesso real.
3. Corrigir: fechar a causa, testar permissão negativa e só reabrir com
   prova.
4. Comunicar: avisar pessoas afetadas e autoridade quando a LGPD exigir,
   em linguagem simples e sem minimizar.
5. Aprender: registrar causa, decisão, pendência e data de revisão no Hub.
- [ ] Nomear responsável e substituto, canais de contato e tempos-alvo
  de resposta por gravidade.
- [ ] Fazer exercício de incidente antes do piloto e depois de mudança
  grande de autenticação/RLS.

### WCAG e uso seguro

- [x] Alto contraste, fonte ajustável, foco visível, alvos grandes,
  descrição de foto, Ouvir, ParaFala, ParaTela e VLibras.
- [ ] Auditoria WCAG 2.2 AA das jornadas críticas: entrar, convite,
  cadastro, visibilidade, postar, Direct, denunciar, bloquear, excluir,
  recuperar conta e sair.
- [ ] Teste com leitor de tela, teclado, zoom, movimento reduzido e
  pessoas reais do público-alvo.
- [ ] Erros dizem o que fazer sem expor detalhe técnico nem culpar a
  pessoa; timeout nunca apaga cadastro parcial.

## Revisão periódica

- A cada publicação: diff, TypeScript, testes de lógica, build, SQL/RLS
  afetado, segredos fora do diff e reteste no aparelho.
- Mensal no piloto: Admins, provedores, denúncias, bloqueios, contas
  pendentes, backups, dependências e logs.
- Trimestral ou após incidente/mudança grande: revisão LGPD/OWASP,
  permissões negativas, retenção/exclusão, moderação e acessibilidade.
- Antes de abrir para público maior: auditoria independente proporcional,
  teste de restauração, plano de incidente e revisão jurídica.
