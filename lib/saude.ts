// Saúde completa do ParaLelo (30/12/2026): Médico, Farmácia e
// Clínica de Terapias como acesso profissional/empresarial SEM
// convite, cadastro rígido e nascimento PENDENTE até o administrador
// validar a veracidade. Sem validação não usa painel profissional,
// não aparece em busca, não agenda e não recebe paciente/receita.
//
// Este módulo é lógica pura e testável: tipo de acesso por segmento,
// quem pode aparecer/agendar, conflito de agenda, transições de
// status de agendamento/vínculo/amizade/receita. Nada aqui inventa
// diagnóstico, prescrição, preço ou estoque: receita só fica
// "pronta" com avaliação registrada + documento real anexado +
// assinatura válida declarada pelo próprio médico.

export type TipoAcessoSaude = 'medico' | 'farmacia' | 'clinica-terapias' | 'clinica' | 'nenhum';

export const SEGMENTO_MEDICO = 'Médico';
export const SEGMENTO_FARMACIA = 'Farmácia';
export const SEGMENTO_CLINICA_TERAPIAS = 'Clínica de Terapias';

export function tipoAcessoSaude(segmento: string | undefined | null): TipoAcessoSaude {
  switch ((segmento || '').trim()) {
    case 'Médico':
      return 'medico';
    case 'Farmácia':
      return 'farmacia';
    case 'Clínica de Terapias':
    case 'Terapias':
      return 'clinica-terapias';
    case 'Clínica':
    case 'Consultório':
    case 'Saúde':
      return 'clinica';
    default:
      return 'nenhum';
  }
}

export type AreaSaudeBusca = 'medicos' | 'farmacias' | 'clinicas' | 'terapias';

// Segmentos que aparecem em cada aba de busca. Médico só entra na aba
// Médicos com registro profissional declarado (conferido à parte);
// farmácia nunca entra como médico.
export const SEGMENTOS_POR_AREA_SAUDE: Record<AreaSaudeBusca, string[]> = {
  farmacias: ['Farmácia'],
  clinicas: ['Clínica', 'Consultório', 'Clínica de Terapias', 'Terapias'],
  medicos: ['Médico', 'Clínica', 'Consultório', 'Saúde'],
  terapias: ['Clínica de Terapias', 'Terapias'],
};

export interface AcessoSaude {
  segmento?: string | null;
  statusValidacao?: string | null; // pendente | aprovada | rejeitada
  visivelNaRede?: boolean;
  registroProfissional?: string | null;
}

export function acessoSaudeAprovado(a: AcessoSaude): boolean {
  return tipoAcessoSaude(a.segmento) !== 'nenhum' && a.statusValidacao === 'aprovada';
}

// Painel profissional só para acesso de saúde APROVADO pelo Admin.
export function podeUsarPainelProfissional(a: AcessoSaude): boolean {
  return acessoSaudeAprovado(a);
}

// Busca/agenda pública: aprovado E visível na rede E segmento da aba.
// Pendente/rejeitado/invisível fica fora — sem exceção.
export function podeAparecerNaBuscaSaude(a: AcessoSaude, area: AreaSaudeBusca): boolean {
  if (!acessoSaudeAprovado(a) || a.visivelNaRede !== true) return false;
  if (!SEGMENTOS_POR_AREA_SAUDE[area].includes((a.segmento || '').trim())) return false;
  if (area === 'medicos' && !(a.registroProfissional || '').trim()) return false;
  return true;
}

export function podeReceberSolicitacaoSaude(a: AcessoSaude): boolean {
  return acessoSaudeAprovado(a) && a.visivelNaRede === true;
}

// ---------- Agendamentos / atendimentos ----------

export type TipoAgendamento =
  | 'consulta'
  | 'sessao'
  | 'atendimento'
  | 'orientacao-farmacia'
  | 'produto-entrega';

export type ModalidadeAgendamento = 'presencial' | 'online' | 'entrega' | 'retirada';

export type StatusAgendamento =
  | 'solicitada'
  | 'confirmada'
  | 'recusada'
  | 'cancelada'
  | 'concluida';

export interface AgendamentoSaude {
  id?: string;
  profissionalId: string;
  solicitanteId: string;
  tipo: TipoAgendamento;
  modalidade: ModalidadeAgendamento;
  inicio: number; // epoch ms
  fim: number; // epoch ms
  status: StatusAgendamento;
  motivo?: string;
}

export const STATUS_AGENDAMENTO_OCUPA_HORARIO: StatusAgendamento[] = ['solicitada', 'confirmada'];

// Tipos que ocupam horário na agenda (produto/entrega e orientação
// são solicitações, não ocupam cadeira/horário de consulta).
export function tipoOcupaHorario(tipo: TipoAgendamento): boolean {
  return tipo === 'consulta' || tipo === 'sessao' || tipo === 'atendimento';
}

export function validarHorarioAgendamento(
  inicio: number,
  fim: number,
  agora = Date.now(),
): string | null {
  if (!Number.isFinite(inicio) || !Number.isFinite(fim)) return 'Escolha data e horário válidos.';
  if (fim <= inicio) return 'O fim precisa ser depois do início.';
  if (fim - inicio > 4 * 60 * 60 * 1000) return 'Atendimento de no máximo 4 horas por agendamento.';
  if (inicio < agora - 5 * 60 * 1000) return 'Esse horário já passou. Escolha um horário futuro.';
  return null;
}

// Conflito real de agenda: mesmo profissional (ou mesmo solicitante),
// horários sobrepostos e status que ocupa horário. Encostar no fim do
// outro (fim == início) não é conflito.
export function conflitoDeAgenda(
  existentes: AgendamentoSaude[],
  novo: Pick<AgendamentoSaude, 'profissionalId' | 'solicitanteId' | 'tipo' | 'inicio' | 'fim'>,
  ignorarId?: string,
): AgendamentoSaude | null {
  if (!tipoOcupaHorario(novo.tipo)) return null;
  for (const e of existentes) {
    if (ignorarId && e.id === ignorarId) continue;
    if (!STATUS_AGENDAMENTO_OCUPA_HORARIO.includes(e.status)) continue;
    if (!tipoOcupaHorario(e.tipo)) continue;
    const mesmoProfissional = e.profissionalId === novo.profissionalId;
    const mesmoSolicitante = e.solicitanteId === novo.solicitanteId;
    if (!mesmoProfissional && !mesmoSolicitante) continue;
    if (novo.inicio < e.fim && e.inicio < novo.fim) return e;
  }
  return null;
}

export type AcaoAgendamento = 'aceitar' | 'recusar' | 'cancelar' | 'concluir' | 'remarcar';
export type PapelAgendamento = 'profissional' | 'solicitante';

// Transição de status com papel: profissional aceita/recusa/conclui;
// os dois lados cancelam (com motivo); remarcar mantém o status e só
// muda o horário (conflito é conferido à parte). Nada de sucesso falso:
// transição inválida joga erro claro.
export function transicaoAgendamento(
  atual: StatusAgendamento,
  acao: AcaoAgendamento,
  papel: PapelAgendamento,
  motivo = '',
): StatusAgendamento {
  if (acao === 'aceitar') {
    if (papel !== 'profissional') throw new Error('Só o profissional aceita a solicitação.');
    if (atual !== 'solicitada') throw new Error('Só solicitação aguardando pode ser aceita.');
    return 'confirmada';
  }
  if (acao === 'recusar') {
    if (papel !== 'profissional') throw new Error('Só o profissional recusa a solicitação.');
    if (atual !== 'solicitada') throw new Error('Só solicitação aguardando pode ser recusada.');
    if (motivo.trim().length < 3) throw new Error('Escreva o motivo da recusa.');
    return 'recusada';
  }
  if (acao === 'cancelar') {
    if (atual !== 'solicitada' && atual !== 'confirmada')
      throw new Error('Esse agendamento já foi encerrado e não pode ser cancelado.');
    if (motivo.trim().length < 3) throw new Error('Escreva o motivo do cancelamento.');
    return 'cancelada';
  }
  if (acao === 'concluir') {
    if (papel !== 'profissional') throw new Error('Só o profissional marca o atendimento como concluído.');
    if (atual !== 'confirmada') throw new Error('Só atendimento confirmado pode ser concluído.');
    return 'concluida';
  }
  // remarcar
  if (atual !== 'solicitada' && atual !== 'confirmada')
    throw new Error('Esse agendamento já foi encerrado e não pode ser remarcado.');
  return atual;
}

export function validarSolicitacaoAgendamento(input: {
  profissional: AcessoSaude;
  solicitanteId: string;
  profissionalId: string;
  tipo: TipoAgendamento;
  modalidade: ModalidadeAgendamento;
  inicio: number;
  fim: number;
  motivo?: string;
  bloqueado?: boolean;
  agora?: number;
}): string | null {
  if (!input.solicitanteId || !input.profissionalId) return 'Entre na conta do banco para solicitar.';
  if (input.solicitanteId === input.profissionalId) return 'Você não pode solicitar atendimento para si mesmo.';
  if (input.bloqueado) return 'Não é possível solicitar: há bloqueio entre vocês.';
  if (!podeReceberSolicitacaoSaude(input.profissional))
    return 'Este profissional/local ainda não está aprovado e visível na rede, então não recebe solicitação.';
  const tipoAcesso = tipoAcessoSaude(input.profissional.segmento);
  if (input.tipo === 'produto-entrega' || input.tipo === 'orientacao-farmacia') {
    if (tipoAcesso !== 'farmacia') return 'Solicitação de produto/orientação é só para farmácia aprovada.';
  }
  if (input.tipo === 'consulta' && tipoAcesso === 'farmacia')
    return 'Farmácia não agenda consulta médica.';
  if ((input.motivo || '').trim().length < 3)
    return 'Escreva o motivo do atendimento (sem detalhes íntimos desnecessários).';
  return validarHorarioAgendamento(input.inicio, input.fim, input.agora);
}

// ---------- Vínculo médico-paciente e amizade (estados separados) ----------

export type StatusVinculo = 'pendente' | 'ativo' | 'recusado' | 'cancelado' | 'desvinculado';

export interface VinculoMedicoPaciente {
  id?: string;
  medicoId: string;
  pacienteId: string;
  solicitadoPor: string; // medicoId ou pacienteId
  status: StatusVinculo;
}

export type AcaoVinculo = 'aceitar' | 'recusar' | 'cancelar' | 'desvincular';

// Vínculo medicinal só ativa com aceite do OUTRO lado: quem solicitou
// não aceita a própria solicitação. Recusar é do outro lado, cancelar
// é de quem solicitou, desvincular é dos dois depois de ativo.
export function transicaoVinculo(
  vinculo: VinculoMedicoPaciente,
  acao: AcaoVinculo,
  quemId: string,
): StatusVinculo {
  const ehMedico = quemId === vinculo.medicoId;
  const ehPaciente = quemId === vinculo.pacienteId;
  if (!ehMedico && !ehPaciente) throw new Error('Só médico e paciente do vínculo podem mexer nele.');
  const solicitou = quemId === vinculo.solicitadoPor;
  if (acao === 'aceitar') {
    if (vinculo.status !== 'pendente') throw new Error('Esse vínculo não está aguardando aceite.');
    if (solicitou) throw new Error('Quem solicitou não aceita o próprio vínculo: o outro lado precisa aceitar.');
    return 'ativo';
  }
  if (acao === 'recusar') {
    if (vinculo.status !== 'pendente') throw new Error('Esse vínculo não está aguardando aceite.');
    if (solicitou) throw new Error('Quem solicitou cancela; recusar é do outro lado.');
    return 'recusado';
  }
  if (acao === 'cancelar') {
    if (vinculo.status !== 'pendente') throw new Error('Só vínculo aguardando pode ser cancelado.');
    if (!solicitou) throw new Error('Quem não solicitou recusa; cancelar é de quem solicitou.');
    return 'cancelado';
  }
  if (vinculo.status !== 'ativo') throw new Error('Só vínculo ativo pode ser desvinculado.');
  return 'desvinculado';
}

export function vinculoAtivoEntre(
  vinculos: VinculoMedicoPaciente[],
  medicoId: string,
  pacienteId: string,
): boolean {
  return vinculos.some(
    (v) => v.medicoId === medicoId && v.pacienteId === pacienteId && v.status === 'ativo',
  );
}

// Amizade é estado SEPARADO do vínculo medicinal: solicitar amizade
// não cria vínculo e vínculo não cria amizade. Os dois só ativam com
// aceite do outro lado.
export type StatusAmizade = 'pendente' | 'aceita' | 'recusada' | 'cancelada';

export function transicaoAmizade(
  atual: StatusAmizade,
  acao: 'aceitar' | 'recusar' | 'cancelar',
  solicitou: boolean,
): StatusAmizade {
  if (atual !== 'pendente') throw new Error('Essa solicitação de amizade já foi resolvida.');
  if (acao === 'aceitar') {
    if (solicitou) throw new Error('Quem solicitou não aceita a própria amizade: o outro lado precisa aceitar.');
    return 'aceita';
  }
  if (acao === 'recusar') {
    if (solicitou) throw new Error('Quem solicitou cancela; recusar é do outro lado.');
    return 'recusada';
  }
  if (!solicitou) throw new Error('Quem não solicitou recusa; cancelar é de quem solicitou.');
  return 'cancelada';
}

// ---------- Receita / renovação ----------

export type StatusReceita =
  | 'solicitada'
  | 'em-analise'
  | 'precisa-consulta'
  | 'recusada'
  | 'pronta';

export interface SolicitacaoReceita {
  id?: string;
  medicoId: string;
  pacienteId: string;
  medicamento: string;
  uso?: string;
  motivo: string;
  anexoAnteriorUrl?: string;
  status: StatusReceita;
  motivoRecusa?: string;
  avaliacaoRegistrada?: boolean;
  documentoUrl?: string;
  assinaturaValida?: boolean;
  farmaciaAutorizadaId?: string | null;
}

export function validarSolicitacaoReceita(input: {
  medico: AcessoSaude;
  vinculoAtivo: boolean;
  medicamento: string;
  motivo: string;
  bloqueado?: boolean;
}): string | null {
  if (input.bloqueado) return 'Não é possível solicitar: há bloqueio entre vocês.';
  if (tipoAcessoSaude(input.medico.segmento) !== 'medico' && tipoAcessoSaude(input.medico.segmento) !== 'clinica')
    return 'Receita só pode ser solicitada a médico aprovado.';
  if (!acessoSaudeAprovado(input.medico))
    return 'Este médico ainda não foi validado pelo administrador, então não recebe solicitação de receita.';
  if (!input.vinculoAtivo)
    return 'Primeiro solicite o vínculo medicinal e aguarde o aceite dos dois lados. Sem vínculo ativo, receita não é solicitada.';
  if (input.medicamento.trim().length < 3) return 'Escreva o medicamento como está na receita anterior.';
  if (input.motivo.trim().length < 5) return 'Escreva o motivo da solicitação/renovação.';
  return null;
}

export type AcaoReceita = 'analisar' | 'pedir-consulta' | 'recusar' | 'emitir';

// Nada automático: sem diagnóstico/prescrição automática e sem
// promessa de emissão. "Pronta" só com avaliação registrada pelo
// médico + documento real anexado + assinatura válida dele.
export function transicaoReceita(
  receita: SolicitacaoReceita,
  acao: AcaoReceita,
  quemId: string,
  extras: { motivoRecusa?: string; avaliacaoRegistrada?: boolean; documentoUrl?: string; assinaturaValida?: boolean } = {},
): StatusReceita {
  if (quemId !== receita.medicoId)
    throw new Error('Só o médico da solicitação pode responder a receita. Receita de outra pessoa não é mexida.');
  if (receita.status === 'recusada' || receita.status === 'pronta')
    throw new Error('Essa solicitação de receita já foi encerrada.');
  if (acao === 'analisar') return 'em-analise';
  if (acao === 'pedir-consulta') return 'precisa-consulta';
  if (acao === 'recusar') {
    if ((extras.motivoRecusa || '').trim().length < 3)
      throw new Error('Escreva o motivo da recusa da receita.');
    return 'recusada';
  }
  // emitir
  const avaliacao = extras.avaliacaoRegistrada ?? receita.avaliacaoRegistrada;
  const documento = (extras.documentoUrl ?? receita.documentoUrl ?? '').trim();
  const assinatura = extras.assinaturaValida ?? receita.assinaturaValida;
  if (!avaliacao)
    throw new Error('Sem avaliação registrada do médico, a receita não é emitida. Peça consulta/avaliação primeiro.');
  if (!documento)
    throw new Error('Anexe o documento real da receita assinada. Sem documento, nada fica "pronta".');
  if (!assinatura)
    throw new Error('Confirme a assinatura válida do médico no documento. Sem assinatura, a receita não é emitida.');
  return 'pronta';
}

// Documento de receita só é mostrado ao dono (paciente), ao médico que
// emitiu e à farmácia que o paciente autorizou expressamente — e só
// quando existe documento real de receita pronta.
export function podeVerDocumentoReceita(
  receita: SolicitacaoReceita,
  quemId: string,
): boolean {
  if (receita.status !== 'pronta' || !(receita.documentoUrl || '').trim()) return false;
  return (
    quemId === receita.pacienteId ||
    quemId === receita.medicoId ||
    (Boolean(receita.farmaciaAutorizadaId) && quemId === receita.farmaciaAutorizadaId)
  );
}

export function filtrarReceituarios(
  receitas: SolicitacaoReceita[],
  filtro: { pacienteId?: string; medicamento?: string; status?: StatusReceita | ''; de?: number; ate?: number },
  datas: Record<string, number> = {},
): SolicitacaoReceita[] {
  const termo = (filtro.medicamento || '').trim().toLowerCase();
  return receitas.filter((r) => {
    if (filtro.pacienteId && r.pacienteId !== filtro.pacienteId) return false;
    if (filtro.status && r.status !== filtro.status) return false;
    if (termo && !r.medicamento.toLowerCase().includes(termo)) return false;
    const quando = r.id ? datas[r.id] : undefined;
    if (filtro.de && quando !== undefined && quando < filtro.de) return false;
    if (filtro.ate && quando !== undefined && quando > filtro.ate) return false;
    return true;
  });
}

export const ROTULO_STATUS_AGENDAMENTO: Record<StatusAgendamento, string> = {
  solicitada: 'Aguardando o profissional',
  confirmada: 'Confirmado',
  recusada: 'Recusado',
  cancelada: 'Cancelado',
  concluida: 'Concluído',
};

export const ROTULO_STATUS_VINCULO: Record<StatusVinculo, string> = {
  pendente: 'Aguardando aceite do outro lado',
  ativo: 'Vínculo medicinal ativo',
  recusado: 'Vínculo recusado',
  cancelado: 'Solicitação cancelada',
  desvinculado: 'Desvinculado',
};

export const ROTULO_STATUS_RECEITA: Record<StatusReceita, string> = {
  solicitada: 'Solicitada',
  'em-analise': 'Em análise pelo médico',
  'precisa-consulta': 'Precisa de consulta/avaliação',
  recusada: 'Recusada pelo médico',
  pronta: 'Pronta (documento assinado anexado)',
};
