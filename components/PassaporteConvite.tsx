// "Passaporte ParaLelo" — o cartão de convite em formato de
// documento oficial: foto de quem convida (real ou iniciais — nunca
// inventada), nome, apresentação, QR com o link do convite e a
// validade real como num passaporte. Abaixo, os carimbos (um por
// pessoa que entrou com o link) e o nível de recompensa (só
// reconhecimento — nenhum valor em dinheiro, desconto ou vantagem
// material; o concreto é o Leandro quem define depois).
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Carimbo, ConviteLink } from '../lib/types';
import type { PontuacaoConvidador } from '../lib/store';
import { conviteLinkExpirado, conviteLinkVale, dadosCartaoConvite, dadosImpressaoPassaporte, estadoCarimboPassaporte, formatarDuracaoConvite, formatarTempoRestanteConvite, formatarValidadeConvite, nivelRecompensa, passaporteCheio, podeCancelarConviteLink, urlConvite } from '../lib/store';
import IconeRede from './IconeRede';
import type { LimiteConvites } from '../lib/convites-cliente';

interface Props {
  convite: ConviteLink;
  carimbos: Carimbo[];
  // Pontuação do convidador (taxa de aceitação) — mostra no passaporte.
  pontuacao?: PontuacaoConvidador;
  // Compartilhar o link do convite (Web Share / WhatsApp / copiar).
  onCompartilharLink?: (link: string) => void;
  // Cancelar/revogar este link de verdade (salva). Vale
  // também para expirado: libera o Passaporte sem travar convite novo.
  // Devolve mensagem de erro honesta ou null quando gravou.
  onCancelarConvite?: (id: string) => Promise<string | null>;
  // Situação do limite de convites pendentes contada no ParaLelo.
  limiteConvites?: LimiteConvites | null;
}

function linhaMrz(nome: string, token: string): string {
  const base = `P<PARALELO<${nome.toUpperCase().replace(/[^A-Z ]/g, '')}<<${token.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
  return (base + '<'.repeat(44)).slice(0, 44);
}

export default function PassaporteConvite({ convite, carimbos, pontuacao, onCompartilharLink, onCancelarConvite, limiteConvites }: Props) {
  const dados = dadosCartaoConvite(convite);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [erroCancelar, setErroCancelar] = useState<string | null>(null);
  // Impressão: QR/link fora do papel por padrão; só entra com escolha
  // do usuário sabendo que quem tiver o papel pode usar o link.
  const [incluirQrImpressao, setIncluirQrImpressao] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const nivel = nivelRecompensa(carimbos.length, pontuacao?.taxa ?? null);
  const carimbosDoConvite = carimbos.filter((c) => c.conviteId === convite.id);
  const iniciais = (convite.convidadorNome.trim()[0] || 'P').toUpperCase();
  const link = urlConvite(convite.token);
  // Link antigo sem assinatura, expirado ou revogado barra quem recebe:
  // não compartilha nem copia — quem convida cria um convite novo.
  // Expirado não trava convite novo e pode ser cancelado de verdade.
  const linkVale = conviteLinkVale(convite);
  const expirado = conviteLinkExpirado(convite);
  const carimboEstado = estadoCarimboPassaporte(convite, carimbos);
  const cheio = limiteConvites ? limiteConvites.passaporteCheio : passaporteCheio(carimbos.length, pontuacao?.taxa ?? null);
  const impressao = dadosImpressaoPassaporte(convite, carimbos, incluirQrImpressao);
  const estadoLink = convite.usos > 0
    ? 'Aceito — cadastro feito; não é possível revogar'
    : convite.recusado
      ? 'Recusado pelo convidado — vaga liberada'
      : convite.revogado && !convite.canceladoAutomatico
        ? 'Revogado por quem convidou — vaga liberada'
        : expirado
          ? `Expirado e cancelado automaticamente em ${formatarValidadeConvite(convite.expiraEm)} — vaga liberada`
      : convite.assinado
        ? 'Assinado — verificado no ParaLelo'
        : 'Antigo sem assinatura — não vale mais, crie um novo';

  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 30000);
    return () => window.clearInterval(relogio);
  }, []);

  useEffect(() => {
    let ativo = true;
    if (!linkVale) {
      setQrDataUrl(null);
      return () => {
        ativo = false;
      };
    }
    QRCode.toDataURL(dados.qr, { width: 180, margin: 1 })
      .then((url) => {
        if (ativo) setQrDataUrl(url);
      })
      .catch(() => {
        if (ativo) setQrDataUrl(null);
      });
    return () => {
      ativo = false;
    };
  }, [dados.qr, linkVale]);

  const cancelar = async () => {
    if (!onCancelarConvite || cancelando) return;
    setCancelando(true);
    setErroCancelar(null);
    try {
      const erro = await onCancelarConvite(convite.id);
      if (erro) setErroCancelar(erro);
    } catch {
      setErroCancelar('Não consegui gravar o cancelamento no ParaLelo agora. Tente de novo.');
    } finally {
      setCancelando(false);
    }
  };

  const compartilhar = async () => {
    const texto = `Venha para o ParaLelo! ${convite.convidadorNome} te convidou: ${convite.apresentacao} — ${link}`;
    const nav = window.navigator as Navigator & { share?: (d: { title?: string; text: string; url?: string }) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: 'Convite para o ParaLelo', text: texto, url: link });
        return;
      }
      throw new Error('sem-share');
    } catch {
      try {
        await navigator.clipboard.writeText(link);
        setCopiado(true);
      } catch {
        window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
      }
    }
    onCompartilharLink?.(link);
  };

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <div
      className={`passaporte passaporte-animado${incluirQrImpressao ? ' imprimir-com-qr' : ''}`}
      aria-label={`Passaporte ParaLelo de ${convite.convidadorNome}`}
    >
      <div className="passaporte-topo">
        <span className="passaporte-titulo">Passaporte ParaLelo</span>
        <span className="passaporte-sub">Universo ParaLelo · Convite oficial</span>
      </div>
      <div className="passaporte-carimbos-estado" aria-label={`Estado do convite: ${carimboEstado.rotulo}`}>
        <span className={`passaporte-carimbo-grande estado-${carimboEstado.estado}`}>
          {carimboEstado.rotulo}
          {carimboEstado.data ? <small>{new Date(carimboEstado.data).toLocaleDateString('pt-BR')}</small> : null}
        </span>
        {cheio && (
          <span className="passaporte-carimbo-grande estado-cheio">
            PASSAPORTE CHEIO
            <small>nível máximo</small>
          </span>
        )}
      </div>
      <div className="passaporte-corpo">
        <div className="passaporte-foto" aria-hidden="true">
          {convite.convidadorFoto ? <img src={convite.convidadorFoto} alt="" /> : iniciais}
        </div>
        <div className="passaporte-dados">
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Nome</span>
            <span className="passaporte-valor">{dados.nome}</span>
          </div>
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Usuário</span>
            <span className="passaporte-valor">{dados.usuario || '—'}</span>
          </div>
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Apresentação</span>
            <span className="passaporte-valor">{dados.apresentacao}</span>
          </div>
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Validade</span>
            <span className="passaporte-valor">{formatarDuracaoConvite(convite.criadoEm, dados.expiraEm)} — até {formatarValidadeConvite(dados.expiraEm)} ({formatarTempoRestanteConvite(dados.expiraEm, agora)})</span>
          </div>
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Link</span>
            <span className="passaporte-valor">{estadoLink}</span>
          </div>
        </div>
        <div className="passaporte-qr">
          {!linkVale ? (
            <span className="passaporte-qr-falta">QR desativado — este link não vale mais</span>
          ) : qrDataUrl ? (
            <img src={qrDataUrl} alt={`QR do convite de ${dados.nome}`} />
          ) : (
            <span className="passaporte-qr-falta">QR a caminho…</span>
          )}
          <span className="passaporte-qr-legenda">
            {linkVale ? 'Aponte a câmera para entrar' : 'Gere um convite novo para ter um QR válido'}
          </span>
        </div>
      </div>
      <div className="passaporte-mrz" aria-hidden="true">{linhaMrz(dados.nome, convite.token)}</div>
      <div className="passaporte-acoes">
        {linkVale ? (
          <>
            <button type="button" className="btn pequeno" onClick={() => void compartilhar()}>
              Compartilhar convite
            </button>
            <button type="button" className="btn secundario pequeno" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Venha para o ParaLelo! ${convite.convidadorNome} te convidou: ${convite.apresentacao} — ${link}`)}`, '_blank')}>
              <IconeRede rede="whatsapp" /> Mandar no WhatsApp
            </button>
            <button type="button" className="btn secundario pequeno" onClick={() => void copiarLink()}>
              {copiado ? 'Link copiado ✓' : 'Copiar link'}
            </button>
          </>
        ) : (
          <p className="ajuda" role="status">
            Este link não vale mais e barraria quem recebesse. Ele não trava convite novo:
            crie um convite novo aqui no Passaporte e mande o link novo.
          </p>
        )}
        <button type="button" className="btn secundario pequeno" onClick={() => window.print()}>
          Imprimir passaporte
        </button>
        <label className="passaporte-imprimir-qr">
          <input
            type="checkbox"
            checked={incluirQrImpressao}
            onChange={(e) => setIncluirQrImpressao(e.target.checked)}
            disabled={!linkVale}
          />
          Incluir QR do convite na impressão — atenção: quem tiver o papel com o QR/link pode usar o convite.
          Sem marcar, o papel sai sem QR, sem link e sem token.
        </label>
        {onCancelarConvite && podeCancelarConviteLink(convite) && (
          <button type="button" className="btn secundario pequeno" onClick={() => void cancelar()} disabled={cancelando}>
            {cancelando ? 'Cancelando…' : expirado ? 'Cancelar link expirado' : 'Cancelar este link'}
          </button>
        )}
        {erroCancelar && (
          <p className="ajuda" role="alert">
            {erroCancelar}
          </p>
        )}
      </div>

      <p className="passaporte-so-impressao">
        {impressao.link
          ? `Link do convite (impresso por sua escolha): ${impressao.link}`
          : 'QR, link e token do convite não foram impressos, por segurança.'}
      </p>
      <div className="passaporte-carimbos">
        <h4>
          Carimbos ({carimbosDoConvite.length})
          {nivel.total > 0 && (
            <span className="passaporte-nivel"> · {nivel.titulo}</span>
          )}
        </h4>
        {carimbosDoConvite.length === 0 && (
          <p>Nenhum carimbo ainda — quando alguém entrar com este link, o carimbo aparece aqui.</p>
        )}
        {carimbosDoConvite.length > 0 && (
          <div className="passaporte-pagina-carimbos" aria-label="Página de carimbos do passaporte">
            {carimbosDoConvite.map((c, i) => (
              <span key={c.id} className={`passaporte-carimbo-visual giro-${i % 3}`} style={{ animationDelay: `${i * 120}ms` }}>
                <strong>✓ {c.convidadoNome}</strong>
                <small>entrou · {new Date(c.criadoEm).toLocaleDateString('pt-BR')}</small>
              </span>
            ))}
          </div>
        )}
        {carimbosDoConvite.map((c) => (
          <div key={c.id} className="passaporte-carimbo">
            <span className="passaporte-carimbo-selo" aria-hidden="true">✓</span>
            <span>
              <strong>{c.convidadoNome}</strong> entrou no ParaLelo ·{' '}
              {new Date(c.criadoEm).toLocaleDateString('pt-BR')}
            </span>
          </div>
        ))}
        <p className="passaporte-recompensa">
          Nível do passaporte: <strong>{nivel.titulo}</strong> ({nivel.total} {nivel.total === 1 ? 'carimbo' : 'carimbos'})
          {nivel.proximoMarco !== null
            ? ` — faltam ${nivel.faltam} para o próximo nível${nivel.taxaMinimaProximo ? ` (e taxa de aceitação de ${Math.round(nivel.taxaMinimaProximo * 100)}%)` : ''}.`
            : ' — nível máximo!'}
        </p>
        <p className="passaporte-pontuacao">
          Pontuação do convidador:{' '}
          {pontuacao && pontuacao.taxa !== null ? (
            <strong>
              {pontuacao.rotulo} — {pontuacao.aceitos} de {pontuacao.enviados} convites aceitos
            </strong>
          ) : (
            <strong>Sem pontuação ainda — envie o seu primeiro convite.</strong>
          )}
        </p>
        {limiteConvites && (
          <p className="passaporte-pontuacao" role="status">
            {limiteConvites.admin
              ? `Convites pendentes: ${limiteConvites.pendentes} · sem limite para administrador.`
              : limiteConvites.passaporteCheio
                ? `Convites pendentes: ${limiteConvites.pendentes} · sem limite: passaporte cheio (nível máximo, ${limiteConvites.carimbos} carimbos).`
                : `Convites pendentes: ${limiteConvites.pendentes} de ${limiteConvites.limite} · restam ${limiteConvites.restantes ?? 0}. Se algum não for efetivado, revogue para liberar a vaga.`}
          </p>
        )}
        <p className="nota-honesta">
          A pontuação é a taxa de aceitação: mandar muitos convites e poucos aceitarem é pontuação ruim.
          Só gente de verdade entra na rede — sem fakes.
        </p>
      </div>
    </div>
  );
}
