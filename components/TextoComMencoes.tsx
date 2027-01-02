'use client';
// Texto com @menções clicáveis: clicar resolve o @ no banco e abre
// o perfil (público abre; privado mostra foto + aviso, sem vazar).
import { useState } from 'react';
import { resolverHandleBanco } from '../lib/banco';

export function abrirPerfil(id: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('paralelo-abrir-perfil', { detail: id }));
}

export default function TextoComMencoes({ texto }: { texto: string }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const partes = texto.split(/(?<![\w.])(@[a-zA-Z0-9_-]{2,30}(?:\.[a-zA-Z0-9_-]+)*)/g);
  const clicar = async (mencao: string) => {
    const id = await resolverHandleBanco(mencao).catch(() => null);
    if (id) { setAviso(null); abrirPerfil(id); }
    else setAviso(`Não encontrei ${mencao} no ParaLelo.`);
  };
  return (
    <>
      {partes.map((parte, i) =>
        parte.startsWith('@') ? (
          <button key={i} type="button" onClick={() => void clicar(parte)}
            aria-label={`Abrir perfil de ${parte}`}
            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--verde)', fontWeight: 700, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}>
            {parte}
          </button>
        ) : (
          <span key={i}>{parte}</span>
        ),
      )}
      {aviso && <span role="status" style={{ display: 'block', color: 'var(--muted)', fontSize: '0.85rem' }}>{aviso}</span>}
    </>
  );
}
