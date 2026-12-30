// Conexões de verdade — WhatsApp (confirmação) e redes com login.
// Regra: nada é "Conectado/Confirmado" sem um passo real. O número (ou
// o nome/@) salvo à mão é só o primeiro passo; a confirmação vem
// depois: WhatsApp pelo wa.me (grátis) ou pelo código da API do
// WhatsApp Business; Facebook/Instagram/X pelo login oficial (OAuth).

import type { Conexoes } from './types';
import { mascararTelefone } from './types';

// ---------- WhatsApp: estados ----------
export type EstadoWhatsApp = 'sem-numero' | 'salvo' | 'confirmado';

export function estadoWhatsApp(conexao: Conexoes['whatsapp']): EstadoWhatsApp {
  if (!conexao) return 'sem-numero';
  // Só código conferido no ParaLelo (business) é confirmado. Registro
  // antigo 'wa-me' era sucesso falso e volta a ser só salvo.
  return conexao.confirmado && conexao.confirmadoPor === 'business' ? 'confirmado' : 'salvo';
}

// Código curto de confirmação (6 dígitos), gerado pelo app.
export function gerarCodigoConfirmacao(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// Mensagem de confirmação que vai pré-preenchida no WhatsApp.
export function mensagemConfirmacaoWhatsApp(codigo: string): string {
  return (
    `Olá! Estou confirmando o meu WhatsApp no ParaLelo. ` +
    `Meu código de confirmação é: ${codigo}.`
  );
}

// Link do wa.me para o próprio número, com a mensagem de confirmação.
export function linkConfirmacaoWhatsApp(numeroDigitos: string, codigo: string): string {
  const digitos = numeroDigitos.replace(/\D/g, '');
  const texto = encodeURIComponent(mensagemConfirmacaoWhatsApp(codigo));
  return `https://wa.me/${digitos}?text=${texto}`;
}

// Salva o número (primeiro passo): guarda o mascarado para mostrar e
// os dígitos para abrir o wa.me. Ainda NÃO é confirmado.
export function salvarWhatsApp(numeroDigitos: string): NonNullable<Conexoes['whatsapp']> {
  const digitos = numeroDigitos.replace(/\D/g, '');
  if (digitos.length < 10) throw new Error('Digite o número com DDD, só números (ex.: 41984865913).');
  return { numeroMascarado: mascararTelefone(digitos), numero: digitos, confirmado: false };
}

// Gera o código de confirmação e guarda no registro (some ao confirmar).
export function iniciarConfirmacaoWhatsApp(
  conexao: NonNullable<Conexoes['whatsapp']>,
): NonNullable<Conexoes['whatsapp']> {
  return { ...conexao, codigo: gerarCodigoConfirmacao() };
}

// Marca confirmado SÓ pelo código conferido no ParaLelo (business).
// Abrir o wa.me à mão é manual e NÃO confirma — chamar com 'wa-me'
// é erro, para nenhum caminho voltar a marcar sucesso falso.
export function confirmarWhatsApp(
  conexao: NonNullable<Conexoes['whatsapp']>,
  metodo: 'wa-me' | 'business',
  agora: number = Date.now(),
): NonNullable<Conexoes['whatsapp']> {
  if (metodo !== 'business') {
    throw new Error('Abrir o WhatsApp à mão não confirma o número. Confirme pelo código verificado no ParaLelo.');
  }
  const { codigo: _codigo, ...resto } = conexao;
  void _codigo;
  return { ...resto, confirmado: true, confirmadoPor: metodo, confirmadoEm: agora };
}

// Desconecta: apaga número, código e confirmação.
export function desconectarWhatsApp(): null {
  return null;
}
