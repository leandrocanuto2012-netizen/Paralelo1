import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, Carimbo, DescricaoAcessibilidade, Laudo, Perfil, Post, Privacidade, Topico, Visibilidade } from '../lib/types';
import type { StatusSupabase } from '../lib/supabase';
import type { ConsentimentoLGPD } from '../lib/lgpd';
import { TERMO_LGPD_SECOES, formatarConsentimento } from '../lib/lgpd';
import { nivelRecompensa, temLaudoAprovado, validarFoto, validarLaudo } from '../lib/store';
import type { PontuacaoConvidador } from '../lib/store';
import { descrever, falar, pararFala, textoTestarVoz, vozesAparelhoPtBr } from '../lib/voz';
import MinhaAcessibilidade from './MinhaAcessibilidade';
import ConfigurarPermissoes from './ConfigurarPermissoes';
import { CHAVES, gravarJson } from '../lib/store';
import { registroPermissoes } from '../lib/permissoes';
import ContaBanco from './ContaBanco';
import { salvarVisibilidadeRedeBanco } from '../lib/banco';
import { statusValidacaoEmpresa, validarCadastroEmpresarial } from '../lib/cadastro';

const ROTULOS_VISIBILIDADE: { valor: Visibilidade; rotulo: string }[] = [
  { valor: 'publico', rotulo: 'Público (todo mundo)' },
  { valor: 'amigos', rotulo: 'Só amigos' },
  { valor: 'familia', rotulo: 'Só família' },
  { valor: 'so-eu', rotulo: 'Só eu' },
];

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
  testandoSupabase: boolean;
  consentimento: ConsentimentoLGPD | null;
  onApagarDados: () => void;
  // Privacidade e Segurança.
  privacidade: Privacidade;
  onSalvarPrivacidade: (p: Privacidade) => void;
  onAplicarModoMestre: (modo: 'tudo-publico' | 'tudo-privado') => void;
  sessaoInicio: number | null;
  usuarioLogado: string | null;
  onTrocarSenha: (input: { senhaAtual: string; novaSenha: string; confirmar: string }) => Promise<string | null>;
  // Minha acessibilidade + laudo + passaporte.
  descricao: DescricaoAcessibilidade;
  onSalvarDescricao: (d: DescricaoAcessibilidade) => string | null;
  laudo: Laudo | null;
  onAnexarLaudo: (input: { nomeArquivo: string; tipo: string; dados: string }) => string | null;
  carimbos: Carimbo[];
  // Pontuação do convidador (taxa de aceitação) — mostra no passaporte.
  pontuacao: PontuacaoConvidador;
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
  testandoSupabase,
  consentimento,
  onApagarDados,
  privacidade,
  onSalvarPrivacidade,
  onAplicarModoMestre,
  sessaoInicio,
  usuarioLogado,
  onTrocarSenha,
  descricao,
  onSalvarDescricao,
  laudo,
  onAnexarLaudo,
  carimbos,
  pontuacao,
}: Props) {
  const [editando, setEditando] = useState(false);
  const [mostrarTermo, setMostrarTermo] = useState(false);
  const [mostrarPermissoes, setMostrarPermissoes] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const [nome, setNome] = useState(perfil.nome);
  const [usuario, setUsuario] = useState(perfil.usuario);
  const [bio, setBio] = useState(perfil.bio);
  const [cidade, setCidade] = useState(perfil.cidade);
  const [foto, setFoto] = useState<string | undefined>(perfil.foto);
  const [erroPerfil, setErroPerfil] = useState<string | null>(null);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);
  const inputFoto = useRef<HTMLInputElement>(null);
  // Troca de senha (Segurança).
  const [senhaAtual, setSenhaAtual] = useState('');
  const [senhaNova, setSenhaNova] = useState('');
  const [senhaConfirmar, setSenhaConfirmar] = useState('');
  const [msgSenha, setMsgSenha] = useState<string | null>(null);
  const [okSenha, setOkSenha] = useState(false);
  // Minha acessibilidade (formulário) + laudo.
  const [descDificuldade, setDescDificuldade] = useState(descricao.dificuldade);
  const [descDesdeQuando, setDescDesdeQuando] = useState(descricao.desdeQuando);
  const [descNasceuCom, setDescNasceuCom] = useState<DescricaoAcessibilidade['nasceuCom']>(descricao.nasceuCom);
  const [descQuemAjuda, setDescQuemAjuda] = useState(descricao.quemAjuda);
  const [descQuemAcompanha, setDescQuemAcompanha] = useState(descricao.quemAcompanha);
  const [descLocomocao, setDescLocomocao] = useState<DescricaoAcessibilidade['precisaLocomocao']>(descricao.precisaLocomocao);
  const [descDetalhesLocomocao, setDescDetalhesLocomocao] = useState(descricao.detalhesLocomocao);
  const [msgDescricao, setMsgDescricao] = useState<string | null>(null);
  const [okDescricao, setOkDescricao] = useState(false);
  const [msgLaudo, setMsgLaudo] = useState<string | null>(null);
  const [okLaudo, setOkLaudo] = useState(false);
  const inputLaudo = useRef<HTMLInputElement>(null);

  const verificado = temLaudoAprovado(laudo);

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
      `Perfil ${perfil.tipoConta === 'empresarial' ? 'empresarial' : 'pessoal'} de ${perfil.nome}, ${perfil.usuario}. ` +
      `${perfil.bio}. Cidade: ${perfil.cidade}. ` +
      (perfil.empresa
        ? `${perfil.empresa.segmento}. Endereço: ${perfil.empresa.endereco}, ${perfil.empresa.numero || ''}, ${perfil.empresa.bairro || ''}. Horários: ${perfil.empresa.horarios}. Especialidades: ${perfil.empresa.especialidades || ''}. Acessibilidade do local: ${(perfil.empresa.acessibilidadeLocal || []).join(', ')}. `
        : '') +
      `${posts.length} posts, ${comentarios} comentários, ${memberships.length} comunidades, ${salvos} salvos.`;
    await descrever(texto, config);
  };

  const salvar = () => {
    // Editar aqui não pode furar o cadastro exigente nem dessincronizar
    // a empresa: nome/descrição/cidade editados valem também nos dados
    // empresariais, e conta empresarial incompleta é avisada, não fingida.
    const usuarioLimpo = usuario.trim().replace(/^@/, '').toLowerCase();
    if (nome.trim().length < 3) { setErroPerfil('Escreva o nome (pelo menos 3 letras).'); return; }
    if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(usuarioLimpo) || usuarioLimpo.includes('..')) {
      setErroPerfil('Usuário inválido: de 3 a 30 letras, números, ponto, underline ou hífen.');
      return;
    }
    if (bio.trim().length < 10) { setErroPerfil('A descrição precisa de pelo menos 10 letras.'); return; }
    if (cidade.trim().length < 2) { setErroPerfil('Escreva a cidade.'); return; }
    const empresa = perfil.empresa
      ? { ...perfil.empresa, nome: nome.trim(), descricao: bio.trim(), cidade: cidade.trim() }
      : perfil.empresa;
    setErroPerfil(null);
    onSalvarPerfil({ ...perfil, nome: nome.trim(), usuario: `@${usuarioLimpo}`, bio: bio.trim(), cidade: cidade.trim(), foto, empresa });
    setEditando(false);
  };

  const errosEmpresa =
    perfil.tipoConta === 'empresarial' && perfil.empresa
      ? validarCadastroEmpresarial({ ...perfil.empresa, usuario: perfil.usuario })
      : {};

  const salvarDescricao = () => {
    const msg = onSalvarDescricao({
      dificuldade: descDificuldade,
      desdeQuando: descDesdeQuando,
      nasceuCom: descNasceuCom,
      quemAjuda: descQuemAjuda,
      quemAcompanha: descQuemAcompanha,
      precisaLocomocao: descLocomocao,
      detalhesLocomocao: descDetalhesLocomocao,
    });
    if (msg) {
      setMsgDescricao(msg);
      setOkDescricao(false);
      return;
    }
    setMsgDescricao(null);
    setOkDescricao(true);
  };

  const escolherLaudo = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const erroTamanho = validarLaudo({ nome: arquivo.name, tipo: arquivo.type, tamanhoBytes: arquivo.size });
    if (erroTamanho) {
      setMsgLaudo(erroTamanho);
      setOkLaudo(false);
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      const msg = onAnexarLaudo({ nomeArquivo: arquivo.name, tipo: arquivo.type, dados: String(leitor.result) });
      if (msg) {
        setMsgLaudo(msg);
        setOkLaudo(false);
        return;
      }
      setMsgLaudo(null);
      setOkLaudo(true);
    };
    leitor.onerror = () => {
      setMsgLaudo('Não consegui ler o arquivo do laudo.');
      setOkLaudo(false);
    };
    leitor.readAsDataURL(arquivo);
  };

  // Trocar um item da privacidade: afina depois da escolha mestra
  // (a escolha mestra é limpa, valem os itens, um por um).
  const mudarItemPrivacidade = <K extends keyof Privacidade>(campo: K, valor: Privacidade[K]) => {
    onSalvarPrivacidade({ ...privacidade, [campo]: valor, modoMestre: null });
  };

  const trocarSenha = async () => {
    setMsgSenha(null);
    setOkSenha(false);
    const msg = await onTrocarSenha({ senhaAtual, novaSenha: senhaNova, confirmar: senhaConfirmar });
    if (msg) {
      setMsgSenha(msg);
      return;
    }
    setOkSenha(true);
    setSenhaAtual('');
    setSenhaNova('');
    setSenhaConfirmar('');
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const dataUrl = String(leitor.result);
      const erroFoto = validarFoto(dataUrl);
      if (erroFoto) { setErroPerfil(erroFoto); return; }
      setErroPerfil(null);
      setFoto(dataUrl);
    };
    leitor.onerror = () => setErroPerfil('Não consegui ler a foto. Tente outra imagem.');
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
            <h2 style={{ fontSize: '1.5rem' }}>
              {perfil.nome} {verificado && <span className="selo-verificado">✓ Verificado</span>}{' '}
              {perfil.tipoConta === 'empresarial' && <span className="selo-verificado">🏥 Conta empresarial</span>}{' '}
              {statusValidacaoEmpresa(perfil) === 'aprovada' && <span className="selo-verificado">✓ Empresa validada pelo administrador</span>}
              {statusValidacaoEmpresa(perfil) === 'pendente' && <span className="selo-verificado">⏳ Aguardando validação do administrador</span>}
              {statusValidacaoEmpresa(perfil) === 'rejeitada' && <span className="selo-verificado">✗ Empresa não aprovada</span>}
            </h2>
            <p style={{ color: 'var(--muted)' }}>{perfil.usuario} · {perfil.cidade}</p>
          </div>
        </div>
        <p>{perfil.bio}</p>
        {perfil.tipoConta === 'empresarial' && perfil.empresa && (
          <div className="aviso" role="note">
            <strong>{perfil.empresa.nome}</strong> · {perfil.empresa.segmento}
            {perfil.empresa.razaoSocial ? <><br />Razão social: {perfil.empresa.razaoSocial}</> : null}
            {perfil.empresa.cnpj ? <><br />CNPJ: {perfil.empresa.cnpj}</> : null}
            <br />
            {perfil.empresa.endereco}
            {perfil.empresa.numero ? `, ${perfil.empresa.numero}` : ''}
            {perfil.empresa.complemento ? ` — ${perfil.empresa.complemento}` : ''}
            {perfil.empresa.bairro ? ` · ${perfil.empresa.bairro}` : ''} — {perfil.empresa.cidade}/{perfil.empresa.uf}
            {perfil.empresa.cep ? <> · CEP {perfil.empresa.cep}</> : null}
            <br />Horários: {perfil.empresa.horarios}
            {perfil.empresa.especialidades ? <><br />Especialidades/serviços: {perfil.empresa.especialidades}</> : null}
            {perfil.empresa.convenios ? <><br />Convênios: {perfil.empresa.convenios}</> : null}
            {perfil.empresa.acessibilidadeLocal?.length ? (
              <><br />Acessibilidade do local: {perfil.empresa.acessibilidadeLocal.join('; ')}</>
            ) : null}
            <br />Contato: {perfil.empresa.whatsapp}
            {perfil.empresa.telefone ? <> · {perfil.empresa.telefone}</> : null} · {perfil.empresa.email}
            {perfil.empresa.site ? (
              <><br />Site: <a href={perfil.empresa.site} target="_blank" rel="noreferrer">{perfil.empresa.site}</a></>
            ) : null}
            <br />Responsável: {perfil.empresa.responsavel}
            {perfil.empresa.cargoResponsavel ? <> ({perfil.empresa.cargoResponsavel})</> : null}
            {perfil.empresa.registroProfissional ? <><br />Responsável técnico: {perfil.empresa.registroProfissional}</> : null}
            {statusValidacaoEmpresa(perfil) === 'pendente' && (
              <><br /><strong>⏳ Aguardando validação do administrador:</strong> ele confere a veracidade dos dados (CNPJ, razão social, responsável e registro). O uso da rede só é liberado depois da aprovação.</>
            )}
            {statusValidacaoEmpresa(perfil) === 'aprovada' && (
              <><br /><strong>✓ Validada pelo administrador:</strong> uso da rede liberado.</>
            )}
            {statusValidacaoEmpresa(perfil) === 'rejeitada' && (
              <><br /><strong>✗ Não aprovada pelo administrador.</strong>{perfil.validacaoEmpresa?.motivoRejeicao ? ` Motivo: ${perfil.validacaoEmpresa.motivoRejeicao}` : ''} Corrija o cadastro e salve para reenviar à validação.</>
            )}
            {Object.keys(errosEmpresa).length > 0 && (
              <><br /><strong>Cadastro empresarial incompleto:</strong> faltam {Object.keys(errosEmpresa).length} item(ns) do cadastro exigente. Complete no cadastro para a conta ficar regular.</>
            )}
          </div>
        )}
        {(() => {
          const nivel = nivelRecompensa(carimbos.length, pontuacao.taxa);
          return (
            <p style={{ color: 'var(--verde-escuro)', fontWeight: 700, marginBottom: 12 }}>
              🛂 Passaporte ParaLelo: {nivel.titulo} · {nivel.total} {nivel.total === 1 ? 'carimbo' : 'carimbos'}
              {nivel.proximoMarco !== null ? ` (faltam ${nivel.faltam} para o próximo nível)` : ''} · Pontuação: {pontuacao.rotulo}
              {pontuacao.taxa !== null ? ` (${pontuacao.aceitos} de ${pontuacao.enviados} convites aceitos)` : ''}
            </p>
          );
        })()}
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
            {erroPerfil && <p className="erro" role="alert">{erroPerfil}</p>}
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

        <div className="config-linha">
          <div><b>Permissões do aparelho</b><small>Microfone, câmera, vídeo, tela, contatos e notificações. Configurar de novo quando quiser.</small></div>
          <button type="button" className="btn secundario" style={{ minHeight: 52 }} onClick={() => setMostrarPermissoes((v) => !v)}>
            {mostrarPermissoes ? 'Fechar permissões' : 'Configurar permissões'}
          </button>
        </div>
        {mostrarPermissoes && (
          <ConfigurarPermissoes
            config={config}
            modo="refazer"
            onConcluir={(resultado, pulou) => {
              gravarJson(CHAVES.permissoesConfig, registroPermissoes(resultado, pulou));
              setMostrarPermissoes(false);
            }}
          />
        )}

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
        <h2>Minha acessibilidade</h2>
        <p className="card-sub">
          Descreva a sua acessibilidade, em linguagem simples. A descrição aparece na lateral do app
          (abaixo das abas) e pode ser apresentada em qualquer lugar com um toque — compartilhar, PDF, Excel ou Word.
          Ela segue a visibilidade do seu perfil (público / amigos / família / só eu).
        </p>
        <div className="campo">
          <label htmlFor="desc-dificuldade">Dificuldade / necessidade</label>
          <textarea
            id="desc-dificuldade"
            value={descDificuldade}
            onChange={(e) => setDescDificuldade(e.target.value)}
            placeholder="Ex.: tenho baixa visão e uso bengala"
            maxLength={1000}
          />
        </div>
        <div className="campo">
          <label htmlFor="desc-desde">Desde quando</label>
          <input id="desc-desde" type="text" value={descDesdeQuando} onChange={(e) => setDescDesdeQuando(e.target.value)} placeholder="Ex.: desde 2019" />
        </div>
        <div className="campo">
          <label htmlFor="desc-nasceu">Nasceu com isso?</label>
          <select id="desc-nasceu" value={descNasceuCom} onChange={(e) => setDescNasceuCom(e.target.value as DescricaoAcessibilidade['nasceuCom'])}>
            <option value="">Prefiro não dizer</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="desc-ajuda">Quem te ajuda no dia a dia</label>
          <input id="desc-ajuda" type="text" value={descQuemAjuda} onChange={(e) => setDescQuemAjuda(e.target.value)} placeholder="Ex.: minha mãe" />
        </div>
        <div className="campo">
          <label htmlFor="desc-acompanha">Quem te leva / acompanha nos lugares</label>
          <input id="desc-acompanha" type="text" value={descQuemAcompanha} onChange={(e) => setDescQuemAcompanha(e.target.value)} placeholder="Ex.: meu irmão" />
        </div>
        <div className="campo">
          <label htmlFor="desc-locomocao">Precisa de locomoção / transporte?</label>
          <select id="desc-locomocao" value={descLocomocao} onChange={(e) => setDescLocomocao(e.target.value as DescricaoAcessibilidade['precisaLocomocao'])}>
            <option value="">Prefiro não dizer</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="desc-detalhes-locomocao">Detalhes da locomoção</label>
          <input id="desc-detalhes-locomocao" type="text" value={descDetalhesLocomocao} onChange={(e) => setDescDetalhesLocomocao(e.target.value)} placeholder="Ex.: cadeira de rodas, carro adaptado" />
        </div>
        {msgDescricao && <div className="erro" role="alert">{msgDescricao}</div>}
        {okDescricao && <p role="status">Descrição salva.</p>}
        <button type="button" className="btn" onClick={salvarDescricao}>Salvar a minha acessibilidade</button>

        <div style={{ marginTop: 20 }}>
          <MinhaAcessibilidade nome={perfil.nome} descricao={descricao} />
        </div>

        <div style={{ marginTop: 20, borderTop: '1px solid var(--borda)', paddingTop: 16 }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: 4 }}>Laudo médico</h3>
          <p className="card-sub">
            Anexe o laudo do médico (PDF ou foto). Ele vai para a fila de validação do admin (Leandro).
            Quando aprovado, aparece o selo <strong>✓ Verificado</strong> ao lado do seu nome.
            O arquivo do laudo só é visto por você e pelo admin — nunca é público.
          </p>
          {laudo && (
            <p>
              Laudo atual: <strong>{laudo.nomeArquivo}</strong> —{' '}
              {laudo.status === 'pendente' && '⏳ Aguardando validação do admin.'}
              {laudo.status === 'aprovado' && '✓ Aprovado — você está Verificado.'}
              {laudo.status === 'rejeitado' && '✗ Não aprovado — envie outro laudo.'}
            </p>
          )}
          {!laudo && <p style={{ color: 'var(--muted)' }}>Nenhum laudo anexado ainda.</p>}
          {msgLaudo && <div className="erro" role="alert">{msgLaudo}</div>}
          {okLaudo && <p role="status">Laudo enviado para validação.</p>}
          <div className="campo">
            <label htmlFor="laudo-arquivo">Arquivo do laudo (PDF ou imagem, até 4 MB)</label>
            <input ref={inputLaudo} id="laudo-arquivo" type="file" accept="application/pdf,image/*" onChange={(e) => escolherLaudo(e.target.files?.[0])} />
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Banco do ParaLelo</h2>
        {!statusSupabase.configurado && (
          <p className="card-sub">
            O Supabase não está configurado neste ambiente. Os dados ficam só no seu navegador — o app funciona
            inteiro assim. Para ligar o espelho, configure NEXT_PUBLIC_SUPABASE_URL e
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no Render.
          </p>
        )}
        {statusSupabase.configurado && statusSupabase.acessivel === true && (
          <p className="card-sub">Banco conectado com a sua conta. Os dados também são espelhados (fotos nunca saem do app).</p>
        )}
        {statusSupabase.configurado && statusSupabase.estado === 'sem-sessao' && (
          <p className="card-sub">
            Entre na conta do banco aqui embaixo para ver e gravar o conteúdo gravado nele. Os dados deste
            aparelho continuam aqui e nada se perde.
          </p>
        )}
        {statusSupabase.configurado && statusSupabase.estado === 'sessao-vencida' && (
          <div className="aviso">{statusSupabase.erro || 'Sua sessão do banco venceu. Entre de novo na conta do banco.'}</div>
        )}
        {statusSupabase.configurado && statusSupabase.acessivel === false && statusSupabase.estado === 'erro' && (
          <div className="aviso">
            {statusSupabase.erro || 'O banco recusou a leitura.'} Os dados deste aparelho continuam aqui e nada se perde.
          </div>
        )}
        {statusSupabase.configurado && (
          <>
            <button
              type="button"
              className="btn secundario"
              onClick={onTestarSupabase}
              disabled={testandoSupabase}
            >
              {testandoSupabase ? 'Testando…' : 'Testar conexão Supabase'}
            </button>
            {statusSupabase.testadoEm ? (
              <p role="status" className="card-sub">
                Último teste às {new Date(statusSupabase.testadoEm).toLocaleTimeString('pt-BR')} —{' '}
                {statusSupabase.acessivel === true
                  ? 'conectado ✓'
                  : statusSupabase.estado === 'sem-sessao'
                    ? 'entre na conta do banco'
                    : statusSupabase.estado === 'sessao-vencida'
                      ? 'sessão vencida, entre de novo'
                      : statusSupabase.acessivel === false
                        ? 'erro no banco'
                        : 'não testado'}
              </p>
            ) : null}
          </>
        )}
        <ContaBanco perfil={perfil} />
      </div>

      <div className="card">
        <h2>Privacidade e Segurança</h2>
        <p className="card-sub">
          Quem pode ver o quê no seu perfil. Vale na hora, nas abas Amigos, Família e no Metaverso.
        </p>

        <h3 style={{ fontSize: '1.05rem', marginBottom: 6 }}>Escolha mestra — de um toque</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${privacidade.modoMestre === 'tudo-publico' ? '' : 'secundario'}`}
            onClick={() => onAplicarModoMestre('tudo-publico')}
            aria-pressed={privacidade.modoMestre === 'tudo-publico'}
          >
            🌍 Tudo público
          </button>
          <button
            type="button"
            className={`btn ${privacidade.modoMestre === 'tudo-privado' ? '' : 'secundario'}`}
            onClick={() => onAplicarModoMestre('tudo-privado')}
            aria-pressed={privacidade.modoMestre === 'tudo-privado'}
          >
            🔒 Tudo privado
          </button>
        </div>
        <p className="card-sub" style={{ marginTop: 6 }}>
          {privacidade.modoMestre === 'tudo-publico' && 'Tudo público: perfil, posts, amigos, família, localização e convites abertos para todo mundo.'}
          {privacidade.modoMestre === 'tudo-privado' && 'Tudo privado: só você vê o seu perfil, posts, amigos, família e localização, e ninguém pode te mandar convite.'}
          {!privacidade.modoMestre && 'Sem escolha mestra: valem os itens abaixo, um por um. Toque numa opção mestra para aplicar em tudo de uma vez.'}
        </p>

        <h3 style={{ fontSize: '1.05rem', marginTop: 16, marginBottom: 6 }}>Privacidade — por item</h3>
        {(
          [
            ['verPerfil', 'Quem pode ver o meu perfil'],
            ['verPosts', 'Quem pode ver os meus posts'],
            ['verAmigos', 'Quem pode ver a minha lista de amigos'],
            ['verFamilia', 'Quem pode ver a minha lista de família'],
          ] as ['verPerfil' | 'verPosts' | 'verAmigos' | 'verFamilia', string][]
        ).map(([campo, rotulo]) => (
          <div className="config-linha" key={campo}>
            <div><b>{rotulo}</b></div>
            <select
              value={privacidade[campo]}
              onChange={(e) => mudarItemPrivacidade(campo, e.target.value as Visibilidade)}
              aria-label={rotulo}
              style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
            >
              {ROTULOS_VISIBILIDADE.map((o) => (
                <option key={o.valor} value={o.valor}>{o.rotulo}</option>
              ))}
            </select>
          </div>
        ))}

        <div className="config-linha">
          <div><b>Quem pode me mandar convite de amizade</b></div>
          <select
            value={privacidade.receberConvites}
            onChange={(e) => mudarItemPrivacidade('receberConvites', e.target.value as Privacidade['receberConvites'])}
            aria-label="Quem pode mandar convite de amizade"
            style={{ border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
          >
            <option value="todos">Todo mundo</option>
            <option value="amigos">Só amigos</option>
            <option value="ninguem">Ninguém</option>
          </select>
        </div>

        <div className="config-linha">
          <div><b>Mostrar a minha localização</b><small>Aparece nos cartões de Amigos e Família e no mapa do encontro.</small></div>
          <label className="switch">
            <input
              type="checkbox"
              checked={privacidade.mostrarLocalizacao}
              onChange={(e) => mudarItemPrivacidade('mostrarLocalizacao', e.target.checked)}
              aria-label="Mostrar a minha localização"
            />
            <span className="trilho" />
          </label>
        </div>

        <h3 style={{ fontSize: '1.05rem', marginTop: 20, marginBottom: 6 }}>Segurança</h3>
        <div className="campo">
          <label htmlFor="senha-atual">Senha atual</label>
          <input id="senha-atual" type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="campo">
          <label htmlFor="senha-nova">Senha nova</label>
          <input id="senha-nova" type="password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} autoComplete="new-password" />
        </div>
        <div className="campo">
          <label htmlFor="senha-confirmar">Confirmar a senha nova</label>
          <input id="senha-confirmar" type="password" value={senhaConfirmar} onChange={(e) => setSenhaConfirmar(e.target.value)} autoComplete="new-password" />
        </div>
        {msgSenha && <div className="erro" role="alert">{msgSenha}</div>}
        {okSenha && <p role="status">Senha trocada.</p>}
        <button type="button" className="btn secundario" onClick={trocarSenha}>Trocar a senha</button>

        <div style={{ marginTop: 18, borderTop: '1px solid var(--borda)', paddingTop: 14 }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: 4 }}>Sessão deste aparelho</h3>
          <p className="card-sub">
            {usuarioLogado ? `Usuário: ${usuarioLogado}. ` : ''}
            {sessaoInicio
              ? `Sessão aberta em ${new Date(sessaoInicio).toLocaleDateString('pt-BR')} às ${new Date(sessaoInicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`
              : 'Nenhuma sessão registrada neste aparelho ainda.'}
          </p>
        </div>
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
        <h2>Ficar visível na rede</h2>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
          <input
            type="checkbox"
            checked={perfil.visivelNaRede === true}
            onChange={async (e) => {
              const visivel = e.target.checked;
              const r = await salvarVisibilidadeRedeBanco(visivel);
              if (r.ok) onSalvarPerfil({ ...perfil, visivelNaRede: visivel });
              void falar(r.mensagem, config);
              window.alert(r.mensagem);
            }}
            style={{ width: 24, height: 24, flex: '0 0 auto', marginTop: 2 }}
          />
          <span>
            <strong>Ficar visível na rede</strong> — marcando, você aparece nas buscas do
            ParaLelo (pessoas, comunidades e áreas, conforme o tipo da sua conta).
            Sem marcar, seu perfil não aparece em busca pública.
            {perfil.visivelNaRede === undefined &&
              ' Você ainda não escolheu (conta antiga): marque aqui para ser encontrado nas buscas.'}
          </span>
        </label>
      </div>

      <div className="card">
        <h2>Conta e sessão</h2>
        <p className="card-sub">Você está dentro do ParaLelo. Sair não apaga nada.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn perigo" onClick={onSair}>Sair do ParaLelo</button>
        </div>
      </div>
    </div>
  );
}
