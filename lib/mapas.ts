// Google Maps — links e prévia do mapa SEM chave de API.
// Só mostra lugares que o usuário digitou (encontro, cidade/bairro).
// Nunca inventa localização de ninguém.

export function validarLugar(lugar: string): string | null {
  if (!lugar.trim()) return 'Escreva o lugar (ex.: Praça da cidade, São José dos Pinhais).';
  return null;
}

// Abre o lugar no aplicativo/site do Google Maps.
export function linkGoogleMaps(lugar: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar.trim())}`;
}

// Prévia do mapa embutida (iframe, sem chave).
export function embedGoogleMaps(lugar: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(lugar.trim())}&output=embed`;
}
