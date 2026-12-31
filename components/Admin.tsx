// Área Admin — painel simples e direto, SÓ para o Leandro administrar a
// rede. Sem voz, sem leitura em voz alta, sem animações: só o painel,
// com monitoramento completo num só lugar — alertas, fila de denúncias,
// acessos, usuários, posts, comentários, bloqueios, convites e histórico.
// O admin é validado NO BANCO (Supabase Auth + tabela admins do SQL
// v2): nada de conta local do aparelho. Sem linha em admins, não abre.
import { useEffect, useState } from 'react';
import type {
  AlertaAdmin,
  Amigo,
  ConviteAmizade,
  ConviteLink,
  CorPost,
  VisibilidadePost,
  Denuncia,
  EventoConvite,
  Familiar,
  Laudo,
  MarcoUsuarios,
  Post,
  RegistroAcesso,
  UsuarioBloqueado,
} from '../lib/types';
import type { NumerosRede, TotaisRede } from '../lib/store';
import { ROTULOS_MOTIVO_DENUNCIA } from '../lib/types';
import type { Perfil } from '../lib/types';
import type { EmpresaBanco, PublicacaoMural } from '../lib/banco';
import { statusValidacaoEmpresa } from '../lib/cadastro';
import {
  EMAIL_ADMIN_CANONICO,
  entrarComProvedorBanco,
  enviarLinkEmailBanco,
  enviarRecuperacaoSenhaBanco,
  listarConvitesAdminBanco,
  listarUsuariosAdminBanco,
  listarAdminTotaisBanco,
  type AdminTotaisBanco,
  lerUltimoDiagnosticoBancoAdmin,
  lerUltimoDiagnosticoDirect,
  type ConviteAdminResumo,
} from '../lib/banco';
import type { DiagnosticoDirect } from '../lib/direct';
import { lerUltimoDiagnosticoStorageRedeAdmin } from '../lib/guarda-storage';
import { lerUltimoDiagnosticoConviteAdmin } from '../lib/convites-cliente';
import {
  ROTULO_SELO_VISIBILIDADE,
  filtrarUsuariosAdmin,
  seloVisibilidade,
  type UsuarioRedeAdmin,
} from '../lib/volta-login';
import IconeRede from './IconeRede';
import { urlConvite, validarFoto } from '../lib/store';
import { validarVideo } from '../lib/paravivo';
import { analisarCuesAudiodescricao, validarAudioAudiodescricao } from '../lib/audiodescricao';
import { adminLiberarHandleBanco, adminReservarHandleBanco } from '../lib/banco';

function lerArquivoAdmin(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

interface Props {
  adminEmail: string | null;
  autenticado: boolean;
  alertas: AlertaAdmin[];
  denuncias: Denuncia[];
  acessos: RegistroAcesso[];
  bloqueados: UsuarioBloqueado[];
  posts: Post[];
  momentos?: import('../lib/types').Momento[];
  topicos?: import('../lib/types').Topico[];
  grupos?: import('../lib/types').GrupoParaLelo[];
  muralRetidos?: PublicacaoMural[];
  perfilFotoModeracao?: { foto: string; status: 'retido'; motivo: string; criadoEm: number };
  onModerarMidia?: (tipo: 'post' | 'momento' | 'topico' | 'grupo' | 'perfil' | 'mural', id: string, decisao: 'aprovar' | 'rejeitar', grupoId?: string) => void;
  amigos: Amigo[];
  familiares: Familiar[];
  convites: ConviteAmizade[];
  historico: EventoConvite[];
  ultimoBloqueio: string | null;
  numeros: NumerosRede;
  totais: TotaisRede;
  marcos: MarcoUsuarios[];
  // Fila de validação de laudos: o arquivo só aparece aqui (admin) e
  // para a própria pessoa — nunca é público. Aprovar dá o selo Verificado.
  laudo: Laudo | null;
  onResolverLaudo: (decisao: 'aprovar' | 'rejeitar') => void;
  // Validação de conta empresarial/clínica: a conta abre aguardando
  // o administrador conferir a veracidade; só aprovada usa a rede.
  // perfilEmpresarial = conta empresarial deste aparelho (se houver);
  // empresasBanco = fila gravada (outros aparelhos).
  perfilEmpresarial: Perfil | null;
  onResolverValidacaoEmpresa: (decisao: 'aprovar' | 'rejeitar', motivo: string) => string | null;
  empresasBanco: EmpresaBanco[];
  erroEmpresasBanco: string | null;
  onAtualizarEmpresasBanco: () => void;
  onResolverValidacaoBanco: (empresa: EmpresaBanco, decisao: 'aprovar' | 'rejeitar', motivo: string) => Promise<string>;
  onLoginAdmin: (email: string, senha: string) => Promise<string | null>;
  onSairAdmin: () => void;
  onResolver: (id: string, resolucao: 'manter' | 'apagar' | 'bloquear') => void;
  onApagarPost: (postId: string) => void;
  onApagarComentario: (postId: string, comentarioId: string) => void;
  onRemoverPessoa: (tipo: 'amigo' | 'familiar', id: string) => void;
  onBloquear: (usuario: string, motivo: string) => string | null;
  onDesbloquear: (usuario: string) => void;
  onDesfazerBloqueio: () => void;
  onCancelarConvite: (id: string) => string | null;
  onMarcarAlertasLidos: () => void;
  onTrocarSenhaAdmin: (input: { senhaAtual: string; novaSenha: string; confirmar: string }) => Promise<string | null>;
  // Post oficial e convite oficial nascem DENTRO da Área Admin
  // (ADM só Admin: sem abrir feed/amigos para publicar/convidar).
  onCriarPostOficial?: (input: { texto: string; cor: CorPost; comunidade: string | null; foto?: string; fotoDescricao?: string; video?: string; adCues?: Post['adCues']; adAudio?: string; visibilidade: VisibilidadePost }) => string | null;
  convitesLink?: ConviteLink[];
  onCriarConviteLink?: (apresentacao: string) => Promise<string | null>;
  onRevogarConviteLink?: (id: string) => Promise<string | null>;
}

function dataHora(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

const ROTULO_STATUS_DENUNCIA: Record<Denuncia['status'], string> = {
  pendente: 'Pendente',
  'resolvida-manter': 'Resolvida — conteúdo mantido',
  'resolvida-apagar': 'Resolvida — conteúdo apagado',
  'resolvida-bloquear': 'Resolvida — usuário bloqueado',
};

export default function Admin(props: Props) {
  const {
    adminEmail,
    autenticado,
    alertas,
    denuncias,
    acessos,
    bloqueados,
    posts,
    amigos,
    familiares,
    convites,
    historico,
    ultimoBloqueio,
    numeros,
    totais,
    marcos,
    laudo,
  } = props;

  // Login do admin no ParaLelo: e-mail + senha da conta do Supabase.
  const [usuario, setUsuario] = useState(adminEmail ?? '');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [diagnosticoDirect, setDiagnosticoDirect] = useState<DiagnosticoDirect | null>(null);
  const [diagnosticoBanco, setDiagnosticoBanco] = useState<ReturnType<typeof lerUltimoDiagnosticoBancoAdmin>>(null);
  const [diagnosticoStorage, setDiagnosticoStorage] = useState<ReturnType<typeof lerUltimoDiagnosticoStorageRedeAdmin>>(null);
  const [diagnosticoConvite, setDiagnosticoConvite] = useState<ReturnType<typeof lerUltimoDiagnosticoConviteAdmin>>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mostrarTroca, setMostrarTroca] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNova, setConfirmarNova] = useState('');
  const [motivoEmpresa, setMotivoEmpresa] = useState('');
  const [motivosBanco, setMotivosBanco] = useState<Record<string, string>>({});
  const [bloquearNome, setBloquearNome] = useState('');
  const [bloquearMotivo, setBloquearMotivo] = useState('');
  const [avisoLink, setAvisoLink] = useState<string | null>(null);
  // Post oficial (dentro do Admin).
  const [oficialTexto, setOficialTexto] = useState('');
  const [oficialFoto, setOficialFoto] = useState<string | undefined>();
  const [oficialVideo, setOficialVideo] = useState<string | undefined>();
  const [oficialDescricao, setOficialDescricao] = useState('');
  const [oficialAdTexto, setOficialAdTexto] = useState('');
  const [oficialAdAudio, setOficialAdAudio] = useState<string | undefined>();
  const [oficialMsg, setOficialMsg] = useState<string | null>(null);
  // Convite oficial + @ reservado para conta comum.
  const [conviteApresentacao, setConviteApresentacao] = useState('');
  const [conviteMsg, setConviteMsg] = useState<string | null>(null);
  const [handleReserva, setHandleReserva] = useState('');
  const [emailReserva, setEmailReserva] = useState('');
  const [handleMsg, setHandleMsg] = useState<string | null>(null);
  const [usuariosRede, setUsuariosRede] = useState<UsuarioRedeAdmin[]>([]);
  const [convitesRede, setConvitesRede] = useState<ConviteAdminResumo[]>([]);
  const [buscaUsuarioRede, setBuscaUsuarioRede] = useState('');
  const [erroUsuariosRede, setErroUsuariosRede] = useState<string | null>(null);
  const [usuarioSelecionado, setUsuarioSelecionado] = useState<string | null>(null);
  const [detalheTotal, setDetalheTotal] = useState<'usuarios'|'posts'|'comentarios'|'acessos'|null>(null);
  const [totaisBanco, setTotaisBanco] = useState<AdminTotaisBanco | null>(null);
  const abrirDetalheTotal = async (tipo: 'usuarios'|'posts'|'comentarios'|'acessos') => {
    setDetalheTotal(tipo);
    if (tipo !== 'usuarios') {
      const r = await listarAdminTotaisBanco().catch(() => null);
      if (r && !r.erro) setTotaisBanco(r);
      else if (r) setErroUsuariosRede(r.erro);
    }
  };

  const carregarUsuariosRede = async () => {
    const [u, c] = await Promise.all([
      listarUsuariosAdminBanco().catch(() => ({ estado: 'erro' as const, usuarios: [], mensagem: 'Sem conexão agora.' })),
      listarConvitesAdminBanco().catch(() => ({ estado: 'erro' as const, convites: [], mensagem: 'Sem conexão agora.' })),
    ]);
    // Erro/timeout/sem perfil NUNCA zera contador nem lista: mantém
    // o último valor real e avisa que não carregou.
    if (u.estado === 'ok') setUsuariosRede(u.usuarios);
    if (c.estado === 'ok') setConvitesRede(c.convites);
    setErroUsuariosRede(
      u.estado !== 'ok' || c.estado !== 'ok'
        ? 'Não carregou agora. Mostrando o último estado conhecido, sem zerar nada.'
        : u.mensagem || c.mensagem || null,
    );
  };

  useEffect(() => {
    if (autenticado) {
      setDiagnosticoBanco(lerUltimoDiagnosticoBancoAdmin());
      void carregarUsuariosRede();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autenticado]);

  useEffect(() => {
    if (adminEmail && !usuario) setUsuario(adminEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEmail]);

  const naoLidos = alertas.filter((a) => !a.lido).length;
  const alertasHater = alertas.filter((a) => a.tipo === 'hater');
  const outrosAlertas = alertas.filter((a) => a.tipo !== 'hater');
  const pendentes = denuncias.filter((d) => d.status === 'pendente');
  const resolvidas = denuncias.filter((d) => d.status !== 'pendente');
  const comentarios = posts.flatMap((p) =>
    p.comentarios.map((c) => ({ postId: p.id, postTexto: p.texto, comentario: c })),
  );

  const entrar = async () => {
    const msg = await props.onLoginAdmin(usuario, senha);
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setSenha('');
  };

  const trocar = async () => {
    const msg = await props.onTrocarSenhaAdmin({ senhaAtual, novaSenha, confirmar: confirmarNova });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setSenhaAtual('');
    setNovaSenha('');
    setConfirmarNova('');
    setMostrarTroca(false);
    setAviso('Senha do admin trocada.');
  };

  const bloquear = () => {
    const msg = props.onBloquear(bloquearNome, bloquearMotivo || 'Bloqueado pelo admin');
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setBloquearNome('');
    setBloquearMotivo('');
    setAviso(`Usuário ${bloquearNome.trim()} bloqueado. Dá para desfazer logo abaixo.`);
  };


  const statusEmpresaLocal = props.perfilEmpresarial ? statusValidacaoEmpresa(props.perfilEmpresarial) : null;
  const empresaLocalPendente = statusEmpresaLocal === 'pendente';
  const empresasPendentesBanco = props.empresasBanco.filter((e) => e.validacao.status === 'pendente');

  const dadosEmpresaTexto = (empresa: Perfil['empresa'] | null) => {
    if (!empresa) return <div className="lista-item-sub">Sem dados empresariais gravados — confira antes de aprovar.</div>;
    const linhas = [
      empresa.razaoSocial ? `Razão social: ${empresa.razaoSocial}` : '',
      empresa.cnpj ? `CNPJ: ${empresa.cnpj}` : 'CNPJ: não informado',
      `Segmento: ${empresa.segmento}`,
      `Responsável: ${empresa.responsavel}${empresa.cargoResponsavel ? ` (${empresa.cargoResponsavel})` : ''}`,
      empresa.registroProfissional ? `Responsável técnico: ${empresa.registroProfissional}` : '',
      `Endereço: ${empresa.endereco}${empresa.numero ? `, ${empresa.numero}` : ''}${empresa.bairro ? ` · ${empresa.bairro}` : ''} — ${empresa.cidade}/${empresa.uf}${empresa.cep ? ` · CEP ${empresa.cep}` : ''}`,
      `Contato: ${empresa.whatsapp} · ${empresa.email}${empresa.telefone ? ` · ${empresa.telefone}` : ''}`,
      `Horários: ${empresa.horarios}`,
      empresa.especialidades ? `Especialidades/serviços: ${empresa.especialidades}` : '',
      empresa.acessibilidadeLocal?.length ? `Acessibilidade do local: ${empresa.acessibilidadeLocal.join('; ')}` : '',
      empresa.site ? `Site: ${empresa.site}` : '',
      `Descrição: ${empresa.descricao}`,
    ].filter(Boolean);
    return linhas.map((l) => (
      <div key={l} className="lista-item-sub">{l}</div>
    ));
  };

  const resolverEmpresaLocal = (decisao: 'aprovar' | 'rejeitar') => {
    const msg = props.onResolverValidacaoEmpresa(decisao, motivoEmpresa);
    if (msg) { setErro(msg); return; }
    setErro(null);
    setMotivoEmpresa('');
    setAviso(decisao === 'aprovar' ? 'Empresa aprovada. O uso da rede está liberado para ela.' : 'Empresa rejeitada, com o motivo registrado.');
  };

  const resolverEmpresaBanco = async (empresa: EmpresaBanco, decisao: 'aprovar' | 'rejeitar') => {
    const msg = await props.onResolverValidacaoBanco(empresa, decisao, motivosBanco[empresa.id] || '');
    setAviso(msg);
  };

  // ---------- login do admin (banco) ----------
  if (!autenticado) {
    return (
      <div>
        <div className="card">
          <h2>Área Admin — login</h2>
          <p className="card-sub">
            Só o Leandro entra aqui, com o <strong>e-mail e a senha da conta ParaLelo</strong>.
            Quem libera é o banco: só abre para o usuário incluído na tabela de administradores —
            não existe mais conta de admin guardada neste aparelho.
          </p>
          {erro && <div className="erro" role="alert">{erro}</div>}
          <div className="campo">
            <label htmlFor="admin-login-usuario">E-mail do administrador (conta ParaLelo)</label>
            <input id="admin-login-usuario" name="paralelo-admin-email" type="email" placeholder="seu e-mail da conta ParaLelo" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} onKeyDown={(e) => { if (e.key === 'Enter') void entrar(); }} />
          </div>
          <div className="campo">
            <label htmlFor="admin-login-senha">Senha da conta ParaLelo</label>
            <input
              id="admin-login-senha"
              name="paralelo-admin-senha"
              type={mostrarSenha ? 'text' : 'password'}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="off"
              onKeyDown={(e) => { if (e.key === 'Enter') void entrar(); }}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => void entrar()}>Entrar na área Admin</button>
            <button type="button" className="btn secundario" onClick={() => setMostrarSenha((v) => !v)} aria-pressed={mostrarSenha}>
              {mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
            </button>
            <button type="button" className="btn secundario" onClick={async()=>{const r=await enviarRecuperacaoSenhaBanco(usuario); setAvisoLink(r.mensagem); setErro(null);}}>
              Esqueci minha senha
            </button>
          </div>
          <div className="divisor">ou entre como administrador com a sua conta</div>
          <p className="card-sub">
            Google, Facebook, Instagram (Meta), LinkedIn, X ou link no e-mail: depois de autorizar, você volta
            para cá e o ParaLelo confere se esse usuário é o administrador. Conta nova sem ser
            administrador confirmado não abre o Admin.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('google'); if (e) setErro(e); }}>Google</button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('facebook'); if (e) setErro(e); }}><IconeRede rede="facebook" /> Facebook</button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('facebook'); if (e) setErro(e); }}><IconeRede rede="instagram" /> Instagram (Meta)</button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('linkedin_oidc'); if (e) setErro(e); }}><IconeRede rede="linkedin" /> LinkedIn</button>
            <button type="button" className="btn secundario" onClick={() => { const e = entrarComProvedorBanco('twitter'); if (e) setErro(e); }}><IconeRede rede="x" /> X</button>
            <button
              type="button"
              className="btn secundario"
              onClick={async () => {
                const r = await enviarLinkEmailBanco(usuario);
                if (r.ok) { setAvisoLink(r.mensagem); setErro(null); } else setErro(r.mensagem);
              }}
            >
              Receber link no e-mail acima
            </button>
          </div>
          {avisoLink && <div className="sucesso" role="status" style={{ marginTop: 10 }}>{avisoLink}</div>}
        </div>
      </div>
    );
  }

  const escolherMidiaOficial = async (arquivo: File | undefined, tipo: 'foto' | 'video' | 'ad') => {
    if (!arquivo) return;
    try {
      const dataUrl = await lerArquivoAdmin(arquivo);
      const erroMidia = tipo === 'foto' ? validarFoto(dataUrl) : tipo === 'video' ? validarVideo(dataUrl) : validarAudioAudiodescricao(dataUrl);
      if (erroMidia) { setOficialMsg(erroMidia); return; }
      if (tipo === 'foto') { setOficialFoto(dataUrl); setOficialVideo(undefined); }
      if (tipo === 'video') { setOficialVideo(dataUrl); setOficialFoto(undefined); }
      if (tipo === 'ad') setOficialAdAudio(dataUrl);
      setOficialMsg(null);
    } catch { setOficialMsg('Não consegui ler o arquivo. Tente outro.'); }
  };
  const publicarOficial = () => {
    if (!props.onCriarPostOficial) { setOficialMsg('Post oficial indisponível nesta tela.'); return; }
    let adCues: Post['adCues'];
    if (oficialVideo && oficialAdTexto.trim()) {
      const analise = analisarCuesAudiodescricao(oficialAdTexto);
      if (analise.erro) { setOficialMsg(analise.erro); return; }
      adCues = analise.cues.length ? analise.cues : undefined;
    }
    const msg = props.onCriarPostOficial({
      texto: oficialTexto, cor: 'verde', comunidade: null,
      foto: oficialFoto, fotoDescricao: oficialFoto || oficialVideo ? oficialDescricao : undefined,
      video: oficialVideo, adCues, adAudio: oficialVideo ? oficialAdAudio : undefined,
      visibilidade: 'publico',
    });
    if (msg) { setOficialMsg(msg); return; }
    setOficialMsg(oficialFoto || oficialVideo
      ? 'Post oficial enviado para verificação. Aprove na fila de moderação abaixo; só aparece depois da aprovação gravada.'
      : 'Post oficial enviado. Confira em Posts abaixo e no feed da conta comum.');
    setOficialTexto(''); setOficialFoto(undefined); setOficialVideo(undefined);
    setOficialDescricao(''); setOficialAdTexto(''); setOficialAdAudio(undefined);
  };
  const criarConviteOficial = async () => {
    if (!props.onCriarConviteLink) { setConviteMsg('Convite oficial indisponível nesta tela.'); return; }
    const msg = await props.onCriarConviteLink(conviteApresentacao);
    setConviteMsg(msg || 'Convite oficial criado. Copie o link abaixo e envie para a pessoa (vale 12 horas).');
    if (!msg) setConviteApresentacao('');
  };

  // ---------- painel ----------
  return (
    <div>
      <div className="card">
        <h2>Área Admin {naoLidos > 0 && <span className="chip" style={{ background: '#c0392b', color: '#fff' }}>{naoLidos} alertas</span>}</h2>
        <p className="card-sub">
          Painel de administração da rede (administrador confirmado) — {denuncias.length} denúncias, {alertas.length} alertas, {acessos.length} acessos registrados, {posts.length} posts, {bloqueados.length} bloqueados.
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="sucesso" role="status">{aviso}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn secundario" onClick={() => setMostrarTroca((v) => !v)}>
            Trocar senha do admin
          </button>
          <button type="button" className="btn secundario" onClick={props.onSairAdmin}>
            Sair da área Admin
          </button>
        </div>
        {mostrarTroca && (
          <div style={{ marginTop: 16, borderTop: '1px solid var(--borda)', paddingTop: 16 }}>
            <div className="campo">
              <label htmlFor="admin-senha-atual">Senha atual</label>
              <input id="admin-senha-atual" type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} autoComplete="current-password" />
            </div>
            <div className="campo">
              <label htmlFor="admin-senha-nova">Senha nova</label>
              <input id="admin-senha-nova" type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} autoComplete="new-password" />
            </div>
            <div className="campo">
              <label htmlFor="admin-senha-nova-confirmar">Confirmar a senha nova</label>
              <input id="admin-senha-nova-confirmar" type="password" value={confirmarNova} onChange={(e) => setConfirmarNova(e.target.value)} autoComplete="new-password" />
            </div>
            <button type="button" className="btn" onClick={() => void trocar()}>Salvar senha nova</button>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Post oficial — ParaLelo · Admin</h2>
        <p className="card-sub">Publica como ParaLelo · Admin, sem perfil de pessoa e sem abrir o feed. Foto/vídeo exige descrição e passa pela moderação abaixo.</p>
        <div className="campo">
          <label htmlFor="oficial-texto">Texto do post oficial</label>
          <textarea id="oficial-texto" value={oficialTexto} onChange={(e) => setOficialTexto(e.target.value)} rows={4} />
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label className="btn secundario pequeno">Foto<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ display: 'none' }} onChange={(e) => void escolherMidiaOficial(e.target.files?.[0], 'foto')} /></label>
          <label className="btn secundario pequeno">Vídeo<input type="file" accept="video/mp4,video/webm,video/ogg,video/quicktime" style={{ display: 'none' }} onChange={(e) => void escolherMidiaOficial(e.target.files?.[0], 'video')} /></label>
          {(oficialFoto || oficialVideo) && <button type="button" className="btn secundario pequeno" onClick={() => { setOficialFoto(undefined); setOficialVideo(undefined); setOficialAdAudio(undefined); }}>Tirar mídia</button>}
        </div>
        {oficialFoto && <img src={oficialFoto} alt={oficialDescricao || 'Foto escolhida para o post oficial'} style={{ maxWidth: '100%', borderRadius: 12, marginTop: 10 }} />}
        {oficialVideo && <video src={oficialVideo} controls style={{ maxWidth: '100%', borderRadius: 12, marginTop: 10 }} aria-label="Vídeo escolhido para o post oficial" />}
        {(oficialFoto || oficialVideo) && (
          <div className="campo" style={{ marginTop: 10 }}>
            <label htmlFor="oficial-descricao">Descrição da foto/vídeo (obrigatória)</label>
            <textarea id="oficial-descricao" value={oficialDescricao} onChange={(e) => setOficialDescricao(e.target.value)} rows={2} />
          </div>
        )}
        {oficialVideo && (
          <>
            <div className="campo">
              <label htmlFor="oficial-ad">Audiodescrição com tempos (opcional, uma linha: 0:05 descrição)</label>
              <textarea id="oficial-ad" value={oficialAdTexto} onChange={(e) => setOficialAdTexto(e.target.value)} rows={3} />
            </div>
            <label className="btn secundario pequeno">Faixa de audiodescrição gravada<input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => void escolherMidiaOficial(e.target.files?.[0], 'ad')} /></label>
            {oficialAdAudio && <audio src={oficialAdAudio} controls aria-label="Pré-visualização da faixa de audiodescrição" style={{ display: 'block', marginTop: 8 }} />}
          </>
        )}
        {oficialMsg && <p role="status" style={{ marginTop: 10 }}>{oficialMsg}</p>}
        <button type="button" className="btn" style={{ marginTop: 12 }} onClick={publicarOficial}>Publicar post oficial</button>
      </div>

      <div className="card">
        <h2>Convite oficial e @ da conta comum</h2>
        <p className="card-sub">Convite sai como ParaLelo · Admin, sem limite de pendentes, vale 12 horas. Para a conta comum separada (ex.: @leandro), reserve o @ para o e-mail dela: ela cria a conta com o convite usando outro @ inicial e reivindica o @ reservado em Perfil. Perfil antigo sem login não é apagado; o @ dele vira arquivo e o histórico fica.</p>
        <div className="campo">
          <label htmlFor="convite-apresentacao">Apresentação do convite</label>
          <input id="convite-apresentacao" type="text" value={conviteApresentacao} onChange={(e) => setConviteApresentacao(e.target.value)} placeholder="Ex.: Convite oficial do ParaLelo" />
        </div>
        <button type="button" className="btn" onClick={() => void criarConviteOficial()}>Criar convite oficial</button>
        {conviteMsg && <p role="status" style={{ marginTop: 10 }}>{conviteMsg}</p>}
        {(props.convitesLink || []).filter((c) => !c.revogado && c.expiraEm > Date.now()).slice(0, 10).map((c) => (
          <div key={c.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo" style={{ wordBreak: 'break-all' }}>{urlConvite(c.token)}</div>
              <div className="lista-item-sub">expira {dataHora(c.expiraEm)} · {c.usos} uso(s)</div>
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => { void navigator.clipboard?.writeText(urlConvite(c.token)).then(() => setConviteMsg('Link copiado.')).catch(() => setConviteMsg('Não consegui copiar; selecione o link e copie.')); }}>Copiar link</button>
            {props.onRevogarConviteLink && <button type="button" className="btn perigo pequeno" onClick={() => void props.onRevogarConviteLink?.(c.id).then((m) => setConviteMsg(m || 'Convite revogado.'))}>Revogar</button>}
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Reservar @ para conta comum</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input type="text" value={handleReserva} onChange={(e) => setHandleReserva(e.target.value)} placeholder="@ desejado" aria-label="@ desejado" style={{ flex: 1, minWidth: 140, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
          <input type="email" value={emailReserva} onChange={(e) => setEmailReserva(e.target.value)} placeholder="E-mail da conta comum (não o do Admin)" aria-label="E-mail da conta comum" style={{ flex: 2, minWidth: 200, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }} />
          <button type="button" className="btn pequeno" onClick={() => void adminReservarHandleBanco(handleReserva, emailReserva).then((r) => setHandleMsg(r.mensagem))}>Reservar @</button>
          <button type="button" className="btn secundario pequeno" onClick={() => void adminLiberarHandleBanco(handleReserva).then((r) => setHandleMsg(r.mensagem))}>Liberar @ de perfil sem login</button>
        </div>
        {handleMsg && <p role="status" style={{ marginTop: 10 }}>{handleMsg}</p>}
      </div>

      <div className="card">
        <h2>Diagnóstico do banco (só Admin)</h2>
        <p className="card-sub">Última falha registrada neste aparelho: post oficial/moderação, sessão, perfil, permissão, SQL, timeout, rede ou banco. Código e mensagem sanitizados; usuário comum só vê aviso simples.</p>
        <button type="button" className="btn secundario pequeno" style={{ marginBottom: 12 }} onClick={() => { setDiagnosticoDirect(lerUltimoDiagnosticoDirect()); setDiagnosticoBanco(lerUltimoDiagnosticoBancoAdmin()); setDiagnosticoStorage(lerUltimoDiagnosticoStorageRedeAdmin()); setDiagnosticoConvite(lerUltimoDiagnosticoConviteAdmin()); }}>
          Atualizar diagnóstico
        </button>
        {diagnosticoBanco ? (
          <p className="card-sub">
            Banco: {diagnosticoBanco.operacao} · {diagnosticoBanco.categoria}
            {diagnosticoBanco.status ? ` · HTTP ${diagnosticoBanco.status}` : ''}
            {diagnosticoBanco.codigo ? ` · código ${diagnosticoBanco.codigo}` : ''}
            {' · '}{new Date(diagnosticoBanco.em).toLocaleString('pt-BR')}
            <br />{diagnosticoBanco.mensagemAdmin}
          </p>
        ) : <p className="card-sub">Nenhum erro de banco registrado neste aparelho.</p>}
        {diagnosticoStorage ? (
          <p className="card-sub">Storage proibido: {diagnosticoStorage.destino} · {diagnosticoStorage.chave} · {new Date(diagnosticoStorage.em).toLocaleString('pt-BR')}<br />{diagnosticoStorage.mensagemAdmin}</p>
        ) : null}
        {diagnosticoConvite ? (
          <p className="card-sub">Convite: {diagnosticoConvite.operacao} · motivo {diagnosticoConvite.motivo}{diagnosticoConvite.donoMascarado ? ` · dono ${diagnosticoConvite.donoMascarado}` : ''}{diagnosticoConvite.expiraEm ? ` · expira ${new Date(diagnosticoConvite.expiraEm).toLocaleString('pt-BR')}` : ''} · {new Date(diagnosticoConvite.em).toLocaleString('pt-BR')}</p>
        ) : null}
        {diagnosticoDirect ? (
          <div className="lista-item-sub">
            {diagnosticoDirect.operacao} · categoria {diagnosticoDirect.categoria}
            {diagnosticoDirect.status ? ` · HTTP ${diagnosticoDirect.status}` : ''}
            {diagnosticoDirect.codigo ? ` · código ${diagnosticoDirect.codigo}` : ''}
            {' · '}{new Date(diagnosticoDirect.em).toLocaleString('pt-BR')}
            <br />{diagnosticoDirect.mensagemAdmin}
          </div>
        ) : (
          <p style={{ color: 'var(--muted)' }}>Nenhuma falha do Direct registrada nesta sessão. Toque em atualizar depois de reproduzir.</p>
        )}
      </div>

      <div className="card">
        <h2>Quadro de números</h2>
        <p className="card-sub">Só números reais — nada inventado.</p>
        <div className="contadores">
          <div className="contador"><b>{numeros.usuariosOnline}</b><span>Usuários online agora</span></div>
          <div className="contador"><b>{numeros.usuariosOffline}</b><span>Usuários offline</span></div>
          <div className="contador"><b>{numeros.usuariosTotal}</b><span>Usuários no total</span></div>
          <div className="contador"><b>{numeros.acessosHoje}</b><span>Acessos hoje</span></div>
          <div className="contador"><b>{numeros.totalPosts}</b><span>Total de posts</span></div>
        </div>
        <h3 style={{ margin: '14px 0 6px' }}>Acessos por dia (últimos 7 dias com acesso)</h3>
        {numeros.acessosPorDia.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum acesso registrado ainda.</p>}
        {numeros.acessosPorDia.map((d) => (
          <div key={d.dia} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{d.dia}</div>
            </div>
            <span className="chip">{d.total} {d.total === 1 ? 'acesso' : 'acessos'}</span>
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Posts por usuário</h3>
        {numeros.postsPorUsuario.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum post ainda.</p>}
        {numeros.postsPorUsuario.map((p) => (
          <div key={p.usuario} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{p.usuario}</div>
            </div>
            <span className="chip">{p.total} {p.total === 1 ? 'post' : 'posts'}</span>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Total da rede</h2>
        <p className="card-sub">Os totais gerais da rede inteira, num só lugar.</p>
        <p className="card-sub">Toque em Usuários, Posts, Comentários ou Acessos para ver quem são, direto do banco.</p>
        <div className="contadores">
          <button type="button" className="contador" onClick={() => void abrirDetalheTotal('usuarios')} aria-label="Ver usuários da rede"><b>{usuariosRede.length || totais.usuarios}</b><span>Usuários</span></button>
          <button type="button" className="contador" onClick={() => void abrirDetalheTotal('posts')} aria-label="Ver posts da rede"><b>{totaisBanco ? totaisBanco.posts.length : totais.posts}</b><span>Posts</span></button>
          <button type="button" className="contador" onClick={() => void abrirDetalheTotal('comentarios')} aria-label="Ver comentários da rede"><b>{totaisBanco ? totaisBanco.comentarios.length : totais.comentarios}</b><span>Comentários</span></button>
          <button type="button" className="contador" onClick={() => void abrirDetalheTotal('acessos')} aria-label="Ver acessos da rede"><b>{totaisBanco ? totaisBanco.acessos.length : totais.acessos}</b><span>Acessos</span></button>
          <div className="contador"><b>{totais.amigos}</b><span>Amigos</span></div>
          <div className="contador"><b>{totais.familiares}</b><span>Familiares</span></div>
          <div className="contador"><b>{totais.comunidades}</b><span>Comunidades</span></div>
          <div className="contador"><b>{totais.denuncias}</b><span>Denúncias</span></div>
        </div>
      </div>

      {detalheTotal && (
        <div className="card">
          <h2>{detalheTotal === 'usuarios' ? 'Usuários da rede' : detalheTotal === 'posts' ? 'Posts da rede' : detalheTotal === 'comentarios' ? 'Comentários da rede' : 'Acessos da rede'}</h2>
          <button type="button" className="btn secundario pequeno" onClick={() => setDetalheTotal(null)} style={{marginBottom:10}}>Fechar lista</button>
          {detalheTotal === 'usuarios' && (usuariosRede.length === 0 ? <p style={{color:'var(--muted)'}}>Nenhum usuário carregado ainda.</p> : usuariosRede.map((u) => (
            <div key={u.id} className="lista-item"><div className="lista-item-corpo">
              <span className="lista-item-titulo">{u.nome}{u.usuario ? ` · ${u.usuario}` : ''}</span>
              <div className="lista-item-sub">{u.tipoConta} · {u.perfilExiste ? 'perfil no banco' : 'login sem perfil'} · {u.postagensBanco} postagens{u.criadoEm ? ` · desde ${new Date(u.criadoEm).toLocaleDateString('pt-BR')}` : ''}</div>
            </div></div>
          )))}
          {detalheTotal === 'posts' && (!totaisBanco ? <p>Carregando posts do banco…</p> : totaisBanco.posts.length === 0 ? <p style={{color:'var(--muted)'}}>Nenhum post no banco ainda.</p> : totaisBanco.posts.map((x) => (
            <div key={x.id} className="lista-item"><div className="lista-item-corpo">
              <div className="lista-item-titulo">“{x.texto || '(sem texto)'}”</div>
              <div className="lista-item-sub">por {x.autor} · {x.visibilidade} · {x.criadoEm ? new Date(x.criadoEm).toLocaleString('pt-BR') : ''}</div>
            </div></div>
          )))}
          {detalheTotal === 'comentarios' && (!totaisBanco ? <p>Carregando comentários do banco…</p> : totaisBanco.comentarios.length === 0 ? <p style={{color:'var(--muted)'}}>Nenhum comentário no banco ainda.</p> : totaisBanco.comentarios.map((x) => (
            <div key={x.id} className="lista-item"><div className="lista-item-corpo">
              <div className="lista-item-titulo">“{x.texto}”</div>
              <div className="lista-item-sub">por {x.autor}{x.postTexto ? ` · no post “${x.postTexto.slice(0,60)}”` : ''} · {x.criadoEm ? new Date(x.criadoEm).toLocaleString('pt-BR') : ''}</div>
            </div></div>
          )))}
          {detalheTotal === 'acessos' && (!totaisBanco ? <p>Carregando acessos do banco…</p> : totaisBanco.acessos.length === 0 ? <p style={{color:'var(--muted)'}}>Nenhum acesso no banco ainda.</p> : totaisBanco.acessos.map((x) => (
            <div key={x.id} className="lista-item"><div className="lista-item-corpo">
              <div className="lista-item-titulo">{x.usuario}</div>
              <div className="lista-item-sub">{x.acao} · {x.criadoEm ? new Date(x.criadoEm).toLocaleString('pt-BR') : ''}</div>
            </div></div>
          )))}
        </div>
      )}

      <div className="card">
        <h2>Comemorações — marcos de 100 usuários</h2>
        <p className="card-sub">A cada 100 usuários, o app comemora uma vez: “Parabéns! Evoluindo — mais 100 usuários!”.</p>
        {marcos.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhuma marca de 100 usuários atingida ainda.</p>}
        {marcos.map((m) => (
          <div key={m.marco} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">🎉 Parabéns! Evoluindo — mais {m.marco} usuários!</div>
              <div className="lista-item-sub">{dataHora(m.criadoEm)}</div>
            </div>
          </div>
        ))}
      </div>

      {alertasHater.length > 0 && (
        <div className="card" style={{ border: '2px solid #c0392b' }}>
          <h2 style={{ color: '#c0392b' }}>⚠ Alertas de hater — ódio / perseguição ({alertasHater.length})</h2>
          <p className="card-sub">Denúncias com motivo ódio/perseguição. Resolva na fila de denúncias abaixo.</p>
          {alertasHater.map((a) => (
            <div key={a.id} className="lista-item">
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{a.texto}</div>
                <div className="lista-item-sub">{dataHora(a.criadoEm)}{a.lido ? ' · lido' : ' · não lido'}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      
      <div className="card">
        <h2>Moderação de fotos e vídeos</h2>
        <p className="card-sub">Foto/vídeo retido não está no ar. Aprove só o que pode publicar; rejeitar remove e registra reincidência. Dúvida clínica fica aqui para decisão humana.</p>
        {(() => {
          const itens: { tipo: 'post'|'momento'|'topico'|'grupo'|'perfil'|'mural'; id: string; grupoId?: string; titulo: string; foto?: string; video?: string; motivo: string }[] = [];
          posts.filter((x) => x.moderacao?.status === 'retido').forEach((x) => itens.push({ tipo: 'post', id: x.id, titulo: `Post de ${x.autor || 'usuário'}: ${x.fotoDescricao || x.texto}${x.adCues?.length || x.adAudio ? ` · audiodescrição: ${(x.adCues || []).map((c) => c.texto).join(' | ') || 'faixa gravada'}` : ''}`, foto: x.foto, video: x.video, motivo: x.moderacao!.motivo }));
          (props.momentos || []).filter((x) => x.moderacao?.status === 'retido').forEach((x) => itens.push({ tipo: 'momento', id: x.id, titulo: `Momento: ${x.fotoDescricao || x.texto || 'vídeo'}`, foto: x.foto, video: x.video, motivo: x.moderacao!.motivo }));
          (props.topicos || []).filter((x) => x.moderacao?.status === 'retido').forEach((x) => itens.push({ tipo: 'topico', id: x.id, titulo: `Fórum/comunidade: ${x.titulo}`, foto: x.foto, motivo: x.moderacao!.motivo }));
          (props.grupos || []).forEach((g) => g.publicacoes.filter((pub) => pub.moderacao?.status === 'retido').forEach((pub) => itens.push({ tipo: 'grupo', id: pub.id, grupoId: g.id, titulo: `Canal/comunidade ${g.nome}: ${pub.titulo || pub.texto}`, video: pub.url, motivo: pub.moderacao!.motivo })));
          (props.muralRetidos || []).forEach((x) => itens.push({ tipo: 'mural', id: x.id, titulo: `Mural de ${x.autor}: ${x.fotoDescricao || x.titulo || x.texto}`, foto: x.foto, motivo: 'moderacao-banco' }));
          if (props.perfilFotoModeracao) itens.push({ tipo: 'perfil', id: 'perfil', titulo: 'Foto de perfil/profissional', foto: props.perfilFotoModeracao.foto, motivo: props.perfilFotoModeracao.motivo });
          if (!itens.length) return <p style={{ color: 'var(--muted)' }}>Nenhuma foto/vídeo aguardando moderação.</p>;
          return itens.map((item) => (
            <div key={`${item.tipo}-${item.id}`} className="lista-item">
              <div className="lista-item-titulo">{item.titulo}</div>
              <div className="lista-item-sub">Motivo da retenção: {item.motivo}</div>
              {item.foto && <img src={item.foto} alt="Foto retida para moderação" style={{ maxWidth: 240, borderRadius: 12 }} />}
              {item.video && <video src={item.video} controls playsInline style={{ maxWidth: 320, borderRadius: 12 }} aria-label="Vídeo retido para moderação" />}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button type="button" className="btn pequeno" onClick={() => props.onModerarMidia?.(item.tipo, item.id, 'aprovar', item.grupoId)}>Aprovar e publicar</button>
                <button type="button" className="btn perigo pequeno" onClick={() => props.onModerarMidia?.(item.tipo, item.id, 'rejeitar', item.grupoId)}>Rejeitar e remover</button>
              </div>
            </div>
          ));
        })()}
      </div>

<div className="card">
        <h2>Alertas ({alertas.length})</h2>
        {naoLidos > 0 && (
          <button type="button" className="btn secundario pequeno" style={{ marginBottom: 12 }} onClick={props.onMarcarAlertasLidos}>
            Marcar todos como lidos
          </button>
        )}
        {alertas.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum alerta. Denúncias e menções de perseguição aparecem aqui.</p>}
        {outrosAlertas.map((a) => (
          <div key={a.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{a.texto}</div>
              <div className="lista-item-sub">
                {a.tipo === 'denuncia' ? 'Denúncia' : a.tipo === 'perseguicao' ? 'Perseguição' : a.tipo === 'empresa' ? 'Empresa aguardando validação' : 'Acesso'} · {dataHora(a.criadoEm)}{a.lido ? ' · lido' : ' · não lido'}
              </div>
            </div>
          </div>
        ))}
      </div>



      <div className="card">
        <h2>Logins e usuários da rede ({usuariosRede.length || (erroUsuariosRede ? 'não carregou' : 0)})</h2>
        <p className="card-sub">
          Login, perfil, visibilidade, aceite e postagens separados — inclusive invisíveis, legados e
          login sem perfil completo. Só o Admin vê esta lista. Busca pública continua só para quem marcou "Ficar visível na rede".
          Administrador canônico: somente {EMAIL_ADMIN_CANONICO} (public.admins); outra conta não abre Admin.
        </p>
        <div className="campo">
          <label htmlFor="admin-buscar-usuario-rede">Buscar usuário por nome ou @</label>
          <input
            id="admin-buscar-usuario-rede"
            type="search"
            value={buscaUsuarioRede}
            onChange={(e) => setBuscaUsuarioRede(e.target.value)}
            placeholder="Ex.: Tanko"
          />
        </div>
        <button type="button" className="btn secundario pequeno" style={{ marginBottom: 12 }} onClick={() => void carregarUsuariosRede()}>
          Atualizar usuários da rede
        </button>
        {erroUsuariosRede && <div className="aviso" role="status">{erroUsuariosRede}</div>}
        {filtrarUsuariosAdmin(usuariosRede, buscaUsuarioRede).length === 0 && (
          <p style={{ color: 'var(--muted)' }}>
            Nenhum usuário com esse nome/@ no ParaLelo. Se a pessoa só entrou pelo Google e nunca completou
            o cadastro, ela pode estar sem perfil no ParaLelo — peça para reabrir o link de convite e concluir.
          </p>
        )}
        {filtrarUsuariosAdmin(usuariosRede, buscaUsuarioRede).map((u) => (
          <div key={u.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{u.nome}{u.usuario ? ` · ${u.usuario}` : ''}</div>
              <div className="lista-item-sub">
                {u.loginExiste ? 'login existe' : 'login não listado'} · {u.perfilExiste ? 'perfil na rede' : 'perfil incompleto'}
                {' · '}{u.tipoConta}
                {u.tipoConta === 'empresarial' && u.statusEmpresa ? ` · validação: ${u.statusEmpresa}` : ''}
                {' · '}{ROTULO_SELO_VISIBILIDADE[seloVisibilidade(u.visivelNaRede)]}
                {' · '}{u.temAceiteConvite ? 'aceite registrado' : 'sem aceite registrado'}
                {' · '}{u.postagensBanco} postagem(ns) gravada(s) · {u.amigosBanco || 0} amigo(s) · {u.comunidadesBanco || 0} comunidade(s)
                {u.emailMascarado ? ` · ${u.emailMascarado}` : ''}
                {u.ultimoLoginEm ? ` · último login ${new Date(u.ultimoLoginEm).toLocaleString('pt-BR')}` : ''}
              </div>
              <button type="button" className="btn secundario pequeno" onClick={() => setUsuarioSelecionado(usuarioSelecionado === u.id ? null : u.id)}>
                {usuarioSelecionado === u.id ? 'Fechar detalhe' : 'Carregar detalhe'}
              </button>
              {usuarioSelecionado === u.id && (
                <div className="aviso" role="status" style={{ marginTop: 8 }}>
                  {u.perfilExiste
                    ? `Registro real carregado: ${u.nome}, ${seloVisibilidade(u.visivelNaRede)}, ${u.postagensBanco} postagem(ns) gravada(s) · {u.amigosBanco || 0} amigo(s) · {u.comunidadesBanco || 0} comunidade(s), aceite ${u.temAceiteConvite ? 'registrado' : 'não registrado'}. Nada foi zerado.`
                    : 'Login existe, perfil incompleto. Ação: peça para a pessoa reabrir o link de convite, completar o cadastro e marcar Ficar visível na rede. Nada foi apagado nem zerado.'}
                </div>
              )}
            </div>
            <span className="chip">{seloVisibilidade(u.visivelNaRede) === 'visivel' ? 'Visível' : seloVisibilidade(u.visivelNaRede) === 'invisivel' ? 'Invisível' : 'Legado'}</span>
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Convites e aceites recentes (de qual identidade saiu)</h3>
        {convitesRede.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum convite registrado ainda.</p>}
        {convitesRede.slice(0, 30).map((c, i) => (
          <div key={i} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                {c.estado === 'aceito' ? `Aceito por ${c.convidadoNome || c.convidadoUsuario || 'convidado'}` : c.estado === 'recusado' ? 'Recusado pelo convidado' : c.estado === 'expirado' ? 'Expirado e cancelado automaticamente' : c.estado === 'revogado' ? 'Revogado por quem convidou' : 'Aguardando aceite'}
              </div>
              <div className="lista-item-sub">
                Convite de {c.donoMascarado}
                {c.criadoEm ? ` · criado em ${new Date(c.criadoEm).toLocaleString('pt-BR')}` : ''}
                {c.expiraEm ? ` · expira em ${new Date(c.expiraEm).toLocaleString('pt-BR')}` : ''}
              </div>
            </div>
            <span className="chip">{c.estado === 'aceito' ? 'Aceito' : c.estado === 'recusado' ? 'Recusado' : c.estado === 'expirado' ? 'Expirado/cancelado' : c.estado === 'revogado' ? 'Revogado' : 'Pendente'}</span>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Empresas aguardando validação ({empresasPendentesBanco.length + (empresaLocalPendente ? 1 : 0)} pendentes)</h2>
        <p className="card-sub">
          Conta empresarial/clínica abre sem convite, mas só usa a rede depois que você, administrador,
          confere a veracidade dos dados e aprova. Rejeitar exige motivo, para a empresa corrigir e reenviar.
        </p>
        <button type="button" className="btn secundario pequeno" style={{ marginBottom: 12 }} onClick={props.onAtualizarEmpresasBanco}>
          Atualizar fila de validação
        </button>
        {props.erroEmpresasBanco && <div className="aviso" role="status">{props.erroEmpresasBanco}</div>}
        {!props.perfilEmpresarial && props.empresasBanco.length === 0 && !props.erroEmpresasBanco && (
          <p style={{ color: 'var(--muted)' }}>Nenhuma conta empresarial aguardando validação.</p>
        )}
        {props.perfilEmpresarial && (
          <div className="lista-item" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                🏥 {props.perfilEmpresarial.nome} ({props.perfilEmpresarial.usuario}) — neste aparelho
                {statusEmpresaLocal === 'pendente' && ' · ⏳ Aguardando sua validação'}
                {statusEmpresaLocal === 'aprovada' && ' · ✓ Aprovada — uso liberado'}
                {statusEmpresaLocal === 'rejeitada' && ' · ✗ Rejeitada'}
              </div>
              {dadosEmpresaTexto(props.perfilEmpresarial.empresa)}
              {props.perfilEmpresarial.validacaoEmpresa?.motivoRejeicao && (
                <div className="lista-item-sub">Motivo da rejeição: {props.perfilEmpresarial.validacaoEmpresa.motivoRejeicao}</div>
              )}
            </div>
            {statusEmpresaLocal === 'pendente' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  value={motivoEmpresa}
                  onChange={(e) => setMotivoEmpresa(e.target.value)}
                  placeholder="Motivo (obrigatório para rejeitar)"
                  aria-label="Motivo da rejeição da empresa deste aparelho"
                  style={{ minWidth: 220, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
                />
                <button type="button" className="btn pequeno" onClick={() => resolverEmpresaLocal('aprovar')}>
                  Aprovar — liberar uso
                </button>
                <button type="button" className="btn perigo pequeno" onClick={() => resolverEmpresaLocal('rejeitar')}>
                  Rejeitar
                </button>
              </div>
            )}
          </div>
        )}
        {props.empresasBanco.map((e) => (
          <div key={e.id} className="lista-item" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                🏥 {e.nome}{e.usuario ? ` (${e.usuario})` : ''} — no ParaLelo
                {e.validacao.status === 'pendente' && ' · ⏳ Aguardando sua validação'}
                {e.validacao.status === 'aprovada' && ' · ✓ Aprovada — uso liberado'}
                {e.validacao.status === 'rejeitada' && ' · ✗ Rejeitada'}
              </div>
              {dadosEmpresaTexto(e.empresa)}
              {e.validacao.motivoRejeicao && (
                <div className="lista-item-sub">Motivo da rejeição: {e.validacao.motivoRejeicao}</div>
              )}
            </div>
            {e.validacao.status === 'pendente' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  value={motivosBanco[e.id] || ''}
                  onChange={(ev) => setMotivosBanco((atual) => ({ ...atual, [e.id]: ev.target.value }))}
                  placeholder="Motivo (obrigatório para rejeitar)"
                  aria-label={`Motivo da rejeição de ${e.nome}`}
                  style={{ minWidth: 220, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
                />
                <button type="button" className="btn pequeno" onClick={() => void resolverEmpresaBanco(e, 'aprovar')}>
                  Aprovar — liberar uso
                </button>
                <button type="button" className="btn perigo pequeno" onClick={() => void resolverEmpresaBanco(e, 'rejeitar')}>
                  Rejeitar
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Laudos para validar ({laudo && laudo.status === 'pendente' ? 1 : 0} pendente)</h2>
        <p className="card-sub">
          O laudo médico só aparece aqui (admin) e para a própria pessoa — nunca é público.
          Aprovado, a pessoa ganha o selo ✓ Verificado ao lado do nome.
        </p>
        {!laudo && <p style={{ color: 'var(--muted)' }}>Nenhum laudo anexado ainda.</p>}
        {laudo && (
          <div className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{laudo.nomeArquivo}</div>
              <div className="lista-item-sub">
                {laudo.tipo === 'application/pdf' ? 'PDF' : 'Imagem'} · enviado em {dataHora(laudo.criadoEm)}
                {laudo.status === 'pendente' && ' · ⏳ Aguardando validação'}
                {laudo.status === 'aprovado' && ' · ✓ Aprovado'}
                {laudo.status === 'rejeitado' && ' · ✗ Rejeitado'}
                {laudo.resolvidoEm ? ` · resolvido em ${dataHora(laudo.resolvidoEm)}` : ''}
              </div>
            </div>
            <a href={laudo.dados} target="_blank" rel="noreferrer" className="btn secundario pequeno">
              Ver laudo ↗
            </a>
            {laudo.status === 'pendente' && (
              <>
                <button type="button" className="btn pequeno" onClick={() => props.onResolverLaudo('aprovar')}>
                  Aprovar — dar Verificado
                </button>
                <button type="button" className="btn perigo pequeno" onClick={() => props.onResolverLaudo('rejeitar')}>
                  Rejeitar
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Fila de denúncias ({pendentes.length} pendentes)</h2>
        {pendentes.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhuma denúncia pendente.</p>}
        {pendentes.map((d) => (
          <div key={d.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">
                {d.alvoTipo === 'post' ? 'Post' : d.alvoTipo === 'comentario' ? 'Comentário' : 'Usuário'} — {ROTULOS_MOTIVO_DENUNCIA[d.motivo]}
              </div>
              <div className="lista-item-sub">“{d.alvoTexto}”{d.detalhe ? ` · ${d.detalhe}` : ''}</div>
              <div className="lista-item-sub">{dataHora(d.criadoEm)}</div>
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => props.onResolver(d.id, 'manter')}>
              Manter
            </button>
            <button type="button" className="btn pequeno" onClick={() => props.onResolver(d.id, 'apagar')}>
              Apagar conteúdo
            </button>
            <button type="button" className="btn perigo pequeno" onClick={() => props.onResolver(d.id, 'bloquear')}>
              Bloquear usuário
            </button>
          </div>
        ))}
        {resolvidas.length > 0 && (
          <>
            <h3 style={{ margin: '18px 0 6px' }}>Resolvidas ({resolvidas.length})</h3>
            {resolvidas.map((d) => (
              <div key={d.id} className="lista-item">
                <div className="lista-item-corpo">
                  <div className="lista-item-titulo">“{d.alvoTexto}”</div>
                  <div className="lista-item-sub">
                    {ROTULOS_MOTIVO_DENUNCIA[d.motivo]} · {ROTULO_STATUS_DENUNCIA[d.status]} · {dataHora(d.criadoEm)}
                  </div>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="card">
        <h2>Bloquear usuário</h2>
        <h3 style={{ margin: '10px 0 6px' }}>Bloquear alguém</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            value={bloquearNome}
            onChange={(e) => setBloquearNome(e.target.value)}
            placeholder="Nome de quem bloquear"
            aria-label="Nome de quem bloquear"
            style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
          />
          <input
            type="text"
            value={bloquearMotivo}
            onChange={(e) => setBloquearMotivo(e.target.value)}
            placeholder="Motivo (opcional)"
            aria-label="Motivo do bloqueio"
            style={{ flex: 1, minWidth: 160, border: '1.5px solid var(--borda-forte)', borderRadius: 12, padding: '10px 12px' }}
          />
          <button type="button" className="btn pequeno" onClick={bloquear}>Bloquear</button>
        </div>
      </div>

      <div className="card">
        <h2>Posts ({posts.length})</h2>
        {posts.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum post.</p>}
        {posts.map((p) => (
          <div key={p.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo" style={{ fontWeight: 600 }}>“{p.texto}”</div>
              <div className="lista-item-sub">{dataHora(p.criadoEm)} · {p.comentarios.length} comentários</div>
            </div>
            <button type="button" className="btn perigo pequeno" onClick={() => props.onApagarPost(p.id)}>
              Apagar post
            </button>
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Comentários ({comentarios.length})</h3>
        {comentarios.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum comentário.</p>}
        {comentarios.map(({ postId, postTexto, comentario }) => (
          <div key={comentario.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo" style={{ fontWeight: 600 }}>“{comentario.texto}”</div>
              <div className="lista-item-sub">No post “{postTexto.slice(0, 60)}” · {dataHora(comentario.criadoEm)}</div>
            </div>
            <button type="button" className="btn perigo pequeno" onClick={() => props.onApagarComentario(postId, comentario.id)}>
              Apagar comentário
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Bloqueios ({bloqueados.length})</h2>
        {ultimoBloqueio && (
          <button type="button" className="btn secundario" style={{ marginBottom: 12 }} onClick={props.onDesfazerBloqueio}>
            ↩ Desfazer bloqueio de {ultimoBloqueio}
          </button>
        )}
        {bloqueados.length === 0 && <p style={{ color: 'var(--muted)' }}>Ninguém bloqueado.</p>}
        {bloqueados.map((b) => (
          <div key={b.usuario} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{b.usuario}</div>
              <div className="lista-item-sub">{b.motivo} · {dataHora(b.criadoEm)}</div>
            </div>
            <button type="button" className="btn pequeno" onClick={() => props.onDesbloquear(b.usuario)}>
              Desbloquear
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Convites e histórico</h2>
        <h3 style={{ margin: '10px 0 6px' }}>Convites ({convites.length})</h3>
        {convites.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum convite.</p>}
        {convites.map((c) => (
          <div key={c.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{c.nome}</div>
              <div className="lista-item-sub">
                {c.direcao === 'enviado' ? 'Enviado' : 'Recebido'} · {c.status} · {dataHora(c.criadoEm)}
                {c.encontro ? ` · 📍 ${c.encontro.data} ${c.encontro.hora} — ${c.encontro.lugar}` : ''}
              </div>
            </div>
            {c.direcao === 'enviado' && c.status === 'pendente' && (
              <button type="button" className="btn secundario pequeno" onClick={() => props.onCancelarConvite(c.id)}>
                Cancelar
              </button>
            )}
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Histórico de convites ({historico.length})</h3>
        {historico.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum evento registrado.</p>}
        {historico.map((e) => (
          <div key={e.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{e.tipo} — {e.nome}</div>
              <div className="lista-item-sub">{dataHora(e.criadoEm)}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Registro de acessos ({acessos.length})</h2>
        <p className="card-sub">Quem acessou a rede, quando — registro local deste aparelho.</p>
        {acessos.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum acesso registrado ainda.</p>}
        {acessos.map((a) => (
          <div key={a.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{a.usuario}</div>
              <div className="lista-item-sub">{a.acao} · {dataHora(a.criadoEm)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
