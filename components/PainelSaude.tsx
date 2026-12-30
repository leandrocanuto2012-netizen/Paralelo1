// Painel profissional de saúde + área do paciente (30/12/2026).
// Médico/Farmácia/Clínica de Terapias aprovados pelo Admin têm painel
// próprio (sem botão Admin): perfil público, horários, solicitações,
// agenda, vínculos, receitas. Usuário comum vê os próprios
// agendamentos, vínculos, amizades e receituários. Tudo gravando no
// banco; sem o SQL de saúde rodado, aviso honesto — nada fingido.
import { useCallback, useEffect, useState } from 'react';
import type { Acessibilidade } from '../lib/types';
import {
  adicionarAmigoBanco,
  autorizarFarmaciaReceitaBanco,
  buscarAmigosBanco,
  buscarEmpresasBanco,
  criarAgendamentoBanco,
  listarAgendamentosBanco,
  listarAmizadesBanco,
  listarReceitasBanco,
  listarVinculosBanco,
  meuAcessoSaudeBanco,
  responderAmizadeBanco,
  responderReceitaBanco,
  responderVinculoBanco,
  solicitarReceitaBanco,
  solicitarVinculoBanco,
  atualizarAgendamentoBanco,
  type AgendamentoBanco,
  type AmizadeBanco,
  type MeuAcessoSaude,
  type PessoaBuscaAmigo,
  type ReceitaBanco,
  type VinculoBanco,
} from '../lib/banco';
import {
  ROTULO_STATUS_AGENDAMENTO,
  ROTULO_STATUS_RECEITA,
  ROTULO_STATUS_VINCULO,
  podeUsarPainelProfissional,
  podeVerDocumentoReceita,
} from '../lib/saude';
import { falar } from '../lib/voz';

interface Props {
  config: Acessibilidade;
  area: 'medicos' | 'farmacias' | 'clinicas' | 'terapias' | 'receituario';
  onConversarDirect?: (pessoa: PessoaBuscaAmigo) => void;
}

function quando(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR');
}

export default function PainelSaude({ config, area, onConversarDirect }: Props) {
  const [meu, setMeu] = useState<MeuAcessoSaude | null>(null);
  const [semSessao, setSemSessao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [agendamentos, setAgendamentos] = useState<AgendamentoBanco[]>([]);
  const [vinculos, setVinculos] = useState<VinculoBanco[]>([]);
  const [amizades, setAmizades] = useState<AmizadeBanco[]>([]);
  const [receitas, setReceitas] = useState<ReceitaBanco[]>([]);
  const [carregando, setCarregando] = useState(true);
  // médico: buscar pessoa/paciente/amigo
  const [termoPessoa, setTermoPessoa] = useState('');
  const [pessoas, setPessoas] = useState<PessoaBuscaAmigo[]>([]);
  // médico agenda paciente vinculado
  const [pacienteAgenda, setPacienteAgenda] = useState('');
  const [dataHora, setDataHora] = useState('');
  const [modalidade, setModalidade] = useState<'presencial' | 'online'>('presencial');
  const [motivoAgenda, setMotivoAgenda] = useState('');
  // receita: solicitar + responder + filtros
  const [medicoReceita, setMedicoReceita] = useState('');
  const [medicamento, setMedicamento] = useState('');
  const [uso, setUso] = useState('');
  const [motivoReceita, setMotivoReceita] = useState('');
  const [anexoAnterior, setAnexoAnterior] = useState('');
  const [documentoUrl, setDocumentoUrl] = useState<Record<string, string>>({});
  const [avaliacao, setAvaliacao] = useState<Record<string, boolean>>({});
  const [assinatura, setAssinatura] = useState<Record<string, boolean>>({});
  const [filtroMedicamento, setFiltroMedicamento] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [filtroPaciente, setFiltroPaciente] = useState('');
  const [termoFarmacia, setTermoFarmacia] = useState('');
  const [farmacias, setFarmacias] = useState<{ id: string; nome: string }[]>([]);
  const [motivoEncerrar, setMotivoEncerrar] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    setCarregando(true);
    const acesso = await meuAcessoSaudeBanco().catch(() => ({ estado: 'erro' as const, dados: null, mensagem: 'Sem conexão com o banco.' }));
    if (acesso.estado === 'sem-sessao') {
      setSemSessao(true);
      setCarregando(false);
      return;
    }
    setSemSessao(false);
    setMeu(acesso.dados);
    const [ag, vi, am, re] = await Promise.all([
      listarAgendamentosBanco().catch(() => ({ estado: 'erro' as const, agendamentos: [], mensagem: 'Sem conexão.' })),
      listarVinculosBanco().catch(() => ({ estado: 'erro' as const, vinculos: [], mensagem: 'Sem conexão.' })),
      listarAmizadesBanco().catch(() => ({ estado: 'erro' as const, amizades: [], mensagem: 'Sem conexão.' })),
      listarReceitasBanco().catch(() => ({ estado: 'erro' as const, receitas: [], mensagem: 'Sem conexão.' })),
    ]);
    setAgendamentos(ag.agendamentos);
    setVinculos(vi.vinculos);
    setAmizades(am.amizades);
    setReceitas(re.receitas);
    const primeiroErro = ag.mensagem || vi.mensagem || re.mensagem || acesso.mensagem || null;
    setErro(primeiroErro);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const avisar = async (r: { ok: boolean; mensagem: string }) => {
    setMsg(r.mensagem);
    void falar(r.mensagem, config);
    if (r.ok) await carregar();
  };

  if (semSessao) {
    return (
      <div className="card">
        <h3 style={{ margin: '8px 0 6px' }}>Minha saúde no ParaLelo</h3>
        <p className="ajuda" role="status">
          Entre na sua conta do banco do ParaLelo (Perfil → Banco do ParaLelo) para ver agendamentos,
          vínculos e receituários gravados. Sem entrar, nada é fingido.
        </p>
      </div>
    );
  }

  const profissional = meu ? podeUsarPainelProfissional(meu.acesso) : false;
  const pendenteSaude = meu && meu.tipo !== 'nenhum' && !profissional;
  const ehMedico = profissional && (meu?.tipo === 'medico' || meu?.tipo === 'clinica');
  const vinculosAtivos = vinculos.filter((v) => v.status === 'ativo');
  const receitasFiltradas = receitas.filter(
    (r) =>
      (!filtroMedicamento || r.medicamento.toLowerCase().includes(filtroMedicamento.toLowerCase())) &&
      (!filtroStatus || r.status === filtroStatus) &&
      (!filtroPaciente || r.outroNome.toLowerCase().includes(filtroPaciente.toLowerCase())),
  );

  const buscarPessoa = async () => {
    const r = await buscarAmigosBanco(termoPessoa).catch(() => ({ estado: 'erro' as const, pessoas: [], mensagem: 'Sem conexão.' }));
    setPessoas(r.pessoas);
    if (r.estado !== 'ok') setMsg(r.mensagem || 'Entre na conta do banco para buscar.');
    else if (!r.pessoas.length) setMsg('Nenhuma pessoa visível na rede encontrada com essa busca. Só aparece quem marcou "Ficar visível na rede" e consentiu contato.');
  };

  return (
    <div className="card">
      <h3 style={{ margin: '8px 0 6px' }}>
        {profissional ? 'Meu painel profissional de saúde' : 'Minha saúde: agendamentos, vínculos e receituários'}
      </h3>
      {carregando && <p className="ajuda">Carregando do banco…</p>}
      {erro && <div className="erro" role="alert">{erro}</div>}
      {msg && <p className="ajuda" role="status">{msg}</p>}
      <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={() => void carregar()}>
        Atualizar do banco
      </button>

      {pendenteSaude && (
        <div className="aviso" role="note" style={{ marginTop: 12 }}>
          Seu acesso profissional ({meu?.acesso.segmento}) está {meu?.acesso.statusValidacao === 'rejeitada' ? 'rejeitado' : 'aguardando o administrador validar a veracidade'}.
          Sem aprovação: painel profissional fechado, fora das buscas, sem agenda e sem receber paciente/receita.
        </div>
      )}

      {profissional && meu && (
        <div style={{ marginTop: 12 }}>
          <p><strong>{meu.nome}</strong> · {meu.acesso.segmento} aprovado{meu.acesso.visivelNaRede ? ' e visível na rede' : ' — atenção: invisível na rede, não aparece em busca nem recebe solicitação nova'}</p>
          {meu.horarios && <p className="lista-item-sub">Horários declarados: {meu.horarios}</p>}
          {meu.especialidades && <p className="lista-item-sub">Especialidades/serviços: {meu.especialidades}</p>}
          {meu.descricao && <p className="lista-item-sub">{meu.descricao}</p>}
          <p className="ajuda">Pagamento: combinar com o local/paciente — a rede não cobra nem promete preço/estoque.</p>
        </div>
      )}

      {/* Médico: buscar pessoa/paciente/amigo e convidar vínculo */}
      {ehMedico && meu && (
        <div style={{ marginTop: 18 }}>
          <h4>Buscar pessoa / paciente / amigo</h4>
          <p className="ajuda">Só pessoa visível na rede e que consentiu contato. Adicionar amigo como paciente manda convite de vínculo, sem duplicar a amizade.</p>
          <div className="campo">
            <label htmlFor="saude-buscar-pessoa">Nome, @ ou contato exato autorizado</label>
            <input id="saude-buscar-pessoa" type="search" value={termoPessoa} onChange={(e) => setTermoPessoa(e.target.value)} placeholder="Ex.: maria, @maria.silva" />
          </div>
          <button type="button" className="btn" style={{ minHeight: 52 }} onClick={() => void buscarPessoa()}>Buscar pessoa</button>
          {pessoas.map((p) => (
            <div key={p.id} className="lista-item" style={{ flexWrap: 'wrap', marginTop: 10 }}>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{p.nome}{p.usuario ? ` · ${p.usuario}` : ''}</div>
                {p.bio && <div className="lista-item-sub">{p.bio}</div>}
              </div>
              <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await solicitarVinculoBanco({ medicoId: meu.meuId, pacienteId: p.id }))}>
                Convidar como paciente (vínculo medicinal)
              </button>
              <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await adicionarAmigoBanco(p.id))}>
                Solicitar amizade
              </button>
              {onConversarDirect && (
                <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={() => onConversarDirect(p)}>
                  Conversar no Direct
                </button>
              )}
            </div>
          ))}
          {amizades.filter((a) => a.status === 'aceita').length > 0 && (
            <>
              <h4 style={{ marginTop: 16 }}>Meus amigos — adicionar como paciente</h4>
              {amizades.filter((a) => a.status === 'aceita').map((a) => {
                const amigoId = a.euSolicitei ? a.amigoId : a.solicitanteId;
                return (
                  <div key={`${a.solicitanteId}-${a.amigoId}`} className="lista-item" style={{ flexWrap: 'wrap' }}>
                    <div className="lista-item-corpo"><div className="lista-item-titulo">{a.outroNome}{a.outroUsuario ? ` · ${a.outroUsuario}` : ''}</div></div>
                    <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await solicitarVinculoBanco({ medicoId: meu.meuId, pacienteId: amigoId }))}>
                      Adicionar amigo como paciente
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Vínculos */}
      <div style={{ marginTop: 18 }}>
        <h4>Vínculos medicinais ({vinculos.length})</h4>
        {vinculos.length === 0 && <p className="ajuda">Nenhum vínculo ainda. {area === 'medicos' ? 'Solicite vínculo a um médico aprovado na busca acima, ou aguarde convite.' : ''} Vínculo só ativa com aceite dos dois lados e é separado da amizade.</p>}
        {vinculos.map((v) => {
          const euSolicitei = meu && v.solicitadoPor === meu.meuId;
          return (
            <div key={v.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{v.souMedico ? 'Paciente' : 'Médico'}: {v.outroNome}{v.outroUsuario ? ` · ${v.outroUsuario}` : ''}</div>
                <div className="lista-item-sub">{ROTULO_STATUS_VINCULO[v.status]}{euSolicitei ? ' · você solicitou' : ' · solicitação recebida'}</div>
              </div>
              {v.status === 'pendente' && !euSolicitei && (
                <>
                  <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderVinculoBanco(v.id, 'ativo'))}>Aceitar vínculo</button>
                  <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderVinculoBanco(v.id, 'recusado'))}>Recusar</button>
                </>
              )}
              {v.status === 'pendente' && euSolicitei && (
                <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderVinculoBanco(v.id, 'cancelado'))}>Cancelar solicitação</button>
              )}
              {v.status === 'ativo' && (
                <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderVinculoBanco(v.id, 'desvinculado'))}>Desvincular</button>
              )}
              {onConversarDirect && (
                <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={() => onConversarDirect({ id: v.souMedico ? v.pacienteId : v.medicoId, nome: v.outroNome, usuario: v.outroUsuario })}>
                  Direct
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Amizades pendentes */}
      {amizades.some((a) => a.status === 'pendente') && (
        <div style={{ marginTop: 18 }}>
          <h4>Solicitações de amizade</h4>
          {amizades.filter((a) => a.status === 'pendente').map((a) => (
            <div key={`${a.solicitanteId}-${a.amigoId}`} className="lista-item" style={{ flexWrap: 'wrap' }}>
              <div className="lista-item-corpo">
                <div className="lista-item-titulo">{a.outroNome}{a.outroUsuario ? ` · ${a.outroUsuario}` : ''}</div>
                <div className="lista-item-sub">{a.euSolicitei ? 'Você solicitou — aguardando aceite' : 'Quer ser seu amigo — amizade separada do vínculo medicinal'}</div>
              </div>
              {!a.euSolicitei && (
                <>
                  <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'aceita'))}>Aceitar amizade</button>
                  <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'recusada'))}>Recusar</button>
                </>
              )}
              {a.euSolicitei && (
                <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderAmizadeBanco(a.solicitanteId, a.amigoId, 'cancelada'))}>Cancelar solicitação</button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Médico agenda paciente vinculado */}
      {ehMedico && meu && vinculosAtivos.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <h4>Agendar consulta para paciente vinculado</h4>
          <div className="campo">
            <label htmlFor="saude-paciente-agenda">Paciente com vínculo ativo</label>
            <select id="saude-paciente-agenda" value={pacienteAgenda} onChange={(e) => setPacienteAgenda(e.target.value)}>
              <option value="">Escolha o paciente</option>
              {vinculosAtivos.filter((v) => v.souMedico).map((v) => (
                <option key={v.id} value={v.pacienteId}>{v.outroNome}</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="saude-quando-agenda">Data e horário</label>
            <input id="saude-quando-agenda" type="datetime-local" value={dataHora} onChange={(e) => setDataHora(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="saude-modalidade-agenda">Presencial ou online</label>
            <select id="saude-modalidade-agenda" value={modalidade} onChange={(e) => setModalidade(e.target.value as 'presencial' | 'online')}>
              <option value="presencial">Presencial</option>
              <option value="online">Online</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="saude-motivo-agenda">Motivo</label>
            <input id="saude-motivo-agenda" type="text" value={motivoAgenda} onChange={(e) => setMotivoAgenda(e.target.value)} placeholder="Ex.: consulta de retorno" />
          </div>
          <button type="button" className="btn" style={{ minHeight: 52 }} onClick={async () => {
            const inicio = new Date(dataHora);
            if (!pacienteAgenda || Number.isNaN(inicio.getTime())) { setMsg('Escolha o paciente vinculado e a data/horário.'); return; }
            avisar(await criarAgendamentoBanco({
              profissionalId: meu.meuId, solicitanteId: pacienteAgenda, tipo: 'consulta', modalidade,
              inicio: inicio.toISOString(), fim: new Date(inicio.getTime() + 50 * 60000).toISOString(), motivo: motivoAgenda,
            }));
          }}>
            Agendar consulta gravando no banco
          </button>
        </div>
      )}

      {/* Agendamentos */}
      <div style={{ marginTop: 18 }}>
        <h4>{profissional ? 'Solicitações e agenda recebidas' : 'Meus agendamentos e solicitações'} ({agendamentos.length})</h4>
        {agendamentos.length === 0 && <p className="ajuda">Nenhum agendamento gravado ainda. Solicite na busca de médicos, farmácias, clínicas ou terapias aprovados e visíveis.</p>}
        {agendamentos.map((a) => (
          <div key={a.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{a.outroNome} · {a.tipo} {a.modalidade}</div>
              <div className="lista-item-sub">{quando(a.inicio)} até {quando(a.fim)} · {ROTULO_STATUS_AGENDAMENTO[a.status]}</div>
              {a.motivo && <div className="lista-item-sub">Motivo: {a.motivo}</div>}
              {a.motivoEncerramento && <div className="lista-item-sub">Encerramento: {a.motivoEncerramento}</div>}
            </div>
            {(a.status === 'solicitada' || a.status === 'confirmada') && (
              <div style={{ flexBasis: '100%' }}>
                <div className="campo">
                  <label htmlFor={`motivo-encerrar-${a.id}`}>Motivo (recusar/cancelar)</label>
                  <input id={`motivo-encerrar-${a.id}`} type="text" value={motivoEncerrar[a.id] || ''} onChange={(e) => setMotivoEncerrar({ ...motivoEncerrar, [a.id]: e.target.value })} placeholder="Escreva o motivo" />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {a.souProfissional && a.status === 'solicitada' && (
                    <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await atualizarAgendamentoBanco(a.id, { status: 'confirmada' }))}>Aceitar</button>
                  )}
                  {a.souProfissional && a.status === 'solicitada' && (
                    <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await atualizarAgendamentoBanco(a.id, { status: 'recusada', motivoEncerramento: motivoEncerrar[a.id] || '' }))}>Recusar</button>
                  )}
                  {a.souProfissional && a.status === 'confirmada' && (
                    <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await atualizarAgendamentoBanco(a.id, { status: 'concluida' }))}>Concluir atendimento</button>
                  )}
                  <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => {
                    const novo = window.prompt('Novo dia e horário (AAAA-MM-DDTHH:MM):', a.inicio.slice(0, 16));
                    if (!novo) return;
                    const inicio = new Date(novo);
                    const duracao = new Date(a.fim).getTime() - new Date(a.inicio).getTime();
                    avisar(await atualizarAgendamentoBanco(a.id, { inicio: inicio.toISOString(), fim: new Date(inicio.getTime() + duracao).toISOString() }));
                  }}>Remarcar</button>
                  <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await atualizarAgendamentoBanco(a.id, { status: 'cancelada', motivoEncerramento: motivoEncerrar[a.id] || '' }))}>Cancelar</button>
                  {onConversarDirect && (
                    <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={() => onConversarDirect({ id: a.souProfissional ? a.solicitanteId : a.profissionalId, nome: a.outroNome })}>
                      Direct com {a.souProfissional ? 'solicitante' : 'profissional'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Receitas */}
      <div style={{ marginTop: 18 }}>
        <h4>{ehMedico ? 'Receitas solicitadas e receituários dos meus pacientes vinculados' : 'Minhas receitas e receituários'} ({receitasFiltradas.length})</h4>
        <p className="ajuda">
          Nada automático: sem diagnóstico ou prescrição automática e sem promessa de emissão.
          Receita só fica pronta com avaliação do médico, documento real anexado e assinatura válida dele.
          Farmácia só recebe se você, paciente, enviar/autorizar expressamente.
        </p>
        <div className="campo">
          <label htmlFor="saude-filtro-medicamento">Buscar por medicamento</label>
          <input id="saude-filtro-medicamento" type="search" value={filtroMedicamento} onChange={(e) => setFiltroMedicamento(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="saude-filtro-paciente">{ehMedico ? 'Buscar por paciente' : 'Buscar por médico'}</label>
          <input id="saude-filtro-paciente" type="search" value={filtroPaciente} onChange={(e) => setFiltroPaciente(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="saude-filtro-status">Status</label>
          <select id="saude-filtro-status" value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)}>
            <option value="">Todos os status (inclusive antigos)</option>
            {Object.entries(ROTULO_STATUS_RECEITA).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>{rotulo}</option>
            ))}
          </select>
        </div>

        {!ehMedico && vinculosAtivos.some((v) => !v.souMedico) && (
          <div style={{ marginTop: 12 }}>
            <h4>Solicitar receita / renovação ao meu médico vinculado</h4>
            <div className="campo">
              <label htmlFor="saude-medico-receita">Médico com vínculo ativo</label>
              <select id="saude-medico-receita" value={medicoReceita} onChange={(e) => setMedicoReceita(e.target.value)}>
                <option value="">Escolha o médico</option>
                {vinculosAtivos.filter((v) => !v.souMedico).map((v) => (
                  <option key={v.id} value={v.medicoId}>{v.outroNome}</option>
                ))}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="saude-medicamento">Medicamento (como na receita anterior)</label>
              <input id="saude-medicamento" type="text" value={medicamento} onChange={(e) => setMedicamento(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="saude-uso">Uso (como o médico já orientou)</label>
              <input id="saude-uso" type="text" value={uso} onChange={(e) => setUso(e.target.value)} placeholder="Ex.: 1 comprimido de manhã" />
            </div>
            <div className="campo">
              <label htmlFor="saude-motivo-receita">Motivo da solicitação/renovação</label>
              <input id="saude-motivo-receita" type="text" value={motivoReceita} onChange={(e) => setMotivoReceita(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="saude-anexo-anterior">Link da receita anterior (se tiver, opcional)</label>
              <input id="saude-anexo-anterior" type="url" value={anexoAnterior} onChange={(e) => setAnexoAnterior(e.target.value)} placeholder="https://…" />
            </div>
            <button type="button" className="btn" style={{ minHeight: 52 }} onClick={async () => {
              if (!medicoReceita) { setMsg('Escolha o médico com vínculo ativo. Sem vínculo, primeiro solicite o vínculo medicinal.'); return; }
              avisar(await solicitarReceitaBanco({ medicoId: medicoReceita, medicamento, uso, motivo: motivoReceita, anexoAnteriorUrl: anexoAnterior }));
            }}>
              Solicitar receita gravando no banco
            </button>
          </div>
        )}

        {receitasFiltradas.length === 0 && <p className="ajuda">Nenhuma receita gravada com esse filtro.</p>}
        {receitasFiltradas.map((r) => (
          <div key={r.id} className="lista-item" style={{ flexWrap: 'wrap' }}>
            <div className="lista-item-corpo">
              <div className="lista-item-titulo">{r.medicamento} · {ROTULO_STATUS_RECEITA[r.status]}</div>
              <div className="lista-item-sub">{r.souMedico ? 'Paciente' : 'Médico'}: {r.outroNome} · {quando(r.criadoEm)}</div>
              {r.uso && <div className="lista-item-sub">Uso informado: {r.uso}</div>}
              <div className="lista-item-sub">Motivo: {r.motivo}</div>
              {r.motivoRecusa && <div className="lista-item-sub">Motivo da recusa: {r.motivoRecusa}</div>}
              {meu && podeVerDocumentoReceita({ ...r, medicoId: r.medicoId, pacienteId: r.pacienteId }, meu.meuId) && r.documentoUrl && (
                <div className="lista-item-sub">
                  Documento assinado: <a href={r.documentoUrl} target="_blank" rel="noreferrer">abrir receita</a>
                </div>
              )}
              {r.anexoAnteriorUrl && <div className="lista-item-sub">Receita anterior anexada: <a href={r.anexoAnteriorUrl} target="_blank" rel="noreferrer">abrir</a></div>}
            </div>
            {r.souMedico && r.status !== 'pronta' && r.status !== 'recusada' && (
              <div style={{ flexBasis: '100%' }}>
                <div className="campo">
                  <label htmlFor={`doc-receita-${r.id}`}>Link do documento real da receita assinada</label>
                  <input id={`doc-receita-${r.id}`} type="url" value={documentoUrl[r.id] || ''} onChange={(e) => setDocumentoUrl({ ...documentoUrl, [r.id]: e.target.value })} placeholder="https://…" />
                </div>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}>
                  <input type="checkbox" checked={Boolean(avaliacao[r.id])} onChange={(e) => setAvaliacao({ ...avaliacao, [r.id]: e.target.checked })} style={{ width: 24, height: 24 }} />
                  Avaliação registrada por mim, médico
                </label>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}>
                  <input type="checkbox" checked={Boolean(assinatura[r.id])} onChange={(e) => setAssinatura({ ...assinatura, [r.id]: e.target.checked })} style={{ width: 24, height: 24 }} />
                  Assinatura válida minha no documento
                </label>
                <div className="campo">
                  <label htmlFor={`motivo-recusa-receita-${r.id}`}>Motivo (se recusar)</label>
                  <input id={`motivo-recusa-receita-${r.id}`} type="text" value={motivoEncerrar[`receita-${r.id}`] || ''} onChange={(e) => setMotivoEncerrar({ ...motivoEncerrar, [`receita-${r.id}`]: e.target.value })} />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderReceitaBanco(r.id, { status: 'em-analise' }))}>Em análise</button>
                  <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderReceitaBanco(r.id, { status: 'precisa-consulta' }))}>Pedir consulta/avaliação</button>
                  <button type="button" className="btn perigo pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderReceitaBanco(r.id, { status: 'recusada', motivoRecusa: motivoEncerrar[`receita-${r.id}`] || '' }))}>Recusar com motivo</button>
                  <button type="button" className="btn pequeno" style={{ minHeight: 48 }} onClick={async () => avisar(await responderReceitaBanco(r.id, {
                    status: 'pronta',
                    avaliacaoRegistrada: Boolean(avaliacao[r.id]),
                    documentoUrl: documentoUrl[r.id] || '',
                    assinaturaValida: Boolean(assinatura[r.id]),
                  }))}>Anexar/emitir receita assinada</button>
                </div>
              </div>
            )}
            {!r.souMedico && r.status === 'pronta' && (
              <div style={{ flexBasis: '100%' }}>
                <p className="ajuda">
                  {r.farmaciaAutorizadaId
                    ? 'Você autorizou uma farmácia a receber esta receita.'
                    : 'Nenhuma farmácia recebeu esta receita. Só recebe se você enviar/autorizar expressamente.'}
                </p>
                <div className="campo">
                  <label htmlFor={`buscar-farmacia-${r.id}`}>Buscar farmácia aprovada para autorizar</label>
                  <input id={`buscar-farmacia-${r.id}`} type="search" value={termoFarmacia} onChange={(e) => setTermoFarmacia(e.target.value)} placeholder="Nome, @ ou cidade" />
                </div>
                <button type="button" className="btn secundario pequeno" style={{ minHeight: 48 }} onClick={async () => {
                  const busca = await buscarEmpresasBanco('farmacias', termoFarmacia).catch(() => ({ estado: 'erro' as const, empresas: [], mensagem: 'Sem conexão.' }));
                  setFarmacias(busca.empresas.map((f) => ({ id: f.id, nome: f.nome })));
                  if (!busca.empresas.length) setMsg('Nenhuma farmácia aprovada e visível encontrada.');
                }}>Buscar farmácia</button>
                {farmacias.map((f) => (
                  <button key={f.id} type="button" className="btn pequeno" style={{ minHeight: 48, marginLeft: 8 }} onClick={async () => avisar(await autorizarFarmaciaReceitaBanco(r.id, f.id))}>
                    Enviar/autorizar para {f.nome}
                  </button>
                ))}
                {r.farmaciaAutorizadaId && (
                  <button type="button" className="btn perigo pequeno" style={{ minHeight: 48, marginLeft: 8 }} onClick={async () => avisar(await autorizarFarmaciaReceitaBanco(r.id, null))}>
                    Retirar autorização da farmácia
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
