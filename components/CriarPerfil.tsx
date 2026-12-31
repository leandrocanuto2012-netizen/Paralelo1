// Cadastro super completo do ParaLelo: conta pessoal ou empresarial
// (clínica/empresa), escolhida aqui na tela de registro. Campos
// obrigatórios marcados com *, validação exigente por campo com erro
// claro e acessível — não salva incompleto nem finge que salvou.
// Botões grandes, alto contraste e leitura da tela pela voz.
import { useEffect, useRef, useState } from 'react';
import type { Acessibilidade, Perfil } from '../lib/types';
import { validarFoto } from '../lib/store';
import type { DadosEmpresa, ErrosCadastro, TipoConta } from '../lib/cadastro';
import {
  RECURSOS_ACESSIBILIDADE_EMPRESA,
  SEGMENTOS_EMPRESA,
  SEGMENTOS_SAUDE,
  UFS,
  formatarCep,
  formatarCnpj,
  formatarCpf,
  formatarTelefone,
  cadastroCompleto,
  validarCadastroEmpresarial,
  validarCadastroPessoal,
} from '../lib/cadastro';
import { falar, textoCriarPerfil } from '../lib/voz';
import { buscarPerfilBanco, forcaSenha, validarSenhaCadastro } from '../lib/banco';
import { reconciliarVisivelNaRede } from '../lib/visibilidade-rede';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  perfilInicial: Perfil;
  onSalvar: (p: Perfil, senhaCadastro?: string) => void;
  // Sem convite válido: só a conta EMPRESARIAL/clínica abre (regra do
  // Leandro, 2026-12-28). Pessoal continua só com convite, então o
  // botão pessoal fica travado com o aviso na tela.
  semConvite?: boolean;
}

export default function CriarPerfil({ config, perfilInicial, onSalvar, semConvite }: Props) {
  const [tipoConta, setTipoConta] = useState<TipoConta>(
    semConvite ? 'empresarial' : perfilInicial.tipoConta || 'pessoal',
  );
  const perfilSemente = perfilInicial.bio === 'Primeiro post do ParaLelo';
  const [nome, setNome] = useState(perfilSemente ? '' : perfilInicial.nome);
  const [usuario, setUsuario] = useState(perfilSemente ? '' : perfilInicial.usuario);
  const [email, setEmail] = useState(perfilInicial.email || '');
  const [whatsapp, setWhatsapp] = useState(perfilInicial.whatsapp || '');
  const [bio, setBio] = useState(perfilSemente ? '' : perfilInicial.bio);
  const [cidade, setCidade] = useState(perfilSemente ? '' : perfilInicial.cidade || '');
  const [uf, setUf] = useState(perfilInicial.uf || '');
  const [foto, setFoto] = useState<string | undefined>(perfilInicial.foto);
  const emp = perfilInicial.empresa;
  const [empresaNome, setEmpresaNome] = useState(emp?.nome || '');
  const [razaoSocial, setRazaoSocial] = useState(emp?.razaoSocial || '');
  const [segmento, setSegmento] = useState(emp?.segmento || '');
  const [cnpj, setCnpj] = useState(emp?.cnpj || '');
  const [responsavel, setResponsavel] = useState(emp?.responsavel || '');
  const [cargoResponsavel, setCargoResponsavel] = useState(emp?.cargoResponsavel || '');
  const [registroProfissional, setRegistroProfissional] = useState(emp?.registroProfissional || '');
  const [telefone, setTelefone] = useState(emp?.telefone || '');
  const [cep, setCep] = useState(emp?.cep || '');
  const [endereco, setEndereco] = useState(emp?.endereco || '');
  const [numero, setNumero] = useState(emp?.numero || '');
  const [complemento, setComplemento] = useState(emp?.complemento || '');
  const [bairro, setBairro] = useState(emp?.bairro || '');
  const [descricaoEmpresa, setDescricaoEmpresa] = useState(emp?.descricao || '');
  const [especialidades, setEspecialidades] = useState(emp?.especialidades || '');
  const [convenios, setConvenios] = useState(emp?.convenios || '');
  const [acessibilidadeLocal, setAcessibilidadeLocal] = useState<string[]>(emp?.acessibilidadeLocal || []);
  const [horarios, setHorarios] = useState(emp?.horarios || '');
  const [site, setSite] = useState(emp?.site || '');
  const [cpfResponsavel, setCpfResponsavel] = useState(emp?.cpfResponsavel || '');
  const [atendimentoOnline, setAtendimentoOnline] = useState(Boolean(emp?.atendimentoOnline));
  const [entregaRetirada, setEntregaRetirada] = useState(emp?.entregaRetirada || '');
  const [tiposTerapia, setTiposTerapia] = useState(emp?.tiposTerapia || '');
  const [profissionaisRegistros, setProfissionaisRegistros] = useState(emp?.profissionaisRegistros || '');
  const [modalidadeSessao, setModalidadeSessao] = useState(emp?.modalidadeSessao || '');
  const [declaracao, setDeclaracao] = useState(Boolean(emp?.declaracaoResponsabilidade));
  const [visivelNaRede, setVisivelNaRede] = useState(Boolean(perfilInicial.visivelNaRede));
  // F5/reabrir: relê a escolha já gravada antes de liberar o check.
  // Enquanto confere, fica desabilitado (sem piscar desmarcado) e
  // nada é salvo por montar a tela; erro mantém o último estado.
  const [conferindoVisibilidade, setConferindoVisibilidade] = useState(true);
  const [avisoVisibilidade, setAvisoVisibilidade] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    // Rede lenta/timeout: para de conferir, mantém o último estado
    // conhecido e libera o check — sem desmarcar, sem recarregar e
    // sem gravar nada por efeito de montagem.
    const limite = new Promise<never>((_, rejeitar) =>
      setTimeout(() => rejeitar(new Error('timeout')), 8000),
    );
    Promise.race([buscarPerfilBanco(), limite])
      .then((r) => {
        if (!vivo) return;
        if (r.perfil) {
          const reconciliado = reconciliarVisivelNaRede(perfilInicial.visivelNaRede, r.perfil.visivelNaRede);
          if (reconciliado !== undefined) setVisivelNaRede(reconciliado);
        } else if (r.erro) {
          setAvisoVisibilidade('Não foi possível conferir agora. Sua escolha anterior foi mantida.');
        }
      })
      .catch(() => {
        if (vivo) setAvisoVisibilidade('Não foi possível conferir agora. Sua escolha anterior foi mantida.');
      })
      .finally(() => { if (vivo) setConferindoVisibilidade(false); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [senhaCadastro, setSenhaCadastro] = useState('');
  const [confirmarSenhaCadastro, setConfirmarSenhaCadastro] = useState('');
  const [mostrarSenhaCadastro, setMostrarSenhaCadastro] = useState(false);
  const [erros, setErros] = useState<ErrosCadastro>({});
  const [ouvindo, setOuvindo] = useState(false);
  const inputFoto = useRef<HTMLInputElement>(null);

  useAnuncioAutomatico(textoCriarPerfil(), config, true);

  const salvar = () => {
    const usuarioLimpo = usuario.trim().replace(/^@/, '').toLowerCase();
    let novosErros: ErrosCadastro;
    if (tipoConta === 'pessoal') {
      novosErros = validarCadastroPessoal({ nome, usuario, email, whatsapp, cidade, uf, bio });
    } else {
      novosErros = validarCadastroEmpresarial({
        nome: empresaNome,
        razaoSocial,
        segmento,
        cnpj,
        responsavel,
        cargoResponsavel,
        registroProfissional,
        usuario,
        email,
        whatsapp,
        telefone,
        cep,
        endereco,
        numero,
        complemento,
        bairro,
        cidade,
        uf,
        descricao: descricaoEmpresa,
        especialidades,
        convenios,
        acessibilidadeLocal,
        horarios,
        site,
        declaracaoResponsabilidade: declaracao,
        cpfResponsavel,
        atendimentoOnline,
        entregaRetirada,
        tiposTerapia,
        profissionaisRegistros,
        modalidadeSessao,
      });
    }
    if (tipoConta === 'empresarial') {
      const erroSenha = validarSenhaCadastro(senhaCadastro, confirmarSenhaCadastro);
      if (erroSenha) novosErros = { ...novosErros, senha: erroSenha };
    }
    setErros(novosErros);
    if (!cadastroCompleto(novosErros)) {
      const primeiro = Object.keys(novosErros)[0];
      void falar(`Falta completar o cadastro. ${novosErros[primeiro]}`, config);
      document.getElementById(`cadastro-${primeiro}`)?.focus();
      return;
    }
    const empresa: DadosEmpresa | undefined =
      tipoConta === 'empresarial'
        ? {
            nome: empresaNome.trim(),
            razaoSocial: razaoSocial.trim(),
            segmento,
            cnpj: formatarCnpj(cnpj),
            responsavel: responsavel.trim(),
            cargoResponsavel: cargoResponsavel.trim(),
            registroProfissional: registroProfissional.trim() || undefined,
            email: email.trim().toLowerCase(),
            whatsapp: formatarTelefone(whatsapp),
            telefone: telefone.trim() ? formatarTelefone(telefone) : undefined,
            cep: formatarCep(cep),
            endereco: endereco.trim(),
            numero: numero.trim(),
            complemento: complemento.trim() || undefined,
            bairro: bairro.trim(),
            cidade: cidade.trim(),
            uf: uf.toUpperCase(),
            descricao: descricaoEmpresa.trim(),
            especialidades: especialidades.trim(),
            convenios: convenios.trim() || undefined,
            acessibilidadeLocal,
            horarios: horarios.trim(),
            site: site.trim() || undefined,
            declaracaoResponsabilidade: declaracao,
            cpfResponsavel: cpfResponsavel.trim() ? formatarCpf(cpfResponsavel) : undefined,
            atendimentoOnline: atendimentoOnline || undefined,
            entregaRetirada: entregaRetirada || undefined,
            tiposTerapia: tiposTerapia.trim() || undefined,
            profissionaisRegistros: profissionaisRegistros.trim() || undefined,
            modalidadeSessao: modalidadeSessao || undefined,
          }
        : undefined;
    onSalvar({
      ...perfilInicial,
      nome: tipoConta === 'empresarial' ? empresaNome.trim() : nome.trim(),
      usuario: `@${usuarioLimpo}`,
      bio: tipoConta === 'empresarial' ? descricaoEmpresa.trim() : bio.trim(),
      cidade: cidade.trim(),
      uf: uf.toUpperCase(),
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      tipoConta,
      empresa,
      foto,
      visivelNaRede,
    }, tipoConta === 'empresarial' ? senhaCadastro : undefined);
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const dataUrl = String(leitor.result);
      const erroFoto = validarFoto(dataUrl);
      if (erroFoto) { setErros((e) => ({ ...e, foto: erroFoto })); return; }
      setFoto(dataUrl);
    };
    leitor.onerror = () => setErros((e) => ({ ...e, foto: 'Não consegui ler a foto. Tente outra imagem.' }));
    leitor.readAsDataURL(arquivo);
  };

  const campo = (
    chave: string,
    rotulo: string,
    valor: string,
    aoMudar: (v: string) => void,
    opcoes: { tipo?: string; exemplo?: string; obrigatorio?: boolean; autoComplete?: string } = {},
  ) => (
    <div className="campo">
      <label htmlFor={`cadastro-${chave}`}>
        {rotulo}
        {opcoes.obrigatorio !== false ? ' *' : ' (opcional)'}
      </label>
      <input
        id={`cadastro-${chave}`}
        type={opcoes.tipo || 'text'}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        placeholder={opcoes.exemplo}
        autoComplete={opcoes.autoComplete}
        aria-invalid={Boolean(erros[chave])}
        aria-describedby={erros[chave] ? `erro-${chave}` : undefined}
        required={opcoes.obrigatorio !== false}
      />
      {erros[chave] && (
        <p id={`erro-${chave}`} className="erro" role="alert" style={{ marginTop: 6 }}>
          {erros[chave]}
        </p>
      )}
    </div>
  );

  return (
    <div className="tela-centro">
      <div className="tela-card">
        <div className="tela-logo">
          <img className="tela-logo-img" src="/logo-paralelo.svg" alt="Universo ParaLelo — inclusão, mobilidade e acessibilidade" width={1200} height={386} />
          <h1 className="tela-titulo">Cadastro no ParaLelo</h1>
          <p className="tela-sub">
            Cadastro completo: campos com * são obrigatórios. Nada é salvo incompleto.
          </p>
        </div>

        <button
          type="button"
          className="ouvir-destaque"
          onClick={async () => {
            setOuvindo(true);
            await falar(textoCriarPerfil(), config);
            setOuvindo(false);
          }}
        >
          🔊 {ouvindo ? 'Ouvindo…' : 'Ouvir esta tela'}
        </button>

        <div className="campo">
          <label>Que tipo de conta você quer criar? *</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Tipo de conta">
            <button
              type="button"
              className={`btn ${tipoConta === 'pessoal' ? '' : 'secundario'}`}
              aria-pressed={tipoConta === 'pessoal'}
              onClick={() => { if (!semConvite) { setTipoConta('pessoal'); setErros({}); } }}
              disabled={semConvite}
              aria-disabled={semConvite}
              style={{ flex: '1 1 160px', minHeight: 56, opacity: semConvite ? 0.55 : 1 }}
            >
              👤 Conta pessoal{semConvite ? ' — só com convite' : ''}
            </button>
            <button
              type="button"
              className={`btn ${tipoConta === 'empresarial' ? '' : 'secundario'}`}
              aria-pressed={tipoConta === 'empresarial'}
              onClick={() => { setTipoConta('empresarial'); setErros({}); }}
              style={{ flex: '1 1 160px', minHeight: 56 }}
            >
              🏥 Empresarial / Clínica{semConvite ? ' — sem convite' : ''}
            </button>
          </div>
          {semConvite && (
            <p className="ajuda" role="status">
              Você está sem convite: a conta empresarial/clínica abre direto, com o cadastro
              completo e exigente abaixo (CNPJ, razão social, responsável e acessibilidade do
              local). Conta pessoal só com link de convite de quem já está no ParaLelo.
              Atenção: a conta empresarial nasce aguardando o administrador validar a
              veracidade dos dados — o uso da rede só é liberado depois da aprovação.
            </p>
          )}
        </div>

        <div className="campo">
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
            <input
              id="cadastro-visivel-na-rede"
              type="checkbox"
              checked={visivelNaRede}
              disabled={conferindoVisibilidade}
              aria-describedby={conferindoVisibilidade || avisoVisibilidade ? 'cadastro-visivel-estado' : undefined}
              onChange={(e) => setVisivelNaRede(e.target.checked)}
              style={{ width: 24, height: 24, flex: '0 0 auto', marginTop: 2 }}
            />
            <span>
              <strong>Ficar visível na rede</strong> — marcando, você aparece nas buscas do
              ParaLelo (pessoas, comunidades e áreas, conforme o tipo da sua conta) para
              quem já está na rede te encontrar. Sem marcar, seu perfil não aparece em
              busca pública. Para mudar depois, volte ao cadastro — é o mesmo check, sem outro controle.
            </span>
          </label>
          {(conferindoVisibilidade || avisoVisibilidade) && (
            <p id="cadastro-visivel-estado" className="ajuda" role="status">
              {conferindoVisibilidade ? 'Conferindo sua escolha…' : avisoVisibilidade}
            </p>
          )}
        </div>

        {tipoConta === 'empresarial' && (
          <p className="ajuda" role="status">
            🏥 Conta empresarial/clínica: depois de criar, ela fica aguardando o administrador
            conferir a veracidade dos dados (CNPJ, razão social, responsável e registro).
            Só com a aprovação o uso da rede é liberado. Se for rejeitada, você recebe o
            motivo, corrige o cadastro e reenvia.
          </p>
        )}
        {Object.keys(erros).length > 0 && (
          <div className="erro" role="alert">
            Falta completar {Object.keys(erros).length} campo(s). Confira os avisos em cada campo — nada foi salvo ainda.
          </div>
        )}

        {tipoConta === 'pessoal' ? (
          <>
            {campo('nome', 'Nome completo', nome, setNome, { exemplo: 'Ex.: Maria da Silva', autoComplete: 'name' })}
            {campo('usuario', 'Usuário (@)', usuario, setUsuario, { exemplo: 'Ex.: maria.silva', autoComplete: 'username' })}
            {campo('email', 'E-mail', email, setEmail, { tipo: 'email', exemplo: 'voce@email.com', autoComplete: 'email' })}
            {campo('whatsapp', 'WhatsApp com DDD', whatsapp, setWhatsapp, { tipo: 'tel', exemplo: '41 99999-0000', autoComplete: 'tel' })}
            {campo('cidade', 'Cidade', cidade, setCidade, { exemplo: 'Ex.: São José dos Pinhais' })}
            <div className="campo">
              <label htmlFor="cadastro-uf">Estado (UF) *</label>
              <select id="cadastro-uf" value={uf} onChange={(e) => setUf(e.target.value)} aria-invalid={Boolean(erros.uf)}>
                <option value="">Escolha o estado</option>
                {UFS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              {erros.uf && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.uf}</p>}
            </div>
            <div className="campo">
              <label htmlFor="cadastro-bio">Sobre você *</label>
              <textarea
                id="cadastro-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Conte um pouco sobre você"
                aria-invalid={Boolean(erros.bio)}
              />
              {erros.bio && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.bio}</p>}
            </div>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>Dados da empresa/clínica</h2>
            {campo('empresaNome', 'Nome fantasia da empresa ou clínica', empresaNome, setEmpresaNome, { exemplo: 'Ex.: Clínica Vida Nova', autoComplete: 'organization' })}
            {campo('razaoSocial', 'Razão social (como está no CNPJ)', razaoSocial, setRazaoSocial, { exemplo: 'Ex.: Clínica Vida Nova Ltda' })}
            <div className="campo">
              <label htmlFor="cadastro-segmento">Tipo / segmento *</label>
              <select id="cadastro-segmento" value={segmento} onChange={(e) => setSegmento(e.target.value)} aria-invalid={Boolean(erros.segmento)}>
                <option value="">Escolha o segmento</option>
                {SEGMENTOS_EMPRESA.map((seg) => (
                  <option key={seg} value={seg}>{seg}</option>
                ))}
              </select>
              {erros.segmento && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.segmento}</p>}
            </div>
            {campo('cnpj', 'CNPJ', cnpj, (v) => setCnpj(formatarCnpj(v)), { exemplo: '00.000.000/0001-00' })}
            <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>Responsável pela conta</h2>
            {campo('responsavel', 'Nome completo do responsável', responsavel, setResponsavel, { exemplo: 'Ex.: Maria da Silva', autoComplete: 'name' })}
            {campo('cargoResponsavel', 'Cargo do responsável', cargoResponsavel, setCargoResponsavel, { exemplo: 'Ex.: sócia-diretora, gerente, administrador' })}
            {SEGMENTOS_SAUDE.includes(segmento) &&
              campo(
                'registroProfissional',
                segmento === 'Médico'
                  ? 'CRM do médico (conselho, UF e número)'
                  : segmento === 'Farmácia'
                    ? 'Registro do responsável técnico farmacêutico'
                    : 'Registro do responsável técnico (conselho e número)',
                registroProfissional,
                setRegistroProfissional,
                { exemplo: 'Ex.: CRM-PR 12345, CRF-PR 1234, CREFITO-PR 6789' },
              )}
            {segmento === 'Médico' && (
              <>
                <p className="ajuda" role="status">
                  Médico entra sem convite, com cadastro rígido, e nasce aguardando o
                  administrador validar CRM e identidade. Sem CNPJ, declare o CPF válido:
                  ele fica só neste aparelho para conferência e não é publicado na rede.
                </p>
                {campo('cpfResponsavel', 'CPF do médico (só se não tiver CNPJ)', cpfResponsavel, (v) => setCpfResponsavel(formatarCpf(v)), { exemplo: '000.000.000-00', obrigatorio: false })}
              </>
            )}
            {segmento === 'Farmácia' && (
              <div className="campo">
                <label htmlFor="cadastro-entregaRetirada">Entrega / retirada declarada pela farmácia *</label>
                <select id="cadastro-entregaRetirada" value={entregaRetirada} onChange={(e) => setEntregaRetirada(e.target.value)} aria-invalid={Boolean(erros.entregaRetirada)}>
                  <option value="">Declare como a farmácia atende</option>
                  <option value="entrega">Faz entrega</option>
                  <option value="retirada">Retirada no local</option>
                  <option value="ambos">Entrega e retirada</option>
                  <option value="nao-declarado">Não declarado por enquanto</option>
                </select>
                {erros.entregaRetirada && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.entregaRetirada}</p>}
              </div>
            )}
            {(segmento === 'Clínica de Terapias' || segmento === 'Terapias') && (
              <>
                {campo('tiposTerapia', 'Tipos de terapia oferecidos', tiposTerapia, setTiposTerapia, { exemplo: 'Ex.: fisioterapia, psicologia, fonoaudiologia' })}
                {campo('profissionaisRegistros', 'Profissionais e registros (quando aplicável)', profissionaisRegistros, setProfissionaisRegistros, { exemplo: 'Ex.: Ana Souza — CREFITO-PR 12345' })}
                <div className="campo">
                  <label htmlFor="cadastro-modalidadeSessao">Sessão individual ou em grupo *</label>
                  <select id="cadastro-modalidadeSessao" value={modalidadeSessao} onChange={(e) => setModalidadeSessao(e.target.value)} aria-invalid={Boolean(erros.modalidadeSessao)}>
                    <option value="">Declare a modalidade</option>
                    <option value="individual">Individual</option>
                    <option value="grupo">Em grupo</option>
                    <option value="ambos">Individual e em grupo</option>
                  </select>
                  {erros.modalidadeSessao && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.modalidadeSessao}</p>}
                </div>
              </>
            )}
            {(segmento === 'Médico' || segmento === 'Clínica de Terapias' || segmento === 'Terapias') && (
              <div className="campo">
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
                  <input type="checkbox" checked={atendimentoOnline} onChange={(e) => setAtendimentoOnline(e.target.checked)} style={{ width: 24, height: 24, flex: '0 0 auto', marginTop: 2 }} />
                  <span><strong>Atendimento online</strong> — atendo também (ou somente) online. Sem endereço físico, cidade, UF e contatos continuam obrigatórios.</span>
                </label>
              </div>
            )}
            {campo('usuario', 'Usuário da empresa (@)', usuario, setUsuario, { exemplo: 'Ex.: clinica.vidanova', autoComplete: 'username' })}
            {campo('email', 'E-mail comercial', email, setEmail, { tipo: 'email', exemplo: 'contato@empresa.com.br', autoComplete: 'email' })}
            {campo('whatsapp', 'WhatsApp comercial com DDD', whatsapp, (v) => setWhatsapp(formatarTelefone(v)), { tipo: 'tel', exemplo: '(41) 99999-0000', autoComplete: 'tel' })}
            {campo('telefone', 'Telefone fixo/comercial', telefone, (v) => setTelefone(formatarTelefone(v)), { tipo: 'tel', exemplo: '(41) 3333-0000', obrigatorio: false })}
            <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>Endereço completo</h2>
            {campo('cep', 'CEP', cep, (v) => setCep(formatarCep(v)), { exemplo: '83005-000', autoComplete: 'postal-code' })}
            {campo('endereco', 'Rua / avenida', endereco, setEndereco, { exemplo: 'Ex.: Rua das Flores', autoComplete: 'street-address' })}
            {campo('numero', 'Número', numero, setNumero, { exemplo: 'Ex.: 123 ou S/N' })}
            {campo('complemento', 'Complemento', complemento, setComplemento, { exemplo: 'Sala, andar, bloco…', obrigatorio: false })}
            {campo('bairro', 'Bairro', bairro, setBairro, { exemplo: 'Ex.: Centro' })}
            {campo('cidade', 'Cidade', cidade, setCidade, { exemplo: 'Ex.: São José dos Pinhais', autoComplete: 'address-level2' })}
            <div className="campo">
              <label htmlFor="cadastro-uf">Estado (UF) *</label>
              <select id="cadastro-uf" value={uf} onChange={(e) => setUf(e.target.value)} aria-invalid={Boolean(erros.uf)}>
                <option value="">Escolha o estado</option>
                {UFS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              {erros.uf && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.uf}</p>}
            </div>
            <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>Atendimento</h2>
            <div className="campo">
              <label htmlFor="cadastro-descricao">Descrição da empresa/clínica *</label>
              <textarea
                id="cadastro-descricao"
                value={descricaoEmpresa}
                onChange={(e) => setDescricaoEmpresa(e.target.value)}
                placeholder="O que a empresa/clínica faz, para quem atende, diferenciais… (pelo menos 40 letras)"
                aria-invalid={Boolean(erros.descricao)}
              />
              {erros.descricao && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.descricao}</p>}
            </div>
            {campo('especialidades', 'Especialidades / serviços oferecidos', especialidades, setEspecialidades, { exemplo: 'Ex.: fisioterapia, psicologia, nutrição' })}
            {campo('convenios', 'Convênios aceitos', convenios, setConvenios, { exemplo: 'Ex.: Unimed, Amil, particular', obrigatorio: false })}
            {campo('horarios', 'Horários de atendimento', horarios, setHorarios, { exemplo: 'Seg a Sex, 8h às 18h · Sáb, 8h às 12h' })}
            <div className="campo">
              <label id="cadastro-acessibilidadeLocal" tabIndex={-1}>Acessibilidade do local *</label>
              <p className="card-sub">Marque tudo o que o local realmente oferece. Se ainda não houver, marque a última opção — não prometa o que não existe.</p>
              {RECURSOS_ACESSIBILIDADE_EMPRESA.map((recurso) => (
                <label key={recurso} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44, fontWeight: 400 }}>
                  <input
                    type="checkbox"
                    checked={acessibilidadeLocal.includes(recurso)}
                    onChange={(e) =>
                      setAcessibilidadeLocal((atual) =>
                        e.target.checked ? [...atual, recurso] : atual.filter((r) => r !== recurso),
                      )
                    }
                    style={{ width: 24, height: 24, flex: '0 0 auto' }}
                  />
                  {recurso}
                </label>
              ))}
              {erros.acessibilidadeLocal && (
                <p id="erro-acessibilidadeLocal" className="erro" role="alert" style={{ marginTop: 6 }}>{erros.acessibilidadeLocal}</p>
              )}
            </div>
            {campo('site', 'Site', site, setSite, { tipo: 'url', exemplo: 'https://www.empresa.com.br', obrigatorio: false })}
            <div className="campo">
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
                <input
                  id="cadastro-declaracao"
                  type="checkbox"
                  checked={declaracao}
                  onChange={(e) => setDeclaracao(e.target.checked)}
                  aria-invalid={Boolean(erros.declaracao)}
                  style={{ width: 24, height: 24, flex: '0 0 auto', marginTop: 2 }}
                />
                <span>
                  Declaro que sou responsável por esta empresa/clínica, que os dados acima são verdadeiros
                  e que respondo pelas informações publicadas nesta conta. *
                </span>
              </label>
              {erros.declaracao && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.declaracao}</p>}
            </div>
          </>
        )}

        {tipoConta === 'empresarial' && (
          <>
            <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>Senha da conta</h2>
            <p className="ajuda">É com o e-mail acima e esta senha que a empresa/clínica entra depois. A conta nasce aguardando validação do administrador.</p>
            <div className="campo">
              <label htmlFor="cadastro-senha">Senha *</label>
              <input id="cadastro-senha" type={mostrarSenhaCadastro ? 'text' : 'password'} value={senhaCadastro} onChange={(e) => setSenhaCadastro(e.target.value)} autoComplete="new-password" aria-invalid={Boolean(erros.senha)} />
              <p className="ajuda">Mínimo de 8 caracteres, misturando letras e números. {forcaSenha(senhaCadastro)}</p>
            </div>
            <div className="campo">
              <label htmlFor="cadastro-confirmar-senha">Confirmar a senha *</label>
              <input id="cadastro-confirmar-senha" type={mostrarSenhaCadastro ? 'text' : 'password'} value={confirmarSenhaCadastro} onChange={(e) => setConfirmarSenhaCadastro(e.target.value)} autoComplete="new-password" aria-invalid={Boolean(erros.senha)} />
              {erros.senha && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.senha}</p>}
            </div>
            <button type="button" className="btn secundario" onClick={() => setMostrarSenhaCadastro((v) => !v)} aria-pressed={mostrarSenhaCadastro}>{mostrarSenhaCadastro ? 'Ocultar senha' : 'Mostrar senha'}</button>
          </>
        )}
        <div className="campo">
          <label>{tipoConta === 'empresarial' ? 'Logo da empresa (opcional)' : 'Foto de perfil (opcional)'}</label>
          <input ref={inputFoto} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {foto && <img src={foto} alt="Pré-visualização da foto" style={{ marginTop: 10, borderRadius: 12, maxHeight: 180 }} />}
        </div>
        <button type="button" className="btn grande" onClick={salvar}>
          {tipoConta === 'empresarial' ? 'Criar conta empresarial — aguardar validação do administrador' : 'Salvar cadastro'}
        </button>
      </div>
    </div>
  );
}
