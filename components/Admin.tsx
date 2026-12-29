// Área Admin — painel simples e direto, SÓ para o Leandro administrar a
// rede. Sem voz, sem leitura em voz alta, sem animações: só o painel,
// com monitoramento completo num só lugar — alertas, fila de denúncias,
// acessos, usuários, posts, comentários, bloqueios, convites e histórico.
// A conta do admin é criada por ELE no primeiro acesso (sem senha
// padrão, sem senha no código; guarda só o hash, local).
import { useEffect, useState } from 'react';
import type {
  AlertaAdmin,
  Amigo,
  ContaAdmin,
  ConviteAmizade,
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
import { precisaTrocarSenhaAdmin } from '../lib/auth';
import type { Perfil } from '../lib/types';
import type { EmpresaBanco } from '../lib/banco';
import { statusValidacaoEmpresa } from '../lib/cadastro';

interface Props {
  admin: ContaAdmin | null;
  autenticado: boolean;
  alertas: AlertaAdmin[];
  denuncias: Denuncia[];
  acessos: RegistroAcesso[];
  bloqueados: UsuarioBloqueado[];
  posts: Post[];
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
  // empresasBanco = fila gravada no banco (outros aparelhos).
  perfilEmpresarial: Perfil | null;
  onResolverValidacaoEmpresa: (decisao: 'aprovar' | 'rejeitar', motivo: string) => string | null;
  empresasBanco: EmpresaBanco[];
  erroEmpresasBanco: string | null;
  onAtualizarEmpresasBanco: () => void;
  onResolverValidacaoBanco: (empresa: EmpresaBanco, decisao: 'aprovar' | 'rejeitar', motivo: string) => Promise<string>;
  onCriarAdmin: (input: { usuario: string; senha: string; confirmar: string }) => Promise<string | null>;
  onLoginAdmin: (usuario: string, senha: string) => Promise<string | null>;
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
    admin,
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

  // Login do admin: o usuário criado NESTE aparelho já vem preenchido
  // (a conta do admin é local, por aparelho/navegador) — ele só digita
  // a senha. Sem isso, usuário esquecido/diferente = 'não dá' sem pista.
  const [usuario, setUsuario] = useState(admin?.usuario ?? '');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mostrarTroca, setMostrarTroca] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNova, setConfirmarNova] = useState('');
  const [motivoEmpresa, setMotivoEmpresa] = useState('');
  const [motivosBanco, setMotivosBanco] = useState<Record<string, string>>({});
  const [bloquearNome, setBloquearNome] = useState('');
  const [bloquearMotivo, setBloquearMotivo] = useState('');

  useEffect(() => {
    if (admin && !usuario) setUsuario(admin.usuario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin]);

  const naoLidos = alertas.filter((a) => !a.lido).length;
  const alertasHater = alertas.filter((a) => a.tipo === 'hater');
  const outrosAlertas = alertas.filter((a) => a.tipo !== 'hater');
  const pendentes = denuncias.filter((d) => d.status === 'pendente');
  const resolvidas = denuncias.filter((d) => d.status !== 'pendente');
  const comentarios = posts.flatMap((p) =>
    p.comentarios.map((c) => ({ postId: p.id, postTexto: p.texto, comentario: c })),
  );

  const criar = async () => {
    const msg = await props.onCriarAdmin({ usuario, senha, confirmar });
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setUsuario('');
    setSenha('');
    setConfirmar('');
    setAviso('Conta do admin criada. Guarde bem a sua senha — só você sabe ela.');
  };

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

  // ---------- sem conta de admin: criação (primeiro acesso) ----------
  if (!admin) {
    return (
      <div>
        <div className="card">
          <h2>Área Admin — criar acesso</h2>
          <p className="card-sub">
            Esta área é só do Leandro. Não existe senha padrão: crie agora o usuário e a senha do admin.
            A senha fica guardada só neste aparelho, com hash — ninguém vê ela, nem vai para o repositório.
          </p>
          {erro && <div className="erro" role="alert">{erro}</div>}
          {aviso && <div className="sucesso" role="status">{aviso}</div>}
          <div className="campo">
            <label htmlFor="admin-usuario">Usuário do admin</label>
            <input id="admin-usuario" name="paralelo-admin-novo-usuario" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="Ex.: leandro-admin" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <div className="campo">
            <label htmlFor="admin-senha">Senha do admin</label>
            <input id="admin-senha" name="paralelo-admin-nova-senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="No mínimo 4 caracteres" autoComplete="off" />
          </div>
          <div className="campo">
            <label htmlFor="admin-confirmar">Confirmar a senha</label>
            <input id="admin-confirmar" name="paralelo-admin-confirmar-senha" type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="Digite a senha de novo" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') void criar(); }} />
          </div>
          <button type="button" className="btn" onClick={() => void criar()}>Criar acesso do admin</button>
        </div>
      </div>
    );
  }

  // ---------- login do admin ----------
  if (!autenticado) {
    return (
      <div>
        <div className="card">
          <h2>Área Admin — login</h2>
          <p className="card-sub">
            Só o Leandro entra aqui. A conta do admin fica guardada <strong>neste aparelho</strong>:
            o usuário que você criou aqui já está preenchido abaixo — é só digitar a senha do admin
            (não é a senha do seu perfil da rede).
          </p>
          {erro && <div className="erro" role="alert">{erro} Confira se a senha é a do admin deste aparelho — use “Mostrar senha” para ver o que digitou.</div>}
          <div className="campo">
            <label htmlFor="admin-login-usuario">Usuário do admin (criado neste aparelho)</label>
            <input id="admin-login-usuario" name="paralelo-admin-usuario" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} onKeyDown={(e) => { if (e.key === 'Enter') void entrar(); }} />
          </div>
          <div className="campo">
            <label htmlFor="admin-login-senha">Senha do admin</label>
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
          </div>
        </div>
      </div>
    );
  }

  // ---------- painel ----------
  const precisaTrocar = precisaTrocarSenhaAdmin(admin);
  return (
    <div>
      <div className="card">
        <h2>Área Admin {naoLidos > 0 && <span className="chip" style={{ background: '#c0392b', color: '#fff' }}>{naoLidos} alertas</span>}</h2>
        <p className="card-sub">
          Painel de administração da rede — {denuncias.length} denúncias, {alertas.length} alertas, {acessos.length} acessos registrados, {posts.length} posts, {amigos.length + familiares.length} pessoas, {bloqueados.length} bloqueados.
        </p>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="sucesso" role="status">{aviso}</div>}
        {precisaTrocar && (
          <div className="aviso">
            <strong>Lembrete mensal:</strong> já faz mais de 30 dias desde a última troca da senha do admin.
            Troque a senha todo mês, em “Trocar senha do admin” no fim desta página.
          </div>
        )}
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
        <h2>Quadro de números</h2>
        <p className="card-sub">Só números reais, dos registros locais — nada inventado.</p>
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
        <div className="contadores">
          <div className="contador"><b>{totais.usuarios}</b><span>Usuários</span></div>
          <div className="contador"><b>{totais.posts}</b><span>Posts</span></div>
          <div className="contador"><b>{totais.comentarios}</b><span>Comentários</span></div>
          <div className="contador"><b>{totais.acessos}</b><span>Acessos</span></div>
          <div className="contador"><b>{totais.amigos}</b><span>Amigos</span></div>
          <div className="contador"><b>{totais.familiares}</b><span>Familiares</span></div>
          <div className="contador"><b>{totais.comunidades}</b><span>Comunidades</span></div>
          <div className="contador"><b>{totais.denuncias}</b><span>Denúncias</span></div>
        </div>
      </div>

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
        <h2>Empresas aguardando validação ({empresasPendentesBanco.length + (empresaLocalPendente ? 1 : 0)} pendentes)</h2>
        <p className="card-sub">
          Conta empresarial/clínica abre sem convite, mas só usa a rede depois que você, administrador,
          confere a veracidade dos dados e aprova. Rejeitar exige motivo, para a empresa corrigir e reenviar.
        </p>
        <button type="button" className="btn secundario pequeno" style={{ marginBottom: 12 }} onClick={props.onAtualizarEmpresasBanco}>
          Atualizar fila do banco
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
                🏥 {e.nome}{e.usuario ? ` (${e.usuario})` : ''} — no banco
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
        <h2>Usuários — pessoas da rede</h2>
        <h3 style={{ margin: '10px 0 6px' }}>Amigos ({amigos.length})</h3>
        {amigos.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum amigo.</p>}
        {amigos.map((a) => (
          <div key={a.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{a.nome}</div>
              {a.lugar && <div className="lista-item-sub">📍 {a.lugar}</div>}
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => props.onBloquear(a.nome, 'Bloqueado pelo admin')}>
              Bloquear
            </button>
            <button type="button" className="btn perigo pequeno" onClick={() => props.onRemoverPessoa('amigo', a.id)}>
              Remover
            </button>
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Familiares ({familiares.length})</h3>
        {familiares.length === 0 && <p style={{ color: 'var(--muted)' }}>Nenhum familiar.</p>}
        {familiares.map((f) => (
          <div key={f.id} className="lista-item">
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{f.nome}</div>
              <div className="lista-item-sub">{f.parentesco}{f.lugar ? ` · 📍 ${f.lugar}` : ''}</div>
            </div>
            <button type="button" className="btn secundario pequeno" onClick={() => props.onBloquear(f.nome, 'Bloqueado pelo admin')}>
              Bloquear
            </button>
            <button type="button" className="btn perigo pequeno" onClick={() => props.onRemoverPessoa('familiar', f.id)}>
              Remover
            </button>
          </div>
        ))}
        <h3 style={{ margin: '18px 0 6px' }}>Bloquear alguém</h3>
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
