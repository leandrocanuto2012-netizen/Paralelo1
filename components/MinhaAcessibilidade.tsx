// "Minha acessibilidade" — mostra a descrição da pessoa, em
// linguagem simples, e exporta/compartilha com um toque (só no
// aparelho, sem servidor): Compartilhar (Web Share com download de
// reserva), Baixar PDF (janela de impressão / salvar como PDF),
// Baixar Excel (.csv, abre no Excel) e Baixar Word (.doc).
// Aparece na lateral (desktop, abaixo das abas), no Perfil e pode
// aparecer no Início. Só mostra quando há algo preenchido.
import { useState } from 'react';
import type { DescricaoAcessibilidade } from '../lib/types';
import {
  csvDescricaoAcessibilidade,
  descricaoPreenchida,
  docDescricaoAcessibilidade,
  textoDescricaoAcessibilidade,
} from '../lib/store';

interface Props {
  nome: string;
  descricao: DescricaoAcessibilidade;
  // No modo compacto (lateral), o botão leva para o Perfil, onde fica o formulário.
  compacto?: boolean;
  onIrPerfil?: () => void;
}

function baixarArquivo(nomeArquivo: string, conteudo: string, tipo: string) {
  const blob = new Blob([conteudo], { type: `${tipo};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function imprimirPdf(titulo: string, texto: string) {
  const janela = window.open('', '_blank', 'width=800,height=600');
  if (!janela) {
    // Se o navegador bloqueou a janela, baixa o texto em vez de nada.
    baixarArquivo('minha-acessibilidade.txt', texto, 'text/plain');
    return;
  }
  const corpo = texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
  janela.document.write(
    `<html><head><meta charset="utf-8"><title>${titulo}</title>` +
      `<style>body{font-family:system-ui,sans-serif;line-height:1.6;padding:32px;color:#111}h1{font-size:1.4rem;color:#075E54}</style>` +
      `</head><body><h1>${titulo}</h1><p>${corpo}</p></body></html>`,
  );
  janela.document.close();
  janela.focus();
  janela.print();
}

const CAMPOS: { chave: keyof DescricaoAcessibilidade; rotulo: string; valor: (d: DescricaoAcessibilidade) => string }[] = [
  { chave: 'dificuldade', rotulo: 'Dificuldade / necessidade', valor: (d) => d.dificuldade },
  { chave: 'desdeQuando', rotulo: 'Desde quando', valor: (d) => d.desdeQuando },
  { chave: 'nasceuCom', rotulo: 'Nasceu com isso', valor: (d) => (d.nasceuCom === 'sim' ? 'Sim' : d.nasceuCom === 'nao' ? 'Não' : '') },
  { chave: 'quemAjuda', rotulo: 'Quem me ajuda', valor: (d) => d.quemAjuda },
  { chave: 'quemAcompanha', rotulo: 'Quem me leva / acompanha', valor: (d) => d.quemAcompanha },
  { chave: 'precisaLocomocao', rotulo: 'Precisa de locomoção / transporte', valor: (d) => (d.precisaLocomocao === 'sim' ? 'Sim' : d.precisaLocomocao === 'nao' ? 'Não' : '') },
  { chave: 'detalhesLocomocao', rotulo: 'Detalhes da locomoção', valor: (d) => d.detalhesLocomocao },
];

export default function MinhaAcessibilidade({ nome, descricao, compacto = false, onIrPerfil }: Props) {
  const [aviso, setAviso] = useState<string | null>(null);
  const preenchida = descricaoPreenchida(descricao);

  if (!preenchida) {
    if (!compacto) return null;
    return (
      <div className="acessibilidade-card">
        <h3>Minha acessibilidade</h3>
        <p>Conte a sua acessibilidade para apresentar onde você precisar.</p>
        <button type="button" className="btn secundario pequeno" onClick={onIrPerfil}>
          Preencher a minha acessibilidade
        </button>
      </div>
    );
  }

  const texto = textoDescricaoAcessibilidade(descricao, nome);

  const compartilhar = async () => {
    const nav = window.navigator as Navigator & { share?: (d: { title?: string; text: string }) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: 'Minha acessibilidade', text: texto });
        return;
      }
      throw new Error('sem-share');
    } catch {
      // Sem Web Share (ou a pessoa cancelou): baixa o texto.
      baixarArquivo('minha-acessibilidade.txt', texto, 'text/plain');
      setAviso('Compartilhamento indisponível aqui — baixei o texto para você enviar.');
    }
  };

  return (
    <div className="acessibilidade-card">
      <h3>Minha acessibilidade</h3>
      <dl className="acessibilidade-lista">
        {CAMPOS.map(({ chave, rotulo, valor }) => {
          const v = valor(descricao).trim();
          if (!v) return null;
          return (
            <div key={chave} className="acessibilidade-item">
              <dt>{rotulo}</dt>
              <dd>{v}</dd>
            </div>
          );
        })}
      </dl>
      <div className="acessibilidade-exportar">
        <button type="button" className="btn pequeno" onClick={() => void compartilhar()}>
          Compartilhar
        </button>
        <button type="button" className="btn secundario pequeno" onClick={() => imprimirPdf('Minha acessibilidade', texto)}>
          Baixar PDF
        </button>
        <button
          type="button"
          className="btn secundario pequeno"
          onClick={() => baixarArquivo('minha-acessibilidade.csv', csvDescricaoAcessibilidade(descricao, nome), 'text/csv')}
        >
          Baixar Excel
        </button>
        <button
          type="button"
          className="btn secundario pequeno"
          onClick={() => baixarArquivo('minha-acessibilidade.doc', docDescricaoAcessibilidade(descricao, nome), 'application/msword')}
        >
          Baixar Word
        </button>
      </div>
      {aviso && <p role="status" style={{ color: 'var(--muted)', fontSize: '0.9rem', marginTop: 8 }}>{aviso}</p>}
      {compacto && onIrPerfil && (
        <button type="button" className="btn secundario pequeno" style={{ marginTop: 10 }} onClick={onIrPerfil}>
          Editar em Perfil
        </button>
      )}
    </div>
  );
}
