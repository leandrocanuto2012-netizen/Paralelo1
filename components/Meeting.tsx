// Aba Meeting (Encontros) — todos os encontros marcados, lidos da
// MESMA base que a aba Amigos usa (amigos + convites). Nada é
// duplicado, nada é inventado: sem encontro marcado, a tela diz que
// não há encontro ainda. Tocar num encontro mostra os detalhes (com
// quem, quando, onde) com o mapa do lugar.
import { useState } from 'react';
import type { Acessibilidade, Amigo, ConviteAmizade } from '../lib/types';
import { listarEncontros, type EncontroMarcado } from '../lib/store';
import { linkGoogleMaps } from '../lib/mapas';
import { formatarEncontro } from './Amigos';
import MapaLugar from './MapaLugar';
import { descrever } from '../lib/voz';
import { useAnuncioTela } from './useAnuncio';

interface Props {
  amigos: Amigo[];
  convites: ConviteAmizade[];
  config: Acessibilidade;
  onIrAmigos: () => void;
  // Cancelar um encontro confirmado (a amizade continua).
  onCancelarEncontro?: (amigoId: string) => void;
  // Aceitar um convite recebido com encontro: confirma o encontro.
  onAceitarConvite?: (conviteId: string) => string | null;
}

export const TEXTO_DESCRICAO_MEETING =
  'Tela Encontros. Aqui ficam todos os encontros marcados com os seus amigos — os confirmados e os propostos nos convites. Toque num encontro para ver com quem, quando e onde, e o mapa do lugar.';

const ROTULO_ORIGEM: Record<EncontroMarcado['origem'], string> = {
  amigo: 'Encontro confirmado',
  'convite-enviado': 'Proposto no convite enviado — aguardando',
  'convite-recebido': 'Proposto no convite recebido — aguardando',
};

function dataCurta(data: string): { dia: string; mes: string } {
  const [, mes, dia] = data.split('-');
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  return { dia, mes: meses[Number(mes) - 1] || '' };
}

export default function Meeting({ amigos, convites, config, onIrAmigos, onCancelarEncontro, onAceitarConvite }: Props) {
  useAnuncioTela(TEXTO_DESCRICAO_MEETING, config);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [confirmandoCancelarId, setConfirmandoCancelarId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const encontros = listarEncontros(amigos, convites);

  const cancelarEncontro = (e: EncontroMarcado) => {
    if (!e.amigoId || !onCancelarEncontro) return;
    if (confirmandoCancelarId !== e.id) {
      setConfirmandoCancelarId(e.id);
      return;
    }
    onCancelarEncontro(e.amigoId);
    setConfirmandoCancelarId(null);
    setAbertoId(null);
    setAviso('Encontro cancelado. A amizade continua.');
    void descrever('Encontro cancelado.', config);
  };

  const aceitarEConfirmar = (e: EncontroMarcado) => {
    if (!e.conviteId || !onAceitarConvite) return;
    const msg = onAceitarConvite(e.conviteId);
    if (msg) {
      setAviso(msg);
      return;
    }
    setAviso('Convite aceito — encontro confirmado!');
    void descrever('Convite aceito, encontro confirmado!', config);
  };

  return (
    <div>
      <div className="card">
        <h2>Encontros</h2>
        <p className="card-sub">
          Todos os encontros marcados com os seus amigos — os confirmados e os que estão nos convites.
        </p>
        <button
          type="button"
          className="btn secundario pequeno"
          style={{ marginBottom: 16 }}
          onClick={() => void descrever(TEXTO_DESCRICAO_MEETING, config)}
        >
          Ouvir esta tela
        </button>

        {aviso && <div className="sucesso" role="status" style={{ marginBottom: 12 }}>{aviso}</div>}

        {encontros.length === 0 && (
          <div className="vazio">
            <div className="vazio-icone">📅</div>
            <p><strong>Nenhum encontro marcado ainda.</strong></p>
            <p>Quando você marcar um encontro com um amigo ou num convite, ele aparece aqui.</p>
            <button type="button" className="btn" style={{ marginTop: 12 }} onClick={onIrAmigos}>
              Marcar um encontro em Amigos
            </button>
          </div>
        )}

        {encontros.map((e) => {
          const { dia, mes } = dataCurta(e.encontro.data);
          const aberto = abertoId === e.id;
          return (
            <article key={e.id} className="meeting-card">
              <button
                type="button"
                className="meeting-cabecalho"
                onClick={() => setAbertoId(aberto ? null : e.id)}
                aria-expanded={aberto}
              >
                <span className="meeting-data" aria-hidden="true">
                  <span className="meeting-dia">{dia}</span>
                  <span className="meeting-mes">{mes}</span>
                </span>
                <span className="meeting-corpo">
                  <span className="meeting-quem">{e.comQuem}</span>
                  <span className="meeting-quando">{formatarEncontro(e.encontro)}</span>
                  <span className={`meeting-status ${e.confirmado ? 'confirmado' : 'aguardando'}`}>
                    {e.confirmado ? '✓ ' : '◷ '}{ROTULO_ORIGEM[e.origem]}
                  </span>
                </span>
                <span className="meeting-seta" aria-hidden="true">{aberto ? '▴' : '▾'}</span>
              </button>
              {aberto && (
                <div className="meeting-detalhes">
                  <p><strong>Com quem:</strong> {e.comQuem}</p>
                  <p><strong>Quando:</strong> {formatarEncontro(e.encontro)}</p>
                  <p><strong>Onde:</strong> {e.encontro.lugar}</p>
                  <MapaLugar lugar={e.encontro.lugar} />
                  <p>
                    <a href={linkGoogleMaps(e.encontro.lugar)} target="_blank" rel="noreferrer">
                      Abrir no Google Maps ↗
                    </a>
                  </p>
                  {e.origem === 'convite-recebido' && onAceitarConvite && (
                    <button type="button" className="btn pequeno" onClick={() => aceitarEConfirmar(e)}>
                      Aceitar convite e confirmar encontro
                    </button>
                  )}
                  {e.origem === 'amigo' && e.amigoId && onCancelarEncontro && (
                    <button
                      type="button"
                      className="btn secundario pequeno"
                      onClick={() => cancelarEncontro(e)}
                    >
                      {confirmandoCancelarId === e.id ? 'Confirmar cancelamento do encontro?' : 'Cancelar encontro'}
                    </button>
                  )}
                  <button type="button" className="btn secundario pequeno" onClick={onIrAmigos}>
                    Ver em Amigos
                  </button>
                </div>
              )}
            </article>
          );
        })}

        {encontros.length > 0 && (
          <p style={{ color: 'var(--muted)', marginTop: 16 }}>
            {encontros.length} {encontros.length === 1 ? 'encontro' : 'encontros'} — para marcar ou trocar um encontro, vá na aba Amigos.
          </p>
        )}
      </div>
    </div>
  );
}
