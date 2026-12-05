import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, Perfil, Post, Topico } from '../lib/types';
import type { StatusSupabase } from '../lib/supabase';
import type { ConsentimentoLGPD } from '../lib/lgpd';
import { TERMO_LGPD_SECOES, formatarConsentimento } from '../lib/lgpd';
import { descrever, falar, pararFala, textoTestarVoz, vozesAparelhoPtBr } from '../lib/voz';

interface Props {
  perfil: Perfil;
  posts: Post[];
  topicos: Topico[];
  memberships: string[];
  config: Acessibilidade;
  onChangeConfig: (c: Acessibilidade) => void;
  onSalvarPerfil: (p: Perfil) => void;
  onSair: () => void;
  statusSupabase: StatusSupabase;
  onTestarSupabase: () => void;
  consentimento: ConsentimentoLGPD | null;
  onApagarDados: () => void;
}

export default function Perfil({
  perfil,
  posts,
  topicos,
  memberships,
  config,
  onChangeConfig,
  onSalvarPerfil,
  onSair,
  statusSupabase,
  onTestarSupabase,
  consentimento,
  onApagarDados,
}: Props) {
  const [editando, setEditando] = useState(false);
  const [mostrarTermo, setMostrarTermo] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const [nome, setNome] = useState(perfil.nome);
  const [usuario, setUsuario] = useState(perfil.usuario);
  const [bio, setBio] = useState(perfil.bio);
  const [cidade, setCidade] = useState(perfil.cidade);
  const [foto, setFoto] = useState<string | undefined>(perfil.foto);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);
  const inputFoto = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVozes(vozesAparelhoPtBr());
    const atualizar = () => setVozes(vozesAparelhoPtBr());
    try {
      window.speechSynthesis?.addEventListener?.('voiceschanged', atualizar);
    } catch {
      /* ignora */
    }
    return () => {
      try {
        window.speechSynthesis?.removeEventListener?.('voiceschanged', atualizar);
      } catch {
        /* ignora */
      }
    };
  }, []);

  const comentarios = posts.reduce((n, p) => n + p.comentarios.length, 0);
  const salvos = posts.filter((p) => p.salvo).length;

  const ouvirPerfil = async () => {
    const texto =
      `Perfil de ${perfil.nome}, ${perfil.usuario}. ` +
      `${perfil.bio}. Cidade: ${perfil.cidade}. ` +
      `${posts.length} posts, ${comentarios} comentários, ${memberships.length} comunidades, ${salvos} salvos.`;
    await descrever(texto, config);
  };

  const salvar = () => {
    if (!nome.trim()) return;
    onSalvarPerfil({ nome: nome.trim(), usuario: usuario.trim() || '@leandro', bio: bio.trim(), cidade: cidade.trim(), foto });
    setEditando(false);
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => setFoto(String(leitor.result));
    leitor.readAsDataURL(arquivo);
  };

  const testarVoz = async () => {
    await falar(textoTestarVoz(), config);
  };

  return (
    <div>
      <div className="card">
        <div className="perfil-capa" aria-hidden="true" />
        <div className="perfil-topo">
          <div className="perfil-avatar" aria-hidden="true">
            {foto ? <img src={foto} alt="" /> : perfil.nome.charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: '1.5rem' }}>{perfil.nome}</h2>
            <p style={{ color: 'var(--muted)' }}>{perfil.usuario} · {perfil.cidade}</p>
          </div>
        </div>
        <p>{perfil.bio}</p>
        <div className="contadores">
          <div className="contador"><b>{posts.length}</b><span>Posts</span></div>
          <div className="contador"><b>{comentarios}</b><span>Comentários</span></div>
          <div className="contador"><b>{memberships.length}</b><span>Comunidades</span></div>
          <div className="contador"><b>{salvos}</b><span>Salvos</span></div>
          <div className="contador"><b>{topicos.length}</b><span>Tópicos</span></div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn secundario" onClick={ouvirPerfil}>Ouvir perfil</button>
          <button type="button" className="btn secundario" onClick={() => setEditando((v) => !v)}>
            {editando ? 'Fechar edição' : 'Editar perfil'}
          </button>
        </div>
        {editando && (
          <div style={{ marginTop: 20, borderTop: '1px solid var(--borda)', paddingTop: 16 }}>
            <div className="campo">
              <label htmlFor="perfil-nome">Nome</label>
              <input id="perfil-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="perfil-usuario">Usuário (@)</label>
              <input id="perfil-usuario" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="perfil-bio">Sobre você</label>
              <textarea id="perfil-bio" value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="perfil-cidade">Cidade</label>
              <input id="perfil-cidade" type="text" value={cidade} onChange={(e) => setCidade(e.target.value)} />
            </div>
            <div className="campo">
              <label>Foto de perfil</label>
              <input ref={inputFoto} type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} />
            </div>
            <button type="button" className="btn" onClick={salvar}>Salvar perfil</button>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Acessibilidade</h2>
        <p className="card-sub">Como o ParaLelo fala e mostra as coisas para você. Você pode trocar quando quiser.</p>

        <div className="config-linha">
          <div><b>Modo de acesso</b><small>Detectado na boas-vindas: voz, Libras, clique ou audiodescrição.</small></div>
          <select
            value={config.modo || ''}
            onChange={(e) => onChangeConfig({ ...config, modo: (e.target.value || null) as Acessibilidade['modo'] })}
            aria-label="Modo de acesso"
            style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
          >
            <option value="">Automático</option>
            <option value="voz">Voz (ParaFala)</option>
            <option value="libras">Libras</option>
            <option value="clique">Clique / Toque</option>
            <option value="audiodescricao">Audiodescrição</option>
          </select>
        </div>

        <div className="config-linha">
          <div><b>Voz (ParaFala)</b><small>Narra posts, telas e descrições em pt-BR.</small></div>
          <label className="switch">
            <input type="checkbox" checked={config.vozAtiva} onChange={(e) => onChangeConfig({ ...config, vozAtiva: e.target.checked })} aria-label="Voz ligada" />
            <span className="trilho" />
          </label>
        </div>

        <div className="config-linha">
          <div><b>Voz do ParaFala</b><small>Alex é a voz padrão, jovem e alegre. Dora é a segunda opção.</small></div>
          <select
            value={config.vozEngine === 'kokoro' ? config.vozKokoro : 'aparelho'}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'aparelho') onChangeConfig({ ...config, vozEngine: 'aparelho' });
              else onChangeConfig({ ...config, vozEngine: 'kokoro', vozKokoro: v as 'pm_alex' | 'pf_dora' });
            }}
            aria-label="Voz do ParaFala"
            style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
          >
            <option value="pm_alex">Alex — jovem e alegre (voz padrão)</option>
            <option value="pf_dora">Dora — jovem e amigável</option>
            <option value="aparelho">Voz do aparelho (speechSynthesis)</option>
          </select>
        </div>

        <div className="config-linha">
          <div><b>Velocidade da voz</b><small>Mais devagar ou mais rápido.</small></div>
          <input type="range" min={0.5} max={1.5} step={0.1} value={config.velocidade} onChange={(e) => onChangeConfig({ ...config, velocidade: Number(e.target.value) })} aria-label="Velocidade da voz" />
        </div>

        <div className="config-linha">
          <div><b>Tom da voz</b><small>Mais grave ou mais agudo (vale para a voz do aparelho).</small></div>
          <input type="range" min={0.5} max={2} step={0.1} value={config.tom} onChange={(e) => onChangeConfig({ ...config, tom: Number(e.target.value) })} aria-label="Tom da voz" />
        </div>

        {config.vozEngine === 'aparelho' && (
          <div className="config-linha">
            <div><b>Voz do aparelho</b><small>Escolha entre as vozes pt-BR instaladas no aparelho.</small></div>
            <select
              value={config.vozAparelhoUri || ''}
              onChange={(e) => onChangeConfig({ ...config, vozAparelhoUri: e.target.value || null })}
              aria-label="Voz do aparelho"
              style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px', maxWidth: 220 }}
            >
              <option value="">Automática (a mais simpática)</option>
              {vozes.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
              ))}
            </select>
          </div>
        )}

        <div className="config-linha">
          <div><b>Libras (VLibras)</b><small>Traduz o conteúdo para Libras na tela.</small></div>
          <label className="switch">
            <input type="checkbox" checked={config.libras} onChange={(e) => onChangeConfig({ ...config, libras: e.target.checked })} aria-label="Libras ligada" />
            <span className="trilho" />
          </label>
        </div>

        <div className="config-linha">
          <div><b>Alto contraste</b><small>Preto e branco, com bordas fortes.</small></div>
          <label className="switch">
            <input type="checkbox" checked={config.altoContraste} onChange={(e) => onChangeConfig({ ...config, altoContraste: e.target.checked })} aria-label="Alto contraste" />
            <span className="trilho" />
          </label>
        </div>

        <div className="config-linha">
          <div><b>Tamanho da letra</b><small>Menor ou maior, do seu jeito.</small></div>
          <div>
            <button type="button" className="btn secundario pequeno" onClick={() => onChangeConfig({ ...config, tamanhoFonte: Math.max(-1, config.tamanhoFonte - 1) as Acessibilidade['tamanhoFonte'] })}>A−</button>{' '}
            <button type="button" className="btn secundario pequeno" onClick={() => onChangeConfig({ ...config, tamanhoFonte: Math.min(2, config.tamanhoFonte + 1) as Acessibilidade['tamanhoFonte'] })}>A+</button>
          </div>
        </div>

        <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={testarVoz}>Ouvir a voz agora</button>
          <button type="button" className="btn secundario" onClick={() => pararFala()}>Parar a voz</button>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 10 }}>
          Frases fixas do app (boas-vindas, login, termo) tocam em áudio pré-gerado com o modelo
          Kokoro, na voz escolhida acima. Textos que você escreve (posts, descrições) são lidos
          pela voz do aparelho. O Alex é uma voz original open-source — não imita nenhum personagem.
        </p>
      </div>

      <div className="card">
        <h2>Supabase (espelho opcional)</h2>
        {!statusSupabase.configurado && (
          <p className="card-sub">
            O Supabase não está configurado neste ambiente. Os dados ficam só no seu navegador — o app funciona
            inteiro assim. Para ligar o espelho, configure NEXT_PUBLIC_SUPABASE_URL e
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no Render.
          </p>
        )}
        {statusSupabase.configurado && statusSupabase.acessivel === true && (
          <p className="card-sub">Supabase conectado. Os dados também são espelhados (fotos nunca saem do app).</p>
        )}
        {statusSupabase.configurado && statusSupabase.acessivel === false && (
          <div className="aviso">
            Supabase configurado, mas sem acesso de leitura ({statusSupabase.erro || 'verifique as permissões'}).
            Os dados continuam só no seu navegador e nada se perde.
          </div>
        )}
        {statusSupabase.configurado && (
          <button type="button" className="btn secundario" onClick={onTestarSupabase}>Testar conexão Supabase</button>
        )}
      </div>

      <div className="card">
        <h2>Termo de Uso e Privacidade (LGPD)</h2>
        <p className="card-sub">
          {consentimento
            ? `Você concordou com o termo em ${formatarConsentimento(consentimento)}.`
            : 'Você ainda não registrou o consentimento com o termo.'}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn secundario" onClick={() => setMostrarTermo((v) => !v)}>
            {mostrarTermo ? 'Esconder o termo' : 'Ler o termo'}
          </button>
        </div>
        {mostrarTermo && (
          <div className="termo-caixa" style={{ marginTop: 14, maxHeight: 320 }}>
            {TERMO_LGPD_SECOES.map((s) => (
              <section key={s.titulo}>
                <h3>{s.titulo}</h3>
                <p>{s.texto}</p>
              </section>
            ))}
          </div>
        )}
        <div style={{ marginTop: 18, borderTop: '1px solid var(--borda)', paddingTop: 16 }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: 4 }}>Apagar todos os meus dados</h3>
          <p className="card-sub">
            Apaga perfil, posts, momentos, tópicos, links, comunidades e a conta deste aparelho, na hora.
            Depois disso, o app volta para a tela de boas-vindas.
          </p>
          {!confirmarApagar ? (
            <button type="button" className="btn perigo" onClick={() => setConfirmarApagar(true)}>
              Apagar todos os meus dados
            </button>
          ) : (
            <div className="aviso">
              <p style={{ marginBottom: 10 }}>
                <b>Tem certeza?</b> Isso apaga tudo e não dá para desfazer.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn perigo" onClick={onApagarDados}>
                  Sim, apagar tudo
                </button>
                <button type="button" className="btn secundario" onClick={() => setConfirmarApagar(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Conta e sessão</h2>
        <p className="card-sub">Você está dentro do ParaLelo. Sair não apaga nada.</p>
        <button type="button" className="btn perigo" onClick={onSair}>Sair do ParaLelo</button>
      </div>
    </div>
  );
}
