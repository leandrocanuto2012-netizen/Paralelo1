// Prévia do mapa de um lugar (Google Maps embutido, sem chave de API)
// + link para abrir no Google Maps. Só aparece para lugares que o
// usuário digitou.
import { embedGoogleMaps, linkGoogleMaps } from '../lib/mapas';

export default function MapaLugar({ lugar }: { lugar: string }) {
  return (
    <div style={{ marginTop: 10 }}>
      <iframe
        title={`Mapa de ${lugar}`}
        src={embedGoogleMaps(lugar)}
        width="100%"
        height="180"
        style={{ border: 0, borderRadius: 12 }}
        loading="lazy"
      />
      <p style={{ marginTop: 6 }}>
        <a href={linkGoogleMaps(lugar)} target="_blank" rel="noreferrer">
          Abrir no Google Maps ↗
        </a>
      </p>
    </div>
  );
}
