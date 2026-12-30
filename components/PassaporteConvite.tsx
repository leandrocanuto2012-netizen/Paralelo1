// "Passaporte ParaLelo" — o cartão de convite em formato de
// documento oficial: foto de quem convida (real ou iniciais — nunca
// inventada), nome, apresentação, QR com o link do convite e a
// validade (1 dia) como num passaporte. Abaixo, os carimbos (um por
// pessoa que entrou com o link) e o nível de recompensa (só
// reconhecimento — nenhum valor em dinheiro, desconto ou vantagem
// material; o concreto é o Leandro quem define depois).
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Carimbo, ConviteLink } from '../lib/types';
import type { PontuacaoConvidador } from '../lib/store';
import { dadosCartaoConvite, formatarValidadeConvite, nivelRecompensa, urlConvite } from '../lib/store';
import IconeRede from './IconeRede';

interface Props {
  convite: ConviteLink;
  carimbos: Carimbo[];
  // Pontuação do convidador (taxa de aceitação) — mostra no passaporte.
  pontuacao?: PontuacaoConvidador;
  // Compartilhar o link do convite (Web Share / WhatsApp / copiar).
  onCompartilharLink?: (link: string) => void;
}

function linhaMrz(nome: string, token: string): string {
  const base = `P<PARALELO<${nome.toUpperCase().replace(/[^A-Z ]/g, '')}<<${token.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
  return (base + '<'.repeat(44)).slice(0, 44);
}

export default function PassaporteConvite({ convite, carimbos, pontuacao, onCompartilharLink }: Props) {
  const dados = dadosCartaoConvite(convite);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const nivel = nivelRecompensa(carimbos.length, pontuacao?.taxa ?? null);
  const carimbosDoConvite = carimbos.filter((c) => c.conviteId === convite.id);
  const iniciais = (convite.convidadorNome.trim()[0] || 'P').toUpperCase();
  const link = urlConvite(convite.token);
  // Link antigo sem assinatura, expirado ou revogado barra quem recebe:
  // não compartilha nem copia — quem convida cria um convite novo.
  const linkVale = Boolean(convite.assinado) && !convite.revogado && convite.expiraEm > Date.now();

  useEffect(() => {
    let ativo = true;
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
  }, [dados.qr]);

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
    <div className="passaporte" aria-label={`Passaporte ParaLelo de ${convite.convidadorNome}`}>
      <div className="passaporte-topo">
        <span className="passaporte-titulo">Passaporte ParaLelo</span>
        <span className="passaporte-sub">Universo ParaLelo · Convite oficial</span>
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
            <span className="passaporte-valor">1 dia — até {formatarValidadeConvite(dados.expiraEm)}</span>
          </div>
          <div className="passaporte-campo">
            <span className="passaporte-rotulo">Link</span>
            <span className="passaporte-valor">
              {convite.assinado ? 'Assinado — verificado no servidor' : 'Antigo sem assinatura — não vale mais, crie um novo'}
            </span>
          </div>
        </div>
        <div className="passaporte-qr">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt={`QR do convite de ${dados.nome}`} />
          ) : (
            <span className="passaporte-qr-falta">QR a caminho…</span>
          )}
          <span className="passaporte-qr-legenda">Aponte a câmera para entrar</span>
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
            Este link não vale mais e barraria quem recebesse. Crie um convite novo aqui no Passaporte e mande o link novo.
          </p>
        )}
      </div>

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
        <p className="nota-honesta">
          A pontuação é a taxa de aceitação: mandar muitos convites e poucos aceitarem é pontuação ruim.
          Só gente de verdade entra na rede — sem fakes.
        </p>
      </div>
    </div>
  );
}
