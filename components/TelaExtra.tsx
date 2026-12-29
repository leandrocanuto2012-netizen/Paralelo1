// TelaExtra — a mesma tela extra do ParaLook, compartilhada pelo
// ParaFala e pelo ParaTela (Leandro, 28/12: "mesma ação que fez para
// o Look fazer para ParaFala e ParaTela, ficou bom").
//
// Abre por cima da página inteira via portal no body — nunca dentro
// da grade das ferramentas flutuantes — então abrir/fechar não
// desregula a indentação, as margens nem os painéis da rede.
// Fundo escuro desfocado, topo verde com Fechar, Esc e tocar no
// fundo fecham, rolagem de trás travada, foco vai para o Fechar,
// celular em tela cheia e alto contraste em preto/branco (CSS
// .tela-extra-* em app/globals.css, no mesmo desenho do ParaLook).
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  titulo: string;
  rotuloDialogo: string;
  rotuloFechar: string;
  onFechar: () => void;
  children: ReactNode;
}

export default function TelaExtra({ titulo, rotuloDialogo, rotuloFechar, onFechar, children }: Props) {
  const fecharRef = useRef<HTMLButtonElement>(null);
  const onFecharRef = useRef(onFechar);
  onFecharRef.current = onFechar;

  useEffect(() => {
    const rolagemAntes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fecharRef.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFecharRef.current();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = rolagemAntes;
      document.removeEventListener('keydown', aoTeclar);
    };
  }, []);

  return createPortal(
    <div className="tela-extra-overlay" onClick={onFechar}>
      <div
        className="tela-extra-tela"
        role="dialog"
        aria-modal="true"
        aria-label={rotuloDialogo}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tela-extra-topo">
          <span className="tela-extra-titulo">{titulo}</span>
          <button
            type="button"
            ref={fecharRef}
            className="tela-extra-fechar"
            onClick={onFechar}
            aria-label={rotuloFechar}
          >
            Fechar ✕
          </button>
        </div>
        <div className="tela-extra-corpo">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
