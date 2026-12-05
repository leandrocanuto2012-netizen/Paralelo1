// Gera os áudios pré-gerados do ParaFala (Alex e Dora, Kokoro-82M real).
//
// Pipeline validado em 2026-12-05 (Node, CPU):
//   espeak-phonemizer pt-br -> tokenizer do Kokoro -> generate_from_ids
//   (aceita pm_alex/pf_dora, que o generate() normal rejeita) -> WAV ->
//   ffmpeg libmp3lame 32k mono 24kHz -> public/audio/<alex|dora>/<slug>.mp3
//
// Os textos vêm DIRETO de lib/voz.ts e lib/lgpd.ts (compilados com tsc
// para um diretório temporário), para o áudio bater EXATAMENTE com o
// texto que o app fala — o teste de registro (test-logica) confere que
// cada texto fixo tem o seu arquivo.
//
// Uso:
//   node scripts/gerar-voz.mjs            (Alex e Dora, todas as frases)
//   node scripts/gerar-voz.mjs --voz alex
//   node scripts/gerar-voz.mjs --so-faltando   (só gera o que não existe)
//
// Requisitos (devDependencies): kokoro-js, espeak-phonemizer, typescript.
// ffmpeg precisa estar instalado no sistema. O modelo Kokoro-82M baixa do
// HuggingFace na primeira vez e fica em cache (~300 MB).

import { KokoroTTS } from 'kokoro-js';
import { initialize, setVoice, getPhonemes } from 'espeak-phonemizer';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const soVoz = args.includes('--voz') ? args[args.indexOf('--voz') + 1] : 'todas';
const soFaltando = args.includes('--so-faltando');
const VOZES = soVoz === 'alex' ? ['pm_alex'] : soVoz === 'dora' ? ['pf_dora'] : ['pm_alex', 'pf_dora'];
const PASTA = { pm_alex: 'alex', pf_dora: 'dora' };

// 1) Compila lib/voz.ts + lib/lgpd.ts para JS e importa os textos exatos.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paralelo-voz-gen-'));
console.log('compilando lib/*.ts em', tmpDir);
execSync(
  `npx tsc lib/store.ts lib/lgpd.ts lib/auth.ts lib/voz.ts lib/reconhecimento.ts lib/types.ts --outDir "${tmpDir}" --module commonjs --target es2020 --lib dom,esnext --skipLibCheck --moduleResolution node`,
  { cwd: RAIZ, stdio: 'pipe' },
);
const voz = await import(path.join(tmpDir, 'voz.js'));
const lgpd = await import(path.join(tmpDir, 'lgpd.js'));

// 2) Lista de frases fixas (19 por voz). Os textos são os que o app fala.
const horas = [
  { h: 9, slug: 'bom-dia' },
  { h: 15, slug: 'boa-tarde' },
  { h: 21, slug: 'boa-noite' },
];
const frases = [];
for (const { h, slug } of horas) {
  const data = new Date(2026, 11, 5, h, 0, 0);
  frases.push({ texto: voz.textoBoasVindas(data), slug: `boas-vindas-${slug}` });
  frases.push({ texto: voz.textoLogin(data), slug: `login-${slug}` });
  frases.push({ texto: voz.textoCriarPerfil(data), slug: `criar-perfil-${slug}` });
  frases.push({ texto: voz.textoSaida('Leandro', data), slug: `saida-${slug}` });
  frases.push({ texto: voz.textoTestarVoz(data), slug: `testar-voz-${slug}` });
}
frases.push({ texto: lgpd.TEXTO_TERMO_INTRO, slug: 'termo-intro' });
frases.push({ texto: lgpd.TEXTO_LEITURA_TERMO_INTRO, slug: 'termo-leitura-intro' });
frases.push({ texto: lgpd.TEXTO_AUTORIZACAO, slug: 'autorizacao-pergunta' });
frases.push({ texto: lgpd.TEXTO_TRANSICAO_METAVERSO, slug: 'transicao-metaverso' });
console.log(`frases fixas: ${frases.length} por voz, ${frases.length * VOZES.length} arquivos no total`);

// 3) Fonemizador pt-br + modelo Kokoro.
console.log('inicializando espeak-phonemizer (pt-br)...');
await initialize();
await setVoice('pt-br');
console.log('carregando modelo Kokoro-82M (q8, cpu)...');
const t0 = Date.now();
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
  dtype: 'q8',
  device: 'cpu',
});
console.log('modelo carregado em', ((Date.now() - t0) / 1000).toFixed(1), 's');

const tmpWav = path.join(tmpDir, 'frase.wav');
let gerados = 0;
let pulados = 0;
for (const nomeVoz of VOZES) {
  const pasta = path.join(RAIZ, 'public', 'audio', PASTA[nomeVoz]);
  fs.mkdirSync(pasta, { recursive: true });
  for (const { texto, slug } of frases) {
    const mp3 = path.join(pasta, `${slug}.mp3`);
    if (soFaltando && fs.existsSync(mp3) && fs.statSync(mp3).size > 1000) {
      pulados++;
      continue;
    }
    const fonemas = getPhonemes(texto).map((p) => p.phonemes).join(' ');
    const { input_ids } = tts.tokenizer(fonemas, { truncation: true });
    const t1 = Date.now();
    const audio = await tts.generate_from_ids(input_ids, { voice: nomeVoz, speed: 1 });
    const duracao = audio.audio.length / audio.sampling_rate;
    await audio.save(tmpWav);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmpWav, '-codec:a', 'libmp3lame', '-b:a', '32k', '-ac', '1', '-ar', '24000', mp3], { stdio: 'pipe' });
    const bytes = fs.statSync(mp3).size;
    console.log(`${PASTA[nomeVoz]}/${slug}.mp3  ${duracao.toFixed(2)}s  ${bytes} bytes  (${((Date.now() - t1) / 1000).toFixed(1)}s)`);
    gerados++;
  }
}
console.log(`FIM: ${gerados} gerados, ${pulados} pulados (já existiam).`);
console.log('Manifesto: public/audio/<alex|dora>/<slug>.mp3');
