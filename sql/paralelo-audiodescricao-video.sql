-- ParaLelo — Audiodescrição de vídeo (30/12/2026, ordem 19)
-- Rodar no Supabase do ParaLelo (projeto gkovthtnhnpizmhydwce),
-- depois da moderação persistência (17) e do ADM sem perfil (18).
-- Idempotente. Não apaga posts, perfis nem mídia. Sem nome forçado:
-- só estrutura; conferência final é contagem por estado.
--
-- Regra do Leandro: pessoa cega ouve a audiodescrição SEM o áudio
-- original do vídeo parar — dois áudios simultâneos, modo dois
-- fones separando vídeo num ouvido e audiodescrição no outro, além
-- do modo misturado. A AD mora no próprio post (mesma visibilidade,
-- mesma moderação e mesmo dono/oficial do vídeo): ad_cues são os
-- trechos em texto com tempo ([{"inicio":0,"texto":"..."}]) e
-- ad_audio_url é a faixa gravada (data URL de áudio). As políticas
-- RLS de public.posts já existentes valem para as colunas novas —
-- nenhuma política nova, nenhum vazamento novo: retido continua
-- retido, privado continua privado, oficial continua sem perfil.

alter table public.posts
  add column if not exists ad_cues jsonb;
alter table public.posts
  add column if not exists ad_audio_url text;

comment on column public.posts.ad_cues is
  'Audiodescrição em texto com tempos: [{"inicio":segundos,"texto":"..."}]. Toca junto do vídeo, sem pausar o áudio original.';
comment on column public.posts.ad_audio_url is
  'Faixa de audiodescrição gravada (data URL de áudio). No modo dois fones vai para o ouvido oposto ao do vídeo.';

do $$
begin
  -- Cues: ou nulo, ou lista JSON com no máximo 200 trechos.
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_ad_cues_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_ad_cues_check
      check (
        ad_cues is null
        or (jsonb_typeof(ad_cues) = 'array' and jsonb_array_length(ad_cues) between 1 and 200)
      );
  end if;

  -- Faixa gravada: ou nula, ou data URL de áudio com tamanho limitado.
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_ad_audio_url_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_ad_audio_url_check
      check (
        ad_audio_url is null
        or (ad_audio_url like 'data:audio/%;base64,%' and length(ad_audio_url) <= 4000000)
      );
  end if;

  -- Audiodescrição só existe junto de vídeo: sem vídeo, sem AD órfã.
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_ad_exige_video_check'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_ad_exige_video_check
      check (
        (ad_cues is null and ad_audio_url is null)
        or (video_url is not null and length(trim(video_url)) > 0)
      );
  end if;
end $$;

-- Recarrega o cache de esquema da API para as colunas novas aparecerem.
notify pgrst, 'reload schema';

-- Conferência (só leitura, contagem por estado, sem nome forçado):
select
  count(*) filter (where video_url is not null) as posts_com_video,
  count(*) filter (where ad_cues is not null) as posts_com_ad_texto,
  count(*) filter (where ad_audio_url is not null) as posts_com_ad_gravada,
  count(*) filter (where (ad_cues is not null or ad_audio_url is not null)
                     and moderation_status = 'retido') as ad_aguardando_moderacao
from public.posts;
