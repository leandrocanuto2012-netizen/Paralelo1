// Testes de lógica do ParaLelo — recriado 2026-12-05 (o /tmp foi limpo).
// Cobre: posts, momentos, comunidades, fóruns, amigos/convites/desfazer,
// família/parentesco, médicos/mentor, comandos (ParaFala), telas (ParaTela),
// metaverso, mapas, privacidade (mestra + itens), senha, moderação/admin,
// números da rede, marcos de 100, filtro do feed, ParaVivo e vídeo como post.
// v3: Meeting, Admin só para o admin, abertura no Metaverso, sol/orbitas,
// Minha acessibilidade + laudo, convites por link + passaporte + carimbos,
// pontuação do convidador (taxa de aceitação) e recompensas com taxa,
// conexões de verdade (WhatsApp wa.me / OAuth Meta e X / WhatsApp Business).
// Roda com: node /tmp/test-logica.cjs (depois de compilar os módulos para /tmp/paralelo-test).

// localStorage não existe no Node: stub mínimo antes de carregar o store.
const _memoria = new Map();
global.localStorage = {
  getItem: (k) => (_memoria.has(k) ? _memoria.get(k) : null),
  setItem: (k, v) => { _memoria.set(k, String(v)); },
  removeItem: (k) => { _memoria.delete(k); },
  clear: () => { _memoria.clear(); },
};

const store = require('/tmp/paralelo-test/store.js');
const lgpd = require('/tmp/paralelo-test/lgpd.js');
const auth = require('/tmp/paralelo-test/auth.js');
const comandos = require('/tmp/paralelo-test/comandos.js');
const telas = require('/tmp/paralelo-test/telas.js');
const novidades = require('/tmp/paralelo-test/novidades.js');
const cadastro = require('/tmp/paralelo-test/cadastro.js');
const metaverso = require('/tmp/paralelo-test/metaverso.js');
const mapas = require('/tmp/paralelo-test/mapas.js');
const paravivo = require('/tmp/paralelo-test/paravivo.js');
const conexoes = require('/tmp/paralelo-test/conexoes.js');
const oauth = require('/tmp/paralelo-test/oauth.js');
const whatsappBusiness = require('/tmp/paralelo-test/whatsapp-business.js');
const tipos = require('/tmp/paralelo-test/types.js');
const supabase = require('/tmp/paralelo-test/supabase.js');
const voz = require('/tmp/paralelo-test/voz.js');
const conviteServidor = require('/tmp/paralelo-test/convite-servidor.js');
const convitesCliente = require('/tmp/paralelo-test/convites-cliente.js');
const liveTransmissao = require('/tmp/paralelo-test/live-transmissao.js');
const fs = require('fs');
const path = require('path');

let passados = 0;
let falhados = 0;
const falhas = [];
const pendentes = [];
function test(nome, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      pendentes.push(r.then(() => { passados++; }).catch((e) => { falhados++; falhas.push(`${nome}: ${e.message}`); }));
      return;
    }
    passados++;
  } catch (e) {
    falhados++;
    falhas.push(`${nome}: ${e.message}`);
  }
}
function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || ''} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'esperava verdadeiro'); }
function joga(fn, msg) {
  let errou = false;
  try { fn(); } catch { errou = true; }
  if (!errou) throw new Error(msg || 'esperava erro e não houve');
}
function naoJoga(fn, msg) {
  try { fn(); } catch (e) { throw new Error(`${msg || 'não devia dar erro'}: ${e.message}`); }
}
const VIDEO_PEQUENO = 'data:video/webm;base64,AAAA';
const VIDEO_GRANDE = 'data:video/webm;base64,' + 'A'.repeat(5_000_000);

// ---------- Posts ----------
test('posts: seed tem o post Teate do Leandro', () => {
  const p = store.postsPadrao();
  eq(p.length, 1);
  eq(p[0].texto, 'Teate');
  eq(p[0].autor, 'Leandro');
});
test('posts: criar post guarda autor e comunidade', () => {
  const p = store.criarPost([], { texto: 'Olá rede', cor: 'verde', comunidade: 'Saúde', autor: 'Leandro' });
  eq(p.length, 1);
  eq(p[0].autor, 'Leandro');
  eq(p[0].comunidade, 'Saúde');
});
test('posts: texto vazio não cria post', () => {
  joga(() => store.criarPost([], { texto: '  ', cor: 'verde', comunidade: null }));
});
test('posts: foto sem descrição não publica', () => {
  joga(() => store.criarPost([], { texto: 'Foto', cor: 'verde', comunidade: null, foto: 'data:image/png;base64,AAA', fotoDescricao: 'ab' }));
});
test('posts: reações só Amei/Curti/Boa ideia, trocar remove a anterior', () => {
  let p = store.criarPost([], { texto: 'Oi', cor: 'verde', comunidade: null });
  p = store.alternarReacao(p, p[0].id, 'Amei');
  eq(p[0].reacoes.Amei, 1);
  eq(p[0].minhaReacao, 'Amei');
  p = store.alternarReacao(p, p[0].id, 'Curti');
  eq(p[0].reacoes.Amei, 0);
  eq(p[0].reacoes.Curti, 1);
  p = store.alternarReacao(p, p[0].id, 'Curti');
  eq(p[0].reacoes.Curti, 0);
  eq(p[0].minhaReacao, null);
});
test('posts: comentar e salvar funcionam; excluir remove', () => {
  let p = store.criarPost([], { texto: 'Oi', cor: 'verde', comunidade: null });
  p = store.adicionarComentario(p, p[0].id, 'Legal!');
  eq(p[0].comentarios.length, 1);
  p = store.alternarSalvar(p, p[0].id);
  ok(p[0].salvo, 'devia estar salvo');
  p = store.excluirPost(p, p[0].id);
  eq(p.length, 0);
});

// ---------- Momentos ----------
test('momentos: criar momento e só ativos (24h) aparecem', () => {
  const agora = Date.now();
  const m = store.criarMomento([], { texto: 'Oi' });
  eq(m.length, 1);
  const velho = [{ id: 'v', texto: 'velho', criadoEm: agora - 25 * 3600 * 1000 }];
  eq(store.momentosAtivos([...m, ...velho]).length, 1);
});

// ---------- Comunidades ----------
test('comunidades: entrar e sair alterna membership', () => {
  let mem = store.membershipsPadrao();
  ok(mem.length > 0, 'seed tem comunidades');
  const antes = mem.length;
  mem = store.alternarMembership(mem, 'Saúde');
  ok(mem.includes('Saúde'), 'devia entrar em Saúde');
  eq(mem.length, antes + 1);
  mem = store.alternarMembership(mem, 'Saúde');
  ok(!mem.includes('Saúde'), 'devia sair de Saúde');
});

// ---------- Fóruns ----------
test('fóruns: criar tópico, responder e excluir', () => {
  let t = store.criarTopico([], { titulo: 'Ajuda', texto: 'Preciso de ajuda', comunidade: null });
  eq(t.length, 1);
  t = store.responderTopico(t, t[0].id, 'Conta comigo');
  eq(t[0].respostas.length, 1);
  t = store.excluirTopico(t, t[0].id);
  eq(t.length, 0);
});
test('fóruns: tópico sem título não cria', () => {
  joga(() => store.criarTopico([], { titulo: ' ', texto: 'x', comunidade: null }));
});

// ---------- Amigos: básico ----------
test('amigos: começa vazio, adicionar e remover', () => {
  let a = [];
  a = store.adicionarAmigo(a, { nome: 'Maria' });
  eq(a.length, 1);
  eq(a[0].nome, 'Maria');
  a = store.removerAmigo(a, a[0].id);
  eq(a.length, 0);
});
test('amigos: sem nome não adiciona', () => {
  joga(() => store.adicionarAmigo([], { nome: '   ' }));
});
test('amigos: editar lugar guarda cidade/bairro', () => {
  let a = store.adicionarAmigo([], { nome: 'Maria', lugar: 'Centro' });
  eq(a[0].lugar, 'Centro');
  a = store.editarLugarAmigo(a, a[0].id, 'Bairro Alto');
  eq(a[0].lugar, 'Bairro Alto');
});

// ---------- Amigos: convites ----------
test('convites: enviar fica pendente com mensagem do ParaLelo', () => {
  const c = store.enviarConviteAmizade([], { nome: 'João', contato: '41999999999' });
  eq(c.length, 1);
  eq(c[0].status, 'pendente');
  eq(c[0].direcao, 'enviado');
  ok(store.mensagemConviteAmizade('Leandro').includes('ParaLelo'), 'mensagem cita o ParaLelo');
});
test('convites: receber, aceitar (vira amigo) e recusar', () => {
  let c = store.receberConviteAmizade([], { nome: 'Ana' });
  eq(c[0].direcao, 'recebido');
  const r = store.aceitarConviteAmizade(c, [], c[0].id);
  eq(r.convites[0].status, 'aceito');
  eq(r.amigos.length, 1);
  eq(r.amigos[0].nome, 'Ana');
  c = store.receberConviteAmizade([], { nome: 'Beto' });
  c = store.recusarConviteAmizade(c, c[0].id);
  eq(c[0].status, 'recusado');
});
test('convites: aceitar duas vezes dá erro; aceitar enviado dá erro', () => {
  const c = store.receberConviteAmizade([], { nome: 'Ana' });
  const r = store.aceitarConviteAmizade(c, [], c[0].id);
  joga(() => store.aceitarConviteAmizade(r.convites, r.amigos, c[0].id));
  const enviado = store.enviarConviteAmizade([], { nome: 'Zé' });
  joga(() => store.aceitarConviteAmizade(enviado, [], enviado[0].id));
});
test('convites: cancelar enviado remove; histórico registra com data/hora', () => {
  let c = store.enviarConviteAmizade([], { nome: 'João' });
  const id = c[0].id;
  let h = store.registrarEventoConvite([], { conviteId: id, nome: 'João', tipo: 'enviado' });
  eq(h.length, 1);
  eq(h[0].tipo, 'enviado');
  ok(h[0].criadoEm > 0, 'histórico tem data/hora');
  c = store.cancelarConviteEnviado(c, id);
  eq(c.length, 0);
});
test('convites: encontro no convite (data/hora/lugar) vai para o cartão do amigo', () => {
  const encontro = { data: '2026-12-10', hora: '15:00', lugar: 'Parque Barigui' };
  const c = store.receberConviteAmizade([], { nome: 'Ana', encontro });
  const r = store.aceitarConviteAmizade(c, [], c[0].id);
  eq(r.amigos[0].encontro.lugar, 'Parque Barigui');
  eq(r.convites[0].encontro.data, '2026-12-10');
});
test('convites: encontro sem lugar é inválido; agendar encontro depois funciona', () => {
  joga(() => store.validarEncontro({ data: '2026-12-10', hora: '15:00', lugar: ' ' }) && (() => { throw new Error('x'); })());
  ok(store.validarEncontro({ data: '2026-12-10', hora: '15:00', lugar: 'Praça' }) === null, 'encontro válido');
  let a = store.adicionarAmigo([], { nome: 'Maria' });
  a = store.agendarEncontroAmigo(a, a[0].id, { data: '2026-12-11', hora: '10:00', lugar: 'Café Central' });
  eq(a[0].encontro.hora, '10:00');
});

// ---------- Desfazer ----------
test('desfazer: restaura o estado anterior (aceitar, enviar, remover)', () => {
  let pilha = [];
  let amigos = [];
  let convites = store.receberConviteAmizade([], { nome: 'Ana' });
  pilha = store.empilharDesfazer(pilha, { amigos, convites });
  const r = store.aceitarConviteAmizade(convites, amigos, convites[0].id);
  amigos = r.amigos; convites = r.convites;
  eq(amigos.length, 1);
  const d = store.desfazerUltimaAcao(pilha);
  eq(d.anterior.amigos.length, 0);
  eq(d.anterior.convites[0].status, 'pendente');
  eq(d.pilha.length, 0);
  const vazio = store.desfazerUltimaAcao([]);
  eq(vazio.anterior, null);
});

// ---------- Família: parentesco ----------
test('família: adicionar com parentesco e lugar; cartão mostra nome + parentesco', () => {
  let f = store.adicionarFamiliar([], { nome: 'Dona Rosa', parentesco: 'Mãe', lugar: 'Centro' });
  eq(f.length, 1);
  eq(f[0].parentesco, 'Mãe');
  eq(f[0].lugar, 'Centro');
});
test('família: sem parentesco não adiciona', () => {
  joga(() => store.adicionarFamiliar([], { nome: 'Zé', parentesco: '   ' }));
});
test('família: editar parentesco depois (Mãe vira Avó) e editar lugar', () => {
  let f = store.adicionarFamiliar([], { nome: 'Dona Rosa', parentesco: 'Mãe' });
  f = store.editarParentesco(f, f[0].id, 'Avó');
  eq(f[0].parentesco, 'Avó');
  f = store.editarLugarFamiliar(f, f[0].id, 'Bairro Novo');
  eq(f[0].lugar, 'Bairro Novo');
  f = store.removerFamiliar(f, f[0].id);
  eq(f.length, 0);
});

// ---------- Médicos e Mentor ----------
test('médicos: adicionar com especialidade e contato, remover', () => {
  let m = store.adicionarMedico([], { nome: 'Dra. Silva', especialidade: 'Cardiologia', contato: '4133334444' });
  eq(m.length, 1);
  eq(m[0].especialidade, 'Cardiologia');
  m = store.removerMedico(m, m[0].id);
  eq(m.length, 0);
});
test('médicos: sem especialidade não adiciona', () => {
  joga(() => store.adicionarMedico([], { nome: 'Dr. X', especialidade: ' ' }));
});
test('mentor: cadastrar, guardar orientação, remover', () => {
  const mentor = store.definirMentor({ nome: 'Seu Antônio', area: 'Negócios' });
  eq(mentor.nome, 'Seu Antônio');
  let o = store.adicionarOrientacaoMentor([], 'Comece pequeno.');
  eq(o.length, 1);
  o = store.removerOrientacaoMentor(o, o[0].id);
  eq(o.length, 0);
});
test('mentor: sem nome ou sem área não cadastra', () => {
  joga(() => store.definirMentor({ nome: ' ', area: 'Negócios' }));
  joga(() => store.definirMentor({ nome: 'Ana', area: ' ' }));
});

// ---------- Saúde abaixo de Médicos ----------
test('saude: farmácias/terapias/receituário/dicas começam vazias e guardam só o que a pessoa escreve', () => {
  let f = store.adicionarRegistroSaude('farmacias', [], { titulo: 'Farmácia do bairro', detalhe: 'Centro', contato: '41 99999-0000' });
  eq(f.length, 1);
  eq(f[0].titulo, 'Farmácia do bairro');
  f = store.removerRegistroSaude(f, f[0].id);
  eq(f.length, 0);
  const t = store.adicionarRegistroSaude('terapias', [], { titulo: 'Ana', detalhe: 'Fisioterapia' });
  eq(t[0].detalhe, 'Fisioterapia');
  eq(t[0].contato, undefined);
  const r = store.adicionarRegistroSaude('receituario', [], { titulo: 'Remédio da receita', detalhe: '1 comprimido de manhã' });
  eq(r.length, 1);
  const d = store.adicionarRegistroSaude('dicas', [], { titulo: 'Caminhar depois do almoço', detalhe: 'Dra. Carla' });
  eq(d.length, 1);
  // Vazio/erro: sem título ou sem detalhe não guarda nada, em nenhuma área.
  for (const area of ['farmacias', 'terapias', 'receituario', 'dicas']) {
    joga(() => store.adicionarRegistroSaude(area, [], { titulo: ' ', detalhe: 'x' }));
    joga(() => store.adicionarRegistroSaude(area, [], { titulo: 'x', detalhe: ' ' }));
  }
  // Chaves próprias: apagar dados leva as quatro listas junto.
  ok(store.CHAVES.farmacias && store.CHAVES.terapias && store.CHAVES.receituario && store.CHAVES.dicas, 'chaves de saúde existem');
});

// ---------- Comunidades e Canais ----------
test('grupos: criar comunidade/canal, convidar, confirmar, excluir membro e publicar', () => {
  let grupos = store.criarGrupo([], { tipo: 'comunidade', nome: 'Vizinhos', descricao: 'Rua toda', dono: 'Leandro', privacidade: 'privada', regras: 'Respeito' });
  eq(grupos.length, 1);
  eq(grupos[0].membros.length, 1);
  eq(grupos[0].membros[0].papel, 'dono');
  joga(() => store.criarGrupo(grupos, { tipo: 'comunidade', nome: 'vizinhos', descricao: 'outra', dono: 'Leandro' }));
  joga(() => store.criarGrupo([], { tipo: 'canal', nome: ' ', descricao: 'x', dono: 'Leandro' }));
  const cid = grupos[0].id;
  grupos = store.convidarMembroGrupo(grupos, cid, { nome: 'Maria', contato: '41 99999-0000' });
  eq(grupos[0].membros[1].status, 'convidado');
  eq(grupos[0].membros[1].papel, 'membro');
  joga(() => store.convidarMembroGrupo(grupos, cid, { nome: 'maria' }));
  joga(() => store.publicarNoGrupo(grupos, cid, { texto: 'oi', autor: 'Maria' }));
  grupos = store.confirmarMembroGrupo(grupos, cid, grupos[0].membros[1].id);
  grupos = store.publicarNoGrupo(grupos, cid, { texto: 'Bom dia!', autor: 'Maria' });
  eq(grupos[0].publicacoes.length, 1);
  grupos = store.alterarPapelMembroGrupo(grupos, cid, grupos[0].membros[1].id, 'admin');
  eq(grupos[0].membros[1].papel, 'admin');
  const donoId = grupos[0].membros[0].id;
  joga(() => store.removerMembroGrupo(grupos, cid, donoId));
  grupos = store.removerMembroGrupo(grupos, cid, grupos[0].membros[1].id);
  eq(grupos[0].membros.length, 1);
  // Canal: transmissão só do dono/admin; convidado vira assinante.
  grupos = store.criarGrupo(grupos, { tipo: 'canal', nome: 'Avisos', descricao: 'Avisos do bairro', dono: 'Leandro' });
  const canal = grupos.find((g) => g.tipo === 'canal');
  grupos = store.convidarMembroGrupo(grupos, canal.id, { nome: 'João', papel: 'membro' });
  let canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.membros[1].papel, 'assinante');
  grupos = store.confirmarMembroGrupo(grupos, canal.id, canalAtual.membros[1].id);
  joga(() => store.publicarNoGrupo(grupos, canal.id, { texto: 'oi', autor: 'João' }));
  grupos = store.publicarNoGrupo(grupos, canal.id, { texto: 'Aviso importante', autor: 'Leandro' });
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.publicacoes.length, 1);
  // Canal publica vídeo e podcast (dono/admin); assinante não.
  joga(() => store.publicarNoGrupo(grupos, canal.id, { autor: 'Leandro', tipo: 'video', titulo: 'Passeio' }));
  joga(() => store.publicarNoGrupo(grupos, canal.id, { autor: 'João', tipo: 'podcast', titulo: 'Conversa', url: 'https://exemplo.com/audio.mp3' }));
  grupos = store.publicarNoGrupo(grupos, canal.id, { autor: 'Leandro', tipo: 'video', titulo: 'Passeio na praça', descricao: 'Vídeo do passeio', url: 'https://exemplo.com/video.mp4' });
  grupos = store.publicarNoGrupo(grupos, canal.id, { autor: 'Leandro', tipo: 'podcast', titulo: 'Conversa da semana', url: 'https://exemplo.com/audio.mp3' });
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.publicacoes.length, 3);
  eq(canalAtual.publicacoes[0].tipo, 'podcast');
  eq(canalAtual.publicacoes[1].tipo, 'video');
  // Live dentro do canal: dono inicia, chat, presença, reações, encerra.
  joga(() => store.iniciarLiveCanal(grupos, cid, { titulo: 'Live', autor: 'Leandro' }));
  joga(() => store.iniciarLiveCanal(grupos, canal.id, { titulo: 'Live', autor: 'João' }));
  grupos = store.iniciarLiveCanal(grupos, canal.id, { titulo: 'Conversa ao vivo', descricao: 'Bate-papo', autor: 'Leandro' });
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.ativa, true);
  eq(canalAtual.live.presentes.length, 1);
  joga(() => store.iniciarLiveCanal(grupos, canal.id, { titulo: 'Outra', autor: 'Leandro' }));
  grupos = store.entrarLiveCanal(grupos, canal.id, 'João');
  grupos = store.entrarLiveCanal(grupos, canal.id, 'João');
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.presentes.length, 2);
  grupos = store.enviarChatLive(grupos, canal.id, { autor: 'João', texto: 'Boa noite!' });
  joga(() => store.enviarChatLive(grupos, canal.id, { autor: 'João', texto: ' ' }));
  grupos = store.reagirLiveCanal(grupos, canal.id, 'Amei');
  grupos = store.reagirLiveCanal(grupos, canal.id, 'Boa ideia');
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.chat.length, 1);
  eq(canalAtual.live.reacoes.Amei, 1);
  eq(canalAtual.live.reacoes['Boa ideia'], 1);
  grupos = store.sairLiveCanal(grupos, canal.id, 'João');
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.presentes.length, 1);
  const pubsAntes = canalAtual.publicacoes.length;
  grupos = store.encerrarLiveCanal(grupos, canal.id, true);
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.ativa, false);
  eq(canalAtual.live.salva, true);
  eq(canalAtual.publicacoes.length, pubsAntes + 1);
  eq(canalAtual.publicacoes[0].tipo, 'live');
  joga(() => store.enviarChatLive(grupos, canal.id, { autor: 'Leandro', texto: 'oi' }));
  // Descartar: nova live encerrada sem salvar some com chat e sem publicação.
  grupos = store.iniciarLiveCanal(grupos, canal.id, { titulo: 'Live descartável', autor: 'Leandro' });
  grupos = store.enviarChatLive(grupos, canal.id, { autor: 'Leandro', texto: 'teste' });
  grupos = store.encerrarLiveCanal(grupos, canal.id, false);
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live, undefined);
  eq(canalAtual.publicacoes.length, pubsAntes + 1);
  // Um toque abre: título vazio usa o título padrão do canal.
  grupos = store.iniciarLiveCanal(grupos, canal.id, { titulo: '   ', autor: 'Leandro' });
  canalAtual = grupos.find((g) => g.id === canal.id);
  eq(canalAtual.live.ativa, true);
  eq(canalAtual.live.titulo, 'Live no canal Avisos');
  grupos = store.reagirLiveCanal(grupos, canal.id, 'Curti');
  grupos = store.encerrarLiveCanal(grupos, canal.id, false);
  // Grupo antigo guardado sem membros/publicações/live completa sem quebrar.
  const antigos = store.normalizarGrupos([
    { id: 'velho-1', tipo: 'canal', nome: 'Canal Velho', dono: 'Leandro' },
    { id: 'velho-2', tipo: 'canal', nome: 'Canal Quebrado', dono: 'Leandro', membros: 'não-lista', publicacoes: null, live: { ativa: true } },
    'lixo',
    null,
  ]);
  eq(antigos.length, 2);
  eq(antigos[0].membros.length, 1);
  eq(antigos[0].membros[0].papel, 'dono');
  eq(antigos[0].publicacoes.length, 0);
  eq(antigos[1].live.chat.length, 0);
  eq(antigos[1].live.presentes.length, 0);
  eq(antigos[1].live.reacoes.Amei, 0);
  eq(store.normalizarGrupos('não-lista').length, 0);
  // E a live abre mesmo vindo do registro antigo normalizado.
  const reabertos = store.iniciarLiveCanal(
    store.normalizarGrupos([{ id: 'velho-3', tipo: 'canal', nome: 'Antigo', dono: 'Leandro' }]),
    'velho-3',
    { titulo: '', autor: 'Leandro' },
  );
  eq(reabertos[0].live.titulo, 'Live no canal Antigo');
  grupos = store.excluirGrupo(grupos, canal.id);
  eq(grupos.length, 1);
  joga(() => store.excluirGrupo(grupos, 'inexistente'));
});

// ---------- Transmissão de vídeo da live do canal ----------
test('live transmissão: código normaliza, tópico e sinal válido', () => {
  eq(liveTransmissao.normalizarCodigoLive(' A1-B2 c3 '), 'a1b2c3');
  eq(liveTransmissao.codigoLiveValido('a1b2c3'), true);
  eq(liveTransmissao.codigoLiveValido('abc'), false);
  eq(liveTransmissao.codigoLiveValido(''), false);
  eq(liveTransmissao.topicoLive('A1B2C3'), 'realtime:paralelo-live-a1b2c3');
  eq(liveTransmissao.LIMITE_ESPECTADORES_LIVE, 12);
  eq(liveTransmissao.sinalValido({ tipo: 'quero-assistir', de: 'x1', nome: 'João' }), true);
  eq(liveTransmissao.sinalValido({ tipo: 'oferta', de: 'h1', para: 'x1', sdp: 'v=0' }), true);
  eq(liveTransmissao.sinalValido({ tipo: 'oferta', de: 'h1', para: 'x1', sdp: '' }), false);
  eq(liveTransmissao.sinalValido({ tipo: 'candidato', de: 'h1', para: 'x1', candidato: { candidate: 'a' } }), true);
  eq(liveTransmissao.sinalValido({ tipo: 'live-encerrada', de: 'h1' }), true);
  eq(liveTransmissao.sinalValido({ tipo: 'desconhecido', de: 'h1' }), false);
  eq(liveTransmissao.sinalValido(null), false);
  eq(liveTransmissao.sinalValido({ tipo: 'quero-assistir', nome: 'Sem id' }), false);
  const url = liveTransmissao.urlRealtime({ url: 'https://projeto.supabase.co', chave: 'chave publica' });
  eq(url.startsWith('wss://projeto.supabase.co/realtime/v1/websocket?apikey='), true);
  eq(url.includes('chave%20publica'), true);
  const ice = liveTransmissao.servidoresIce();
  eq(ice.length >= 1, true);
  eq(String(ice[0].urls).includes('stun:'), true);
});

// ---------- Convênios e Parceiros ----------
test('convenios: começa vazio, cadastra com campos e marca vencido', () => {
  let lista = store.adicionarConvenioParceiro([], {
    nome: 'Parceiro Exemplo', tipo: 'parceiro', categoria: 'Saúde',
    beneficio: 'Benefício combinado', comoUsar: 'Mostrar o cartão', validade: '2027-12-31',
  });
  eq(lista.length, 1);
  eq(store.convenioVencido(lista[0], '2026-12-28'), false);
  eq(store.convenioVencido(lista[0], '2028-01-01'), true);
  joga(() => store.adicionarConvenioParceiro(lista, { nome: 'parceiro exemplo', tipo: 'parceiro', categoria: 'Saúde', beneficio: 'x', comoUsar: 'y' }));
  joga(() => store.adicionarConvenioParceiro([], { nome: ' ', tipo: 'convenio', categoria: 'Saúde', beneficio: 'x', comoUsar: 'y' }));
  joga(() => store.adicionarConvenioParceiro([], { nome: 'X', tipo: 'convenio', categoria: 'Saúde', beneficio: ' ', comoUsar: 'y' }));
  joga(() => store.adicionarConvenioParceiro([], { nome: 'X', tipo: 'convenio', categoria: 'Saúde', beneficio: 'x', comoUsar: ' ' }));
  joga(() => store.adicionarConvenioParceiro([], { nome: 'X', tipo: 'convenio', categoria: 'Saúde', beneficio: 'x', comoUsar: 'y', validade: '31/12/2027' }));
  lista = store.removerConvenioParceiro(lista, lista[0].id);
  eq(lista.length, 0);
  ok(store.CHAVES.convenios, 'chave de convênios existe');
});

// ---------- Cadastro completo e conta empresarial ----------
test('cadastro: pessoal exige todos os campos com formato certo', () => {
  const bom = { nome: 'Maria da Silva', usuario: 'maria.silva', email: 'maria@email.com', whatsapp: '41 99999-0000', cidade: 'São José dos Pinhais', uf: 'PR', bio: 'Adoro acessibilidade e música.' };
  eq(Object.keys(cadastro.validarCadastroPessoal(bom)).length, 0);
  const vazio = cadastro.validarCadastroPessoal({ nome: '', usuario: '', email: '', whatsapp: '', cidade: '', uf: '', bio: '' });
  eq(Object.keys(vazio).length, 7);
  ok(cadastro.validarCadastroPessoal({ ...bom, nome: 'Maria' }).nome, 'nome sem sobrenome não passa');
  ok(cadastro.validarCadastroPessoal({ ...bom, email: 'maria@' }).email, 'e-mail inválido não passa');
  ok(cadastro.validarCadastroPessoal({ ...bom, whatsapp: '9999' }).whatsapp, 'whatsapp sem DDD não passa');
  ok(cadastro.validarCadastroPessoal({ ...bom, uf: 'XX' }).uf, 'UF inválida não passa');
});

test('cadastro: empresarial/clínica exige empresa completa e exigente; CNPJ obrigatório conferido', () => {
  const boa = {
    nome: 'Clínica Vida Nova', razaoSocial: 'Clínica Vida Nova Ltda', segmento: 'Clínica',
    cnpj: '11.222.333/0001-81', responsavel: 'Maria da Silva', cargoResponsavel: 'sócia-diretora',
    registroProfissional: 'CRM-PR 12345',
    usuario: 'clinica.vidanova', email: 'contato@vidanova.com.br', whatsapp: '41 98888-0000',
    cep: '83005-000', endereco: 'Rua das Flores', numero: '123', bairro: 'Centro',
    cidade: 'São José dos Pinhais', uf: 'PR',
    descricao: 'Clínica de fisioterapia e reabilitação para todas as idades.',
    especialidades: 'fisioterapia, reabilitação',
    acessibilidadeLocal: ['Entrada sem degraus / rampa', 'Banheiro acessível'],
    horarios: 'Seg a Sex, 8h às 18h', site: '', declaracaoResponsabilidade: true,
  };
  eq(Object.keys(cadastro.validarCadastroEmpresarial(boa)).length, 0);
  ok(cadastro.cnpjValido('11.222.333/0001-81'), 'CNPJ válido passa');
  eq(cadastro.cnpjValido('11.222.333/0001-00'), false);
  ok(cadastro.validarCadastroEmpresarial({ ...boa, cnpj: '123' }).cnpj, 'CNPJ errado não passa');
  ok(cadastro.validarCadastroEmpresarial({ ...boa, cnpj: '' }).cnpj, 'CNPJ vazio não passa');
  const semHorario = cadastro.validarCadastroEmpresarial({ ...boa, horarios: '' });
  ok(semHorario.horarios, 'clínica sem horários não passa');
  ok(cadastro.validarCadastroEmpresarial({ ...boa, site: 'vidanova' }).site, 'site sem https não passa');
});

test('cadastro: senha nova exigente (8+, letras e números)', async () => {
  eq(auth.validarNovaConta({ usuario: 'maria', senha: 'abc123', confirmar: 'abc123', existentes: [] }) !== null, true);
  eq(auth.validarNovaConta({ usuario: 'maria', senha: 'abcdefgh', confirmar: 'abcdefgh', existentes: [] }) !== null, true);
  eq(auth.validarNovaConta({ usuario: 'maria', senha: 'abcd1234', confirmar: 'abcd1234', existentes: [] }), null);
});

// ---------- ParaFala: comandos ----------
test('parafala: "ir para fóruns" navega; "ler tela" descreve; "ler post" lê o post', () => {
  eq(comandos.interpretarComando('ir para fóruns').acao, 'ir-aba');
  eq(comandos.interpretarComando('ir para fóruns').aba, 'foruns');
  eq(comandos.interpretarComando('ir para amigos').aba, 'amigos');
  eq(comandos.interpretarComando('ir para novidades').aba, 'novidades');
  eq(comandos.interpretarComando('o que mudou').aba, 'novidades');
  eq(comandos.interpretarComando('ir para comunidades').aba, 'comunidades');
  eq(comandos.interpretarComando('ir para canais').aba, 'canais');
  eq(comandos.interpretarComando('abrir a live').aba, 'canais');
  eq(comandos.interpretarComando('ir para convênios').aba, 'convenios');
  eq(comandos.interpretarComando('ir para parceiros').aba, 'convenios');
  eq(comandos.interpretarComando('ir para farmácias').aba, 'farmacias');
  eq(comandos.interpretarComando('ir para terapias').aba, 'terapias');
  eq(comandos.interpretarComando('ir para receituário').aba, 'receituario');
  eq(comandos.interpretarComando('ir para dicas personalizadas').aba, 'dicas');
  eq(comandos.interpretarComando('ir para médicos').aba, 'medicos');
  eq(comandos.interpretarComando('ir para metaverso').aba, 'metaverso');
  eq(comandos.interpretarComando('ir para admin').aba, 'admin');
  eq(comandos.interpretarComando('ler a tela').acao, 'ler-tela');
  eq(comandos.interpretarComando('ler o post').acao, 'ler-post');
  eq(comandos.interpretarComando('parar').acao, 'parar');
  eq(comandos.interpretarComando('ajuda').acao, 'ajuda');
  eq(comandos.interpretarComando('blablabla nada a ver').acao, 'desconhecido');
  ok(comandos.TEXTO_AJUDA.includes('fóruns'), 'ajuda cita as abas');
});

// ---------- ParaTela: descrições ----------
test('paratela: cada aba tem descrição com título e números reais', () => {
  const d = { posts: 3, topicos: 2, amigos: 1, familiares: 4, medicos: 0, farmacias: 2, terapias: 1, receituario: 3, dicas: 1, minhasComunidades: 1, meusCanais: 2, convenios: 0, mentor: 'Seu Antônio', salvos: 1, comunidades: 6, redesConectadas: 2 };
  ok(telas.descricaoDaAba('inicio', d).includes('3 posts'), 'início cita 3 posts');
  ok(telas.descricaoDaAba('amigos', d).includes('1 amigos'), 'amigos cita 1 amigo');
  ok(telas.descricaoDaAba('mentor', d).includes('Seu Antônio'), 'mentor cita o nome');
  ok(telas.descricaoDaAba('metaverso', d).includes('2 conectadas'), 'metaverso cita redes conectadas');
  ok(telas.descricaoDaAba('admin', d).includes('Admin'), 'admin descreve o painel');
  ok(telas.descricaoDaAba('novidades', d).includes('Novidades'), 'novidades descreve a órbita');
  ok(telas.descricaoDaAba('farmacias', d).includes('2 farmácias'), 'farmácias cita a lista');
  ok(telas.descricaoDaAba('terapias', d).includes('Terapias'), 'terapias descreve a tela');
  ok(telas.descricaoDaAba('receituario', d).includes('não substitui'), 'receituário avisa que não substitui o médico');
  ok(telas.descricaoDaAba('dicas', d).includes('não cria dica médica'), 'dicas avisa que o app não cria dica');
  ok(telas.descricaoDaAba('comunidades', d).includes('1 comunidades criadas'), 'comunidades cita as minhas');
  ok(telas.descricaoDaAba('canais', d).includes('transmissão'), 'canais explica a transmissão');
  ok(telas.descricaoDaAba('convenios', d).includes('Nenhum convênio inventado'), 'convênios avisa vazio honesto');
});

// ---------- Novidades (órbita) ----------
test('novidades: lista fiel, ids únicos e texto de leitura completo', () => {
  ok(novidades.NOVIDADES.length >= 5, 'tem as novidades reais de 28/12');
  eq(new Set(novidades.NOVIDADES.map((n) => n.id)).size, novidades.NOVIDADES.length);
  for (const n of novidades.NOVIDADES) {
    ok(n.data && n.titulo && n.texto && n.planeta, `novidade completa: ${n.id}`);
    ok(novidades.textoDaNovidade(n).includes(n.titulo), 'leitura cita o título');
  }
  const todas = novidades.textoDeTodasNovidades();
  ok(todas.includes('Encontros'), 'leitura cita a saída dos Encontros');
  ok(todas.includes('celular'), 'leitura cita o celular');
  eq(novidades.textoDeTodasNovidades([]), 'Ainda não tem nenhuma novidade por aqui.');
});

// ---------- Metaverso ----------
test('metaverso: redes conectadas orbitam; desconectadas ficam apagadas', () => {
  const redes = metaverso.redesDoMetaverso({ whatsapp: { numeroMascarado: '**** 5913', conectadoEm: 1 }, facebook: null, instagram: null, x: null });
  eq(redes.length, 4);
  const whats = redes.find((r) => r.chave === 'whatsapp');
  ok(whats.conectado, 'whatsapp conectado');
  const face = redes.find((r) => r.chave === 'facebook');
  ok(!face.conectado, 'facebook desconectado');
});

// ---------- Mapas ----------
test('mapas: link e embed usam só o lugar digitado, sem chave', () => {
  const link = mapas.linkGoogleMaps('Parque Barigui, Curitiba');
  ok(link.startsWith('https://www.google.com/maps/search/?api=1&query='), 'link do Maps');
  ok(link.includes('Parque%20Barigui'), 'lugar codificado no link');
  ok(!link.includes('key='), 'sem chave de API no link');
  const embed = mapas.embedGoogleMaps('Parque Barigui');
  ok(embed.includes('output=embed'), 'embed do Maps');
  eq(mapas.validarLugar('  '), 'Escreva o lugar (ex.: Praça da cidade, São José dos Pinhais).');
  eq(mapas.validarLugar('Centro'), null);
});

// ---------- Privacidade ----------
test('privacidade: padrão é aberto; tudo-privado fecha tudo; tudo-público abre tudo', () => {
  const p = store.privacidadePadrao();
  eq(store.visibilidadeEfetiva(p, 'verPerfil'), 'publico');
  const privado = store.aplicarModoMestre(p, 'tudo-privado');
  eq(privado.modoMestre, 'tudo-privado');
  eq(store.visibilidadeEfetiva(privado, 'verPerfil'), 'so-eu');
  eq(store.visibilidadeEfetiva(privado, 'verAmigos'), 'so-eu');
  eq(store.mostrarLocalizacaoEfetiva(privado), false);
  ok(!store.podeVer(privado, 'verPerfil', 'publico'), 'privado: público não vê');
  ok(!store.podeReceberConviteDe(privado, 'publico'), 'privado: ninguém manda convite');
  const publico = store.aplicarModoMestre(p, 'tudo-publico');
  eq(store.visibilidadeEfetiva(publico, 'verFamilia'), 'publico');
  ok(store.podeVer(publico, 'verPosts', 'publico'), 'público: todo mundo vê');
  ok(store.mostrarLocalizacaoEfetiva(publico), 'público: localização aparece');
});
test('privacidade: por item afina (só amigos vê amigos; só família vê família)', () => {
  const p = { ...store.privacidadePadrao(), verAmigos: 'amigos', verFamilia: 'familia' };
  ok(store.podeVer(p, 'verAmigos', 'amigo'), 'amigo vê amigos');
  ok(!store.podeVer(p, 'verAmigos', 'publico'), 'público não vê amigos');
  ok(store.podeVer(p, 'verFamilia', 'familia'), 'família vê família');
  ok(!store.podeVer(p, 'verFamilia', 'amigo'), 'amigo não vê família');
  ok(store.podeVer(p, 'verPerfil', 'eu'), 'o dono sempre vê');
});
test('privacidade: receber convites respeita a escolha', () => {
  const p = { ...store.privacidadePadrao(), receberConvites: 'amigos' };
  ok(store.podeReceberConviteDe(p, 'amigo'), 'amigo pode convidar');
  ok(!store.podeReceberConviteDe(p, 'publico'), 'público não pode convidar');
});

// ---------- Senha e admin ----------
test('senha: trocar exige a senha atual correta e a confirmação', async () => {
  let contas = await auth.criarConta([], { usuario: 'leandro', senha: 'senha123', confirmar: 'senha123' });
  const errada = await auth.trocarSenha(contas, { usuario: 'leandro', senhaAtual: 'errada', novaSenha: 'nova123', confirmar: 'nova123' }).then(() => 'não errou', (e) => e.message);
  ok(errada.includes('incorreta'), 'senha atual errada é rejeitada');
  const divergente = await auth.trocarSenha(contas, { usuario: 'leandro', senhaAtual: 'senha123', novaSenha: 'nova123', confirmar: 'outra' }).then(() => 'não errou', (e) => e.message);
  ok(divergente.includes('não são iguais'), 'confirmação divergente é rejeitada');
  contas = await auth.trocarSenha(contas, { usuario: 'leandro', senhaAtual: 'senha123', novaSenha: 'nova123', confirmar: 'nova123' });
  const login = await auth.verificarLogin(contas, 'leandro', 'nova123');
  ok(login, 'login funciona com a senha nova');
});
test('admin: sem conta criada não abre; criar + login exigem a senha criada por ele', async () => {
  const nada = await auth.verificarContaAdmin(null, 'admin', 'qualquer');
  eq(nada, null);
  const conta = await auth.criarContaAdmin(null, { usuario: 'leandro-admin', senha: 'segredo123', confirmar: 'segredo123' });
  ok(conta.senhaHash && conta.senhaHash !== 'segredo123', 'guarda só o hash, nunca a senha');
  const errado = await auth.verificarContaAdmin(conta, 'leandro-admin', 'errada');
  eq(errado, null);
  const certo = await auth.verificarContaAdmin(conta, 'leandro-admin', 'segredo123');
  ok(certo, 'login do admin aceita a senha criada');
  const segunda = await auth.criarContaAdmin(conta, { usuario: 'outro', senha: 'x', confirmar: 'x' }).then(() => 'não errou', (e) => e.message);
  ok(segunda.includes('já existe'), 'segunda conta do admin é rejeitada');
});
test('admin: lembrete mensal (30 dias sem trocar pede troca)', () => {
  const antiga = { usuario: 'a', senhaHash: 'h', sal: 's', criadoEm: 1, senhaAlteradaEm: Date.now() - 31 * 24 * 3600 * 1000 };
  ok(auth.precisaTrocarSenhaAdmin(antiga), '31 dias pede troca');
  const nova = { ...antiga, senhaAlteradaEm: Date.now() };
  ok(!auth.precisaTrocarSenhaAdmin(nova), 'senha de hoje não pede troca');
});
test('admin: trocar senha do admin exige a atual', async () => {
  const conta = await auth.criarContaAdmin(null, { usuario: 'adm', senha: 'abc123', confirmar: 'abc123' });
  const msg = await auth.trocarSenhaAdmin(conta, { senhaAtual: 'errada', novaSenha: 'nova123', confirmar: 'nova123' }).then(() => 'não errou', (e) => e.message);
  ok(msg.includes('incorreta'), 'senha atual errada é rejeitada');
  const trocada = await auth.trocarSenhaAdmin(conta, { senhaAtual: 'abc123', novaSenha: 'nova123', confirmar: 'nova123' });
  ok(trocada.senhaAlteradaEm >= conta.senhaAlteradaEm, 'data de troca atualizada');
});

// ---------- Moderação ----------
test('moderação: denúncia cria alerta; hater gera alerta destacado', () => {
  let d = store.criarDenuncia([], { alvoTipo: 'post', alvoId: 'p1', alvoTexto: 'Post ofensivo', motivo: 'ofensa' });
  eq(d.length, 1);
  eq(d[0].status, 'pendente');
  let a = store.criarAlertaAdmin([], 'denuncia', 'Nova denúncia');
  eq(a.length, 1);
  ok(!a[0].lido, 'alerta começa não lido');
  a = store.criarAlertaAdmin(a, 'hater', 'Denúncia de ódio');
  eq(a[0].tipo, 'hater');
  eq(a.length, 2);
  a = store.marcarAlertasLidos(a);
  ok(a.every((x) => x.lido), 'todos lidos');
});
test('moderação: menção de perseguição é detectada', () => {
  ok(store.mencionaPerseguicao('Ele está me perseguindo no app'), 'detecta perseguição');
  ok(store.mencionaPerseguicao('esse hater não para'), 'detecta hater');
  ok(!store.mencionaPerseguicao('Adorei o post, obrigado!'), 'não é perseguição');
});
test('moderação: resolver denúncia (manter/apagar/bloquear) e apagar post/comentário', () => {
  let posts = store.criarPost([], { texto: 'Post ruim', cor: 'verde', comunidade: null });
  posts = store.adicionarComentario(posts, posts[0].id, 'Comentário ruim');
  const comentarioId = posts[0].comentarios[0].id;
  let d = store.criarDenuncia([], { alvoTipo: 'comentario', alvoId: `${posts[0].id}:${comentarioId}`, alvoTexto: 'Comentário ruim', motivo: 'spam' });
  d = store.resolverDenuncia(d, d[0].id, 'apagar');
  eq(d[0].status, 'resolvida-apagar');
  posts = store.excluirComentario(posts, posts[0].id, comentarioId);
  eq(posts[0].comentarios.length, 0);
  const d2 = store.criarDenuncia([], { alvoTipo: 'post', alvoId: posts[0].id, alvoTexto: 'Post ruim', motivo: 'odio' });
  const r2 = store.resolverDenuncia(d2, d2[0].id, 'apagar');
  eq(r2[0].status, 'resolvida-apagar');
  posts = store.excluirPost(posts, posts[0].id);
  eq(posts.length, 0);
  joga(() => store.resolverDenuncia(d, d[0].id, 'manter'));
});
test('moderação: bloquear esconde o usuário e desbloquear restaura (com desfazer)', () => {
  let b = store.bloquearUsuario([], 'hater123', 'Ofensas');
  eq(b.length, 1);
  ok(store.estaBloqueado(b, 'hater123'), 'bloqueado');
  ok(!store.estaBloqueado(b, 'outra pessoa'), 'outro não bloqueado');
  joga(() => store.bloquearUsuario(b, 'hater123', 'de novo'));
  b = store.desbloquearUsuario(b, 'hater123');
  eq(b.length, 0);
  ok(!store.estaBloqueado(b, 'hater123'), 'desbloqueado');
});

// ---------- Números da rede e Total da rede ----------
test('números: usuários on/off, acessos do dia e posts por usuário batem com os registros', () => {
  const agora = Date.now();
  const acessos = [
    { id: '1', usuario: '@leandro', acao: 'entrou no app', criadoEm: agora - 5 * 60 * 1000 },
    { id: '2', usuario: '@leandro', acao: 'entrou no app', criadoEm: agora - 2 * 24 * 3600 * 1000 },
    { id: '3', usuario: '@maria', acao: 'entrou no app', criadoEm: agora - 60 * 60 * 1000 },
  ];
  const posts = store.criarPost(store.criarPost([], { texto: 'Um', cor: 'verde', comunidade: null }), { texto: 'Dois', cor: 'verde', comunidade: null });
  const n = store.calcularNumerosRede({ acessos, posts, autorPosts: 'Leandro', agora });
  eq(n.usuariosTotal, 2);
  eq(n.usuariosOnline, 1);
  eq(n.usuariosOffline, 1);
  eq(n.acessosHoje, 2);
  eq(n.totalPosts, 2);
  eq(n.postsPorUsuario, [{ usuario: 'Leandro', total: 2 }]);
});
test('totais: somam usuários, posts, comentários, acessos, amigos, família, comunidades e denúncias', () => {
  let posts = store.criarPost([], { texto: 'Oi', cor: 'verde', comunidade: null });
  posts = store.adicionarComentario(posts, posts[0].id, 'Oi!');
  const t = store.calcularTotaisRede({
    usuarios: ['@leandro'],
    posts,
    acessos: [{ id: '1', usuario: '@leandro', acao: 'entrou', criadoEm: Date.now() }],
    amigos: [{ id: 'a', nome: 'Maria', criadoEm: 1 }],
    familiares: [{ id: 'f', nome: 'Rosa', parentesco: 'Mãe', criadoEm: 1 }],
    comunidades: 6,
    denuncias: [{ id: 'd' }],
  });
  eq(t, { usuarios: 1, posts: 1, comentarios: 1, acessos: 1, amigos: 1, familiares: 1, comunidades: 6, denuncias: 1 });
});
test('acessos: registrar guarda quem e quando, no máximo 100', () => {
  let a = store.registrarAcesso([], '@leandro', 'entrou no app');
  eq(a.length, 1);
  eq(a[0].usuario, '@leandro');
  ok(a[0].criadoEm > 0, 'tem data/hora');
});

// ---------- Marcos de 100 usuários ----------
test('marcos: ao cruzar 100 cria o aviso uma vez; ao cruzar 200, outro; sem repetir', () => {
  eq(store.TEXTO_MARCO_USUARIOS(100), 'Parabéns! Evoluindo — mais 100 usuários!');
  eq(store.novosMarcos(99, []), []);
  eq(store.novosMarcos(100, []), [100]);
  eq(store.novosMarcos(150, [{ marco: 100, criadoEm: 1 }]), []);
  eq(store.novosMarcos(200, [{ marco: 100, criadoEm: 1 }]), [200]);
  eq(store.novosMarcos(250, [{ marco: 100, criadoEm: 1 }, { marco: 200, criadoEm: 2 }]), []);
});

// ---------- Filtro do feed ----------
function postsDeTeste() {
  const base = [];
  const p1 = store.criarPost(base, { texto: 'Post meu', cor: 'verde', comunidade: 'Saúde', autor: 'Leandro' });
  const p2 = store.criarPost(p1, { texto: 'Post da Maria', cor: 'verde', comunidade: 'Saúde', autor: 'Maria' });
  const p3 = store.criarPost(p2, { texto: 'Post do João', cor: 'verde', comunidade: 'Esportes', autor: 'João' });
  return p3;
}
test('feed: "Todos" mostra tudo; "Só amigos" mostra só posts de amigos', () => {
  const posts = postsDeTeste();
  const amigos = [{ id: '1', nome: 'Maria', criadoEm: 1 }];
  eq(store.filtrarPosts(posts, 'todos', amigos, [], true).length, 3);
  const soAmigos = store.filtrarPosts(posts, 'amigos', amigos, [], true);
  eq(soAmigos.length, 1);
  eq(soAmigos[0].autor, 'Maria');
  eq(store.filtrarPosts(posts, 'amigos', [], [], true).length, 0);
});
test('feed: marcar interesse filtra para só esses assuntos', () => {
  const posts = postsDeTeste();
  const amigos = [{ id: '1', nome: 'Maria', criadoEm: 1 }];
  eq(store.filtrarPosts(posts, 'interesses', amigos, ['Saúde'], true).length, 2);
  eq(store.filtrarPosts(posts, 'interesses', amigos, ['Esportes'], true).length, 1);
  eq(store.filtrarPosts(posts, 'interesses', amigos, [], true).length, 0);
  let interesses = [];
  interesses = store.alternarInteresse(interesses, 'Saúde');
  eq(interesses, ['Saúde']);
  interesses = store.alternarInteresse(interesses, 'Saúde');
  eq(interesses, []);
});
test('feed: desligar o feed de amigos esconde os posts de amigos em tudo', () => {
  const posts = postsDeTeste();
  const amigos = [{ id: '1', nome: 'Maria', criadoEm: 1 }];
  eq(store.filtrarPosts(posts, 'todos', amigos, [], false).length, 2);
  eq(store.filtrarPosts(posts, 'amigos', amigos, [], false).length, 0);
  eq(store.filtrarPosts(posts, 'interesses', amigos, ['Saúde'], false).length, 1);
});
test('feed: perfil padrão tem interesses vazios e feed de amigos ligado', () => {
  const p = store.perfilPadrao();
  eq(p.interesses, []);
  eq(p.feedAmigosAtivo, true);
});

// ---------- ParaVivo ----------
test('paravivo: limite é 30s; contagem e parada automática', () => {
  eq(paravivo.LIMITE_PARAVIVO_SEGUNDOS, 30);
  ok(!paravivo.devePararGravacao(29), '29s ainda grava');
  ok(paravivo.devePararGravacao(30), '30s para');
  ok(paravivo.devePararGravacao(31), '31s para');
  eq(paravivo.segundosRestantes(0), 30);
  eq(paravivo.segundosRestantes(25), 5);
  eq(paravivo.segundosRestantes(40), 0);
  ok(paravivo.podePublicarParaVivo(30), '30s publica');
  ok(!paravivo.podePublicarParaVivo(0), '0s não publica');
  ok(!paravivo.podePublicarParaVivo(31), '31s não publica');
});
test('paravivo: publicar o vídeo aparece em Momentos (com duração)', () => {
  const m = paravivo.publicarParaVivo([], { video: VIDEO_PEQUENO, duracaoSegundos: 12, texto: 'Meu dia' });
  eq(m.length, 1);
  eq(m[0].video, VIDEO_PEQUENO);
  eq(m[0].duracao, 12);
  ok(store.momentosAtivos(m).length === 1, 'o vídeo está nos Momentos ativos');
});
test('paravivo: vídeo de 31s não publica; vídeo grande demais não publica', () => {
  joga(() => paravivo.publicarParaVivo([], { video: VIDEO_PEQUENO, duracaoSegundos: 31 }));
  joga(() => paravivo.publicarParaVivo([], { video: VIDEO_GRANDE, duracaoSegundos: 10 }));
  ok(paravivo.MENSAGEM_SEM_CAMERA.includes('câmera'), 'aviso de câmera existe e é honesto');
  eq(paravivo.validarVideo(VIDEO_GRANDE), 'Vídeo muito grande para guardar no aparelho. Grave um vídeo mais curto e tente de novo.');
  eq(paravivo.validarVideo('data:image/png;base64,AAA'), 'Esse arquivo não é um vídeo.');
});

// ---------- Vídeo como post ----------
test('vídeo post: publicar vídeo cria o post com vídeo e descrição', () => {
  const p = store.criarPost([], { texto: 'Meu vídeo novo', cor: 'verde', comunidade: null, video: VIDEO_PEQUENO });
  eq(p.length, 1);
  eq(p[0].video, VIDEO_PEQUENO);
  eq(p[0].texto, 'Meu vídeo novo');
});
test('vídeo post: descrição continua obrigatória (mínimo 3 caracteres) mesmo com vídeo', () => {
  joga(() => store.criarPost([], { texto: 'ab', cor: 'verde', comunidade: null, video: VIDEO_PEQUENO }));
  joga(() => store.criarPost([], { texto: '  ', cor: 'verde', comunidade: null, video: VIDEO_PEQUENO }));
});
test('vídeo post: vídeo grande demais não publica', () => {
  joga(() => store.criarPost([], { texto: 'Vídeo grande', cor: 'verde', comunidade: null, video: VIDEO_GRANDE }));
});

// ---------- Supabase (espelho): payloads puros ----------
test('supabase: payload do post e do momento não levam foto/vídeo', () => {
  const post = { id: '1', texto: 'Oi', cor: 'verde', comunidade: null, fotoDescricao: 'foto', video: VIDEO_PEQUENO };
  const pp = supabase.payloadPost(post, null);
  eq(pp.content, 'Oi');
  ok(!('video' in pp) && !('foto' in pp), 'mídia local não vai ao espelho');
  const pm = supabase.payloadMomento({ id: 'm', texto: 'Oi', video: VIDEO_PEQUENO, criadoEm: 1 }, null);
  eq(pm.description, 'Oi');
});
test('supabase: status descreve conectado / sem permissão / sem configuração', () => {
  const semConf = supabase.descricaoStatus({ configurado: false, acessivel: null });
  eq(semConf.titulo, 'Sem configuração');
  ok(semConf.orientacao && semConf.orientacao.includes('NEXT_PUBLIC_SUPABASE_URL'), 'orienta a configurar no Render');
  const semPerm = supabase.descricaoStatus({ configurado: true, acessivel: false, erro: '401' });
  eq(semPerm.titulo, 'Sem permissão');
  ok(semPerm.detalhe.includes('401'), 'mostra o 401');
  ok(semPerm.orientacao && semPerm.orientacao.includes('leitura_publica'), 'orienta a rodar o SQL de liberação');
  const okStatus = supabase.descricaoStatus({ configurado: true, acessivel: true });
  eq(okStatus.titulo, 'Conectado');
});

// ---------- LGPD e conta ----------
test('lgpd: consentimento e autorização liberam a entrada; sem eles, não entra', () => {
  ok(!lgpd.podeEntrar(null), 'sem consentimento não entra');
  ok(!lgpd.autorizacaoValida(null), 'sem autorização não grava');
  const c = lgpd.registrarConsentimento('ler');
  ok(lgpd.podeEntrar(c), 'com consentimento entra');
  ok(c.dataHora, 'consentimento tem data/hora');
  const a = lgpd.registrarAutorizacao();
  ok(lgpd.autorizacaoValida(a), 'com autorização grava');
});
test('conta: criar, login certo e errado', async () => {
  let contas = await auth.criarConta([], { usuario: 'leandro', senha: 'senha123', confirmar: 'senha123' });
  eq(contas.length, 1);
  const loginOk = await auth.verificarLogin(contas, 'leandro', 'senha123');
  ok(loginOk, 'login certo entra');
  const loginErrado = await auth.verificarLogin(contas, 'leandro', 'errada');
  eq(loginErrado, null);
  const duplicada = await auth.criarConta(contas, { usuario: 'leandro', senha: 'x123', confirmar: 'x123' }).then(() => 'não errou', (e) => e.message);
  ok(duplicada.length > 0, 'conta duplicada é rejeitada');
});
test('login: pessoal só com convite; empresarial/clínica abre sem convite (2026-12-28)', () => {
  ok(!auth.podeCriarContaAgora({ totalContas: 0, conviteValido: false }), 'pessoal sem convite não abre, nem a primeira');
  ok(auth.podeCriarContaAgora({ totalContas: 0, conviteValido: true }), 'pessoal com convite abre');
  ok(!auth.podeCriarContaAgora({ totalContas: 1, conviteValido: false }), 'pessoal com conta existente, sem convite não cria');
  ok(auth.podeCriarContaAgora({ totalContas: 0, conviteValido: false, empresarial: true }), 'empresarial sem convite abre');
  ok(auth.podeCriarContaAgora({ totalContas: 2, conviteValido: false, empresarial: true }), 'empresarial sem convite abre mesmo com contas no aparelho');
});
test('empresarial: abre aguardando o administrador validar; uso só aprovada (2026-12-28)', () => {
  const nova = cadastro.validacaoAoSalvarPerfil(null, { tipoConta: 'empresarial' }, 1000);
  eq(nova.status, 'pendente');
  ok(!cadastro.empresaPodeUsarRede({ tipoConta: 'empresarial', validacaoEmpresa: nova }), 'pendente não usa a rede');
  ok(!cadastro.empresaPodeUsarRede({ tipoConta: 'empresarial' }), 'empresarial antiga sem validação também aguarda');
  ok(cadastro.empresaPodeUsarRede({ tipoConta: 'pessoal' }), 'pessoal usa normal');
  const aprovada = cadastro.resolverValidacaoEmpresa(nova, 'aprovar', '', 2000);
  eq(aprovada.status, 'aprovada');
  ok(cadastro.empresaPodeUsarRede({ tipoConta: 'empresarial', validacaoEmpresa: aprovada }), 'aprovada usa a rede');
  joga(() => cadastro.resolverValidacaoEmpresa(aprovada, 'aprovar'), 'já resolvida não resolve de novo');
  joga(() => cadastro.resolverValidacaoEmpresa(nova, 'rejeitar', ''), 'rejeitar exige motivo');
  const rejeitada = cadastro.resolverValidacaoEmpresa(nova, 'rejeitar', 'CNPJ não confere', 3000);
  eq(rejeitada.motivoRejeicao, 'CNPJ não confere');
  ok(!cadastro.empresaPodeUsarRede({ tipoConta: 'empresarial', validacaoEmpresa: rejeitada }), 'rejeitada não usa a rede');
  const reenviada = cadastro.validacaoAoSalvarPerfil(
    { tipoConta: 'empresarial', validacaoEmpresa: rejeitada, empresa: { cnpj: '11.222.333/0001-81' } },
    { tipoConta: 'empresarial', empresa: { cnpj: '11.222.333/0001-81' } },
    4000,
  );
  eq(reenviada.status, 'pendente', 'rejeitada corrigida volta para a fila');
  const mantida = cadastro.validacaoAoSalvarPerfil(
    { tipoConta: 'empresarial', validacaoEmpresa: aprovada, empresa: { cnpj: '11.222.333/0001-81', razaoSocial: 'Clinica X Ltda' } },
    { tipoConta: 'empresarial', empresa: { cnpj: '11.222.333/0001-81', razaoSocial: 'Clinica X Ltda' } },
    5000,
  );
  eq(mantida.status, 'aprovada', 'aprovada editando sem trocar dado crítico mantém');
  const revalidar = cadastro.validacaoAoSalvarPerfil(
    { tipoConta: 'empresarial', validacaoEmpresa: aprovada, empresa: { cnpj: '11.222.333/0001-81', razaoSocial: 'Clinica X Ltda' } },
    { tipoConta: 'empresarial', empresa: { cnpj: '04.252.011/0001-10', razaoSocial: 'Clinica X Ltda' } },
    6000,
  );
  eq(revalidar.status, 'pendente', 'aprovada trocando CNPJ volta para validação');
  eq(cadastro.validacaoAoSalvarPerfil(null, { tipoConta: 'pessoal' }), undefined, 'pessoal sem validação empresarial');
});
test('login: aba inicial — entrar quando já há contas, criar quando não há ou com convite (erro de logon 2026-12-07)', () => {
  eq(auth.abaInicialLogin({ convite: false, contasProntas: false, totalContas: 0 }), 'entrar');
  eq(auth.abaInicialLogin({ convite: true, contasProntas: false, totalContas: 0 }), 'criar');
  eq(auth.abaInicialLogin({ convite: false, contasProntas: true, totalContas: 2 }), 'entrar');
  eq(auth.abaInicialLogin({ convite: false, contasProntas: true, totalContas: 0 }), 'entrar');
  eq(auth.abaInicialLogin({ convite: false, contasProntas: true, totalContas: 0, empresarial: true }), 'criar');
  eq(auth.abaInicialLogin({ convite: true, contasProntas: true, totalContas: 2 }), 'criar');
});

// ---------- v3: Meeting (Encontros) ----------
test('meeting: sem amigos nem convites, a lista começa vazia', () => {
  eq(store.listarEncontros([], []), []);
});
test('meeting: lista encontros de amigos (confirmados) e de convites pendentes (não confirmados)', () => {
  const amigos = [{ id: 'a1', nome: 'Maria', encontro: { data: '2026-12-20', hora: '15:00', lugar: 'Praça' }, criadoEm: 1 }];
  const convites = [
    { id: 'c1', nome: 'João', direcao: 'enviado', status: 'pendente', encontro: { data: '2026-12-18', hora: '10:00', lugar: 'Café' }, criadoEm: 1 },
    { id: 'c2', nome: 'Ana', direcao: 'recebido', status: 'aceito', encontro: { data: '2026-12-19', hora: '11:00', lugar: 'Parque' }, criadoEm: 1 },
    { id: 'c3', nome: 'Beto', direcao: 'enviado', status: 'recusado', encontro: { data: '2026-12-21', hora: '12:00', lugar: 'Shopping' }, criadoEm: 1 },
  ];
  const lista = store.listarEncontros(amigos, convites);
  eq(lista.length, 2);
  eq(lista[0].comQuem, 'João');
  eq(lista[0].confirmado, false);
  eq(lista[0].origem, 'convite-enviado');
  eq(lista[1].comQuem, 'Maria');
  eq(lista[1].confirmado, true);
  eq(lista[1].origem, 'amigo');
});

// ---------- v3: Admin só para o admin + abertura + rodapé ----------
test('admin: aba escondida do usuário convencional, visível para o admin e no primeiro acesso', () => {
  eq(auth.abaAdminVisivel({ contaExiste: true, autenticado: false, viaPerfil: false }), false);
  eq(auth.abaAdminVisivel({ contaExiste: true, autenticado: true, viaPerfil: false }), true);
  eq(auth.abaAdminVisivel({ contaExiste: false, autenticado: false, viaPerfil: false }), true);
  eq(auth.abaAdminVisivel({ contaExiste: true, autenticado: false, viaPerfil: true }), true);
});
test('abertura: app abre direto no Metaverso; rodapé presente', () => {
  eq(tipos.ABA_ABERTURA, 'metaverso');
  ok(tipos.TEXTO_RODAPE.includes('Parceria Meta Muse'), 'rodapé cita a parceria');
  ok(tipos.TEXTO_RODAPE.includes('LC Advisory'), 'rodapé cita LC Advisory');
});
test('metaverso: centro fica colorido só quando conectado; órbitas em vários sentidos', () => {
  eq(metaverso.centroFicaColorido(true, false), true);
  eq(metaverso.centroFicaColorido(false, false), false);
  eq(metaverso.centroFicaColorido(false, true), true);
  const sentidos = new Set(metaverso.ORBITAS.map((o) => o.reverso));
  ok(sentidos.size > 1, 'órbitas usam mais de um sentido');
  const duracoes = new Set(metaverso.ORBITAS.map((o) => o.duracaoSeg));
  eq(duracoes.size, metaverso.ORBITAS.length);
  ok(metaverso.ORBITA_DESCONECTADAS.reverso, 'órbita das desconectadas é anti-horária');
  eq(metaverso.posicaoPlaneta(0), 'topo');
  eq(metaverso.posicaoPlaneta(1), 'direita');
  eq(metaverso.posicaoPlaneta(2), 'base');
  eq(metaverso.posicaoPlaneta(3), 'esquerda');
  eq(metaverso.posicaoPlaneta(4), 'topo');
});

// ---------- v3: Minha acessibilidade + laudo ----------
test('acessibilidade: formulário salva e mostra a descrição', () => {
  const d = { dificuldade: 'baixa visão', desdeQuando: 'desde 2019', nasceuCom: 'nao', quemAjuda: 'minha mãe', quemAcompanha: 'meu irmão', precisaLocomocao: 'sim', detalhesLocomocao: 'bengala' };
  eq(store.validarDescricaoAcessibilidade(d), null);
  eq(store.validarDescricaoAcessibilidade({ ...d, dificuldade: '  ' }), 'Escreva a sua dificuldade ou necessidade.');
  ok(store.descricaoPreenchida(d), 'descrição preenchida');
  ok(!store.descricaoPreenchida(store.descricaoAcessibilidadePadrao()), 'descrição vazia');
  const texto = store.textoDescricaoAcessibilidade(d, 'Leandro');
  ok(texto.includes('baixa visão'), 'texto traz a dificuldade');
  ok(texto.includes('Leandro'), 'texto traz o nome');
  ok(texto.includes('bengala'), 'texto traz a locomoção');
});
test('acessibilidade: exportações produzem o texto (csv com BOM, doc html)', () => {
  const d = { dificuldade: 'baixa visão', desdeQuando: '', nasceuCom: '', quemAjuda: '', quemAcompanha: '', precisaLocomocao: '', detalhesLocomocao: '' };
  const csv = store.csvDescricaoAcessibilidade(d, 'Leandro');
  eq(csv.charCodeAt(0), 0xfeff);
  ok(csv.includes('baixa visão'), 'csv traz a dificuldade');
  const doc = store.docDescricaoAcessibilidade(d, 'Leandro');
  ok(doc.includes('<html'), 'doc é html');
  ok(doc.includes('baixa visão'), 'doc traz a dificuldade');
});
test('acessibilidade: descrição segue a visibilidade do perfil', () => {
  ok(store.descricaoVisivelPara(store.privacidadePadrao(), 'publico'), 'perfil público: todo mundo vê');
  const privado = { ...store.privacidadePadrao(), verPerfil: 'so-eu' };
  ok(!store.descricaoVisivelPara(privado, 'publico'), 'perfil só-eu: público não vê');
  ok(store.descricaoVisivelPara(privado, 'eu'), 'perfil só-eu: o dono vê');
});
test('laudo: pendente não dá selo; aprovado dá Verificado; só eu e o admin veem o arquivo', () => {
  eq(store.validarLaudo({ nome: 'laudo.txt', tipo: 'text/plain', tamanhoBytes: 100 }), 'O laudo precisa ser um PDF ou uma imagem (foto do laudo).');
  eq(store.validarLaudo({ nome: 'laudo.pdf', tipo: 'application/pdf', tamanhoBytes: 5_000_000 }), 'Arquivo do laudo muito grande para guardar no aparelho. Use um arquivo menor e tente de novo.');
  eq(store.validarLaudo({ nome: 'laudo.pdf', tipo: 'application/pdf', tamanhoBytes: 1000 }), null);
  const laudo = store.anexarLaudo(null, { nomeArquivo: 'laudo.pdf', tipo: 'application/pdf', dados: 'data:application/pdf;base64,AAA' });
  eq(laudo.status, 'pendente');
  ok(!store.temLaudoAprovado(laudo), 'pendente não dá selo');
  ok(!store.temLaudoAprovado(null), 'sem laudo não dá selo');
  const aprovado = store.resolverLaudo(laudo, 'aprovar');
  eq(aprovado.status, 'aprovado');
  ok(store.temLaudoAprovado(aprovado), 'aprovado dá Verificado');
  ok(store.podeVerLaudo('eu'), 'o dono vê o laudo');
  ok(store.podeVerLaudo('admin'), 'o admin vê o laudo');
  ok(!store.podeVerLaudo('amigo'), 'amigo não vê o laudo');
  ok(!store.podeVerLaudo('publico'), 'público não vê o laudo');
});

// ---------- v3: convites por link + passaporte + carimbos ----------
const AGORA_CONVITE = Date.parse('2026-12-05T12:00:00-03:00');
function linkTeste(agora) {
  return store.criarConviteLink([], { apresentacao: 'Oi, vem!', convidadorNome: 'Leandro', convidadorUsuario: '@leandro' }, agora);
}
test('convite: link válido dentro de 24h e expirado depois', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  eq(c.expiraEm - c.criadoEm, store.DURACAO_CONVITE_MS);
  eq(store.estadoConviteLink([c], c.token, AGORA_CONVITE + 60 * 60 * 1000), 'valido');
  eq(store.estadoConviteLink([c], c.token, AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado');
  eq(store.estadoConviteLink([c], 'token-inexistente', AGORA_CONVITE), 'inexistente');
  eq(store.podeCriarConta([c], c.token, AGORA_CONVITE + 60 * 60 * 1000), true);
  eq(store.podeCriarConta([c], c.token, AGORA_CONVITE + 25 * 60 * 60 * 1000), false);
  eq(store.podeCriarConta([], 'qualquer', AGORA_CONVITE), false);
});
test('convite: cadastro bloqueado sem link e liberado com link válido', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  ok(!store.podeCriarConta([], null, AGORA_CONVITE), 'sem link não cria conta');
  ok(store.podeCriarConta([c], c.token, AGORA_CONVITE), 'com link válido cria conta');
});
test('convite: cartão traz nome/apresentação e o valor do QR; revogar invalida', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  const cartao = store.dadosCartaoConvite(c);
  eq(cartao.nome, 'Leandro');
  eq(cartao.apresentacao, 'Oi, vem!');
  ok(cartao.qr.includes(c.token), 'QR codifica o link do convite');
  ok(cartao.qr.startsWith('https://paralelo1.onrender.com/?convite='), 'link no formato do app');
  const revogados = store.revogarConviteLink([c], c.id);
  eq(store.estadoConviteLink(revogados, c.token, AGORA_CONVITE), 'revogado');
  eq(store.podeCriarConta(revogados, c.token, AGORA_CONVITE), false);
  joga(() => store.criarConviteLink([], { apresentacao: 'oi', convidadorNome: 'Leandro', convidadorUsuario: '@leandro' }, AGORA_CONVITE));
});
test('convite: cadastro com o link carimba o passaporte; expirado/revogado não carimba', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  const uso = store.registrarUsoConvite([c], [], c.token, 'Maria', AGORA_CONVITE + 1000);
  eq(uso.carimbos.length, 1);
  eq(uso.carimbos[0].convidadoNome, 'Maria');
  eq(uso.convites[0].usos, 1);
  const repetido = store.registrarUsoConvite(uso.convites, uso.carimbos, c.token, 'Maria', AGORA_CONVITE + 2000);
  eq(repetido.carimbos.length, 1);
  eq(repetido.convites[0].usos, 2);
  joga(() => store.registrarUsoConvite([c], [], c.token, 'João', AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado não carimba');
  const revogados = store.revogarConviteLink([c], c.id);
  joga(() => store.registrarUsoConvite(revogados, [], c.token, 'João', AGORA_CONVITE), 'revogado não carimba');
});
test('convite: estado de cada link (enviado/aceito/recusado/expirado)', () => {
  const [a] = linkTeste(AGORA_CONVITE);
  const [b] = linkTeste(AGORA_CONVITE);
  const [d] = linkTeste(AGORA_CONVITE);
  const [e] = linkTeste(AGORA_CONVITE);
  const comUso = store.registrarUsoConvite([b], [], b.token, 'Maria', AGORA_CONVITE + 1000);
  const revogado = store.revogarConviteLink([d], d.id)[0];
  eq(store.statusConviteLink(a, AGORA_CONVITE), 'enviado');
  eq(store.statusConviteLink(comUso.convites[0], AGORA_CONVITE), 'aceito');
  eq(store.statusConviteLink(revogado, AGORA_CONVITE), 'recusado');
  eq(store.statusConviteLink(e, AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado');
});

// ---------- convite autocontido entre aparelhos + saudação sem nome (2026-12-07) ----------
test('convite: link autocontido vale no aparelho do convidado (lista vazia)', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  ok(c.token.startsWith('cv1.'), 'token novo é autocontido');
  const dados = store.decodificarTokenConvite(c.token);
  eq(dados.convidadorNome, 'Leandro');
  eq(dados.convidadorUsuario, '@leandro');
  eq(dados.expiraEm, c.expiraEm);
  eq(dados.apresentacao, 'Oi, vem!');
  // Aparelho vazio: sem a lista local de quem convidou.
  eq(store.estadoConviteLink([], c.token, AGORA_CONVITE + 60 * 60 * 1000), 'valido');
  ok(store.podeCriarConta([], c.token, AGORA_CONVITE + 60 * 60 * 1000), 'convidado em aparelho vazio cria a conta');
  const visto = store.validarConviteLink([], c.token, AGORA_CONVITE + 60 * 60 * 1000);
  eq(visto.convidadorNome, 'Leandro');
  eq(visto.apresentacao, 'Oi, vem!');
  eq(visto.expiraEm, c.expiraEm);
  // Token adulterado ou lixo não vale.
  eq(store.decodificarTokenConvite('cv1.!!!nao-e-base64!!!'), null);
  eq(store.decodificarTokenConvite('cv_aleatorio-antigo'), null);
  eq(store.estadoConviteLink([], 'cv1.!!!nao-e-base64!!!', AGORA_CONVITE), 'inexistente');
  ok(!store.podeCriarConta([], 'cv1.!!!nao-e-base64!!!', AGORA_CONVITE), 'token adulterado não cria conta');
});
test('convite: token autocontido expirado é recusado no aparelho do convidado', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  eq(store.estadoConviteLink([], c.token, AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado');
  ok(!store.podeCriarConta([], c.token, AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado não cria conta');
  eq(store.validarConviteLink([], c.token, AGORA_CONVITE + 25 * 60 * 60 * 1000), null);
  joga(() => store.registrarUsoConvite([], [], c.token, 'Maria', AGORA_CONVITE + 25 * 60 * 60 * 1000), 'expirado não carimba');
});
test('convite: cadastro pelo link em outro aparelho registra o carimbo remoto sem contar na pontuação de quem recebeu', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  const uso = store.registrarUsoConvite([], [], c.token, 'Maria', AGORA_CONVITE + 1000);
  eq(uso.carimbos.length, 1);
  eq(uso.carimbos[0].remoto, true);
  eq(uso.carimbos[0].convidadorNome, 'Leandro');
  eq(uso.convites.length, 0);
  const p = store.pontuacaoConvidador([], uso.carimbos, AGORA_CONVITE);
  eq(p.carimbos, 0);
  eq(p.taxa, null);
  const repetido = store.registrarUsoConvite([], uso.carimbos, c.token, 'Maria', AGORA_CONVITE + 2000);
  eq(repetido.carimbos.length, 1);
});
test('saudação: nenhuma tela saúda com o nome; a saudação do Alex continua', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const criar = ler('components/CriarPerfil.tsx');
  ok(!criar.includes('Bem-vindo à sua rede, {'), 'CriarPerfil não saúda com o nome');
  ok(!criar.includes("'Leandro'"), 'CriarPerfil não tem Leandro fixo');
  const saida = ler('components/Saida.tsx');
  ok(!saida.includes('Até logo, {perfil.nome}'), 'Saída não se despede com o nome');
  ok(!saida.includes('textoSaida(perfil.nome)'), 'Saída não fala o nome');
  const boas = ler('components/BoasVindas.tsx');
  ok(boas.includes('textoBoasVindas()'), 'a saudação do Alex continua na tela de boas-vindas');
  const texto = voz.textoSaida(new Date(2026, 11, 5, 9, 0, 0));
  ok(texto.startsWith('Até logo!'), 'despedida falada sem nome');
  ok(!texto.includes('Leandro'), 'despedida falada não cita nome');
});

// ---------- v3: pontuação do convidador (taxa de aceitação) ----------
function cenarioPontuacao(totalLinks, linksUsados) {
  let convites = [];
  for (let i = 0; i < totalLinks; i++) {
    convites = store.criarConviteLink(convites, { apresentacao: `Convite ${i + 1}`, convidadorNome: 'Leandro', convidadorUsuario: '@leandro' }, AGORA_CONVITE);
  }
  let carimbos = [];
  for (let i = 0; i < linksUsados; i++) {
    const r = store.registrarUsoConvite(convites, carimbos, convites[i].token, `Pessoa ${i + 1}`, AGORA_CONVITE + 1000);
    convites = r.convites;
    carimbos = r.carimbos;
  }
  return { convites, carimbos };
}
test('pontuação: taxa alta é pontuação alta; muitos enviados e poucos aceitos é pontuação baixa', () => {
  const alta = cenarioPontuacao(4, 3);
  const pAlta = store.pontuacaoConvidador(alta.convites, alta.carimbos, AGORA_CONVITE);
  eq(pAlta.enviados, 4);
  eq(pAlta.aceitos, 3);
  eq(pAlta.taxa, 0.75);
  eq(pAlta.rotulo, '75%');
  eq(pAlta.situacao, 'boa');
  const baixa = cenarioPontuacao(10, 1);
  const pBaixa = store.pontuacaoConvidador(baixa.convites, baixa.carimbos, AGORA_CONVITE);
  eq(pBaixa.taxa, 0.1);
  eq(pBaixa.rotulo, '10%');
  eq(pBaixa.situacao, 'baixa');
});
test('pontuação: sem convites não há pontuação', () => {
  const p = store.pontuacaoConvidador([], [], AGORA_CONVITE);
  eq(p.taxa, null);
  eq(p.rotulo, 'Sem pontuação ainda');
  eq(p.situacao, 'sem-convites');
  eq(p.enviados, 0);
  eq(p.aceitos, 0);
});
test('recompensa: volume sozinho não ganha os níveis altos — a taxa de aceitação conta', () => {
  eq(store.nivelRecompensa(0).titulo, 'Sem carimbos ainda');
  eq(store.nivelRecompensa(1, 1).titulo, 'Primeiro carimbo');
  eq(store.nivelRecompensa(3, 0.8).titulo, 'Anfitrião ParaLelo');
  eq(store.nivelRecompensa(5, 0.6).titulo, 'Embaixador');
  eq(store.nivelRecompensa(5, 0.5).titulo, 'Anfitrião ParaLelo');
  eq(store.nivelRecompensa(25, 0.1).titulo, 'Primeiro carimbo');
  eq(store.nivelRecompensa(25, 0.9).titulo, 'Lenda do ParaLelo');
  eq(store.nivelRecompensa(3, null).titulo, 'Primeiro carimbo');
  const nivel = store.nivelRecompensa(5, 0.5);
  eq(nivel.proximoMarco, 10);
  eq(nivel.faltam, 5);
  eq(nivel.taxaMinimaProximo, 0.7);
});

// ---------- v3: conexões de verdade (WhatsApp / OAuth / Business) ----------
test('whatsapp: salvo é diferente de confirmado; link wa.me leva o código', () => {
  eq(conexoes.estadoWhatsApp(null), 'sem-numero');
  const salvo = conexoes.salvarWhatsApp('41984865913');
  eq(salvo.numeroMascarado, '(41) 98486-**13');
  eq(salvo.numero, '41984865913');
  eq(salvo.confirmado, false);
  eq(conexoes.estadoWhatsApp(salvo), 'salvo');
  joga(() => conexoes.salvarWhatsApp('1234'), 'número curto não salva');
  const codigo = conexoes.gerarCodigoConfirmacao();
  ok(/^\d{6}$/.test(codigo), 'código tem 6 números');
  const link = conexoes.linkConfirmacaoWhatsApp('41984865913', codigo);
  ok(link.startsWith('https://wa.me/41984865913?text='), 'link wa.me para o próprio número');
  ok(decodeURIComponent(link).includes(codigo), 'mensagem leva o código');
  const comCodigo = conexoes.iniciarConfirmacaoWhatsApp(salvo);
  ok(/^\d{6}$/.test(comCodigo.codigo), 'código guardado no registro');
  const confirmado = conexoes.confirmarWhatsApp(comCodigo, 'wa-me', AGORA_CONVITE);
  eq(confirmado.confirmado, true);
  eq(confirmado.confirmadoPor, 'wa-me');
  eq(confirmado.confirmadoEm, AGORA_CONVITE);
  eq(confirmado.codigo, undefined);
  eq(conexoes.estadoWhatsApp(confirmado), 'confirmado');
});
test('metaverso: whatsapp salvo orbita sem confirmação; facebook salvo à mão não orbita; login orbita', () => {
  const redes = metaverso.redesDoMetaverso({
    whatsapp: { numeroMascarado: '**** 5913', confirmado: false },
    facebook: { nome: 'Leandro', usuario: '@leandro', origem: 'manual', confirmado: false },
    instagram: null,
    x: null,
  });
  const whats = redes.find((r) => r.chave === 'whatsapp');
  ok(whats.conectado, 'whatsapp salvo orbita');
  eq(whats.confirmado, false);
  ok(whats.detalhe.includes('falta confirmar'), 'detalhe avisa que falta confirmar');
  const face = redes.find((r) => r.chave === 'facebook');
  ok(!face.conectado, 'facebook salvo à mão não orbita');
  ok(face.detalhe.includes('Salvo'), 'detalhe diz Salvo, não Conectado');
  const redes2 = metaverso.redesDoMetaverso({
    whatsapp: { numeroMascarado: '**** 5913', confirmado: true, confirmadoPor: 'wa-me' },
    facebook: { nome: 'Leandro', usuario: '@leandro', origem: 'oauth', confirmado: true },
    instagram: null,
    x: null,
  });
  const whats2 = redes2.find((r) => r.chave === 'whatsapp');
  ok(whats2.confirmado, 'whatsapp confirmado');
  ok(whats2.detalhe.includes('Confirmado'), 'detalhe mostra Confirmado');
  const face2 = redes2.find((r) => r.chave === 'facebook');
  ok(face2.conectado, 'facebook com login orbita');
  ok(face2.detalhe.includes('Conectado ✓'), 'detalhe mostra Conectado com selo');
});
test('oauth: sem chaves os botões ficam "a configurar"; com chaves as URLs saem certas', () => {
  const vazio = oauth.configOAuth({});
  eq(oauth.oauthConfigurado(vazio, 'facebook'), false);
  eq(oauth.oauthConfigurado(vazio, 'x'), false);
  eq(oauth.estadoBotaoOAuth(vazio, 'facebook'), 'a-configurar');
  eq(oauth.estadoBotaoOAuth(vazio, 'x'), 'a-configurar');
  const cfg = oauth.configOAuth({ NEXT_PUBLIC_META_APP_ID: '123', NEXT_PUBLIC_X_CLIENT_ID: 'abc' });
  eq(oauth.oauthConfigurado(cfg, 'facebook'), true);
  eq(oauth.oauthConfigurado(cfg, 'instagram'), true);
  eq(oauth.oauthConfigurado(cfg, 'x'), true);
  eq(oauth.estadoBotaoOAuth(cfg, 'facebook'), 'pronto');
  const urlFb = oauth.urlLoginFacebook(cfg, 'estado-teste');
  ok(urlFb.includes('facebook.com'), 'login do Facebook vai para o Meta');
  ok(urlFb.includes('client_id=123'), 'URL leva o ID do app');
  ok(urlFb.includes('redirect_uri='), 'URL leva o redirect');
  ok(urlFb.includes('scope=public_profile'), 'URL pede o perfil');
  const urlIg = oauth.urlLoginInstagram(cfg, 'estado-teste');
  ok(urlIg.includes('instagram_basic'), 'login do Instagram pede o escopo do Instagram');
  const urlX = oauth.urlLoginX(cfg, 'estado-teste', 'desafio-teste');
  ok(urlX.includes('twitter.com'), 'login do X vai para o X');
  ok(urlX.includes('code_challenge=desafio-teste'), 'URL leva o desafio PKCE');
  ok(urlX.includes('code_challenge_method=S256'), 'PKCE é S256');
  eq(oauth.redirectUriOAuth(cfg, 'facebook'), 'https://paralelo1.onrender.com/?rede=facebook');
});
test('oauth: desafio PKCE é o SHA-256 do verificador (base64url, 43 caracteres)', async () => {
  const desafio = await oauth.gerarCodeChallenge('verificador-teste');
  eq(desafio.length, 43);
  ok(/^[A-Za-z0-9_-]+$/.test(desafio), 'desafio é base64url');
  const deNovo = await oauth.gerarCodeChallenge('verificador-teste');
  eq(desafio, deNovo);
});
test('whatsapp business: sem configuração devolve "não configurado" sem chamar a API', async () => {
  const vazio = whatsappBusiness.configWhatsAppBusiness({});
  eq(whatsappBusiness.whatsappBusinessConfigurado(vazio), false);
  eq(whatsappBusiness.faltandoWhatsAppBusiness(vazio).length, 2);
  let chamou = false;
  const r = await whatsappBusiness.enviarCodigoWhatsApp('41984865913', vazio, async () => { chamou = true; return { ok: true, status: 200, json: async () => ({}) }; });
  eq(r.ok, false);
  eq(r.erro, 'nao-configurado');
  eq(chamou, false);
});
test('whatsapp business: com configuração envia o código e devolve ele', async () => {
  const cfg = whatsappBusiness.configWhatsAppBusiness({ WHATSAPP_BUSINESS_PHONE_NUMBER_ID: '555', WHATSAPP_BUSINESS_ACCESS_TOKEN: 'tok' });
  ok(whatsappBusiness.whatsappBusinessConfigurado(cfg), 'com ID e token está configurado');
  let urlChamada = '';
  const r = await whatsappBusiness.enviarCodigoWhatsApp('41984865913', cfg, async (url) => { urlChamada = url; return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.1' }] }) }; });
  eq(r.ok, true);
  ok(/^\d{6}$/.test(r.codigo), 'código de 6 números devolvido');
  ok(urlChamada.includes('graph.facebook.com'), 'chama a API do Meta');
  ok(urlChamada.includes('555'), 'chama o número configurado');
  const r2 = await whatsappBusiness.enviarCodigoWhatsApp('41984865913', cfg, async () => ({ ok: false, status: 400, json: async () => ({}) }));
  eq(r2.ok, false);
  eq(r2.erro, 'envio-falhou');
});

// ---------- convite assinado (cv2) + validação no servidor (2026-12-07) ----------
const SEGREDO_TESTE = 'segredo-de-teste-somente-para-testes';
const SUPABASE_TESTE = { url: 'https://teste.supabase.co', chave: 'chave-teste' };
const AGORA_CV2 = Date.parse('2026-12-07T12:00:00-03:00');
function tokenCv2Teste(agora) {
  return conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: agora + store.DURACAO_CONVITE_MS, apresentacao: 'Oi, vem!' },
    SEGREDO_TESTE,
  );
}
// Fetcher falso: responde revogação vazia por padrão; grava as chamadas.
function buscarFalso(revogados) {
  const chamadas = [];
  const fn = async (url, init) => {
    chamadas.push({ url, init });
    if (url.includes('convites_revogados') && (!init || !init.method || init.method === 'GET')) {
      return { ok: true, status: 200, json: async () => revogados || [] };
    }
    return { ok: true, status: 201, json: async () => ({}) };
  };
  fn.chamadas = chamadas;
  return fn;
}

test('convite assinado: gerar cv2, verificar HMAC e decodificar a carga', () => {
  const { token, expiraEm } = tokenCv2Teste(AGORA_CV2);
  ok(token.startsWith('cv2.'), 'token assinado começa com cv2.');
  const partes = token.split('.');
  eq(partes.length, 3, 'cv2 tem 3 partes: versão, carga e assinatura');
  const dados = conviteServidor.decodificarTokenConviteV2(token);
  eq(dados.convidadorNome, 'Leandro');
  eq(dados.convidadorUsuario, '@leandro');
  eq(dados.expiraEm, expiraEm);
  eq(dados.apresentacao, 'Oi, vem!');
  const ver = conviteServidor.verificarTokenConviteAssinado(token, SEGREDO_TESTE);
  ok(ver.valido, 'assinatura válida com o segredo certo');
  eq(ver.dados.convidadorNome, 'Leandro');
});

test('convite assinado: carga adulterada ou segredo errado é forjado', async () => {
  const { token } = tokenCv2Teste(AGORA_CV2);
  const partes = token.split('.');
  // Troca o primeiro caractere da carga (qualquer mudança quebra o HMAC).
  const cargaTrocada = (partes[1][0] === 'A' ? 'B' : 'A') + partes[1].slice(1);
  const forjado = `cv2.${cargaTrocada}.${partes[2]}`;
  const ver = conviteServidor.verificarTokenConviteAssinado(forjado, SEGREDO_TESTE);
  ok(!ver.valido, 'carga adulterada não passa na assinatura');
  const verOutroSegredo = conviteServidor.verificarTokenConviteAssinado(token, 'outro-segredo');
  ok(!verOutroSegredo.valido, 'segredo errado não valida');
  const buscar = buscarFalso([]);
  const r = await conviteServidor.validarConviteNoServidor(forjado, {
    segredo: SEGREDO_TESTE,
    supabase: SUPABASE_TESTE,
    agora: AGORA_CV2 + 1000,
    buscar,
  });
  eq(r.estado, 'forjado');
  ok(!r.assinado, 'forjado não é assinado');
});

test('convite assinado: válido dentro de 24h e expirado depois, no servidor', async () => {
  const { token } = tokenCv2Teste(AGORA_CV2);
  const buscar = buscarFalso([]);
  const r = await conviteServidor.validarConviteNoServidor(token, {
    segredo: SEGREDO_TESTE,
    supabase: SUPABASE_TESTE,
    agora: AGORA_CV2 + 60 * 60 * 1000,
    buscar,
  });
  eq(r.estado, 'valido');
  ok(r.assinado, 'cv2 válido é assinado');
  eq(r.convidadorNome, 'Leandro');
  ok(r.revogacaoVerificada, 'revogação foi conferida no servidor');
  const expirado = await conviteServidor.validarConviteNoServidor(token, {
    segredo: SEGREDO_TESTE,
    supabase: SUPABASE_TESTE,
    agora: AGORA_CV2 + 25 * 60 * 60 * 1000,
    buscar,
  });
  eq(expirado.estado, 'expirado');
});

test('convite assinado: sem segredo não verifica (nao-configurado)', async () => {
  const { token } = tokenCv2Teste(AGORA_CV2);
  const r = await conviteServidor.validarConviteNoServidor(token, {
    segredo: '',
    supabase: SUPABASE_TESTE,
    agora: AGORA_CV2 + 1000,
    buscar: buscarFalso([]),
  });
  eq(r.estado, 'nao-configurado');
});

test('convite cv1: válido no servidor mas sem assinatura; revogado é recusado', async () => {
  const [c] = linkTeste(AGORA_CONVITE);
  const buscarLivre = buscarFalso([]);
  const r = await conviteServidor.validarConviteNoServidor(c.token, {
    segredo: SEGREDO_TESTE,
    supabase: SUPABASE_TESTE,
    agora: AGORA_CONVITE + 60 * 60 * 1000,
    buscar: buscarLivre,
  });
  eq(r.estado, 'valido');
  ok(!r.assinado, 'cv1 nunca é assinado — a autenticidade não pode ser provada');
  // Revogado na tabela: o servidor recusa mesmo dentro das 24h.
  const hash = conviteServidor.hashTokenConvite(c.token);
  const buscarRevogado = buscarFalso([{ token_hash: hash }]);
  const r2 = await conviteServidor.validarConviteNoServidor(c.token, {
    segredo: SEGREDO_TESTE,
    supabase: SUPABASE_TESTE,
    agora: AGORA_CONVITE + 60 * 60 * 1000,
    buscar: buscarRevogado,
  });
  eq(r2.estado, 'revogado');
  // Sem Supabase, a revogação não é verificada (e o resultado diz isso).
  const r3 = await conviteServidor.validarConviteNoServidor(c.token, {
    segredo: SEGREDO_TESTE,
    supabase: null,
    agora: AGORA_CONVITE + 60 * 60 * 1000,
  });
  eq(r3.estado, 'valido');
  ok(!r3.revogacaoVerificada, 'sem Supabase, revogação não verificada');
});

test('convite: hash do token é SHA-256 hex (igual ao do Node)', () => {
  const esperado = require('crypto').createHash('sha256').update('abc').digest('hex');
  eq(conviteServidor.hashTokenConvite('abc'), esperado);
  ok(/^[0-9a-f]{64}$/.test(conviteServidor.hashTokenConvite('cv2.qualquer')), 'hash tem 64 hex');
});

test('convite: aceite só de convite válido e grava a linha certa no servidor', async () => {
  const { token } = tokenCv2Teste(AGORA_CV2);
  const buscar = buscarFalso([]);
  const r = await conviteServidor.registrarAceiteServidor(
    token,
    { nome: 'Maria', usuario: '@maria' },
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: AGORA_CV2 + 1000, buscar },
  );
  eq(r.ok, true);
  const post = buscar.chamadas.find((ch) => ch.url.includes('aceites_convite') && ch.init && ch.init.method === 'POST');
  ok(post, 'aceite gravado na tabela aceites_convite');
  const corpo = JSON.parse(post.init.body);
  eq(corpo.token_hash, conviteServidor.hashTokenConvite(token));
  eq(corpo.convidado_nome, 'Maria');
  eq(corpo.convidado_usuario, '@maria');
  // Convite expirado não registra aceite.
  const buscar2 = buscarFalso([]);
  const r2 = await conviteServidor.registrarAceiteServidor(
    token,
    { nome: 'João', usuario: '@joao' },
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: AGORA_CV2 + 25 * 60 * 60 * 1000, buscar: buscar2 },
  );
  eq(r2.ok, false);
  ok(!buscar2.chamadas.some((ch) => ch.url.includes('aceites_convite')), 'expirado não grava aceite');
});

test('convite: revogar grava o hash na tabela de revogados', async () => {
  const { token } = tokenCv2Teste(AGORA_CV2);
  const buscar = buscarFalso([]);
  const okGravou = await conviteServidor.registrarRevogacaoServidor(token, SUPABASE_TESTE, buscar);
  eq(okGravou, true);
  const post = buscar.chamadas.find((ch) => ch.url.includes('convites_revogados') && ch.init && ch.init.method === 'POST');
  ok(post, 'revogação gravada na tabela convites_revogados');
  eq(JSON.parse(post.init.body).token_hash, conviteServidor.hashTokenConvite(token));
});

test('convite: registrar link assinado localmente (assinado:true); cv1 não vale aqui', () => {
  const { token, expiraEm } = tokenCv2Teste(AGORA_CV2);
  const lista = store.registrarConviteLinkAssinado([], {
    token,
    expiraEm,
    apresentacao: 'Oi, vem!',
    convidadorNome: 'Leandro',
    convidadorUsuario: '@leandro',
  }, AGORA_CV2);
  eq(lista[0].assinado, true);
  eq(store.estadoConviteLink(lista, token, AGORA_CV2 + 1000), 'valido');
  joga(() => store.registrarConviteLinkAssinado([], {
    token: 'cv1.qualquer', expiraEm: AGORA_CV2 + 1000, apresentacao: 'Oi, vem!', convidadorNome: 'Leandro', convidadorUsuario: '@leandro',
  }, AGORA_CV2), 'cv1 não é link assinado');
  joga(() => store.registrarConviteLinkAssinado([], {
    token, expiraEm, apresentacao: 'oi', convidadorNome: 'Leandro', convidadorUsuario: '@leandro',
  }, AGORA_CV2), 'apresentação curta não registra');
});

test('convite: aceites do servidor sobem usos e carimbos sem duplicar', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  const hash = conviteServidor.hashTokenConvite(c.token);
  const comHash = [{ ...c, tokenHash: hash }];
  const aceites = [
    { tokenHash: hash, convidadoNome: 'Maria', convidadoUsuario: '@maria', criadoEm: AGORA_CONVITE + 1000 },
    { tokenHash: hash, convidadoNome: 'João', convidadoUsuario: '@joao', criadoEm: AGORA_CONVITE + 2000 },
    { tokenHash: 'outro-hash-qualquer', convidadoNome: 'Zé', convidadoUsuario: '@ze', criadoEm: AGORA_CONVITE + 3000 },
  ];
  const r = store.aplicarAceitesServidor(comHash, [], aceites, AGORA_CONVITE + 4000);
  eq(r.convites[0].usos, 2, 'usos sobem para 2 (o aceite de outro link é ignorado)');
  eq(r.carimbos.length, 2, '2 carimbos novos');
  eq(r.novosCarimbos, 2);
  eq(r.carimbos[0].convidadoNome, 'Maria');
  ok(!r.carimbos[0].remoto, 'carimbo sincronizado não é remoto — conta na pontuação');
  // Sincronizar de novo não duplica.
  const r2 = store.aplicarAceitesServidor(r.convites, r.carimbos, aceites, AGORA_CONVITE + 5000);
  eq(r2.carimbos.length, 2, 'sem carimbo duplicado');
  eq(r2.convites[0].usos, 2, 'sem uso duplicado');
  eq(r2.novosCarimbos, 0);
  // A pontuação do convidador sobe com os carimbos sincronizados.
  const p = store.pontuacaoConvidador(r.convites, r.carimbos, AGORA_CONVITE + 5000);
  eq(p.aceitos, 1, '1 link aceito');
  eq(p.carimbos, 2, '2 carimbos contam');
});

// ---------- convites-cliente: hash no navegador e rotas ----------
test('convites-cliente: hash do navegador bate com o do servidor', async () => {
  const esperado = require('crypto').createHash('sha256').update('abc').digest('hex');
  eq(await convitesCliente.hashTokenConviteNavegador('abc'), esperado);
});

test('convites-cliente: validarConviteServidor usa a rota; sem rede volta null', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, estado: 'revogado', assinado: true, revogacaoVerificada: true }),
    });
    const r = await convitesCliente.validarConviteServidor('cv2.teste');
    eq(r.estado, 'revogado');
    global.fetch = async () => { throw new Error('sem rede'); };
    eq(await convitesCliente.validarConviteServidor('cv2.teste'), null);
  } finally {
    global.fetch = original;
  }
});

test('convites-cliente: criarConviteAssinado sem segredo devolve nao-configurado', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => ({
      ok: false,
      status: 501,
      json: async () => ({ ok: false, erro: 'nao-configurado' }),
    });
    const r = await convitesCliente.criarConviteAssinado({ apresentacao: 'Oi, vem!', convidadorNome: 'Leandro', convidadorUsuario: '@leandro' });
    eq(r.erro, 'nao-configurado');
  } finally {
    global.fetch = original;
  }
});

// ---------- Meeting: cancelar encontro + confirmar ----------
test('meeting: cancelar encontro tira da lista e mantém a amizade', () => {
  let amigos = store.adicionarAmigo([], { nome: 'Ana' });
  amigos = store.agendarEncontroAmigo(amigos, amigos[0].id, { data: '2026-12-20', hora: '15:00', lugar: 'Praça da cidade' });
  eq(store.listarEncontros(amigos, []).length, 1);
  eq(store.listarEncontros(amigos, [])[0].confirmado, true);
  const semEncontro = store.cancelarEncontroAmigo(amigos, amigos[0].id);
  eq(semEncontro.length, 1, 'a amizade continua');
  eq(semEncontro[0].encontro, undefined);
  eq(store.listarEncontros(semEncontro, []).length, 0, 'o encontro some da aba');
  joga(() => store.cancelarEncontroAmigo(semEncontro, semEncontro[0].id), 'sem encontro não cancela');
  joga(() => store.cancelarEncontroAmigo(amigos, 'id-inexistente'), 'amigo inexistente não cancela');
});

test('meeting: aceitar convite recebido com encontro confirma; cancelar enviado tira da lista', () => {
  const recebidos = store.receberConviteAmizade([], { nome: 'Beto', encontro: { data: '2026-12-18', hora: '10:00', lugar: 'Café Central' } });
  const r = store.aceitarConviteAmizade(recebidos, [], recebidos[0].id);
  eq(r.amigos.length, 1);
  eq(r.amigos[0].encontro.data, '2026-12-18');
  const lista = store.listarEncontros(r.amigos, r.convites);
  eq(lista.length, 1);
  eq(lista[0].confirmado, true);
  eq(lista[0].origem, 'amigo');
  ok(lista[0].amigoId, 'encontro confirmado traz o id do amigo (para cancelar)');
  // Convite enviado com encontro: aparece como aguardando; cancelar tira.
  let enviados = store.enviarConviteAmizade([], { nome: 'Clara', encontro: { data: '2026-12-19', hora: '11:00', lugar: 'Parque' } });
  const lista2 = store.listarEncontros([], enviados);
  eq(lista2.length, 1);
  eq(lista2[0].confirmado, false);
  eq(lista2[0].origem, 'convite-enviado');
  ok(lista2[0].conviteId, 'encontro proposto traz o id do convite (para aceitar)');
  enviados = store.cancelarConviteEnviado(enviados, enviados[0].id);
  eq(store.listarEncontros([], enviados).length, 0, 'cancelar o convite tira o encontro');
});

// ---------- Resultado ----------
(async () => {
  await Promise.all(pendentes);
  console.log(`\nTestes de lógica do ParaLelo: ${passados} passaram, ${falhados} falharam (total ${passados + falhados}).`);
  if (falhas.length) {
    console.log('Falhas:');
    falhas.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  } else {
    console.log('Tudo certo.');
  }
})();
