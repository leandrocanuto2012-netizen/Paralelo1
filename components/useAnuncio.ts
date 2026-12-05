// Anúncio automático das telas de primeiro acesso (boas-vindas, login,
// criação de perfil, saída): ao abrir a tela, o app fala a saudação e a
// descrição da tela sozinho, sem esperar o usuário pedir, e ativa o Libras.
// Navegadores podem bloquear fala automática sem interação — por isso o
// anúncio tenta na abertura E de novo no primeiro toque/tecla, e a tela
// sempre tem um botão "Ouvir" bem visível como reforço.

import { useEffect, useRef } from 'react';
import type { Acessibilidade } from '../lib/types';
import { descrever, falarEntrada, pararFala } from '../lib/voz';
import { ativarLibras } from '../lib/libras';

// Anúncio de uma aba do app (Amigos, Família, Médicos, Mentor…): ao abrir
// a aba, descreve a tela UMA vez com a voz ROBÓTICA de descrição — nunca
// com a voz de conversa (Alex). O usuário também tem sempre o botão
// "Ouvir" na tela para ouvir de novo.
export function useAnuncioTela(texto: string, config: Acessibilidade) {
  const anunciado = useRef(false);
  useEffect(() => {
    if (anunciado.current) return;
    anunciado.current = true;
    void descrever(texto, config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function useAnuncioAutomatico(texto: string, config: Acessibilidade, ativo: boolean) {
  const falouOk = useRef(false);
  const textoRef = useRef(texto);
  textoRef.current = texto;

  useEffect(() => {
    if (!ativo) return;
    let cancelado = false;

    if (config.libras) {
      void ativarLibras();
    }

    const tentar = async () => {
      if (cancelado || falouOk.current) return;
      const motor = await falarEntrada(textoRef.current, config);
      if (motor !== 'nenhum') falouOk.current = true;
    };

    if (config.vozAtiva) {
      void tentar();
      // Reforço: se a fala não saiu (bloqueio de autoplay), tenta de novo
      // no primeiro toque ou tecla do usuário.
      const reTentativa = () => {
        if (!falouOk.current) void tentar();
      };
      const timer = setTimeout(() => {
        if (!falouOk.current) {
          window.addEventListener('pointerdown', reTentativa, { once: true });
          window.addEventListener('keydown', reTentativa, { once: true });
        }
      }, 1200);
      return () => {
        cancelado = true;
        clearTimeout(timer);
        window.removeEventListener('pointerdown', reTentativa);
        window.removeEventListener('keydown', reTentativa);
        pararFala();
      };
    }
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo]);
}
