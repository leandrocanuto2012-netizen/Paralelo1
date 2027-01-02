# SQL do ParaLelo — índice e ordem

Todos os SQL versionados do ParaLelo ficam nesta pasta `sql/`, com os
nomes históricos preservados. Cópias soltas entregues para colar no
Supabase são cópias de entrega; a fonte organizada é este repositório.

## Antes de rodar qualquer arquivo

1. Confirme o projeto: **Supabase do ParaLelo**
   (`gkovthtnhnpizmhydwce`). Nunca rode estes arquivos no ERP ou no
   EDRAS.
2. Faça backup/exportação quando o arquivo alterar políticas, tabelas
   ou administradores.
3. Rode **um arquivo por vez**, leia o resultado inteiro e só continue
   sem erro.
4. Não apague dados para “fazer passar”. Erro é sinal para parar e
   diagnosticar.
5. Se rerodar 13, 15, 18, 20, 21, 22 ou 24 depois da 25, rerode a 25 e depois a 28 para restaurar o perfil @leandro dentro do Admin. Se rerodar 13, 15, 18, 20, 21 ou 22 depois da 24, rerode a 24, depois a 25 e depois a 28: a 13 volta `feed_pode_ver_post` ao JOIN em profiles e o post oficial `author_id=null` some da leitura/retorno/fila; a 23 limpa policies desconhecidas de `posts` e restaura as RPCs só-Admin do post oficial.
6. Registre no Hub data, arquivo, resultado e reteste. Arquivo no repo
   não prova que foi executado no banco.

## Ordem para banco novo ou conferência histórica

| Ordem | Arquivo | Finalidade | Estado conhecido em 30/12/2026 |
|---:|---|---|---|
| 1 | `paralelo-banco.sql` | Tabelas-base históricas | Base antiga já existente. **Não rerodar depois da v2**: ele recria políticas públicas históricas. |
| 2 | `paralelo-banco-v2-rls.sql` | RLS por dono, Admin no banco e validações | Rodado por Leandro em 29/12/2026 (partes 1–3; parte 4 era só comentário). |
| 3 | `paralelo-convites.sql` | Convites, aceites, revogações, WhatsApp e ciclo atual ao final | Rodado e atualizado; conferir grants se registro de convite falhar. |
| 4 | `paralelo-direct.sql` | Direct entre participantes, bloqueio e denúncia | Rodado por Leandro em 29/12/2026. |
| 5 | `paralelo-busca-amigos.sql` | Localizar pessoa com privacidade de contato | Rodado por Leandro em 29/12/2026. |
| 6 | `paralelo-buscas-areas.sql` | Mentores e mural dos Fóruns | Rodado por Leandro em 29/12/2026. |
| 7 | `paralelo-visibilidade-comunidades.sql` | “Ficar visível na rede” e busca de comunidades | Entregue; confirmação individual pendente. |
| 8 | `paralelo-saude-completo.sql` | Médico, farmácia, terapias, agenda, vínculo e receituário | Entregue; confirmação individual pendente. |
| 9 | `paralelo-tanko-convite-visibilidade.sql` | Só `leandrocanuto2012@gmail.com` como Admin e conferências de convite/visibilidade | Entregue; decisão/SQL de Admin relatados, lista final e reteste pendentes. |
| 10 | `paralelo-admin-logins-moderacao.sql` | Admin listar logins reais e fila de moderação | Entregue; execução não confirmada. |
| 11 | `paralelo-perfil-login-recuperacao.sql` | Recuperação login/perfil/convite e diagnósticos sem apagar | Rodado; resultado relatado incluiu um perfil órfão antigo. Demais consultas/reteste pendentes. |
| 12 | `paralelo-convite-ciclo.sql` | Convite de 12h: expirado cancela, recusado libera, aceite permanece, revogar só antes | **Pendente de execução e reteste.** Também está anexado ao final de `paralelo-convites.sql`. |
| 13 | `paralelo-feed-publico.sql` | Visibilidade e RLS do feed público/amigos/comunidade/privado | **Pendente de execução e reteste.** |
| 14 | `paralelo-seguranca-protocolo.sql` | Rate limit post/comentário/momento/Direct, auditoria mínima e solicitação de exclusão | Rodado por Leandro em 30/12/2026; reteste negativo pendente. |
| 15 | `paralelo-seguranca-checks.sql` | Profiles por coluna/RLS, convites por RPC sem enumeração anon, momentos/comunidades/fóruns seguros, auditoria RPC | Tentativa 30/12 não concluiu no banco (seg_bloqueio_entre ausente depois); arquivo corrigido 30/12 noite: medico_id em saude_vinculos, tabelas de apoio antes das funções, Admin fora de perfil/busca/lista. Rerodar inteiro corrigido e registrar resultado. |
| 16 | `paralelo-amizade-perfil-senha.sql` | Amizade pendente/aceite, meu_perfil p/ API, reload schema | **Pendente Leandro rodar e retestar amizade/perfil público.** |
| 17 | `paralelo-moderacao-persistencia.sql` | Foto/vídeo retido grava no banco; aprovação Admin persiste post/momento/tópico/mural | **Pendente Leandro rodar e retestar post foto aprovado + F5.** |
| 18 | `paralelo-admin-sem-perfil.sql` | ADM sem perfil: post oficial sem autor comum, Admin fora de busca/amigos/Direct/lista, desvincula perfil antigo só sem dependências | Tentativa 30/12 parou com 42883 seg_bloqueio_entre; arquivo corrigido 30/12 noite cria pré-requisitos idempotentes antes do uso e usa medico_id. **Rerodar o arquivo inteiro corrigido** e retestar Admin F5/post oficial/comum convite/Tanko. |
| 19 | `paralelo-audiodescricao-video.sql` | Audiodescrição de vídeo no post: cues com tempo + faixa gravada, dois áudios simultâneos/dois fones | **Pendente Leandro rodar e retestar com fones (vídeo+AD, lados, misturado, volumes, F5).** |
| 20 | `paralelo-admin-so-admin-handle.sql` | ADM só Admin: post oficial persiste (colunas/políticas/grants), @ reservável pelo Admin p/ conta comum e reivindicável sem apagar órfão/histórico, @ de pessoa real nunca tomado | Rodado por Leandro em 30/12/2026; Admin só Admin confirmado, mas post oficial foto retido→aprovar seguiu falhando e F5 total 0 — a 20 não restaura SELECT/`feed_pode_ver_post`. |
| 21 | `paralelo-post-oficial-leitura-moderacao.sql` | Post oficial leitura/retorno/moderação: `feed_pode_ver_post` LEFT JOIN, policy SELECT, INSERT/UPDATE/DELETE, checks/grants autossuficientes | **Pendente Leandro rodar inteiro e retestar: oficial foto texto exato retido na fila→aprovar→F5 total/fila, comum vê liberado, retido só Admin.** |

| 22 | `paralelo-convite-admin.sql` | Convite oficial do Admin sem limite (12h), lista no banco com estado real e link recuperável só por RPC is_admin, revogar pelo Admin | Rodado por Leandro em 31/12/2026; convite oficial gerado/listado no F5 confirmado. |
| 23 | `paralelo-post-oficial-rpc-admin.sql` | Post oficial por RPC só-Admin (criar/moderar/fila/lista) + limpeza de todas as policies/checks de `posts` e recriação do conjunto conhecido | **Pendente Leandro rodar inteiro (depois da 22) e retestar: oficial foto retido na fila→aprovar→F5 total/posts da rede, comum vê liberado, retido só Admin, comum/anon sem RPC.** |
| 24 | `paralelo-publicacao-midia-descricao.sql` | Inclui a 23 (oficial) + publicação comum foto/vídeo e momento por RPC (retido com mídia, conferência por tamanho sem ecoar data URL) + moderação Admin momento/tópico/mural | **Pendente Leandro rodar inteiro depois da 22 (substitui a 23) e retestar: comum foto e vídeo separados retido→fila Admin→aprovar→F5 feed outro aparelho; oficial idem.** |
| 25 | `paralelo-admin-perfil-leandro.sql` | Perfil social @leandro dentro do Admin 2012: tira triggers Admin sem perfil/amizade/Direct, perfil Admin visível pelas regras normais, post/momento pessoal do Admin liberado e RPC que vincula @leandro arquivando órfão sem apagar histórico | **Pendente Leandro rodar inteiro depois da 24 e retestar: Admin abre @leandro + Área Admin, feed/perfil/amigos/Direct/comunidades, post pessoal e oficial separados, F5/outro aparelho.** |

| 26 | `paralelo-post-varias-fotos.sql` | Várias fotos por post/momento/tópico/mural: coluna `images` jsonb (1–10, descrição obrigatória por foto, limites 2 MB/foto e 8 MB conjunto), RPCs oficial/comum/momento com `p_images`, fila Admin com conjunto | **Pendente Leandro rodar inteiro depois da 25 e retestar: post comum e oficial com 5–10 fotos retido→fila→aprovar→F5/outro aparelho carrossel, momento/tópico/mural.** |
| 27 | `paralelo-presenca-leitura-perfil.sql` | Presença real (heartbeat `ultimo_acesso_em`, online <2 min, só amigos aceitos), recibo de leitura Direct (`direct_marcar_lidas`), cartão de perfil privado (só foto/nome/@) e @menção clicável | **Pendente Leandro rodar inteiro depois da 26 e retestar: Amigos online primeiro, Direct ✓✓ Lida F5, nome/@ abre perfil público e privado só foto+aviso.** |

| 28 | `paralelo-admin-email-link-perfil.sql` | Link por e-mail Admin 2012: reconcilia identidade Auth confirmada do mesmo e-mail em `admins`, garante @leandro e impede cair em completar cadastro | **Pendente Leandro rodar inteiro depois da 27 e retestar link e-mail/F5: @leandro + Área Admin.** |

| 29 | `paralelo-moderacao-permissoes.sql` | Moderação não furável: mídia nasce retida, dono não se autoaprova, retido só dono/Admin, amizade sem autoaceite, Direct imutável exceto lida | **Pendente Leandro rodar inteiro depois da 28 e testes negativos comum/Admin.** |

| 30 | `paralelo-acesso-cadastro-permissoes.sql` | Empresa não se aprova, edição crítica revalida, comunidade privada nasce pendente, @ formato/reservado no banco, menção resolve com/sem @ | **Pendente Leandro rodar inteiro depois da 29 e testes negativos.** |

## Regras de manutenção

- SQL novo entra nesta pasta, com cabeçalho dizendo projeto, ordem,
  idempotência, o que cria/altera e o que nunca apaga.
- Não renomear arquivo histórico sem atualizar este índice, README,
  código, testes e Hub na mesma publicação.
- Preferir `create ... if not exists`, `add column if not exists`,
  `drop policy if exists` seguido da política nova e verificações de
  leitura no final.
- `delete`, `truncate`, `drop table` e troca de dono exigem decisão
  explícita, backup e roteiro de volta.
- Política pública (`using (true)` / `with check (true)`) precisa de
  justificativa escrita e revisão de segurança. Os arquivos históricos
  de convite ainda têm metadados com inserção/leitura pública; ver o
  risco residual em `../SECURITY.md`.
- Depois de rodar, testar com Admin, usuário comum e usuário convidado:
  leitura própria, leitura de outro, escrita de outro, invisível,
  bloqueado e vazio honesto.
