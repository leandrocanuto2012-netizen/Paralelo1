# Rede Social ParaLelo

Rede social acessível do Universo ParaLelo — São José dos Pinhais, PR.
Site: <https://paralelo1.onrender.com/> · Privacidade:
<https://paralelo1.onrender.com/privacidade>

## Regra central

Sem dado mentiroso: perfil, post, amizade, comunidade, Direct, convite,
visibilidade, aprovação e conexão só valem quando confirmados no banco
ou no serviço real. Sem confirmação, a tela mostra vazio honesto,
pendente ou erro simples — nunca sucesso falso, seed ou “salvo” local
como se fosse rede.

## O que o app tem

- Feed público com posts reais de usuários visíveis/aprovados; amigos
  aceitos primeiro e, dentro de cada grupo, mais recentes primeiro.
  Post só-amigos, só-comunidade e só-eu respeita a permissão.
- Foto com descrição obrigatória e botão “Ouvir”; reações Amei, Curti e
  Boa ideia; comentários, salvar e excluir do dono conforme o banco.
- Momentos de 24 horas, comunidades, canais, fóruns, mural, Direct,
  amigos, família, mentores e busca de pessoas/áreas com privacidade.
- Médico, farmácia e clínica de terapias com cadastro rígido, validação
  do Admin, agenda, vínculo aceito pelos dois lados e receituário.
- ParaFala, ParaTela, ParaLook, ParaVivo, alto contraste, fonte
  ajustável e VLibras.
- Metaverso/Redes mostrando conectado só depois de login oficial ou
  confirmação real. Salvar nome/@ à mão é apenas “salvo”.
- PWA instalável, com tela offline e sem cache de API/autenticação.

## Entrada e convites

- Conta pessoal nova entra somente com convite assinado válido. Convite
  novo vale **12 horas**; aceite antes de expirar permanece válido.
  Expirado sem cadastro cancela e libera vaga sem apagar login/cadastro
  parcial. Recusado aparece para quem convidou e libera vaga. Revogar
  só é permitido antes do cadastro/aceite.
- Empresarial, clínica, médico, farmácia e terapias entram sem convite,
  com cadastro exigente e nascimento pendente até o Admin validar.
- Entradas pelo Supabase Auth: e-mail/senha, link por e-mail, Google,
  Facebook, Instagram pela conta Meta/Facebook, LinkedIn OIDC e X.
  Provedor só funciona depois de ligado no Supabase; botão na tela não
  prova conexão.
- Admin só abre para usuário validado em `public.admins`. A decisão
  atual é somente `leandrocanuto2012@gmail.com` como Admin.
- F5/reabrir mantém sessão, perfil e aba quando a sessão é válida.
  Timeout mostra tentar novamente, sem cair para login nem apagar conta.

### Ligar o LinkedIn

O código usa o provedor oficial `linkedin_oidc` do Supabase Auth.
Para ativar, sem enviar segredo no chat:

1. No LinkedIn Developer, criar o app ParaLelo e pedir acesso a
   **Sign In with LinkedIn using OpenID Connect**.
2. No app LinkedIn, em Auth, cadastrar a Authorized Redirect URL:
   `https://gkovthtnhnpizmhydwce.supabase.co/auth/v1/callback`.
3. No Supabase do ParaLelo, Authentication → Sign In / Providers →
   **LinkedIn (OIDC)**, ligar o provedor e colar Client ID e Client
   Secret direto nos campos do Supabase. Salvar.
4. Testar no ParaLelo: entrar com LinkedIn, voltar com convite/perfil,
   conferir visibilidade única, F5 e confirmar que conta comum não abre
   Admin. Só depois declarar conectado.

## Organização do repositório

- `app/` — páginas Next.js e rotas de API.
- `components/` — telas e componentes da interface.
- `lib/` — regras, banco/Auth, convites, feed, voz e utilidades.
- `public/` — logo, ícones, manifesto PWA, service worker e offline.
- `scripts/` — testes de lógica/PWA e geração de voz.
- `sql/` — **todos os SQL versionados**, com ordem, estado e avisos em
  [`sql/README.md`](sql/README.md).
- [`SECURITY.md`](SECURITY.md) — protocolo proporcional de segurança,
  LGPD, moderação, incidentes, backup, RLS, WCAG e revisão periódica.
  Não declara certificação/conformidade sem auditoria.

Arquivos SQL soltos entregues para colar no Supabase são cópias de
entrega. A fonte organizada e versionada fica em `sql/`, preservando os
nomes históricos.

## Banco de dados

Projeto Supabase do ParaLelo: `gkovthtnhnpizmhydwce`. Nunca rode SQL
deste repo no ERP ou no EDRAS. Siga a ordem de `sql/README.md`, um
arquivo por vez, com backup quando alterar política/Admin e reteste com
Admin, usuário comum e convidado.

Atenção: `sql/paralelo-banco.sql` é a base histórica e não deve ser
rerodado depois da v2, porque recria políticas públicas antigas. Não
libere leitura/escrita `anon` para “resolver” erro; corrija RLS/grants
com teste de permissão negativa.

## Variáveis de ambiente

Copie `.env.example` para `.env.local` ou configure no Render
(Environment). Valores reais nunca entram no repositório nem no chat.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `CONVITE_SECRET` — só servidor, assina convites. Sem ele, convite não
  é criado/validado como assinado.
- `META_AI_API_KEY` — só servidor (Render Environment, nunca no chat):
  chave da Meta Model API (dev.meta.ai) para o botão "Descrever com
  Meta AI" de foto/vídeo. Sem ela, a tela diz que ainda não está
  conectada e a descrição manual obrigatória continua valendo.
  Opcionais: `META_AI_MODELO` (padrão `muse-spark-1.3`) e
  `META_AI_BASE_URL` (padrão `https://api.meta.ai/v1`). Conferir em
  Área Admin → Descrição automática (Meta AI) → Testar conexão.
- Opcionais conforme o recurso: TURN para live,
  WhatsApp Business/OTP e filtro de mídia. Sem configuração, a tela
  declara pendente/retido em vez de fingir sucesso.
- LinkedIn não usa variável neste app: Client ID/Secret ficam direto no
  provedor LinkedIn (OIDC) do Supabase.

## Testes e deploy

```bash
npm install
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/tsc lib/*.ts --module commonjs --target es2020 \
  --moduleResolution node --outDir /tmp/paralelo-test \
  --skipLibCheck --esModuleInterop
node scripts/test-logica.cjs
npm run build
```

Deploy no Render como Web Service Node, usando `render.yaml`:
build `npm install && npm run build`, start `npm start`. Página abrindo
não prova deploy novo; conferir bundle/rota e retestar no aparelho.

## Pendências honestas

- Executar/retestar SQL do ciclo do convite e do feed público.
- Ligar e testar LinkedIn OIDC com credenciais no Supabase.
- Configurar filtro real de mídia; até lá, foto/vídeo fica retido para
  moderação humana.
- X segue de lado após verificação facial; não declarar conectado.
- ParaFala Alex/Dora depende dos áudios publicados; sem áudio real, usa
  voz do aparelho e declara isso.
- Auditoria de segurança/LGPD/WCAG e teste de restauração de backup
  antes de piloto público maior.
