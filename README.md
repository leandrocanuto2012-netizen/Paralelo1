# Rede Social ParaLelo

Rede social acessível do Universo ParaLelo — São José dos Pinhais, PR.

## O que o app tem

- **Feed** — posts com texto e foto, com descrição obrigatória da foto
  (acessibilidade visual) e botão "Ouvir" em cada post.
- **Reações** — só 3 opções: **Amei**, **Curti** e **Boa ideia**.
- **Momentos** — stories de 24 horas.
- **Comunidades** — 6 comunidades (Acessibilidade, ParaFala, ParaMarket,
  ParaBank, ParaSafe e Metaverso).
- **Fóruns** — publicar tópicos e responder, com audiodescrição.
- **ParaFala** — voz em pt-BR em cada clique e leitura de tela.
- **Banco & Gov** — links oficiais de banco e gov.br / INSS / FGTS
  (só nome e link — o app nunca pede senha).
- **WhatsApp** — conectar a conta, compartilhar posts, "Chamar no
  WhatsApp" e broadcast. Entrar com WhatsApp, sem senha e sem código.
- **Acessibilidade** — alto contraste, A−/A+, Libras (VLibras).
- **Perfil** — botão "Sair", com tela de saída e tela de entrada.

Identidade visual: verde do WhatsApp (#25D366 nos botões e destaques,
#075E54 no cabeçalho), fundo branco.

## Banco de dados — Supabase

As tabelas já existem no projeto Supabase do ParaLelo. O arquivo
`paralelo-banco.sql` é o script completo que as cria:

- `profiles`, `posts`, `post_reactions`, `comments`, `momentos`
- `communities`, `memberships`
- `forum_topics`, `forum_replies`
- `service_links` (Banco & Gov), `whatsapp_connections`

Para criar (ou recriar) as tabelas: Supabase → SQL Editor → New query →
colar o conteúdo de `paralelo-banco.sql` → Run.

> Atenção: depois de rodar o SQL, libere a leitura (SELECT) das tabelas
> para o papel `anon` no Supabase, senão a chave pública não consegue ler
> nada. Para gravar, o Supabase pede um usuário autenticado com políticas
> por dono — nunca libere escrita pública nas tabelas.

## Variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha com os valores do seu
projeto Supabase (nunca commite o arquivo com os valores reais):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

## Deploy no Render — Web Service (só hospedagem)

Veja `render.yaml`. Passos no painel do Render (https://dashboard.render.com):

1. **New +** → **Web Service** → escolha este repositório
   (`leandrocanuto2012-netizen/Paralelo1`).
2. Build Command: `npm install && npm run build`.
   Start Command: `npm start`.
3. Em **Environment**, adicione as duas variáveis do `.env.example`
   com os valores do seu projeto Supabase.
4. Clique em **Create Web Service** e aguarde o deploy.

## Estado deste repositório — leia antes de subir

Este repositório é um **pacote inicial pronto para o Render**, não o
código final do app:

- ✅ README, `render.yaml`, `paralelo-banco.sql`, `.env.example` e uma
  página placeholder em `public/index.html`.
- ❌ **O código do app da Rede Social ParaLelo (espaço Muse) NÃO está
  aqui** — o espaço Muse não pode ser exportado como arquivos. O código
  completo do app (feed, fóruns, Supabase, WhatsApp etc.) ainda precisa
  ser adicionado a este repositório antes de o Render servir o app de
  verdade. Hoje o Render só serve a página placeholder.
