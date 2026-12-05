# Rede Social ParaLelo

Rede social acessível do Universo ParaLelo — São José dos Pinhais, PR.

## O que o app tem

- **Feed** — posts com texto e foto, com descrição obrigatória da foto
  (acessibilidade visual) e botão "Ouvir" em cada post.
- **Reações** — só 3 opções: **Amei**, **Curti** e **Boa ideia**.
- **Momentos** — stories de 24 horas.
- **Comunidades** — 6 comunidades (São José dos Pinhais, Acessibilidade para Todos,
  Tecnologia & IA, Empreender no Bairro, Música & Cultura, Esporte & Saúde).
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

## Estado deste repositório

Este repositório contém o **app completo da Rede Social ParaLelo** em Next.js:

- ✅ 7 abas (Início, Explorar, Fóruns, Redes, Banco & Gov, Salvos, Perfil) + telas de boas-vindas, login, criação de perfil e saída.
- ✅ Termo de Uso e Privacidade (LGPD) antes do login/cadastro: escutar o termo, interpretar em Libras ou ler o texto; só depois aparece o botão "Concordo com o termo". O consentimento fica registrado com data, hora e modo. Em Perfil dá para ler o termo de novo e apagar todos os dados.
- ✅ Autorização para gravar os dados na entrada: depois da saudação e da escolha da acessibilidade, o app pergunta "Você autoriza o Universo ParaLelo a gravar e guardar os seus dados?", explica o que é gravado (perfil, preferências de acessibilidade, comandos de voz e gestos) e que nada é vendido. Sem o "Concordo", não entra e não grava nada. Depois do "Concordo", a transição é "Bora comigo, conhecer esse metaverso!".
- ✅ Duas vozes, de propósito: conversa/IA = Alex (Kokoro pm_alex, simpático e alegre); descrição de tela/foto/post/termo = voz robótica do aparelho (speechSynthesis pt-BR), para o usuário diferenciar na hora quando é a IA e quando é descrição. Ágil: os áudios do Alex são pré-gerados e pré-carregados na abertura, e a leitura robótica começa na hora ao abrir cada tela.
- ✅ Acessibilidade ParaFala (voz Alex/Kokoro com fallback para a voz do aparelho), VLibras, alto contraste e fonte escalável.
- ✅ Dados locais (local-first) com espelho opcional no Supabase (`paralelo-banco.sql`).
- ✅ `render.yaml`, `.env.example` e `public/favicon.svg`.

> Voz Alex (Kokoro): o kokoro-js 1.2.1 não lista as vozes pt-BR e o fonemizador dele só
> conhece inglês — por isso as frases fixas do app são ÁUDIOS PRÉ-GERADOS com o modelo
> Kokoro de verdade (voz `pm_alex`, o Alex; `pf_dora`, a Dora, é a segunda opção),
> gerados por `scripts/gerar-voz.mjs` (espeak pt-BR + `generate_from_ids` + ffmpeg) e
> entregues em `public/audio/<alex|dora>/`. A voz de descrição de tela é outra, robótica
> (a voz padrão do aparelho via speechSynthesis). Sem o áudio pré-gerado ou sem suporte,
> o app usa a voz pt-BR do aparelho e nunca fica mudo. O modelo Kokoro baixa na primeira
> vez e fica em cache.

> A entrada por WhatsApp e a descrição automática de foto (Meta AI) dependem de
> configuração: sem `META_AI_API_KEY`, o botão de descrição avisa que não está
> configurado — a descrição precisa ser escrita à mão.
