// Cadastro super completo do ParaLelo: conta pessoal ou empresarial
// (clínica/empresa), escolhida aqui na tela de registro. Campos
// obrigatórios marcados com *, validação exigente por campo com erro
// claro e acessível — não salva incompleto nem finge que salvou.
// Botões grandes, alto contraste e leitura da tela pela voz.
import { useRef, useState } from 'react';
import type { Acessibilidade, Perfil } from '../lib/types';
import type { DadosEmpresa, ErrosCadastro, TipoConta } from '../lib/cadastro';
import {
  SEGMENTOS_EMPRESA,
  UFS,
  cadastroCompleto,
  validarCadastroEmpresarial,
  validarCadastroPessoal,
} from '../lib/cadastro';
import { falar, textoCriarPerfil } from '../lib/voz';
import { useAnuncioAutomatico } from './useAnuncio';

interface Props {
  config: Acessibilidade;
  perfilInicial: Perfil;
  onSalvar: (p: Perfil) => void;
}

export default function CriarPerfil({ config, perfilInicial, onSalvar }: Props) {
  const [tipoConta, setTipoConta] = useState<TipoConta>(perfilInicial.tipoConta || 'pessoal');
  const perfilSemente = perfilInicial.bio === 'Primeiro post do ParaLelo';
  const [nome, setNome] = useState(perfilSemente ? '' : perfilInicial.nome);
  const [usuario, setUsuario] = useState(perfilSemente ? '' : perfilInicial.usuario);
  const [email, setEmail] = useState(perfilInicial.email || '');
  const [whatsapp, setWhatsapp] = useState(perfilInicial.whatsapp || '');
  const [bio, setBio] = useState(perfilSemente ? '' : perfilInicial.bio);
  const [cidade, setCidade] = useState(perfilSemente ? '' : perfilInicial.cidade || '');
  const [uf, setUf] = useState(perfilInicial.uf || 'PR');
  const [foto, setFoto] = useState<string | undefined>(perfilInicial.foto);
  const emp = perfilInicial.empresa;
  const [empresaNome, setEmpresaNome] = useState(emp?.nome || '');
  const [segmento, setSegmento] = useState(emp?.segmento || 'Clínica');
  const [cnpj, setCnpj] = useState(emp?.cnpj || '');
  const [responsavel, setResponsavel] = useState(emp?.responsavel || '');
  const [endereco, setEndereco] = useState(emp?.endereco || '');
  const [descricaoEmpresa, setDescricaoEmpresa] = useState(emp?.descricao || '');
  const [horarios, setHorarios] = useState(emp?.horarios || '');
  const [site, setSite] = useState(emp?.site || '');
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
        segmento,
        cnpj,
        responsavel,
        usuario,
        email,
        whatsapp,
        endereco,
        cidade,
        uf,
        descricao: descricaoEmpresa,
        horarios,
        site,
      });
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
            segmento,
            cnpj: cnpj.trim() || undefined,
            responsavel: responsavel.trim(),
            email: email.trim(),
            whatsapp: whatsapp.trim(),
            endereco: endereco.trim(),
            cidade: cidade.trim(),
            uf: uf.toUpperCase(),
            descricao: descricaoEmpresa.trim(),
            horarios: horarios.trim(),
            site: site.trim() || undefined,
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
    });
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => setFoto(String(leitor.result));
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
              onClick={() => { setTipoConta('pessoal'); setErros({}); }}
              style={{ flex: '1 1 160px', minHeight: 56 }}
            >
              👤 Conta pessoal
            </button>
            <button
              type="button"
              className={`btn ${tipoConta === 'empresarial' ? '' : 'secundario'}`}
              aria-pressed={tipoConta === 'empresarial'}
              onClick={() => { setTipoConta('empresarial'); setErros({}); }}
              style={{ flex: '1 1 160px', minHeight: 56 }}
            >
              🏥 Empresarial / Clínica
            </button>
          </div>
        </div>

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
            {campo('empresaNome', 'Nome da empresa ou clínica', empresaNome, setEmpresaNome, { exemplo: 'Ex.: Clínica Vida Nova' })}
            <div className="campo">
              <label htmlFor="cadastro-segmento">Tipo / segmento *</label>
              <select id="cadastro-segmento" value={segmento} onChange={(e) => setSegmento(e.target.value)}>
                {SEGMENTOS_EMPRESA.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {erros.segmento && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.segmento}</p>}
            </div>
            {campo('cnpj', 'CNPJ', cnpj, setCnpj, { exemplo: '00.000.000/0001-00', obrigatorio: false })}
            {campo('responsavel', 'Nome completo do responsável', responsavel, setResponsavel, { exemplo: 'Ex.: Maria da Silva' })}
            {campo('usuario', 'Usuário da empresa (@)', usuario, setUsuario, { exemplo: 'Ex.: clinica.vidanova', autoComplete: 'username' })}
            {campo('email', 'E-mail comercial', email, setEmail, { tipo: 'email', exemplo: 'contato@empresa.com.br', autoComplete: 'email' })}
            {campo('whatsapp', 'WhatsApp comercial com DDD', whatsapp, setWhatsapp, { tipo: 'tel', exemplo: '41 99999-0000', autoComplete: 'tel' })}
            {campo('endereco', 'Endereço completo', endereco, setEndereco, { exemplo: 'Rua, número e bairro' })}
            {campo('cidade', 'Cidade', cidade, setCidade, { exemplo: 'Ex.: São José dos Pinhais' })}
            <div className="campo">
              <label htmlFor="cadastro-uf">Estado (UF) *</label>
              <select id="cadastro-uf" value={uf} onChange={(e) => setUf(e.target.value)} aria-invalid={Boolean(erros.uf)}>
                {UFS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              {erros.uf && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.uf}</p>}
            </div>
            <div className="campo">
              <label htmlFor="cadastro-descricao">Descrição da empresa/clínica *</label>
              <textarea
                id="cadastro-descricao"
                value={descricaoEmpresa}
                onChange={(e) => setDescricaoEmpresa(e.target.value)}
                placeholder="O que a empresa/clínica faz, para quem atende…"
                aria-invalid={Boolean(erros.descricao)}
              />
              {erros.descricao && <p className="erro" role="alert" style={{ marginTop: 6 }}>{erros.descricao}</p>}
            </div>
            {campo('horarios', 'Horários de atendimento', horarios, setHorarios, { exemplo: 'Seg a Sex, 8h às 18h · Sáb, 8h às 12h' })}
            {campo('site', 'Site', site, setSite, { tipo: 'url', exemplo: 'https://www.empresa.com.br', obrigatorio: false })}
          </>
        )}

        <div className="campo">
          <label>{tipoConta === 'empresarial' ? 'Logo da empresa (opcional)' : 'Foto de perfil (opcional)'}</label>
          <input ref={inputFoto} type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {foto && <img src={foto} alt="Pré-visualização da foto" style={{ marginTop: 10, borderRadius: 12, maxHeight: 180 }} />}
        </div>
        <button type="button" className="btn grande" onClick={salvar}>
          {tipoConta === 'empresarial' ? 'Criar conta empresarial' : 'Salvar cadastro'}
        </button>
      </div>
    </div>
  );
}
