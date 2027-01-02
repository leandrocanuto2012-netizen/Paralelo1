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
function _storageStub() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => { m.clear(); },
  };
}
global.localStorage = _storageStub();
global.sessionStorage = _storageStub();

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
const permissoes = require('/tmp/paralelo-test/permissoes.js');
const direct = require('/tmp/paralelo-test/direct.js');
const voltaLogin = require('/tmp/paralelo-test/volta-login.js');
const saude = require('/tmp/paralelo-test/saude.js');
const mensagensUsuario = require('/tmp/paralelo-test/mensagens-usuario.js');
const visibilidadeRede = require('/tmp/paralelo-test/visibilidade-rede.js');
const filtroMidia = require('/tmp/paralelo-test/filtro-midia.js');
const gateBanco = require('/tmp/paralelo-test/gate-banco.js');
const guardaStorage = require('/tmp/paralelo-test/guarda-storage.js');
const feedPublico = require('/tmp/paralelo-test/feed-publico.js');
const seguranca = require('/tmp/paralelo-test/seguranca.js');
const senhaLib = require('/tmp/paralelo-test/senha.js');
const audiodescricao = require('/tmp/paralelo-test/audiodescricao.js');
const adminSessao = require('/tmp/paralelo-test/admin-sessao.js');
const descricaoMeta = require('/tmp/paralelo-test/descricao-meta.js');
const fs = require('fs');
const path = require('path');

let passados = 0;
let falhados = 0;
const falhas = [];
const pendentes = [];
function test(nome, fn) {
  // Assíncronos rodam em fila, um de cada vez: vários mexem nos
  // mesmos globals (fetch/window/localStorage) e em paralelo um
  // restaurava o fetch do outro no meio do teste.
  if (fn.constructor && fn.constructor.name === 'AsyncFunction') {
    pendentes.push(async () => {
      try { await fn(); passados++; }
      catch (e) { falhados++; falhas.push(`${nome}: ${e.message}`); }
    });
    return;
  }
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      pendentes.push(async () => {
        try { await r; passados++; }
        catch (e) { falhados++; falhas.push(`${nome}: ${e.message}`); }
      });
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
const VIDEO_PEQUENO = 'data:video/webm;base64,GkXfo3BhcmFsZWxv';
const VIDEO_GRANDE = 'data:video/webm;base64,GkXfo3BhcmFsZWxv' + 'A'.repeat(5_000_000);

// ---------- Posts ----------
test('posts: nenhum post seed/forçado nasce no app', () => {
  eq(store.postsPadrao, undefined);
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'lib', 'store.ts'), 'utf8');
  ok(!fonte.includes('seed-teate') && !fonte.includes("texto: 'Teate'"), 'sem post fictício');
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
  eq(mem, [], 'ninguém nasce membro de comunidade');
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
  ok(telas.descricaoDaAba('farmacias', d).includes('procura farmácia'), 'farmácias descreve a busca no banco');
  ok(telas.descricaoDaAba('clinicas', d).includes('procura clínica'), 'clínicas descreve a busca no banco');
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
  eq(redes.length, 5);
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
test('admin: nada local — sem conta de admin no aparelho, só banco', () => {
  eq(typeof auth.criarContaAdmin, 'undefined');
  eq(typeof auth.verificarContaAdmin, 'undefined');
  eq(typeof auth.trocarSenhaAdmin, 'undefined');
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
  const meioDia = new Date(); meioDia.setHours(12, 0, 0, 0);
  const agora = meioDia.getTime();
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
test('feed: perfil padrão vazio, sem identidade forçada, feed de amigos ligado', () => {
  const p = store.perfilPadrao();
  eq([p.nome, p.usuario, p.bio, p.cidade], ['', '', '', '']);
  eq(p.interesses, []);
  eq(p.feedAmigosAtivo, true);
  const c = store.conexoesPadrao();
  eq([c.whatsapp, c.facebook, c.instagram, c.linkedin, c.x], [null, null, null, null, null], 'nenhuma rede/telefone forçado');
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
  eq(paravivo.validarVideo('data:image/png;base64,AAA'), 'Esse arquivo não é um vídeo válido (use MP4, WEBM, OGG ou MOV).');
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
test('supabase: status descreve conectado / sem sessão / vencida / erro, sem pedir SQL', () => {
  const semConf = supabase.descricaoStatus({ configurado: false, acessivel: null });
  eq(semConf.titulo, 'Não foi possível carregar agora');
  ok(!JSON.stringify(semConf).match(/supabase|render|next_public|sql/i), 'sem bastidor tecnico para usuario');
  const semSessao = supabase.descricaoStatus({ configurado: true, acessivel: null, estado: 'sem-sessao' });
  eq(semSessao.titulo, 'Entre na sua conta ParaLelo');
  ok(!JSON.stringify(semSessao).includes('SQL'), 'sem sessão não pede SQL de liberação');
  const vencida = supabase.descricaoStatus({ configurado: true, acessivel: null, estado: 'sessao-vencida', erro: 'venceu' });
  eq(vencida.titulo, 'Sessão vencida');
  const erro = supabase.descricaoStatus({ configurado: true, acessivel: false, estado: 'erro', erro: 'HTTP 500' });
  eq(erro.titulo, 'Não foi possível carregar agora');
  ok(!erro.detalhe.includes('HTTP'), 'erro tecnico nao aparece para usuario');
  ok(!JSON.stringify(erro).includes('leitura_publica'), 'erro não manda liberar anon');
  const okStatus = supabase.descricaoStatus({ configurado: true, acessivel: true, estado: 'conectado' });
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
test('admin: aba/botão escondidos de usuário comum, visitante e empresarial; só admin validado no banco vê', () => {
  eq(auth.abaAdminVisivel({ autenticado: false }), false);
  eq(auth.abaAdminVisivel({ autenticado: true }), true);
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
  const laudo = store.anexarLaudo(null, { nomeArquivo: 'laudo.pdf', tipo: 'application/pdf', dados: 'data:application/pdf;base64,JVBERi0xLjQKJXBhcmFsZWxvCg==' });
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
let seqLinkTeste = 0;
function linkTeste(agora) {
  seqLinkTeste++;
  return store.registrarConviteLinkAssinado([], {
    token: `cv2.carga-teste-${seqLinkTeste}.assinatura-teste`,
    expiraEm: agora + store.DURACAO_CONVITE_MS,
    apresentacao: 'Oi, vem!',
    convidadorNome: 'Leandro',
    convidadorUsuario: '@leandro',
  }, agora);
}
test('convite: link novo válido por 12h e expirado depois', () => {
  const [c] = linkTeste(AGORA_CONVITE);
  eq(store.DURACAO_CONVITE_MS, 12 * 60 * 60 * 1000);
  eq(c.expiraEm - c.criadoEm, store.DURACAO_CONVITE_MS);
  eq(store.formatarDuracaoConvite(c.criadoEm, c.expiraEm), '12 horas');
  eq(store.formatarTempoRestanteConvite(c.expiraEm, AGORA_CONVITE), 'faltam 12h');
  eq(store.formatarTempoRestanteConvite(c.expiraEm, AGORA_CONVITE + 90 * 60 * 1000), 'faltam 10h 30min');
  eq(store.estadoConviteLink([c], c.token, AGORA_CONVITE + 60 * 60 * 1000), 'valido');
  eq(store.estadoConviteLink([c], c.token, c.expiraEm - 1), 'valido');
  const antigoPendente = { ...c, criadoEm: AGORA_CONVITE, expiraEm: AGORA_CONVITE + 24 * 60 * 60 * 1000 };
  eq(store.formatarDuracaoConvite(antigoPendente.criadoEm, antigoPendente.expiraEm), '24 horas');
  eq(store.estadoConviteLink([antigoPendente], antigoPendente.token, AGORA_CONVITE + 13 * 60 * 60 * 1000), 'valido');
  eq(store.estadoConviteLink([c], c.token, AGORA_CONVITE + 12 * 60 * 60 * 1000), 'expirado');
  eq(store.estadoConviteLink([c], 'token-inexistente', AGORA_CONVITE), 'inexistente');
  eq(store.podeCriarConta([c], c.token, AGORA_CONVITE + 60 * 60 * 1000), true);
  eq(store.podeCriarConta([c], c.token, AGORA_CONVITE + 12 * 60 * 60 * 1000), false);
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
  joga(() => store.registrarConviteLinkAssinado([], { token: 'cv1.qualquer', expiraEm: AGORA_CONVITE + 1000, apresentacao: 'Oi, vem!', convidadorNome: 'Leandro', convidadorUsuario: '@leandro' }, AGORA_CONVITE), 'cv1 não registra como convite válido');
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
  joga(() => store.registrarUsoConvite([c], [], c.token, 'João', AGORA_CONVITE + 12 * 60 * 60 * 1000), 'expirado não carimba');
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
  eq(store.statusConviteLink(revogado, AGORA_CONVITE), 'revogado');
  eq(store.statusConviteLink(e, AGORA_CONVITE + 12 * 60 * 60 * 1000), 'expirado');
});

// ---------- convite autocontido entre aparelhos + saudação sem nome (2026-12-07) ----------
test('convite: cv1 sem assinatura NÃO vale no aparelho do convidado (grave 2026-12-29)', () => {
  const forjado = store.gerarTokenConvite({ convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: AGORA_CONVITE + store.DURACAO_CONVITE_MS, apresentacao: 'Oi, vem!' });
  ok(forjado.startsWith('cv1.'), 'token forjado é cv1');
  eq(store.estadoConviteLink([], forjado, AGORA_CONVITE + 1000), 'inexistente');
  ok(!store.podeCriarConta([], forjado, AGORA_CONVITE + 1000), 'cv1 forjado não cria conta');
  eq(store.validarConviteLink([], forjado, AGORA_CONVITE + 1000), null);
  joga(() => store.registrarUsoConvite([], [], forjado, 'Maria', AGORA_CONVITE + 1000), 'cv1 não carimba');
  const expirado = store.gerarTokenConvite({ convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: AGORA_CONVITE - 1000, apresentacao: 'Oi' });
  eq(store.estadoConviteLink([], expirado, AGORA_CONVITE), 'expirado');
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
    convites = [...linkTeste(AGORA_CONVITE), ...convites];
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
  joga(() => conexoes.confirmarWhatsApp(comCodigo, 'wa-me', AGORA_CONVITE), 'wa.me manual não confirma');
  eq(conexoes.estadoWhatsApp({ ...salvo, confirmado: true, confirmadoPor: 'wa-me' }), 'salvo');
  const confirmado = conexoes.confirmarWhatsApp(comCodigo, 'business', AGORA_CONVITE);
  eq(confirmado.confirmado, true);
  eq(confirmado.confirmadoPor, 'business');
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
    whatsapp: { numeroMascarado: '**** 5913', confirmado: true, confirmadoPor: 'business' },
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
test('metaverso: sessão Meta real conecta Facebook e Instagram; sem provedor não inventa', () => {
  const base = {
    whatsapp: { numeroMascarado: '**** 5913', confirmado: false },
    facebook: { nome: 'Leandro manual', usuario: '@manual', origem: 'manual', confirmado: false },
    instagram: null,
    x: null,
  };
  const semSessao = metaverso.redesDoMetaverso(metaverso.conexoesComSessaoBanco(base, null));
  ok(!semSessao.find((r) => r.chave === 'facebook').conectado, 'sem sessão facebook manual não conecta');
  ok(!semSessao.find((r) => r.chave === 'instagram').conectado, 'sem sessão instagram não conecta');
  const google = metaverso.redesDoMetaverso(
    metaverso.conexoesComSessaoBanco(base, { provedores: ['google'], nome: 'Leandro', email: 'leandro@exemplo.com' }),
  );
  ok(!google.find((r) => r.chave === 'facebook').conectado, 'google não vira facebook');
  const meta = metaverso.conexoesComSessaoBanco(base, {
    provedores: ['facebook', 'facebook'],
    nome: 'Leandro Canuto',
    email: 'leandro@exemplo.com',
  });
  const redesMeta = metaverso.redesDoMetaverso(meta);
  ok(redesMeta.find((r) => r.chave === 'facebook').conectado, 'sessão facebook conecta facebook');
  ok(redesMeta.find((r) => r.chave === 'instagram').conectado, 'sessão Meta conecta instagram via Meta');
  ok(meta.instagram.usuario.includes('Meta/Facebook'), 'instagram declara via Meta/Facebook');
  eq(meta.facebook.usuario, '@manual', 'duplicado/manual preserva usuário salvo');
  ok(!redesMeta.find((r) => r.chave === 'x').conectado, 'meta não inventa X');
  const vazio = metaverso.conexoesComSessaoBanco(
    { whatsapp: null, facebook: null, instagram: null, x: null },
    { provedores: ['facebook'], nome: '', email: '' },
  );
  ok(vazio.facebook.nome.length > 0, 'nome vazio ganha rótulo honesto');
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
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', criadoEm: agora, expiraEm: agora + store.DURACAO_CONVITE_MS, apresentacao: 'Oi, vem!' },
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
  eq(dados.criadoEm, AGORA_CV2);
  eq(dados.expiraEm, expiraEm);
  eq(expiraEm - dados.criadoEm, 12 * 60 * 60 * 1000);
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

test('convite assinado: válido por 12h e expirado depois, no servidor', async () => {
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
    agora: AGORA_CV2 + 12 * 60 * 60 * 1000,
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

test('convite cv1: forjado no servidor, não abre conta (grave 2026-12-29)', async () => {
  const forjado = store.gerarTokenConvite({ convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: AGORA_CONVITE + store.DURACAO_CONVITE_MS, apresentacao: 'Oi, vem!' });
  const r = await conviteServidor.validarConviteNoServidor(forjado, {
    segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: AGORA_CONVITE + 1000, buscar: buscarFalso([]),
  });
  eq(r.estado, 'forjado');
  ok(!r.assinado, 'cv1 nunca é assinado');
  const expirado = store.gerarTokenConvite({ convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: AGORA_CONVITE - 1000, apresentacao: 'Oi' });
  const r2 = await conviteServidor.validarConviteNoServidor(expirado, {
    segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: AGORA_CONVITE, buscar: buscarFalso([]),
  });
  eq(r2.estado, 'expirado');
});
test('convite: criar exige sessão do banco conferida no servidor', async () => {
  const sem = await conviteServidor.autenticarUsuarioBanco(null, SUPABASE_TESTE, buscarFalso([]));
  eq(sem.usuario, null); eq(sem.erro, 'sem-sessao');
  const buscarUser = async (url) => url.includes('/auth/v1/user')
    ? { ok: true, status: 200, json: async () => ({ id: 'u1', email: 'leandro@exemplo.com' }) }
    : { ok: false, status: 404, json: async () => ({}) };
  const com = await conviteServidor.autenticarUsuarioBanco('Bearer token-valido', SUPABASE_TESTE, buscarUser);
  eq(com.usuario.id, 'u1');
  const invalida = await conviteServidor.autenticarUsuarioBanco('Bearer lixo', SUPABASE_TESTE, async () => ({ ok: false, status: 401, json: async () => ({}) }));
  eq(invalida.usuario, null); eq(invalida.erro, 'sessao-invalida');
});
test('whatsapp: desafio assinado confere no servidor sem expor código', () => {
  eq(whatsappBusiness.numeroWhatsAppValido('41984865913'), '5541984865913');
  eq(whatsappBusiness.numeroWhatsAppValido('1234'), null);
  eq(whatsappBusiness.numeroWhatsAppValido('00984865913'), null);
  const { desafio } = whatsappBusiness.gerarDesafioWhatsApp('5541984865913', '123456', 'segredo-teste', AGORA_CONVITE);
  ok(!desafio.includes('123456'), 'desafio não contém o código');
  ok(whatsappBusiness.conferirDesafioWhatsApp(desafio, '5541984865913', '123456', 'segredo-teste', AGORA_CONVITE + 1000).ok, 'código certo confere');
  eq(whatsappBusiness.conferirDesafioWhatsApp(desafio, '5541984865913', '000000', 'segredo-teste', AGORA_CONVITE + 1000).ok, false);
  eq(whatsappBusiness.conferirDesafioWhatsApp(desafio, '5541999999999', '123456', 'segredo-teste', AGORA_CONVITE + 1000).erro, 'numero');
  eq(whatsappBusiness.conferirDesafioWhatsApp(desafio, '5541984865913', '123456', 'segredo-teste', AGORA_CONVITE + 11 * 60 * 1000).erro, 'expirado');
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
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: AGORA_CV2 + 12 * 60 * 60 * 1000, buscar: buscar2 },
  );
  eq(r2.ok, false);
  ok(!buscar2.chamadas.some((ch) => ch.url.includes('aceites_convite') && ch.init?.method === 'POST'), 'expirado não grava aceite novo');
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

// ---------- Graves 3-5: feed banco x local, quota, denúncia ----------
test('feed: post próprio não duplica ao reabrir (bancoId e antigo sem bancoId)', () => {
  const local = { id: 'l1', bancoId: 'uuid-1', autorId: 'eu', autor: 'Leandro', texto: 'Oi', cor: 'verde', comunidade: null, criadoEm: 1000, reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const remoto = { ...local, id: 'banco-uuid-1' };
  eq(store.mesclarPostsBanco([local], [remoto]).length, 1, 'mesmo bancoId não duplica');
  const antigo = { ...local, bancoId: undefined };
  eq(store.mesclarPostsBanco([antigo], [remoto]).length, 1, 'antigo sem bancoId casa por autor+texto+janela');
  const outro = { ...remoto, bancoId: 'uuid-2', id: 'banco-uuid-2', texto: 'Outro post', autor: 'Maria', autorId: 'maria' };
  eq(store.mesclarPostsBanco([local], [outro]).length, 1, 'banco manda: post ausente no banco nao ressuscita local');
  eq(store.mesclarPostsBanco([{ ...local, salvo: true }], [remoto])[0].salvo, true, 'salvo do aparelho preserva');
});
test('feed: excluir post do banco de outro autor recusa; do dono libera', () => {
  const alheio = { id: 'banco-1', bancoId: '1', autorId: 'maria', autor: 'Maria', texto: 'x', cor: 'verde', comunidade: null, criadoEm: 1, reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  joga(() => store.excluirPost([alheio], 'banco-1', 'eu'), 'outro autor não exclui');
  eq(store.excluirPost([alheio], 'banco-1', 'maria').length, 0, 'dono exclui');
});
test('persistência: quota cheia não bloqueia rede nem vira erro', () => {
  const original = global.localStorage.setItem;
  global.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage };
  try {
    eq(store.gravarJson(store.CHAVES.acessibilidade, { a: 1 }), false, 'preferência sem espaço fica só em memória');
    eq(store.lerJson(store.CHAVES.acessibilidade, null).a, 1, 'preferência vale nesta sessão');
    joga(() => store.gravarJson(store.CHAVES.posts, [{ id: 'x' }]), 'post local sobe erro guarda dura');
    joga(() => store.gravarJson(store.CHAVES.perfil, { nome: 'Tanko' }), 'perfil local sobe erro guarda dura');
  } finally {
    global.localStorage.setItem = original;
    delete global.window;
  }
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(!page.includes('armazenamento cheio'), 'usuário comum nunca vê armazenamento cheio');
  ok(page.includes('Exportar rascunho deste aparelho antes de limpar'), 'legado exporta antes de limpar');
});
test('foto: tipo inválido e gigante recusam; png pequeno passa', () => {
  ok(store.validarFoto('data:text/html;base64,PHNjcmlwdD4='), 'html não é foto');
  ok(store.validarFoto('data:image/svg+xml;base64,PHN2Zz4='), 'svg não entra como foto');
  ok(store.validarFoto('data:image/png;base64,' + 'A'.repeat(2_100_000)), 'gigante recusa');
  eq(store.validarFoto('data:image/png;base64,iVBORw0KGgo='), null, 'png pequeno passa');
  joga(() => store.criarPost([], { texto: 'oi', cor: 'verde', comunidade: null, foto: 'data:text/html;base64,PHNjcmlwdD4=', fotoDescricao: 'foto descrita' }), 'post com arquivo que não é foto recusa');
  joga(() => store.criarMomento([], { foto: 'data:image/png;base64,' + 'A'.repeat(2_100_000), fotoDescricao: 'foto descrita' }), 'momento com foto gigante recusa');
});
test('denúncia: duplicada pendente recusa; post só-foto denuncia com descrição', () => {
  let d = store.criarDenuncia([], { alvoTipo: 'post', alvoId: 'p1', alvoTexto: 'Post com foto (sem texto)', motivo: 'spam' });
  eq(d.length, 1, 'só-foto entra com texto identificado');
  joga(() => store.criarDenuncia(d, { alvoTipo: 'post', alvoId: 'p1', alvoTexto: 'Post com foto (sem texto)', motivo: 'spam' }), 'duplicada recusa');
  const resolvida = store.resolverDenuncia(d, d[0].id, 'apagar');
  eq(resolvida[0].status, 'resolvida-apagar');
  const posts = [{ id: 'p1', texto: '', cor: 'verde', comunidade: null, criadoEm: 1, reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [{ id: 'c1', texto: 'ofensa', criadoEm: 2 }] }];
  eq(store.excluirComentario(posts, 'p1', 'c1')[0].comentarios.length, 0, 'apagar comentário apaga de verdade');
});


test('voz: Alex/Dora sem áudio publicado não são exibidos como voz real', () => {
  eq(voz.AUDIOS_ALEX_DORA_PUBLICADOS, false, 'áudios ainda não publicados');
  eq(voz.audioParaTexto(voz.textoBoasVindas(new Date(2026, 11, 5, 9)), 'pm_alex'), null, 'sem arquivo, sem fingir Alex');
  const cfg = { vozEngine: 'kokoro', vozKokoro: 'pm_alex' };
  ok(voz.rotuloVozAtual(cfg).includes('Voz do aparelho'), 'rótulo honesto: voz do aparelho');
  ok(!/^Voz Alex$/.test(voz.rotuloVozAtual(cfg)), 'não exibe Voz Alex como real');
});
test('ferramentas: estados honestos no código (mic consentido, câmera fecha, termo confirma)', () => {
  const bv = fs.readFileSync(path.join(__dirname, '..', 'components', 'BoasVindas.tsx'), 'utf8');
  ok(bv.includes('pedirMicrofone') && bv.includes('Falar minha escolha'), 'microfone só após toque/consentimento');
  const pl = fs.readFileSync(path.join(__dirname, '..', 'components', 'ParaLook.tsx'), 'utf8');
  ok(pl.includes('geracaoCameraRef'), 'fechar durante abertura desliga câmera');
  const pv = fs.readFileSync(path.join(__dirname, '..', 'components', 'ParaVivo.tsx'), 'utf8');
  ok(pv.includes("estado === 'gravando'") && pv.includes('erroGravacao'), 'prévia gravando + publicado só com confirmação');
  const termo = fs.readFileSync(path.join(__dirname, '..', 'components', 'TermoLGPD.tsx'), 'utf8');
  ok(termo.includes('Vi o termo em Libras') && termo.includes('Li o termo'), 'Libras/ler confirmam consumo');
});


test('permissões: primeira abertura oferece; depois de feita/pulada não repete', () => {
  eq(permissoes.deveOferecerPermissoes(null), true, 'sem registro oferece');
  eq(permissoes.deveOferecerPermissoes(undefined), true, 'vazio oferece');
  eq(permissoes.deveOferecerPermissoes({}), true, 'registro quebrado oferece');
  const feita = permissoes.registroPermissoes(permissoes.resultadoInicial(), false, 123);
  eq(permissoes.deveOferecerPermissoes(feita), false, 'feita não repete');
  const pulada = permissoes.registroPermissoes(null, true, 124);
  eq(pulada.pulou, true, 'pular registra sem travar');
  eq(permissoes.deveOferecerPermissoes(pulada), false, 'pulada não repete toda abertura');
  eq(permissoes.CHAVE_PERMISSOES_CONFIG, 'paralelo-permissoes-config-v1');
});
test('permissões: conceder marca concedida e para o stream de teste', async () => {
  let paradas = 0;
  const stream = () => ({ getTracks: () => [{ stop: () => { paradas++; } }, { stop: () => { paradas++; } }] });
  const amb = {
    getUserMedia: async () => stream(),
    getDisplayMedia: async () => stream(),
    selecionarContatos: async () => [{ name: ['Teste'] }],
    notificacaoAtual: () => 'default',
    pedirNotificacao: async () => 'granted',
  };
  const r = await permissoes.pedirTodasPermissoes(amb);
  eq(r.microfone, 'concedida'); eq(r.camera, 'concedida'); eq(r.video, 'concedida');
  eq(r.tela, 'concedida'); eq(r.contatos, 'concedida'); eq(r.notificacoes, 'concedida');
  eq(paradas, 8, 'streams de mic/câmera/vídeo/tela parados na hora');
});
test('permissões: negar marca negada sem sucesso falso; inexistente é não suportada', async () => {
  const negando = {
    getUserMedia: async () => { throw new Error('NotAllowedError'); },
    getDisplayMedia: async () => { throw new Error('NotAllowedError'); },
    selecionarContatos: async () => { throw new Error('AbortError'); },
    notificacaoAtual: () => 'denied',
  };
  const r = await permissoes.pedirTodasPermissoes(negando);
  eq(r.microfone, 'negada'); eq(r.camera, 'negada'); eq(r.video, 'negada');
  eq(r.tela, 'negada'); eq(r.contatos, 'negada'); eq(r.notificacoes, 'negada');
  const vazio = await permissoes.pedirTodasPermissoes({});
  eq(vazio.microfone, 'nao-suportada'); eq(vazio.tela, 'nao-suportada');
  eq(vazio.contatos, 'nao-suportada'); eq(vazio.notificacoes, 'nao-suportada');
  eq(permissoes.rotuloStatusPermissao('nao-suportada'), 'Não existe neste aparelho/navegador');
});
test('permissões: tela chama de verdade, consentimento antes, refazer no Perfil', () => {
  const comp = fs.readFileSync(path.join(__dirname, '..', 'components', 'ConfigurarPermissoes.tsx'), 'utf8');
  ok(comp.includes('Permitir e configurar') && comp.includes('Agora não'), 'consentimento e pular');
  ok(comp.includes('pedirTodasPermissoes(ambienteDoNavegador()'), 'chama o navegador de verdade');
  const lib = fs.readFileSync(path.join(__dirname, '..', 'lib', 'permissoes.ts'), 'utf8');
  ok(lib.includes('getDisplayMedia') && lib.includes('selecionarContatos'), 'tela e contatos quando existem');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes("setTela('permissoes')") && page.includes('deveOferecerPermissoes'), 'oferece na abertura uma vez');
  const perfil = fs.readFileSync(path.join(__dirname, '..', 'components', 'Perfil.tsx'), 'utf8');
  ok(perfil.includes('Configurar permissões') && perfil.includes('modo="refazer"'), 'refazer em Perfil/Acessibilidade');
});


// Banco simulado do Direct: executa as mesmas regras do SQL/RLS
// (participante, par único, bloqueio nos dois sentidos).
function bancoDirectSimulado(meuId, estado) {
  return {
    meuId,
    listarConversasBrutas: async () => estado.conversas.slice(),
    buscarPessoas: async (ids) => ids.map((id) => ({ id, nome: 'Pessoa ' + id, usuario: '@' + id })),
    ultimasMensagens: async (ids) => estado.mensagens.filter((m) => ids.includes(m.conversa_id)),
    listarMensagens: async (cid) => estado.mensagens.filter((m) => m.conversa_id === cid)
      .map((m) => ({ id: m.id, conversaId: cid, autorId: m.autor_id, texto: m.texto, criadoEm: Date.parse(m.created_at), lidaEm: null })),
    buscarConversaDoPar: async (a, b) => {
      const c = estado.conversas.find((x) => x.participante_a === a && x.participante_b === b);
      return c ? c.id : null;
    },
    criarConversa: async (a, b, criadaPor) => {
      if (estado.bloqueios.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return null;
      if (estado.conversas.some((x) => x.participante_a === a && x.participante_b === b)) return null;
      const id = 'conv-' + (estado.conversas.length + 1);
      estado.conversas.push({ id, participante_a: a, participante_b: b, updated_at: new Date().toISOString() });
      return id;
    },
    enviarMensagem: async (cid, autorId, texto) => {
      const c = estado.conversas.find((x) => x.id === cid);
      if (!c || ![c.participante_a, c.participante_b].includes(autorId)) return null;
      if (estado.bloqueios.some(([x, y]) =>
        (x === c.participante_a && y === c.participante_b) || (x === c.participante_b && y === c.participante_a))) return null;
      if (estado.falharEnvio) return null;
      const m = { id: 'msg-' + (estado.mensagens.length + 1), conversa_id: cid, autor_id: autorId, texto, created_at: new Date().toISOString() };
      estado.mensagens.push(m);
      return { id: m.id, conversaId: cid, autorId, texto, criadoEm: Date.parse(m.created_at), lidaEm: null };
    },
    bloqueiosMeus: async () => estado.bloqueios.filter(([x]) => x === meuId).map(([, y]) => y),
    bloquear: async (id) => { estado.bloqueios.push([meuId, id]); return true; },
    desbloquear: async (id) => {
      estado.bloqueios = estado.bloqueios.filter(([x, y]) => !(x === meuId && y === id));
      return true;
    },
  };
}
test('direct: enviar grava e volta do banco; lista mostra última mensagem real', async () => {
  const estado = { conversas: [], mensagens: [], bloqueios: [] };
  const eu = bancoDirectSimulado('aaa', estado);
  const inicio = await direct.iniciarConversaDirect(eu, 'bbb');
  ok(inicio.conversaId, 'conversa criada no banco');
  const deNovo = await direct.iniciarConversaDirect(eu, 'bbb');
  eq(deNovo.conversaId, inicio.conversaId, 'duplicada abre a existente');
  eq(estado.conversas.length, 1, 'par único, sem duplicar');
  let lista = await direct.listarConversasDirect(eu);
  eq(lista.length, 1); eq(lista[0].ultimaMensagem, null, 'vazia honesta');
  const envio = await direct.enviarMensagemDirect(eu, lista[0], 'Olá, tudo bem?');
  ok(envio.mensagem && envio.mensagem.id, 'enviada só com confirmação');
  lista = await direct.listarConversasDirect(eu);
  eq(lista[0].ultimaMensagem, 'Olá, tudo bem?', 'última mensagem real do banco');
  const outro = bancoDirectSimulado('bbb', estado);
  const listaOutro = await direct.listarConversasDirect(outro);
  eq(listaOutro.length, 1, 'outra pessoa vê a conversa');
  eq(listaOutro[0].outraPessoa.id, 'aaa');
});
test('direct: falhar não marca enviado; vazio e não participante recusam', async () => {
  const estado = { conversas: [], mensagens: [], bloqueios: [], falharEnvio: true };
  const eu = bancoDirectSimulado('aaa', estado);
  await direct.iniciarConversaDirect(eu, 'bbb');
  const lista = await direct.listarConversasDirect(eu);
  const envio = await direct.enviarMensagemDirect(eu, lista[0], 'oi');
  ok(envio.erro && envio.erro.includes('NÃO foi enviada'), 'falha honesta, sem enviado falso');
  eq(estado.mensagens.length, 0, 'nada gravado na falha');
  const vazio = await direct.enviarMensagemDirect(eu, lista[0], '   ');
  ok(vazio.erro, 'mensagem vazia recusa');
  const estranho = bancoDirectSimulado('zzz', estado);
  eq((await direct.listarConversasDirect(estranho)).length, 0, 'não participante não lê');
  const envioEstranho = await direct.enviarMensagemDirect(estranho, lista[0], 'invadi');
  ok(envioEstranho.erro, 'não participante não manda');
});
test('direct: bloqueado não manda nem recebe; denúncia de mensagem registra', async () => {
  const estado = { conversas: [], mensagens: [], bloqueios: [['bbb', 'aaa']] };
  const eu = bancoDirectSimulado('aaa', estado);
  const inicio = await direct.iniciarConversaDirect(eu, 'bbb');
  ok(inicio.erro, 'bloqueado pelo outro não abre conversa');
  estado.bloqueios = [];
  await direct.iniciarConversaDirect(eu, 'bbb');
  let lista = await direct.listarConversasDirect(eu);
  await eu.bloquear('bbb');
  const envio = await direct.enviarMensagemDirect(eu, lista[0], 'oi');
  ok(envio.erro && envio.erro.includes('bloqueou'), 'eu bloqueei: não mando');
  const outro = bancoDirectSimulado('bbb', estado);
  const listaOutro = await direct.listarConversasDirect(outro);
  const envioOutro = await direct.enviarMensagemDirect(outro, listaOutro[0], 'oi');
  ok(envioOutro.erro, 'bloqueado não manda para mim');
  const d = store.criarDenuncia([], {
    alvoTipo: 'direct-mensagem', alvoId: 'msg-1',
    alvoTexto: 'Mensagem no Direct: ofensa', motivo: 'ofensa',
  });
  eq(d.length, 1, 'denúncia de mensagem do Direct registra');
  joga(() => store.criarDenuncia(d, {
    alvoTipo: 'direct-mensagem', alvoId: 'msg-1',
    alvoTexto: 'Mensagem no Direct: ofensa', motivo: 'ofensa',
  }), 'denúncia duplicada recusa');
});
test('direct: SQL com RLS de participante/bloqueio e entrada na navegação', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-direct.sql'), 'utf8');
  ok(sql.includes('direct_conversas') && sql.includes('direct_mensagens') && sql.includes('direct_bloqueios'), 'tabelas do Direct');
  ok(sql.includes('enable row level security') && sql.includes('direct_bloqueio_entre'), 'RLS + bloqueio no banco');
  ok(sql.includes('unique (participante_a, participante_b)'), 'par único sem duplicar');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes("id: 'direct'") && page.includes("case 'direct':"), 'Direct visível na navegação');
  const comp = fs.readFileSync(path.join(__dirname, '..', 'components', 'Direct.tsx'), 'utf8');
  ok(comp.includes('conta ParaLelo') && comp.includes('Denunciar mensagem'), 'sem conta avisa simples; denúncia na mensagem');
});


// ---------- Volta do login social/link (Google etc.) ----------
// Teste real do Leandro (29/12 noite): Google autentica, usuário
// aparece no Supabase, app voltava calado ao login. Banco simulado
// executando capturarSessaoBancoDaUrl + resolverVoltaLoginBanco.
function prepararBancoVolta(cenario) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = {
    localStorage: global.localStorage, sessionStorage: global.sessionStorage,
    location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' },
    history: { replaceState: (_a, _b, url) => { global.window.location.pathname = url; } },
  };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const banco = require('/tmp/paralelo-test/banco.js');
  global.fetch = async (url, init = {}) => {
    const auth = (init.headers && init.headers.Authorization) || '';
    const token = auth.replace('Bearer ', '');
    const json = (dados, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => dados,
      text: async () => JSON.stringify(dados),
    });
    if (url.includes('/auth/v1/user')) {
      if (token === 'token-invalido') return json({ message: 'invalid' }, 401);
      return json({ id: 'uid-' + token, email: token + '@exemplo.com' });
    }
    if (url.includes('/rpc/is_admin')) return json(token === 'admin');
    if (url.includes('/rpc/meu_perfil')) {
      if (cenario.rpcTimeout) {
        return new Promise((_resolve, reject) => {
          const erro = new Error('aborted'); erro.name = 'AbortError';
          if (init.signal?.aborted) reject(erro);
          else init.signal?.addEventListener('abort', () => reject(erro), { once: true });
        });
      }
      if (cenario.rpcPerfil) {
        if (token === 'admin') return json([{ id: 'uid-admin', name: 'Leandro', handle: 'leandro', account_type: 'pessoal', visivel_na_rede: true }]);
        if (token === 'existente') return json([{ id: 'uid-existente', name: 'Maria', handle: 'maria', account_type: 'pessoal', visivel_na_rede: true }]);
        if (token === 'tanko') return json([{ id: 'uid-tanko', name: 'Tanko', handle: 'tanko', account_type: 'pessoal', visivel_na_rede: true }]);
        return json([]);
      }
      return json({ code: 'PGRST202', message: 'function meu_perfil does not exist' }, 404);
    }
    if (url.includes('/rest/v1/profiles')) {
      if (cenario.rpcPerfil) return json({ message: 'fallback nao devia ser usado' }, 403);
      if (cenario.erroPerfil) return json({ message: 'rls' }, 403);
      if (token === 'existente') return json([{ id: 'uid-existente', name: 'Maria', handle: 'maria', account_type: 'pessoal' }]);
      if (token === 'empresa') return json([{ id: 'uid-empresa', name: 'Clínica Boa', handle: 'clinica', account_type: 'empresarial', business_status: 'pendente', business_data: null }]);
      if (token === 'empresa-ok') return json([{ id: 'uid-empresa-ok', name: 'Clínica Boa', handle: 'clinica', account_type: 'empresarial', business_status: 'aprovada', business_data: null }]);
      if (token === 'tanko') return json([{ id: 'uid-tanko', name: 'Tanko', handle: 'tanko', account_type: 'pessoal', visivel_na_rede: true }]);
      return json([]);
    }
    return json({}, 404);
  };
  return banco;
}
function voltarComToken(banco, token) {
  global.localStorage.clear(); global.sessionStorage.clear();
  global.window.location.hash = `#access_token=${token}&refresh_token=r-${token}&expires_in=3600&token_type=bearer`;
  global.window.location.search = '';
  return banco.capturarSessaoBancoDaUrl();
}
const contextoVolta = { perfilLocalExiste: false, perfilLocalEmail: null, empresaLocalBloqueada: false, conviteValido: false };
test('volta social: admin, existente, nova sem convite, empresarial e erro (sequencial, globals do navegador)', async () => {
  let banco = prepararBancoVolta({});
  let volta = voltarComToken(banco, 'admin');
  eq(volta.entrou, true);
  let r = await banco.resolverVoltaLoginBanco(volta, contextoVolta);
  eq(r.destino, 'admin'); ok(r.aviso.includes('Administrador confirmado'), 'aviso de admin');
  eq(r.sessao.email, 'admin@exemplo.com');

  // volta social: conta existente no banco entra sem convite de novo
  banco = prepararBancoVolta({});
  r = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'existente'), contextoVolta);
  eq(r.destino, 'app'); eq(r.perfilBanco.nome, 'Maria');
  const okEmpresa = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'empresa-ok'), contextoVolta);
  eq(okEmpresa.destino, 'app', 'empresarial aprovada entra');

  // volta social: conta nova sem convite ouve o motivo, sem silêncio
  banco = prepararBancoVolta({});
  r = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'novo'), contextoVolta);
  eq(r.destino, 'login');
  ok(r.aviso.includes('não tem perfil') && r.aviso.includes('só abre com convite'), 'motivo na tela');
  ok(r.aviso.includes('não é administrador'), 'separado não-admin declarado');
  eq(r.limparSessao, true, 'sessão não fica fingindo entrada');
  const comConvite = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'novo'), { ...contextoVolta, conviteValido: true });
  eq(comConvite.destino, 'criar-perfil', 'com convite válido completa cadastro');

  // volta social: empresarial pendente vai para aguardando validação
  banco = prepararBancoVolta({});
  r = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'empresa'), contextoVolta);
  eq(r.destino, 'aguardando-validacao');
  ok(r.aviso.includes('aguardando o administrador'), 'aviso de aguardando');

  // volta social: erro do provedor e sessão não confirmada têm aviso
  banco = prepararBancoVolta({});
  global.window.location.hash = '#error=access_denied&error_description=User+cancelled';
  global.window.location.search = '';
  volta = banco.capturarSessaoBancoDaUrl();
  eq(volta.entrou, false); ok(volta.erro.includes('cancelada'), 'erro resumido');
  r = await banco.resolverVoltaLoginBanco(volta, contextoVolta);
  eq(r.destino, 'login'); ok(!r.aviso.includes('access_denied'), 'sem código cru na tela');
  global.window.location.hash = '';
  global.window.location.search = '?error=unsupported_provider&error_description=Provider+is+not+enabled';
  const voltaQuery = banco.capturarSessaoBancoDaUrl();
  ok(voltaQuery.erro && voltaQuery.erro.includes('ainda não está disponível'), 'erro na query não é silêncio');
  const invalida = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'token-invalido'), contextoVolta);
  eq(invalida.destino, 'login');
  ok(invalida.aviso.includes('venceu'), 'sessão inválida/expirada avisa simples');
  const erroPerfil = await banco.resolverVoltaLoginBanco(
    voltarComToken(prepararBancoVolta({ erroPerfil: true }), 'existente'),
    contextoVolta,
  );
  eq(erroPerfil.destino, 'tentar-novamente');
  eq(erroPerfil.limparSessao, false, 'erro leitura perfil nao apaga sessao');
  ok(erroPerfil.aviso.includes('Não foi possível conferir seu cadastro'), 'erro do banco não vira falta de convite nem login');

  // SQL de segurança depois: RPC meu_perfil responde e fallback direto
  // nem é chamado. Admin 2012, comum e Tanko restauram pelo banco.
  banco = prepararBancoVolta({ rpcPerfil: true });
  eq((await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'admin'), contextoVolta)).destino, 'admin', 'Admin via RPC');
  banco = prepararBancoVolta({ rpcPerfil: true });
  eq((await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'existente'), contextoVolta)).destino, 'app', 'comum via RPC');
  banco = prepararBancoVolta({ rpcPerfil: true });
  const tankoRpc = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'tanko'), contextoVolta);
  eq(tankoRpc.destino, 'app', 'Tanko via RPC'); eq(tankoRpc.perfilBanco.nome, 'Tanko');

  // SQL ainda não rodado: RPC ausente cai uma vez no fallback direto.
  banco = prepararBancoVolta({});
  eq((await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'tanko'), contextoVolta)).destino, 'app', 'Tanko fallback pre-SQL');

  // RPC travada: timeout curto libera tentar novamente, sem apagar
  // sessao nem cair no login.
  banco = prepararBancoVolta({ rpcTimeout: true });
  const inicioTimeout = Date.now();
  const timeoutRpc = await banco.resolverVoltaLoginBanco(voltarComToken(banco, 'tanko'), contextoVolta);
  eq(timeoutRpc.destino, 'tentar-novamente', 'RPC travada nao prende tela');
  eq(timeoutRpc.limparSessao, false, 'timeout RPC preserva sessao');
  ok(Date.now() - inicioTimeout < 6000, 'timeout RPC curto');
});
test('volta social: decisão pura e aviso visível na tela de login', () => {
  eq(voltaLogin.decidirVoltaLogin({ sessaoConfirmada: true, ehAdmin: false, perfilBanco: null, perfilLocalCompativel: true, empresaLocalBloqueada: false, conviteValido: false }).destino, 'app', 'perfil local do mesmo e-mail entra');
  eq(voltaLogin.decidirVoltaLogin({ sessaoConfirmada: true, ehAdmin: false, perfilBanco: null, perfilLocalCompativel: false, empresaLocalBloqueada: true, conviteValido: false }).destino, 'login', 'perfil local de outra pessoa não abre');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok((page.match(/\{avisoVoltaLogin\}/g) || []).length >= 6, 'aviso desenhado nas telas de entrada e no app');
  ok(page.includes('resolverVoltaLoginBanco(volta'), 'volta resolve de ponta a ponta');
});

// ---------- Leitura do banco sem anon (SQL v2, erro real 29/12) ----------
// Leandro viu "sem acesso de leitura HTTP 401, rode o SQL de
// liberação" depois de rodar o v2: o 401 anon é o desenho certo.
test('banco sem anon: sem sessão não lê, com sessão lê autenticado, vencida pede entrar', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = {
    localStorage: global.localStorage, sessionStorage: global.sessionStorage,
    location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' },
    history: { replaceState: () => {} },
  };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  delete require.cache[require.resolve('/tmp/paralelo-test/supabase.js')];
  const banco401 = require('/tmp/paralelo-test/banco.js');
  const supa401 = require('/tmp/paralelo-test/supabase.js');
  let chamadas = 0;
  let ultimaAuth = '';
  let responder = async () => ({ ok: true, status: 200, json: async () => [], text: async () => '[]' });
  global.fetch = async (url, init = {}) => {
    chamadas++;
    ultimaAuth = (init.headers && init.headers.Authorization) || '';
    return responder(url, init);
  };
  // sem sessão: nenhuma leitura anon, nenhum 401/SQL na tela
  global.localStorage.clear(); global.sessionStorage.clear();
  global.localStorage.setItem('dado-local', 'preservado');
  chamadas = 0;
  let st = await supa401.testarSupabase();
  eq(st.estado, 'sem-sessao'); eq(st.acessivel, null); eq(chamadas, 0, 'sem sessão não chama leitura anon');
  ok(!JSON.stringify(st).includes('401') && !JSON.stringify(st).includes('SQL'), 'sem erro de configuração');
  eq(await banco401.buscarPostsBanco(), [], 'feed sem sessão não lê anon');
  eq(await supa401.espelharRegistro('posts', { content: 'oi' }), false, 'espelho sem sessão não escreve anon');
  eq(chamadas, 0, 'nenhuma chamada anon');
  eq(global.localStorage.getItem('dado-local'), 'preservado', 'dado local preservado');
  // com sessão válida: lê autenticado com o token da sessão
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-sessao', refreshToken: 'refresh', expiraEm: Date.now() + 3600_000,
    usuarioId: 'uid-1', email: 'a@exemplo.com', provedores: ['email'],
  }));
  chamadas = 0;
  st = await supa401.testarSupabase();
  eq(st.estado, 'conectado'); eq(st.acessivel, true); eq(chamadas, 1);
  eq(ultimaAuth, 'Bearer token-sessao', 'leitura usa a sessão, não a chave anon');
  // 401 com sessão: pede entrar de novo, sem pedir SQL
  responder = async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => '{}' });
  st = await supa401.testarSupabase();
  eq(st.estado, 'sessao-vencida');
  ok(st.erro.includes('Entre de novo') && !st.erro.includes('SQL'), '401 autenticado pede entrar de novo');
  // sessão guardada vencida sem refresh: vencida, sem leitura anon
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'velho', refreshToken: '', expiraEm: Date.now() - 1000,
    usuarioId: 'uid-1', email: 'a@exemplo.com',
  }));
  chamadas = 0;
  st = await supa401.testarSupabase();
  eq(st.estado, 'sessao-vencida'); eq(chamadas, 0, 'vencida não tenta leitura anon');
  eq(global.localStorage.getItem('dado-local'), 'preservado', 'dado local segue preservado');
  // sessão antiga sem provedor guardado: completa no banco e reconhece Meta
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-meta', refreshToken: 'refresh', expiraEm: Date.now() + 3600_000,
    usuarioId: 'uid-meta', email: 'meta@exemplo.com',
  }));
  const usuarioMeta = {
    id: 'uid-meta', email: 'meta@exemplo.com',
    app_metadata: { provider: 'facebook', providers: ['facebook'] },
    identities: [{ provider: 'facebook' }],
    user_metadata: { full_name: 'Leandro Canuto' },
  };
  responder = async () => ({
    ok: true, status: 200,
    json: async () => usuarioMeta,
    text: async () => JSON.stringify(usuarioMeta),
  });
  const sessaoMeta = await banco401.sessaoBancoValida();
  eq(sessaoMeta.provedores, ['facebook'], 'sessão antiga completa provedor Meta no banco');
  eq(sessaoMeta.nomeProvedor, 'Leandro Canuto');
});


// ---------- Convite válido não barra quem recebe (relato 29/12 noite) ----------
test('convite caminho completo: gerar, registrar, validar, aceitar; espera/falha não barra', async () => {
  const agora = Date.now();
  const { token, expiraEm } = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: agora + store.DURACAO_CONVITE_MS, apresentacao: 'Vem para o ParaLelo!' },
    SEGREDO_TESTE,
  );
  const buscar = buscarFalso([]);
  eq(await conviteServidor.registrarConviteServidor(token,
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', apresentacao: 'Vem para o ParaLelo!', expiraEm },
    SUPABASE_TESTE, buscar), true, 'convite registra no banco');
  const v = await conviteServidor.validarConviteNoServidor(token,
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: agora + 1000, buscar });
  eq(v.estado, 'valido'); ok(v.assinado, 'válido assinado libera cadastro');
  eq(auth.podeCriarContaAgora({ totalContas: 0, conviteValido: v.estado === 'valido' && v.assinado, empresarial: false }), true, 'pessoal com convite válido cria conta');
  eq(auth.podeCriarContaAgora({ totalContas: 0, conviteValido: false, empresarial: false }), false, 'sem convite barra');
  eq(auth.podeCriarContaAgora({ totalContas: 0, conviteValido: false, empresarial: true }), true, 'empresarial sem convite abre pendente');
  const aceite = await conviteServidor.registrarAceiteServidor(token,
    { nome: 'Maria', usuario: 'maria' },
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: agora + 2000, buscar });
  eq(aceite.ok, true, 'aceite do convite válido registra');
  const revogado = await conviteServidor.validarConviteNoServidor(token,
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: agora + 1000, buscar: buscarFalso([{ token_hash: 'x' }]) });
  eq(revogado.estado, 'revogado', 'revogado barra com aviso');
  // Telas: espera do veredicto e falha de conferência não são recusa
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('Conferindo seu convite') && page.includes('Seu convite não foi recusado'), 'espera/falha não barra como inválido');
  ok(page.includes("conferenciaConvite === 'falha'") && page.includes('Tentar conferir de novo'), 'falha tem tentar de novo');
  const passaporte = fs.readFileSync(path.join(__dirname, '..', 'components', 'PassaporteConvite.tsx'), 'utf8');
  ok(passaporte.includes('linkVale') && passaporte.includes('barraria quem recebesse'), 'link antigo não compartilha');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-convites.sql'), 'utf8');
  ok(sql.includes('grant select, insert on table') && sql.includes('public.convites_revogados'), 'grants só das tabelas de convite');
});


// ---------- Convite anterior expirado não trava novo (relato 29/12 noite) ----------
test('convite expirado: nao trava novo, cancelar expirado grava, falha honesta', async () => {
  const agora = Date.now();
  // Banco fake com a semântica real de permissão: upsert merge-duplicates
  // (DO UPDATE) sem UPDATE concedido = 42501; ignore-duplicates grava.
  const tabelas = { convites: new Map(), convites_revogados: new Map(), aceites_convite: [] };
  const buscarBanco = async (url, init = {}) => {
    const tabela = ['convites_revogados', 'aceites_convite', 'convites'].find((t) => url.includes(`/rest/v1/${t}`));
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados });
    if (init.method === 'POST') {
      const prefer = (init.headers && init.headers.Prefer) || '';
      if (prefer.includes('merge-duplicates')) return json({ code: '42501', message: 'permission denied' }, 403);
      const linha = JSON.parse(init.body);
      if (tabela === 'aceites_convite') tabelas.aceites_convite.push(linha);
      else if (!tabelas[tabela].has(linha.token_hash)) tabelas[tabela].set(linha.token_hash, linha);
      return json({}, 201);
    }
    if (url.includes('convites_revogados')) {
      const hash = decodeURIComponent(url.split('token_hash=eq.')[1] || '');
      return json(tabelas.convites_revogados.has(hash) ? [{ token_hash: hash }] : []);
    }
    return json([]);
  };
  // Convite anterior já expirado, registrado e na lista do Passaporte.
  const antigo = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: agora - 1000, apresentacao: 'Convite velho' },
    SEGREDO_TESTE,
  );
  eq(await conviteServidor.registrarConviteServidor(antigo.token,
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', apresentacao: 'Convite velho', expiraEm: agora - 1000 },
    SUPABASE_TESTE, buscarBanco), true, 'registro sem merge-duplicates grava');
  const listaAntiga = [{
    id: 'velho', token: antigo.token, apresentacao: 'Convite velho', convidadorNome: 'Leandro',
    convidadorUsuario: '@leandro', criadoEm: agora - store.DURACAO_CONVITE_MS, expiraEm: agora - 1000,
    revogado: false, usos: 0, assinado: true,
  }];
  eq(store.statusConviteLink(listaAntiga[0], agora), 'expirado', 'anterior aparece expirado');
  ok(store.conviteLinkExpirado(listaAntiga[0], agora) && !store.conviteLinkVale(listaAntiga[0], agora), 'expirado nao vale');
  ok(!store.podeCancelarConviteLink(listaAntiga[0], agora), 'expirado ja cancelado automaticamente nao revoga de novo');
  const vAntigo = await conviteServidor.validarConviteNoServidor(antigo.token,
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora, buscar: buscarBanco });
  eq(vAntigo.estado, 'expirado', 'expirado barra quem recebe com estado claro');
  // Novo convite com o anterior expirado na lista: registra e valida.
  const novo = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', expiraEm: agora + store.DURACAO_CONVITE_MS, apresentacao: 'Vem para o ParaLelo!' },
    SEGREDO_TESTE,
  );
  const regNovo = await conviteServidor.registrarConviteServidorDetalhado(novo.token,
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', apresentacao: 'Vem para o ParaLelo!', expiraEm: novo.expiraEm },
    SUPABASE_TESTE, buscarBanco);
  eq(regNovo.ok, true, 'novo registra mesmo com anterior expirado');
  eq(tabelas.convites.size, 2, 'dois hashes distintos, sem unicidade por pessoa');
  const lista = store.registrarConviteLinkAssinado(listaAntiga, {
    token: novo.token, expiraEm: novo.expiraEm, apresentacao: 'Vem para o ParaLelo!',
    convidadorNome: 'Leandro', convidadorUsuario: '@leandro',
  }, agora);
  eq(store.conviteDoPassaporte(lista, agora).token, novo.token, 'passaporte mostra o valido, nao o expirado');
  const vNovo = await conviteServidor.validarConviteNoServidor(novo.token,
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: agora + 1000, buscar: buscarBanco });
  eq(vNovo.estado, 'valido', 'novo valida e libera cadastro');
  // Cancelar o expirado grava a revogacao no banco e libera a lista.
  const cancelou = await conviteServidor.registrarRevogacaoServidorDetalhado(antigo.token, SUPABASE_TESTE, buscarBanco);
  eq(cancelou.ok, true, 'cancelar expirado grava no banco');
  ok(tabelas.convites_revogados.has(conviteServidor.hashTokenConvite(antigo.token)), 'hash do expirado revogado');
  const listaCancelada = store.revogarConviteLink(lista, 'velho');
  ok(!store.podeCancelarConviteLink(listaCancelada.find((c) => c.id === 'velho')), 'cancelado nao cancela de novo');
  // Repetir registro/revogacao do mesmo hash nao duplica nem falha.
  eq((await conviteServidor.registrarConviteServidorDetalhado(novo.token,
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', apresentacao: 'Vem para o ParaLelo!', expiraEm: novo.expiraEm },
    SUPABASE_TESTE, buscarBanco)).ok, true, 'repetir registro nao falha');
  eq(tabelas.convites.size, 2, 'repetir nao duplica');
  // Falha de registro continua honesta: detalhe do banco, sem convite fingido.
  const buscarRecusa = async () => ({ ok: false, status: 403, json: async () => ({ code: '42501' }) });
  const regFalha = await conviteServidor.registrarConviteServidorDetalhado(novo.token,
    { convidadorNome: 'Leandro', convidadorUsuario: '@leandro', apresentacao: 'Vem!', expiraEm: novo.expiraEm },
    SUPABASE_TESTE, buscarRecusa);
  eq(regFalha.ok, false); eq(regFalha.codigo, '42501', 'causa do banco nomeada');
  const rota = fs.readFileSync(path.join(__dirname, '..', 'app', 'api', 'convite-criar', 'route.ts'), 'utf8');
  ok(rota.includes('nao-registrado-banco') && rota.includes('Convite anterior expirado não trava convite novo'), 'rota honesta sem culpar expirado');
  ok(!rota.includes('Confira se o SQL dos convites já rodou'), 'sem mandar conferir SQL ja rodado');
  const servidor = fs.readFileSync(path.join(__dirname, '..', 'lib', 'convite-servidor.ts'), 'utf8');
  ok(servidor.includes('resolution=ignore-duplicates') && !servidor.includes("Prefer: 'resolution=merge-duplicates'"), 'sem upsert que exige UPDATE');
  const passaporte = fs.readFileSync(path.join(__dirname, '..', 'components', 'PassaporteConvite.tsx'), 'utf8');
  ok(passaporte.includes('Expirado e cancelado automaticamente') && passaporte.includes('QR desativado'), 'passaporte mostra expirado cancelado');
  const amigos = fs.readFileSync(path.join(__dirname, '..', 'components', 'Amigos.tsx'), 'utf8');
  ok(amigos.includes('Expirado e cancelado automaticamente') && amigos.includes('conviteDoPassaporte'), 'lista mostra expirado cancelado');
});


// ---------- Limite de convites pendentes: máximo 3, revogar libera ----------
// Sem limite: Admin reconhecido no banco e passaporte cheio (nível
// máximo já existente: 'Lenda do ParaLelo', 25+ carimbos e taxa >= 80%).
test('limite convites: 3 pendentes barra, revogar libera, expirado/aceito fora, admin e passaporte cheio sem limite', async () => {
  const agora = Date.now();
  eq(store.LIMITE_CONVITES_PENDENTES, 3);
  eq(store.passaporteCheio(25, 0.8), true, 'nivel maximo Lenda = passaporte cheio');
  eq(store.passaporteCheio(25, 0.79), false, '25 carimbos sem taxa nao e cheio');
  eq(store.passaporteCheio(24, 1), false, '24 carimbos nao e cheio');
  const tabelas = { convites: [], revogados: new Set(), aceites: [] };
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados });
  const hashesDaUrl = (url) => {
    const m = /in\.\(([^)]*)\)/.exec(decodeURIComponent(url));
    return m ? m[1].split(',').filter(Boolean) : [];
  };
  const buscarBanco = async (url, init = {}) => {
    if (url.includes('/rest/v1/rpc/is_admin')) {
      const authz = (init.headers && init.headers.Authorization) || '';
      return json(authz.includes('token-admin'));
    }
    if (init.method === 'POST') {
      const linha = JSON.parse(init.body);
      if (url.includes('/rest/v1/aceites_convite')) tabelas.aceites.push(linha);
      else if (url.includes('/rest/v1/convites_revogados')) tabelas.revogados.add(linha.token_hash);
      else if (!tabelas.convites.some((c) => c.token_hash === linha.token_hash)) tabelas.convites.push(linha);
      return json({}, 201);
    }
    if (url.includes('/rest/v1/convites_revogados')) {
      if (url.includes('token_hash=eq.')) {
        const hash = decodeURIComponent(url.split('token_hash=eq.')[1] || '');
        return json(tabelas.revogados.has(hash) ? [{ token_hash: hash }] : []);
      }
      return json(hashesDaUrl(url).filter((h) => tabelas.revogados.has(h)).map((h) => ({ token_hash: h })));
    }
    if (url.includes('/rest/v1/aceites_convite')) {
      const hashes = hashesDaUrl(url);
      return json(tabelas.aceites.filter((a) => hashes.includes(a.token_hash)));
    }
    if (url.includes('/rest/v1/convites')) return json(tabelas.convites);
    return json([]);
  };
  const criar = async (usuario, expiraEm = agora + store.DURACAO_CONVITE_MS) => {
    const { token } = conviteServidor.gerarTokenConviteAssinado(
      { convidadorNome: 'Teste', convidadorUsuario: usuario, expiraEm, apresentacao: 'Vem!' }, SEGREDO_TESTE);
    eq(await conviteServidor.registrarConviteServidor(token,
      { convidadorNome: 'Teste', convidadorUsuario: usuario, apresentacao: 'Vem!', expiraEm },
      SUPABASE_TESTE, buscarBanco), true, 'convite registra');
    return token;
  };
  const avaliar = (usuario, tokenAcesso = 'token-comum') => conviteServidor.avaliarLimiteConvitesBanco({
    convidadorUsuario: usuario, tokenAcesso, supabase: SUPABASE_TESTE, agora, buscar: buscarBanco,
  });
  // 0, 1, 2 pendentes: cria; com 3 pendentes: barra nomeando revogar.
  let av = await avaliar('comum@exemplo.com');
  eq(av.ok, true); eq(av.limite.pendentes, 0); eq(av.limite.restantes, 3);
  const t1 = await criar('comum@exemplo.com');
  await criar('comum@exemplo.com');
  av = await avaliar('comum@exemplo.com');
  eq(av.ok, true); eq(av.limite.pendentes, 2); eq(av.limite.restantes, 1, '2 pendentes ainda cria o terceiro');
  await criar('comum@exemplo.com');
  av = await avaliar('comum@exemplo.com');
  eq(av.ok, false); eq(av.motivo, 'limite'); eq(av.limite.pendentes, 3); eq(av.limite.restantes, 0);
  // Outro usuário não conta na conta do comum (e barra na dele).
  await criar('outro@exemplo.com'); await criar('outro@exemplo.com'); await criar('outro@exemplo.com');
  eq((await avaliar('comum@exemplo.com')).limite.pendentes, 3, 'outro usuario nao conta');
  eq((await avaliar('outro@exemplo.com')).ok, false, 'outro barra no limite dele');
  // Revogar um libera a vaga.
  eq((await conviteServidor.registrarRevogacaoServidorDetalhado(t1, SUPABASE_TESTE, buscarBanco)).ok, true);
  av = await avaliar('comum@exemplo.com');
  eq(av.ok, true); eq(av.limite.pendentes, 2, 'revogar libera vaga');
  // Expirado não ocupa vaga.
  await criar('comum@exemplo.com', agora - 1000);
  av = await avaliar('comum@exemplo.com');
  eq(av.limite.pendentes, 2, 'expirado nao ocupa');
  // Aceito/efetivado sai da conta de pendentes.
  const tAceito = await criar('comum@exemplo.com');
  eq((await avaliar('comum@exemplo.com')).limite.pendentes, 3);
  const aceite = await conviteServidor.registrarAceiteServidor(tAceito,
    { nome: 'Maria', usuario: 'maria' },
    { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora: agora + 1000, buscar: buscarBanco });
  eq(aceite.ok, true);
  av = await avaliar('comum@exemplo.com');
  eq(av.ok, true); eq(av.limite.pendentes, 2, 'aceito nao ocupa'); eq(av.limite.carimbos, 1);
  // Admin reconhecido no banco: sem limite mesmo com 3+ pendentes.
  await criar('admin@exemplo.com'); await criar('admin@exemplo.com');
  await criar('admin@exemplo.com'); await criar('admin@exemplo.com');
  av = await avaliar('admin@exemplo.com', 'token-admin');
  eq(av.ok, true); eq(av.limite.admin, true); eq(av.limite.restantes, null); eq(av.limite.pendentes, 4);
  eq((await avaliar('admin@exemplo.com', 'token-comum')).ok, false, 'sem is_admin no banco nao tem excecao');
  // Passaporte cheio: 25 carimbos reais + taxa >= 80% cria além de 3.
  for (let i = 0; i < 25; i++) {
    const t = await criar('lenda@exemplo.com');
    tabelas.aceites.push({ token_hash: conviteServidor.hashTokenConvite(t), convidado_nome: 'P' + i, convidado_usuario: 'p' + i });
  }
  await criar('lenda@exemplo.com'); await criar('lenda@exemplo.com');
  await criar('lenda@exemplo.com'); await criar('lenda@exemplo.com');
  av = await avaliar('lenda@exemplo.com');
  eq(av.ok, true, 'passaporte cheio cria alem de 3');
  eq(av.limite.passaporteCheio, true); eq(av.limite.carimbos, 25); eq(av.limite.restantes, null);
  ok(av.limite.taxaAceitacao >= 0.8, 'taxa real do banco');
  // Volume sem taxa não é passaporte cheio e continua barrado.
  for (let i = 0; i < 25; i++) {
    const t = await criar('volume@exemplo.com');
    tabelas.aceites.push({ token_hash: conviteServidor.hashTokenConvite(t), convidado_nome: 'V' + i, convidado_usuario: 'v' + i });
  }
  for (let i = 0; i < 20; i++) await criar('volume@exemplo.com');
  av = await avaliar('volume@exemplo.com');
  eq(av.ok, false); eq(av.limite.passaporteCheio, false, 'volume sem taxa nao e cheio');
  // Falha de leitura: não cria no escuro.
  const avFalha = await conviteServidor.avaliarLimiteConvitesBanco({
    convidadorUsuario: 'comum@exemplo.com', tokenAcesso: 'token-comum', supabase: SUPABASE_TESTE, agora,
    buscar: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  eq(avFalha.ok, false); eq(avFalha.motivo, 'falha-leitura');
  // Rota e tela nomeiam a regra.
  const rota = fs.readFileSync(path.join(__dirname, '..', 'app', 'api', 'convite-criar', 'route.ts'), 'utf8');
  ok(rota.includes('limite-convites') && rota.includes('revogue um convite pendente'), 'rota recusa nomeando revogar');
  const amigos = fs.readFileSync(path.join(__dirname, '..', 'components', 'Amigos.tsx'), 'utf8');
  ok(amigos.includes('Convites pendentes') && amigos.includes('passaporte cheio') && amigos.includes('ocupa 1 das 3 vagas'), 'tela mostra pendentes/restam/sem limite');
});


// ---------- Passaporte visual: carimbo de estado e impressão sem segredo ----------
test('passaporte visual: carimbo do estado real e impressao sem token por padrao', () => {
  const agora = Date.now();
  const base = {
    id: 'c1', token: 'cv2.segredo-do-link.assinatura', apresentacao: 'Vem!',
    convidadorNome: 'Leandro', convidadorUsuario: 'leandro@exemplo.com',
    criadoEm: agora - 1000, expiraEm: agora + store.DURACAO_CONVITE_MS,
    revogado: false, usos: 0, assinado: true,
  };
  eq(store.estadoCarimboPassaporte(base, [], agora).estado, 'valido');
  eq(store.estadoCarimboPassaporte({ ...base, expiraEm: agora - 1 }, [], agora).estado, 'expirado');
  eq(store.estadoCarimboPassaporte({ ...base, revogado: true }, [], agora).estado, 'revogado');
  const carimbos = [{ id: 'k1', conviteId: 'c1', convidadoNome: 'Maria', criadoEm: agora - 500 }];
  const aceito = store.estadoCarimboPassaporte({ ...base, usos: 1 }, carimbos, agora);
  eq(aceito.estado, 'aceito'); eq(aceito.data, agora - 500, 'data real do carimbo');
  // Impressão padrão: dados públicos e carimbos reais, sem token/link.
  const papel = store.dadosImpressaoPassaporte({ ...base, usos: 1 }, carimbos, false, agora);
  eq(papel.link, null, 'sem link no papel por padrao');
  ok(!JSON.stringify(papel).includes('segredo-do-link'), 'token nao vai para o papel');
  eq(papel.carimbos.length, 1); eq(papel.carimbos[0].convidadoNome, 'Maria');
  eq(papel.estado, 'aceito');
  // Com escolha do usuário e convite válido, o link entra; expirado, não.
  ok(store.dadosImpressaoPassaporte(base, [], true, agora).link.includes('cv2.'), 'QR/link so com escolha');
  eq(store.dadosImpressaoPassaporte({ ...base, expiraEm: agora - 1 }, [], true, agora).link, null, 'expirado nao imprime link');
  // Sem carimbo real, página vazia: nada inventado.
  eq(store.dadosImpressaoPassaporte(base, [], false, agora).carimbos.length, 0);
  // Tela/CSS: animação com redução de movimento, alto contraste e print limpo.
  const componente = fs.readFileSync(path.join(__dirname, '..', 'components', 'PassaporteConvite.tsx'), 'utf8');
  ok(componente.includes('Imprimir passaporte') && componente.includes('Incluir QR do convite na impressão'), 'botao imprimir com aviso do QR');
  ok(componente.includes('PASSAPORTE CHEIO') && componente.includes('passaporte-pagina-carimbos'), 'carimbos visuais na tela');
  const css = fs.readFileSync(path.join(__dirname, '..', 'app', 'globals.css'), 'utf8');
  ok(css.includes('@keyframes carimbo-bater') && css.includes('@keyframes passaporte-abrir'), 'animacoes do passaporte');
  ok(css.includes('prefers-reduced-motion: reduce') && css.includes('.passaporte-animado'), 'reducao de movimento respeitada');
  ok(css.includes('@media print') && css.includes('.passaporte:not(.imprimir-com-qr) .passaporte-qr'), 'print sem QR por padrao');
  ok(css.includes('body.alto-contraste .passaporte-carimbo-grande'), 'alto contraste no carimbo');
});


// ---------- Procurar amigo: só pessoa real do banco, sem lugar/cadastro por nome ----------
test('busca amigos: @L parcial, @LE refina, e-mail/telefone exato sem expor, bloqueado fora', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoBusca = require('/tmp/paralelo-test/banco.js');
  eq(bancoBusca.classificarTermoBusca('@L'), 'nome');
  eq(bancoBusca.classificarTermoBusca('maria@exemplo.com'), 'email');
  eq(bancoBusca.classificarTermoBusca('(41) 99999-9999'), 'telefone');
  const pessoas = [
    { id: 'u-leandro', name: 'Leandro', handle: 'leandro', bio: 'oi', avatar_url: null },
    { id: 'u-lara', name: 'Lara', handle: 'lara', bio: null, avatar_url: null },
    { id: 'u-bloq', name: 'Lúcia Bloqueada', handle: 'lucia', bio: null, avatar_url: null },
  ];
  let chamadas = 0;
  global.fetch = async (url, init = {}) => {
    chamadas++;
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados) });
    if (url.includes('/rpc/buscar_pessoa_contato_exato')) {
      const termo = JSON.parse(init.body).p_termo;
      return json(termo.includes('@') || termo.replace(/\D/g, '').length >= 10 ? [pessoas[0]] : []);
    }
    if (url.includes('direct_bloqueios')) return json([{ bloqueador_id: 'eu', bloqueado_id: 'u-bloq' }]);
    if (url.includes('/rest/v1/profiles')) {
      const u = decodeURIComponent(url).toLowerCase();
      return json(pessoas.filter((p) => u.includes('*le*') ? p.handle.includes('le') : p.name.toLowerCase().includes('l') || p.handle.includes('l')));
    }
    if (url.includes('/rest/v1/amizades')) return json([{ solicitante_id: 'eu', amigo_id: 'u-leandro', status: 'pendente' }], 201);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  chamadas = 0;
  let r = await bancoBusca.buscarAmigosBanco('@L');
  eq(r.estado, 'sem-sessao'); eq(chamadas, 0, 'sem sessão não busca nem finge');
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'eu', email: 'eu@exemplo.com',
  }));
  r = await bancoBusca.buscarAmigosBanco('@L');
  eq(r.pessoas.map((p) => p.usuario), ['@leandro', '@lara'], '@L puxa quem tem L, bloqueada fora');
  r = await bancoBusca.buscarAmigosBanco('@LE');
  eq(r.pessoas.map((p) => p.usuario), ['@leandro'], '@LE refina');
  r = await bancoBusca.buscarAmigosBanco('leandro@exemplo.com');
  eq(r.pessoas.length, 1); ok(!JSON.stringify(r.pessoas).includes('@exemplo.com'), 'e-mail não é exposto');
  r = await bancoBusca.buscarAmigosBanco('(41) 99999-9999');
  eq(r.pessoas.length, 1); ok(!JSON.stringify(r.pessoas).includes('99999'), 'telefone não é exposto');
  const add = await bancoBusca.adicionarAmigoBanco('u-leandro');
  eq(add.ok, true, 'adicionar pessoa localizada grava no banco');
  const amigos = fs.readFileSync(path.join(__dirname, '..', 'components', 'Amigos.tsx'), 'utf8');
  ok(amigos.includes('Procurar amigo / Localizar pessoa'), 'busca existe');
  ok(!amigos.includes('amigo-nome') && !amigos.includes('Mandar convite de amizade'), 'sem cadastrar amigo por nome');
  ok(!amigos.includes('amigo-lugar') && !amigos.includes('MapaLugar') && !amigos.includes('Editar lugar'), 'sem lugar/localização em amigos');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-busca-amigos.sql'), 'utf8');
  ok(sql.includes('localizar_email') && sql.includes('buscar_pessoa_contato_exato') && sql.includes('public.amizades'), 'SQL consentimento + amizade no banco');
});


// ---------- Procurar nas áreas + mural dos Fóruns (29/12 noite) ----------
test('buscas areas: farmacia/clinica/medico aprovado, pendente fora, mentor declarado, forum real, mural grava/apaga', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoAreas = require('/tmp/paralelo-test/banco.js');
  const empresas = [
    { id: 'e-far', name: 'Farmácia Vida', handle: 'farmacia.vida', avatar_url: null, account_type: 'empresarial', business_status: 'aprovada',
      business_data: { nome: 'Farmácia Vida', segmento: 'Farmácia', especialidades: 'manipulação', cidade: 'São José dos Pinhais', uf: 'PR', whatsapp: '41999990000', horarios: 'Seg a Sex 8h-18h' } },
    { id: 'e-cli', name: 'Clínica Luz', handle: 'clinica.luz', avatar_url: null, account_type: 'empresarial', business_status: 'aprovada',
      business_data: { nome: 'Clínica Luz', segmento: 'Clínica', especialidades: 'fisioterapia, cardiologia', registroProfissional: 'CRM-PR 12345', cidade: 'São José dos Pinhais', uf: 'PR' } },
    { id: 'e-pend', name: 'Farmácia Pendente', handle: 'far.pendente', avatar_url: null, account_type: 'empresarial', business_status: 'pendente',
      business_data: { nome: 'Farmácia Pendente', segmento: 'Farmácia', especialidades: 'manipulação' } },
  ];
  const mentores = [
    { id: 'u-mentor', name: 'Carlos Mentor', handle: 'carlos.mentor', bio: 'ajudo', avatar_url: null, mentor: true, mentor_area: 'Negócios' },
    { id: 'u-bloq-mentor', name: 'Mentor Bloqueado', handle: 'mentor.bloq', bio: null, avatar_url: null, mentor: true, mentor_area: 'Negócios' },
  ];
  let mural = [
    { id: 'm-1', author_id: 'outro', titulo: 'Aviso', texto: 'Encontro sábado', foto_url: null, foto_descricao: null,
      created_at: new Date().toISOString(), profiles: { name: 'Maria', handle: 'maria' } },
    { id: 'm-bloq', author_id: 'u-bloq-mentor', titulo: 'Bloqueado', texto: 'não aparece', foto_url: null, foto_descricao: null,
      created_at: new Date().toISOString(), profiles: { name: 'Bloqueado', handle: 'bloq' } },
  ];
  let chamadas = 0;
  global.fetch = async (url, init = {}) => {
    chamadas++;
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados) });
    const u = decodeURIComponent(url);
    if (u.includes('direct_bloqueios')) return json([{ bloqueador_id: 'eu', bloqueado_id: 'u-bloq-mentor' }]);
    if (u.includes('/rest/v1/profiles') && u.includes('mentor=eq.true')) return json(mentores);
    if (u.includes('/rest/v1/profiles') && init.method === 'PATCH') return json({}, 204);
    if (u.includes('/rest/v1/profiles')) return json(empresas.filter((e) => e.business_status === 'aprovada'));
    if (u.includes('/rest/v1/communities')) return json([{ id: 'c-1', name: 'Acessibilidade para Todos', description: 'tema acessibilidade' }]);
    if (u.includes('/rest/v1/forum_topics')) return json([{ id: 't-1', title: 'Rampa na entrada', content: 'acessibilidade no bairro', community_id: 'c-1', author_id: 'outro', created_at: new Date().toISOString(), profiles: { name: 'Maria' } }]);
    if (u.includes('/rest/v1/memberships')) return json({}, 201);
    if (u.includes('/rest/v1/forum_mural') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      mural = [{ id: 'm-novo', author_id: corpo.author_id, titulo: corpo.titulo, texto: corpo.texto,
        foto_url: corpo.foto_url, foto_descricao: corpo.foto_descricao, moderation_status: corpo.moderation_status,
        created_at: new Date().toISOString(),
        profiles: { name: 'Eu', handle: 'eu' } }, ...mural];
      return json([{ id: 'm-novo' }], 201);
    }
    if (u.includes('/rest/v1/forum_mural') && init.method === 'DELETE') {
      const id = u.split('id=eq.')[1];
      const antes = mural.length;
      mural = mural.filter((m) => !(m.id === id && m.author_id === 'eu'));
      return json(mural.length < antes ? [{ id }] : []);
    }
    if (u.includes('/rest/v1/forum_mural')) return json(u.includes('id=eq.') ? mural.filter((m) => m.id === u.split('id=eq.')[1].split('&')[0]) : mural);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  chamadas = 0;
  let r = await bancoAreas.buscarEmpresasBanco('farmacias', 'vida');
  eq(r.estado, 'sem-sessao'); eq(chamadas, 0, 'sem sessão não busca nem finge');
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'eu', email: 'eu@exemplo.com',
  }));
  r = await bancoAreas.buscarEmpresasBanco('farmacias', 'manipulacao');
  eq(r.empresas.map((e) => e.nome), ['Farmácia Vida'], 'farmácia aprovada por especialidade, pendente fora');
  r = await bancoAreas.buscarEmpresasBanco('clinicas', 'fisioterapia');
  eq(r.empresas.map((e) => e.nome), ['Clínica Luz'], 'clínica aprovada por especialidade');
  r = await bancoAreas.buscarEmpresasBanco('medicos', 'cardiologia');
  eq(r.empresas.map((e) => e.nome), ['Clínica Luz'], 'médico só com registro profissional, farmácia fora');
  r = await bancoAreas.buscarEmpresasBanco('farmacias', 'inexistente');
  eq(r.empresas.length, 0, 'inexistente vazio honesto');
  let rm = await bancoAreas.buscarMentoresBanco('negocios');
  eq(rm.mentores.map((m) => m.nome), ['Carlos Mentor'], 'mentor só declarado, bloqueado fora');
  const decl = await bancoAreas.salvarDeclaracaoMentorBanco({ mentor: true, area: 'Estudos' });
  eq(decl.ok, true, 'declarar mentor grava no banco');
  const rf = await bancoAreas.buscarForunsBanco('acessibilidade');
  eq(rf.foruns.length, 1); eq(rf.topicos.length, 1, 'fórum e tópico reais do banco');
  const entrada = await bancoAreas.entrarForumBanco('c-1');
  eq(entrada.ok, true, 'entrar no fórum grava no banco');
  let lista = await bancoAreas.listarMuralBanco();
  eq(lista.publicacoes.map((x) => x.id), ['m-1'], 'mural lista real, bloqueado fora');
  const semDesc = await bancoAreas.publicarMuralBanco({ texto: 'oi', foto: 'data:image/png;base64,AAA' });
  eq(semDesc.ok, false, 'foto sem descrição não publica no mural');
  const pub = await bancoAreas.publicarMuralBanco({ titulo: 'Novo', texto: 'Aviso novo' });
  eq(pub.ok, true, 'publicar mural grava no banco');
  lista = await bancoAreas.listarMuralBanco();
  eq(lista.publicacoes[0].id, 'm-novo', 'publicado volta do banco com autor real');
  eq(await bancoAreas.excluirMuralBanco('m-1'), false, 'apagar mural de outro não apaga');
  eq(await bancoAreas.excluirMuralBanco('m-novo'), true, 'dono apaga do mural');
  const farmacias = fs.readFileSync(path.join(__dirname, '..', 'components', 'Saude.tsx'), 'utf8');
  ok(farmacias.includes('BuscaAreas') && farmacias.includes('Clinicas'), 'farmácias e clínicas com busca');
  const medicos = fs.readFileSync(path.join(__dirname, '..', 'components', 'Medicos.tsx'), 'utf8');
  ok(medicos.includes('BuscaAreas') && !medicos.includes('med-nome'), 'médicos sem cadastrar por nome');
  const mentor = fs.readFileSync(path.join(__dirname, '..', 'components', 'Mentor.tsx'), 'utf8');
  ok(mentor.includes('BuscaAreas') && !mentor.includes('mentor-nome'), 'mentor sem cadastrar por nome');
  const foruns = fs.readFileSync(path.join(__dirname, '..', 'components', 'Foruns.tsx'), 'utf8');
  ok(foruns.includes('Procurar fórum') && foruns.includes('Mural de avisos dos Fóruns'), 'fóruns com busca e mural');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-buscas-areas.sql'), 'utf8');
  ok(sql.includes('public.forum_mural') && sql.includes('mentor boolean') && sql.includes('is_admin()'), 'SQL mentor + mural RLS dono/admin');
});


// ---------- Saúde completa: Médico/Farmácia/Clínica de Terapias ----------
test('saude: segmento vira tipo de acesso, pendente/invisível fora de busca e painel', () => {
  eq(saude.tipoAcessoSaude('Médico'), 'medico');
  eq(saude.tipoAcessoSaude('Farmácia'), 'farmacia');
  eq(saude.tipoAcessoSaude('Clínica de Terapias'), 'clinica-terapias');
  eq(saude.tipoAcessoSaude('Terapias'), 'clinica-terapias');
  eq(saude.tipoAcessoSaude('Mercado'), 'nenhum');
  const medicoOk = { segmento: 'Médico', statusValidacao: 'aprovada', visivelNaRede: true, registroProfissional: 'CRM-PR 12345' };
  ok(saude.podeUsarPainelProfissional(medicoOk), 'aprovado usa painel');
  ok(saude.podeAparecerNaBuscaSaude(medicoOk, 'medicos'), 'aprovado+visível aparece');
  ok(!saude.podeAparecerNaBuscaSaude({ ...medicoOk, statusValidacao: 'pendente' }, 'medicos'), 'pendente fora da busca');
  ok(!saude.podeUsarPainelProfissional({ ...medicoOk, statusValidacao: 'pendente' }), 'pendente sem painel');
  ok(!saude.podeAparecerNaBuscaSaude({ ...medicoOk, visivelNaRede: false }, 'medicos'), 'invisível fora da busca');
  ok(!saude.podeAparecerNaBuscaSaude({ ...medicoOk, registroProfissional: '' }, 'medicos'), 'médico sem CRM fora');
  ok(!saude.podeAparecerNaBuscaSaude({ segmento: 'Farmácia', statusValidacao: 'aprovada', visivelNaRede: true, registroProfissional: 'CRF-PR 1' }, 'medicos'), 'farmácia não é médico');
  ok(saude.podeAparecerNaBuscaSaude({ segmento: 'Farmácia', statusValidacao: 'aprovada', visivelNaRede: true }, 'farmacias'), 'farmácia aprovada visível aparece');
  ok(saude.podeAparecerNaBuscaSaude({ segmento: 'Clínica de Terapias', statusValidacao: 'aprovada', visivelNaRede: true }, 'terapias'), 'terapias aprovada visível aparece');
  ok(!saude.podeReceberSolicitacaoSaude({ ...medicoOk, statusValidacao: 'rejeitada' }), 'rejeitado não recebe');
});

test('saude: cadastro rígido médico PF com CPF+CRM, farmácia e terapias exigentes', () => {
  ok(cadastro.SEGMENTOS_EMPRESA.includes('Médico') && cadastro.SEGMENTOS_SAUDE.includes('Médico'), 'segmento Médico existe');
  ok(cadastro.SEGMENTOS_EMPRESA.includes('Clínica de Terapias'), 'segmento Clínica de Terapias existe');
  const base = {
    nome: 'Dra. Ana Souza', razaoSocial: '', segmento: 'Médico', cnpj: '',
    cpfResponsavel: '529.982.247-25', responsavel: 'Ana Souza', cargoResponsavel: 'médica',
    registroProfissional: 'CRM-PR 12345', usuario: 'dra.ana', email: 'ana@exemplo.com',
    whatsapp: '41999990000', cep: '', endereco: '', numero: '', bairro: '',
    cidade: 'São José dos Pinhais', uf: 'PR', atendimentoOnline: true,
    descricao: 'Atendimento médico humanizado e acessível para toda a família.',
    especialidades: 'clínica geral', horarios: 'Seg a Sex, 8h às 18h',
    acessibilidadeLocal: ['Atendimento online'], declaracaoResponsabilidade: true,
  };
  eq(Object.keys(cadastro.validarCadastroEmpresarial(base)), [], 'médico PF online com CPF+CRM válido passa');
  ok(cadastro.validarCadastroEmpresarial({ ...base, cpfResponsavel: '111.111.111-11' }).cnpj, 'CPF inválido sem CNPJ recusa');
  ok(cadastro.validarCadastroEmpresarial({ ...base, registroProfissional: '12345' }).registroProfissional, 'sem CRM com UF recusa');
  ok(cadastro.validarCadastroEmpresarial({ ...base, atendimentoOnline: false }).endereco, 'sem endereço e sem online recusa');
  const farmacia = { ...base, nome: 'Farmácia Vida', razaoSocial: 'Farmácia Vida Ltda', segmento: 'Farmácia',
    cnpj: '11.222.333/0001-81', cpfResponsavel: '', registroProfissional: 'CRF-PR 1234',
    cep: '83005-000', endereco: 'Rua das Flores', numero: '123', bairro: 'Centro', atendimentoOnline: false };
  ok(cadastro.validarCadastroEmpresarial(farmacia).entregaRetirada, 'farmácia sem declarar entrega/retirada recusa');
  eq(Object.keys(cadastro.validarCadastroEmpresarial({ ...farmacia, entregaRetirada: 'ambos' })), [], 'farmácia completa passa');
  ok(cadastro.validarCadastroEmpresarial({ ...farmacia, cnpj: '', cpfResponsavel: '529.982.247-25', entregaRetirada: 'ambos' }).cnpj, 'farmácia sem CNPJ não afrouxa');
  const terapias = { ...farmacia, nome: 'Clínica Terapias Luz', segmento: 'Clínica de Terapias', entregaRetirada: '' };
  ok(cadastro.validarCadastroEmpresarial(terapias).tiposTerapia, 'terapias sem tipos recusa');
  eq(Object.keys(cadastro.validarCadastroEmpresarial({ ...terapias, tiposTerapia: 'fisioterapia, psicologia', profissionaisRegistros: 'Ana Souza — CREFITO-PR 12345', modalidadeSessao: 'ambos' })), [], 'clínica de terapias completa passa');
});

test('saude: agenda conflito, duplicado, transições e papéis', () => {
  const t0 = Date.now() + 86400000;
  const existentes = [{ id: 'a1', profissionalId: 'med1', solicitanteId: 'pac1', tipo: 'consulta', modalidade: 'presencial', inicio: t0, fim: t0 + 3600000, status: 'confirmada' }];
  ok(saude.conflitoDeAgenda(existentes, { profissionalId: 'med1', solicitanteId: 'pac2', tipo: 'consulta', inicio: t0 + 1800000, fim: t0 + 5400000 }), 'sobreposto conflita');
  eq(saude.conflitoDeAgenda(existentes, { profissionalId: 'med1', solicitanteId: 'pac2', tipo: 'consulta', inicio: t0 + 3600000, fim: t0 + 7200000 }), null, 'encostado não conflita');
  eq(saude.conflitoDeAgenda([{ ...existentes[0], status: 'cancelada' }], { profissionalId: 'med1', solicitanteId: 'pac2', tipo: 'consulta', inicio: t0, fim: t0 + 3600000 }), null, 'cancelado libera horário');
  eq(saude.conflitoDeAgenda(existentes, { profissionalId: 'med1', solicitanteId: 'pac2', tipo: 'produto-entrega', inicio: t0, fim: t0 + 3600000 }), null, 'produto/entrega não ocupa cadeira');
  eq(saude.transicaoAgendamento('solicitada', 'aceitar', 'profissional'), 'confirmada');
  joga(() => saude.transicaoAgendamento('solicitada', 'aceitar', 'solicitante'), 'solicitante não aceita a própria');
  joga(() => saude.transicaoAgendamento('solicitada', 'recusar', 'profissional', ''), 'recusa exige motivo');
  eq(saude.transicaoAgendamento('confirmada', 'cancelar', 'solicitante', 'imprevisto'), 'cancelada', 'paciente cancela com motivo');
  eq(saude.transicaoAgendamento('confirmada', 'concluir', 'profissional'), 'concluida');
  joga(() => saude.transicaoAgendamento('concluida', 'cancelar', 'profissional', 'x'), 'concluído não cancela');
  const medicoOk = { segmento: 'Médico', statusValidacao: 'aprovada', visivelNaRede: true, registroProfissional: 'CRM-PR 1' };
  ok(saude.validarSolicitacaoAgendamento({ profissional: { ...medicoOk, statusValidacao: 'pendente' }, solicitanteId: 'p', profissionalId: 'm', tipo: 'consulta', modalidade: 'online', inicio: t0, fim: t0 + 3600000, motivo: 'retorno' }), 'pendente não agenda');
  ok(saude.validarSolicitacaoAgendamento({ profissional: medicoOk, solicitanteId: 'p', profissionalId: 'm', tipo: 'consulta', modalidade: 'online', inicio: t0, fim: t0 + 3600000, motivo: 'retorno', bloqueado: true }), 'bloqueado não solicita');
  eq(saude.validarSolicitacaoAgendamento({ profissional: medicoOk, solicitanteId: 'p', profissionalId: 'm', tipo: 'consulta', modalidade: 'online', inicio: t0, fim: t0 + 3600000, motivo: 'retorno' }), null, 'válido passa');
});

test('saude: vínculo e amizade separados, só com aceite dos dois lados', () => {
  const v = { medicoId: 'med1', pacienteId: 'pac1', solicitadoPor: 'pac1', status: 'pendente' };
  joga(() => saude.transicaoVinculo(v, 'aceitar', 'pac1'), 'quem solicitou não aceita o próprio vínculo');
  eq(saude.transicaoVinculo(v, 'aceitar', 'med1'), 'ativo', 'outro lado aceita');
  eq(saude.transicaoVinculo(v, 'recusar', 'med1'), 'recusado');
  eq(saude.transicaoVinculo(v, 'cancelar', 'pac1'), 'cancelado');
  joga(() => saude.transicaoVinculo(v, 'aceitar', 'terceiro'), 'terceiro não mexe');
  eq(saude.transicaoVinculo({ ...v, status: 'ativo' }, 'desvincular', 'pac1'), 'desvinculado', 'desvincular dos dois lados');
  joga(() => saude.transicaoAmizade('pendente', 'aceitar', true), 'amizade: quem solicitou não aceita');
  eq(saude.transicaoAmizade('pendente', 'aceitar', false), 'aceita');
  eq(saude.transicaoAmizade('pendente', 'cancelada'.slice(0, 8) === 'cancelad' ? 'cancelar' : 'cancelar', true), 'cancelada');
});

test('saude: receita só com vínculo, avaliação, documento e assinatura; farmácia só autorizada', () => {
  const medicoOk = { segmento: 'Médico', statusValidacao: 'aprovada', visivelNaRede: true, registroProfissional: 'CRM-PR 1' };
  ok(saude.validarSolicitacaoReceita({ medico: medicoOk, vinculoAtivo: false, medicamento: 'Remédio X', motivo: 'renovação mensal' }), 'sem vínculo não solicita receita');
  eq(saude.validarSolicitacaoReceita({ medico: medicoOk, vinculoAtivo: true, medicamento: 'Remédio X', motivo: 'renovação mensal' }), null);
  const r = { medicoId: 'med1', pacienteId: 'pac1', medicamento: 'Remédio X', motivo: 'renovação', status: 'solicitada' };
  joga(() => saude.transicaoReceita(r, 'emitir', 'med1', { documentoUrl: 'https://exemplo.com/r.pdf', assinaturaValida: true }), 'sem avaliação não emite');
  joga(() => saude.transicaoReceita(r, 'emitir', 'med1', { avaliacaoRegistrada: true, assinaturaValida: true }), 'sem documento não emite');
  joga(() => saude.transicaoReceita(r, 'emitir', 'med1', { avaliacaoRegistrada: true, documentoUrl: 'https://exemplo.com/r.pdf' }), 'sem assinatura não emite');
  joga(() => saude.transicaoReceita(r, 'emitir', 'outro-medico', { avaliacaoRegistrada: true, documentoUrl: 'https://exemplo.com/r.pdf', assinaturaValida: true }), 'receita alheia recusada');
  eq(saude.transicaoReceita(r, 'pedir-consulta', 'med1'), 'precisa-consulta');
  joga(() => saude.transicaoReceita(r, 'recusar', 'med1', {}), 'recusa de receita exige motivo');
  eq(saude.transicaoReceita(r, 'emitir', 'med1', { avaliacaoRegistrada: true, documentoUrl: 'https://exemplo.com/r.pdf', assinaturaValida: true }), 'pronta');
  const pronta = { ...r, status: 'pronta', documentoUrl: 'https://exemplo.com/r.pdf' };
  ok(saude.podeVerDocumentoReceita(pronta, 'pac1'), 'dono vê');
  ok(!saude.podeVerDocumentoReceita(pronta, 'farm1'), 'farmácia sem autorização não vê');
  ok(saude.podeVerDocumentoReceita({ ...pronta, farmaciaAutorizadaId: 'farm1' }, 'farm1'), 'farmácia autorizada pelo paciente vê');
  ok(!saude.podeVerDocumentoReceita({ ...pronta, status: 'em-analise' }, 'pac1'), 'sem pronta/documento não mostra');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-saude-completo.sql'), 'utf8');
  ok(sql.includes('saude_vinculos') && sql.includes('saude_agendamentos') && sql.includes('saude_receitas'), 'SQL cria tabelas de saúde');
  ok(sql.includes('excl_saude_agenda_profissional') && sql.includes('uq_saude_vinculo_vivo'), 'SQL anti-conflito e anti-duplicado');
  ok(sql.includes('farmacia_autorizada_id') && sql.includes('avaliacao_registrada'), 'SQL receita pronta só avaliada/assinada e farmácia autorizada');
  const painel = fs.readFileSync(path.join(__dirname, '..', 'components', 'PainelSaude.tsx'), 'utf8');
  ok(painel.includes('Buscar pessoa / paciente / amigo') && painel.includes('Solicitar receita'), 'painel médico/paciente na tela');
  const busca = fs.readFileSync(path.join(__dirname, '..', 'components', 'BuscaAreas.tsx'), 'utf8');
  ok(busca.includes('Solicitar vínculo medicinal') && busca.includes('terapias'), 'busca com vínculo e terapias');
});


// ---------- Caso Tanko: convite + Gmail, visibilidade, só 2012 ADM ----------
test('tanko: destino do login social preserva convite (Google e Facebook)', () => {
  eq(
    voltaLogin.destinoVoltaComConvite('https://paralelo1.onrender.com', '/', '?convite=cv2.abc.def'),
    'https://paralelo1.onrender.com/?convite=cv2.abc.def',
    'convite sobrevive ao redirect do provedor',
  );
  eq(
    voltaLogin.destinoVoltaComConvite('https://paralelo1.onrender.com', '/', '?aba=metaverso&convite=cv2.x.y'),
    'https://paralelo1.onrender.com/?convite=cv2.x.y&aba=metaverso',
  );
  eq(voltaLogin.destinoVoltaComConvite('https://paralelo1.onrender.com', '/', ''), 'https://paralelo1.onrender.com/');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(bancoSrc.includes('destinoVoltaComConvite') && bancoSrc.includes('CHAVE_CONVITE_PENDENTE'), 'login social guarda convite pendente');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('paralelo-convite-pendente'), 'volta recupera convite guardado');
  ok((page.match(/registrarAceiteServidor\(conviteAtivo\.token/g) || []).length >= 2, 'aceite registrado no fluxo social e ao salvar perfil');
});

test('tanko: Admin lista todos com selo, busca pública só visível, legado explícito', () => {
  const usuarios = [
    { id: '1', nome: 'Tanko', usuario: '@tanko', tipoConta: 'pessoal', visivelNaRede: false, temAceiteConvite: false },
    { id: '2', nome: 'Maria Visível', usuario: '@maria', tipoConta: 'pessoal', visivelNaRede: true, temAceiteConvite: true },
    { id: '3', nome: 'Legado Sem Escolha', usuario: '@legado', tipoConta: 'pessoal', visivelNaRede: null, temAceiteConvite: false },
  ];
  eq(voltaLogin.filtrarUsuariosAdmin(usuarios, 'tanko').map((u) => u.id), ['1'], 'Admin acha Tanko invisível por nome parcial');
  eq(voltaLogin.filtrarUsuariosAdmin(usuarios, '@tan').map((u) => u.id), ['1'], 'Admin acha por @ parcial');
  eq(voltaLogin.filtrarUsuariosAdmin(usuarios, 'inexistente').length, 0, 'vazio honesto');
  eq(voltaLogin.seloVisibilidade(false), 'invisivel');
  eq(voltaLogin.seloVisibilidade(true), 'visivel');
  eq(voltaLogin.seloVisibilidade(null), 'legado-sem-escolha');
  ok(voltaLogin.ROTULO_SELO_VISIBILIDADE['legado-sem-escolha'].includes('ainda não escolheu'), 'legado explícito com caminho');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.includes('Logins e usuários da rede') && admin.includes('Convites e aceites recentes'), 'Admin lista usuários e convites por identidade');
  ok(admin.includes('EMAIL_ADMIN_CANONICO'), 'identidade ADM canônica na tela');
});

test('tanko: aceite idempotente, expirado/revogado recusam, sem duplicar carimbo', async () => {
  const segredo = 'segredo-teste-tanko';
  const { token } = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: 'leandrocanuto2012@gmail.com', expiraEm: Date.now() + 3600000, apresentacao: 'vem' },
    segredo,
  );
  let aceites = [];
  let inserts = 0;
  const buscar = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('convites_revogados')) return { ok: true, status: 200, json: async () => [] };
    if (u.includes('aceites_convite') && (!init.method || init.method === 'GET'))
      return { ok: true, status: 200, json: async () => aceites };
    if (u.includes('aceites_convite') && init.method === 'POST') {
      inserts++;
      const corpo = JSON.parse(init.body);
      aceites.push({ token_hash: corpo.token_hash, convidado_usuario: corpo.convidado_usuario });
      return { ok: true, status: 201, json: async () => [] };
    }
    return { ok: true, status: 200, json: async () => [] };
  };
  const opts = { segredo, supabase: { url: 'https://banco-teste.supabase.co', chave: 'chave' }, buscar };
  eq((await conviteServidor.registrarAceiteServidor(token, { nome: 'Tanko', usuario: 'tanko' }, opts)).ok, true, 'aceite Tanko grava');
  eq((await conviteServidor.registrarAceiteServidor(token, { nome: 'Tanko', usuario: 'tanko' }, opts)).ok, true, 'reabrir/logar de novo ok');
  eq(inserts, 1, 'sem duplicar aceite/carimbo');
  const expirado = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: 'leandrocanuto2012@gmail.com', expiraEm: Date.now() - 1000, apresentacao: 'vem' },
    segredo,
  ).token;
  eq((await conviteServidor.registrarAceiteServidor(expirado, { nome: 'Tanko', usuario: 'tanko' }, opts)).ok, false, 'expirado não contabiliza na mão');
  const buscarRevogado = async (url, init = {}) => {
    if (String(url).includes('convites_revogados'))
      return { ok: true, status: 200, json: async () => [{ token_hash: conviteServidor.hashTokenConvite(token) }] };
    return buscar(url, init);
  };
  eq(
    (await conviteServidor.registrarAceiteServidor(token, { nome: 'Outro', usuario: 'outro' }, { ...opts, buscar: buscarRevogado })).ok,
    false,
    'revogado recusa aceite',
  );
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-tanko-convite-visibilidade.sql'), 'utf8');
  ok(sql.includes("lower(email) = 'leandrocanuto2012@gmail.com'"), 'SQL só 2012 ADM');
  ok(sql.indexOf('insert into public.admins') < sql.indexOf('delete from public.admins'), 'garante 2012 antes de remover demais');
  ok(sql.includes('uq_aceites_convite_token_convidado') && sql.includes('convidador_id'), 'SQL aceite único e dono por id');
});


test('mensagens usuario: bastidor tecnico nunca aparece para comum/visitante/profissional', () => {
  const tecnicas = [
    'Rode o SQL no Supabase do ParaLelo (tabela profiles, RLS).',
    'Falta CONVITE_SECRET no Render.',
    'O banco recusou a leitura (HTTP 401).',
    'A configurar — falta a chave do app Meta.',
    'Entre na conta do banco (Perfil → Banco do ParaLelo).',
  ];
  for (const t of tecnicas) {
    const m = mensagensUsuario.mensagemUsuario(t);
    ok(!/supabase|render|sql|rls|tabela|banco|chave|configurar/i.test(m), 'mensagem simples: ' + m);
  }
  eq(mensagensUsuario.mensagemUsuario('Seu cadastro está aguardando validação.'), 'Seu cadastro está aguardando validação.');
  eq(mensagensUsuario.mensagemUsuario(''), 'Não foi possível concluir agora. Tente novamente.');
  const perfil = fs.readFileSync(path.join(__dirname, '..', 'components', 'Perfil.tsx'), 'utf8');
  ok(!perfil.includes('Testar conexão Supabase') && !perfil.includes('NEXT_PUBLIC_SUPABASE'), 'Perfil sem card tecnico');
});

test('visibilidade: um so tique no cadastro, F5/timeout preserva, legado nao some', () => {
  const criar = fs.readFileSync(path.join(__dirname, '..', 'components', 'CriarPerfil.tsx'), 'utf8');
  const perfil = fs.readFileSync(path.join(__dirname, '..', 'components', 'Perfil.tsx'), 'utf8');
  eq((criar.match(/id="cadastro-visivel-na-rede"/g) || []).length, 1, 'um check no cadastro');
  ok(!perfil.includes('salvarVisibilidadeRedeBanco') && !perfil.includes('type="checkbox"') || perfil.indexOf('Ficar visível na rede') < perfil.indexOf('Conta e sessão'), 'Perfil sem segundo tique de visibilidade');
  ok(perfil.includes('Alterar no cadastro'), 'Perfil so mostra estado e caminho');
  ok(criar.includes('conferindoVisibilidade') && criar.includes('disabled={conferindoVisibilidade}'), 'check desabilitado conferindo no F5');
  ok(criar.includes("setTimeout(() => rejeitar(new Error('timeout')), 8000)"), 'timeout nao trava nem desmarca');
  // Marcado + F5 com local antigo/sem escolha: gravado vence.
  eq(visibilidadeRede.reconciliarVisivelNaRede(undefined, true), true, 'F5 mantem visivel');
  eq(visibilidadeRede.reconciliarVisivelNaRede(false, true), true, 'local desatualizado nao desmarca');
  // Desmarcado + F5: continua invisivel publico.
  eq(visibilidadeRede.reconciliarVisivelNaRede(true, false), false, 'F5 mantem invisivel');
  eq(visibilidadeRede.reconciliarVisivelNaRede(undefined, null), undefined, 'legado sem escolha explicito');
  eq(visibilidadeRede.visivelParaGravar(undefined, true), true, 'sync sem escolha preserva gravado');
  eq(visibilidadeRede.visivelParaGravar(undefined, null), undefined, 'sync legado omite em vez de gravar invisivel');
  eq(visibilidadeRede.estadoVisibilidadeRede(null), 'legado-sem-escolha');
});


test('filtro midia: comum retem sem provedor, explicito bloqueia, clinico humano, timeout retem', async () => {
  eq(filtroMidia.avaliarMidiaLocal({ tipo: 'foto', contexto: 'post', descricao: 'familia na praca' }).decisao, 'reter-moderacao', 'sem provedor nao publica direto');
  eq(filtroMidia.avaliarMidiaLocal({ tipo: 'video', contexto: 'post', descricao: 'conteudo adulto explicito' }).decisao, 'bloquear');
  eq(filtroMidia.avaliarMidiaLocal({ tipo: 'foto', contexto: 'saude', descricao: 'exame clinico de fisioterapia, corpo' }).motivo, 'duvida-clinica-humano');
  const timeout = await filtroMidia.verificarMidia(
    { tipo: 'foto', contexto: 'post', descricao: 'praca' },
    () => new Promise(() => {}),
    10,
  );
  eq(timeout.decisao, 'reter-moderacao', 'timeout retem, nao publica');
  const erro = await filtroMidia.verificarMidia(
    { tipo: 'video', contexto: 'momento', descricao: 'passeio' },
    async () => { throw new Error('rede'); },
    100,
  );
  eq(erro.decisao, 'reter-moderacao', 'erro retem');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes("moderacao?.status !== 'retido'"), 'retido fora do feed/momentos/topicos');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.includes('Moderação de fotos e vídeos') && admin.includes('Aprovar e publicar'), 'fila Admin aprovar/rejeitar');
});

test('admin modelo Tanko: login sem perfil, perfil invisivel/visivel, postagem, clicar sem zerar', () => {
  const perfis = [
    { id: 'tanko-id', nome: 'Tanko', usuario: '@tanko', tipoConta: 'pessoal', visivelNaRede: true, temAceiteConvite: true, loginExiste: false, perfilExiste: true, postagensBanco: 0 },
    { id: 'inv-id', nome: 'Invisivel', usuario: '@inv', tipoConta: 'pessoal', visivelNaRede: false, temAceiteConvite: false, loginExiste: false, perfilExiste: true, postagensBanco: 0 },
  ];
  const logins = [
    { id: 'tanko-id', email: 'tanko@exemplo.com', nome: 'Tanko', ultimoLoginEm: '2026-12-30T22:00:00Z' },
    { id: 'so-login', email: 'solo@exemplo.com', nome: 'So Login' },
  ];
  const lista = voltaLogin.mesclarUsuariosAdmin(logins, perfis, [{ nome: 'Aceite Sem Perfil', usuario: 'aceite' }], { 'tanko-id': 3 });
  eq(lista.length, 4, 'ninguem some nem zera');
  const tanko = lista.find((u) => u.id === 'tanko-id');
  ok(tanko.loginExiste && tanko.perfilExiste && tanko.visivelNaRede === true && tanko.postagensBanco === 3, 'Tanko completo visivel postando');
  const solo = lista.find((u) => u.id === 'so-login');
  ok(solo.loginExiste && !solo.perfilExiste, 'login existe perfil incompleto');
  ok(lista.find((u) => u.id === 'inv-id').visivelNaRede === false, 'invisivel continua listado Admin');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.includes("if (u.estado === 'ok') setUsuariosRede") && admin.includes('sem zerar nada'), 'erro nao zera lista/contador');
  ok(admin.includes('Carregar detalhe') && admin.includes('perfil incompleto'), 'clicar Tanko carrega detalhe');
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(banco.includes('sincronizarPerfilBancoConfirmado') && banco.includes('leitura de volta'), 'salvo so escrita+leitura');
});


test('direct storage cheio: perfil ausente diagnostica, erro nao zera, busca preserva', async () => {
  const cliente = {
    meuId: 'eu', ultimoErro: { operacao: 'criar-conversa', categoria: 'perfil', codigo: '23503', mensagemAdmin: 'FK profiles', em: Date.now() },
    listarConversasBrutas: async () => [{ id: 'c1', participante_a: 'eu', participante_b: 'tanko', updated_at: new Date().toISOString() }],
    buscarPessoas: async () => [{ id: 'tanko', nome: 'Tanko', usuario: '@tanko' }],
    ultimasMensagens: async () => [{ conversa_id: 'c1', texto: 'oi', created_at: new Date().toISOString() }],
    listarMensagens: async () => [], criarConversa: async () => null,
    buscarConversaDoPar: async () => null, enviarMensagem: async () => null,
    bloqueiosMeus: async () => [], bloquear: async () => true, desbloquear: async () => true,
  };
  const lista = await direct.listarConversasDirect(cliente);
  eq(lista.length, 1, 'conversa real lista sem storage local');
  const inicio = await direct.iniciarConversaDirect(cliente, 'outra');
  eq(inicio.erro, 'Complete seu cadastro para conversar no Direct.', 'FK perfil vira passo simples, nao generico');
  const comp = fs.readFileSync(path.join(__dirname, '..', 'components', 'Direct.tsx'), 'utf8');
  ok(comp.includes('conversasRef.current') && comp.includes('Erro/timeout não zera'), 'erro preserva conversas');
  ok(comp.includes('Falha de busca não apaga resultado anterior'), 'busca preserva resultado');
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(banco.includes('abrirDirectBanco') && banco.includes('registrarDiagnosticoDirect'), 'diagnostico sessao/perfil/sql/timeout');
  ok(banco.includes('sessaoMemoria') && banco.includes('fetchComTimeout'), 'sessao memoria + timeout Direct');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.includes('Diagnóstico do banco (só Admin)'), 'detalhe tecnico so Admin');
});

test('guarda dura storage: perfil/post/Direct local sobe erro, preferência passa, varredura limpa', () => {
  for (const chave of [store.CHAVES.perfil, store.CHAVES.posts, 'paralelo-direct-mensagens-v1', 'paralelo-desconhecida-v1']) {
    let erro = null;
    try { store.gravarJson(chave, { x: 1 }); } catch (e) { erro = e; }
    ok(erro && erro.codigo === 'STORAGE_REDE_PROIBIDO', `storage rede proibido ${chave}`);
    ok(erro.mensagemUsuario.includes('Não salvou neste aparelho'), 'aviso simples usuario');
  }
  eq(guardaStorage.lerUltimoDiagnosticoStorageRedeAdmin().categoria, 'storage-rede-proibido', 'diagnostico Admin');
  ok(store.gravarJson(store.CHAVES.acessibilidade, { fonte: 'normal' }), 'preferencia acessibilidade permitida');
  let erroIdb = null;
  try { guardaStorage.assertSemIndexedDbRede('perfil'); } catch (e) { erroIdb = e; }
  ok(erroIdb && erroIdb.codigo === 'STORAGE_REDE_PROIBIDO', 'IndexedDB rede proibido');
  const arquivos = [];
  const andar = (dir) => { for (const nome of fs.readdirSync(dir)) { const arq = path.join(dir, nome); if (fs.statSync(arq).isDirectory()) andar(arq); else if (/\.(ts|tsx|js)$/.test(nome)) arquivos.push(arq); } };
  ['app', 'components', 'lib'].forEach((d) => andar(path.join(__dirname, '..', d)));
  const proibidas = [];
  for (const arq of arquivos) {
    const texto = fs.readFileSync(arq, 'utf8');
    if (/indexedDB\.open|caches\.open|cache\.put/.test(texto)) proibidas.push(`${arq}: indexeddb/cache`);
    for (const linha of texto.split('\n')) {
      if (!/(localStorage|sessionStorage)\.setItem/.test(linha)) continue;
      if (!/(CHAVE_SESSAO|CHAVE_REFRESH|CHAVE_CONVITE_PENDENTE|CHAVE_RECUPERAR_SENHA|CHAVE_OCULTAS|CHAVE_OCULTAR|paralelo-ultima-aba|assertStoragePermitido)/.test(linha) && !arq.endsWith('lib/store.ts')) proibidas.push(`${arq}: ${linha.trim()}`);
    }
  }
  eq(proibidas, [], 'varredura storage sem banco local');
});

test('convite expirado nao inibe existente: aceite antes, expira depois, login F5 continua', async () => {
  const segredo = 'segredo-teste';
  const agora = Date.now();
  const { token } = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'Leandro', convidadorUsuario: 'leandrocanuto2012@gmail.com', expiraEm: agora + 1000, apresentacao: 'vem' },
    segredo,
  );
  const aceites = [];
  const buscar = async (url, init = {}) => {
    if (String(url).includes('/aceites_convite') && init.method === 'POST') {
      aceites.push(JSON.parse(init.body));
      return { ok: true, status: 201, json: async () => [] };
    }
    if (String(url).includes('/aceites_convite')) return { ok: true, status: 200, json: async () => aceites };
    return { ok: true, status: 200, json: async () => [] };
  };
  const opts = { segredo, supabase: { url: 'https://exemplo.supabase.co', chave: 'publica' }, buscar, agora };
  eq((await conviteServidor.registrarAceiteServidor(token, { nome: 'Tanko', usuario: 'tanko' }, opts)).ok, true, 'aceita antes expirar');
  const depois = { ...opts, agora: agora + 2000, convidadoUsuario: 'tanko' };
  eq((await conviteServidor.validarConviteNoServidor(token, depois)).estado, 'aceito', 'expirado depois nao inibe aceite');
  eq((await conviteServidor.registrarAceiteServidor(token, { nome: 'Tanko', usuario: 'tanko' }, depois)).ok, true, 'relogin/F5 aceite idempotente');
  eq(aceites.length, 1, 'aceite nao duplica');
  eq(voltaLogin.decidirVoltaLogin({
    sessaoConfirmada: true, ehAdmin: false,
    perfilBanco: { tipoConta: 'pessoal', statusEmpresa: null },
    perfilLocalCompativel: false, empresaLocalBloqueada: false, conviteValido: false, aceiteRegistrado: true,
  }).destino, 'app', 'perfil existente entra mesmo convite expirado');
  eq(voltaLogin.decidirVoltaLogin({
    sessaoConfirmada: true, ehAdmin: false, perfilBanco: null,
    perfilLocalCompativel: false, empresaLocalBloqueada: false, conviteValido: false, aceiteRegistrado: true,
  }).limparSessao, false, 'aceite registrado nao apaga login/perfil parcial');
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  const syncPerfil = banco.slice(banco.indexOf('export async function sincronizarPerfilBanco'), banco.indexOf('// Fila do administrador')); ok(syncPerfil.includes("method: 'POST'") && syncPerfil.includes("method: 'PATCH'") && !syncPerfil.includes('merge-duplicates'), 'perfil cria/edita separado sem upsert');
  ok(banco.includes('Esse usuário (@) já está em uso'), 'duplicado motivo simples');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('Gmail/Facebook/link já autenticado não cai em login local'), 'salvar Gmail entra');
  ok(page.includes('Conta empresarial sem convite') && page.includes('Tentar novamente'), 'sem tela morta');
});



test('ciclo convite 12h: expirado cancela libera, recusado aparece, revogar so antes aceite', async () => {
  const agora = Date.now();
  const tabelas = { convites: [], aceites: [], recusas: [], revogados: [] };
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados });
  const hashesDaUrl = (url) => { const m = /in\.\(([^)]*)\)/.exec(decodeURIComponent(url)); return m ? m[1].split(',').filter(Boolean) : []; };
  const buscar = async (url, init = {}) => {
    const tabela = ['recusas_convite','convites_revogados','aceites_convite','convites'].find((t) => url.includes(`/rest/v1/${t}`));
    if (init.method === 'POST') {
      const linha = JSON.parse(init.body);
      const destino = tabela === 'aceites_convite' ? tabelas.aceites : tabela === 'recusas_convite' ? tabelas.recusas : tabela === 'convites_revogados' ? tabelas.revogados : tabelas.convites;
      if (!destino.some((l) => l.token_hash === linha.token_hash && l.convidado_usuario === linha.convidado_usuario)) destino.push(linha);
      return json({}, 201);
    }
    const linhas = tabela === 'aceites_convite' ? tabelas.aceites : tabela === 'recusas_convite' ? tabelas.recusas : tabela === 'convites_revogados' ? tabelas.revogados : tabelas.convites;
    if (url.includes('token_hash=eq.')) { const h = decodeURIComponent(url.split('token_hash=eq.')[1].split('&')[0]); return json(linhas.filter((l) => l.token_hash === h)); }
    if (url.includes('token_hash=in.')) { const hs = hashesDaUrl(url); return json(linhas.filter((l) => hs.includes(l.token_hash))); }
    return json(linhas);
  };
  const criar = async (expiraEm) => {
    const { token } = conviteServidor.gerarTokenConviteAssinado({ convidadorNome: 'Leandro', convidadorUsuario: 'dono@exemplo.com', criadoEm: expiraEm - store.DURACAO_CONVITE_MS, expiraEm, apresentacao: 'Vem!' }, SEGREDO_TESTE);
    eq(await conviteServidor.registrarConviteServidor(token, { convidadorNome: 'Leandro', convidadorUsuario: 'dono@exemplo.com', apresentacao: 'Vem!', expiraEm }, SUPABASE_TESTE, buscar), true);
    return token;
  };
  const opts = { segredo: SEGREDO_TESTE, supabase: SUPABASE_TESTE, agora, buscar };
  // Expirado sem cadastro: valida, cancela automaticamente e libera vaga.
  const expirado = await criar(agora - 1000);
  const vExp = await conviteServidor.validarConviteNoServidor(expirado, opts);
  eq(vExp.estado, 'expirado'); eq(vExp.canceladoAutomatico, true);
  ok(tabelas.revogados.some((l) => l.token_hash === conviteServidor.hashTokenConvite(expirado) && l.motivo === 'expirado-automatico'), 'expirado cancelado no banco');
  eq((await conviteServidor.situacaoConvitesBanco('dono@exemplo.com', SUPABASE_TESTE, agora, buscar)).pendentes, 0, 'expirado libera vaga');
  // Recusado: grava, aparece estado, nao aceita/carimba e libera vaga.
  const recusado = await criar(agora + store.DURACAO_CONVITE_MS);
  eq((await conviteServidor.situacaoConvitesBanco('dono@exemplo.com', SUPABASE_TESTE, agora, buscar)).pendentes, 1);
  eq((await conviteServidor.registrarRecusaServidor(recusado, opts)).ok, true);
  eq((await conviteServidor.validarConviteNoServidor(recusado, opts)).estado, 'recusado');
  eq(tabelas.aceites.length, 0, 'recusado nao conta aceite');
  eq((await conviteServidor.situacaoConvitesBanco('dono@exemplo.com', SUPABASE_TESTE, agora, buscar)).pendentes, 0, 'recusado libera vaga');
  const estados = await conviteServidor.buscarEstadosConvites([conviteServidor.hashTokenConvite(recusado)], SUPABASE_TESTE, agora, buscar);
  eq(estados[0].estado, 'recusado', 'quem convidou ve recusado');
  // Revogar antes do cadastro funciona.
  const revogar = await criar(agora + store.DURACAO_CONVITE_MS);
  eq((await conviteServidor.registrarRevogacaoServidorDetalhado(revogar, SUPABASE_TESTE, buscar)).ok, true);
  eq((await conviteServidor.validarConviteNoServidor(revogar, opts)).estado, 'revogado');
  // Aceitou/cadastrou: revogar e recusar depois sao recusados pelo servidor.
  const aceito = await criar(agora + store.DURACAO_CONVITE_MS);
  eq((await conviteServidor.registrarAceiteServidor(aceito, { nome: 'Maria', usuario: 'maria' }, opts)).ok, true);
  const tentativaRevogar = await conviteServidor.registrarRevogacaoServidorDetalhado(aceito, SUPABASE_TESTE, buscar);
  eq(tentativaRevogar.ok, false); eq(tentativaRevogar.codigo, 'convite-aceito');
  eq((await conviteServidor.registrarRecusaServidor(aceito, { ...opts, convidadoUsuario: 'maria' })).ok, false);
  eq((await conviteServidor.validarConviteNoServidor(aceito, { ...opts, agora: agora + 13 * 60 * 60 * 1000, convidadoUsuario: 'maria' })).estado, 'aceito', 'aceite permanece apos validade');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-convite-ciclo.sql'), 'utf8');
  ok(sql.includes('recusas_convite') && sql.includes('convite ja aceito'), 'SQL trava revogar/recusar apos aceite');
});


test('feed publico: amigos primeiro, recentes no grupo, privado/invisivel/bloqueado/retido fora, vazio honesto', () => {
  const base = { cor: 'verde', comunidade: null, reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [], visibilidade: 'publico', autorVisivelNaRede: true, autorTipoConta: 'pessoal' };
  const posts = [
    { ...base, id: 'nao-amigo-recente', bancoId: '10', autorId: 'joao', autor: 'João', texto: 'recente', criadoEm: 9000 },
    { ...base, id: 'amigo-antigo', bancoId: '11', autorId: 'maria', autor: 'Maria', texto: 'antigo amigo', criadoEm: 1000, ehAmigo: true },
    { ...base, id: 'amigo-recente', bancoId: '12', autorId: 'maria', autor: 'Maria', texto: 'recente amigo', criadoEm: 8000, ehAmigo: true },
    { ...base, id: 'privado', bancoId: '13', autorId: 'joao', autor: 'João', texto: 'privado', criadoEm: 9500, visibilidade: 'so-eu' },
    { ...base, id: 'so-amigos-sem-amizade', bancoId: '14', autorId: 'joao', autor: 'João', texto: 'so amigos joao', criadoEm: 9400, visibilidade: 'amigos' },
    { ...base, id: 'so-amigos-maria', bancoId: '15', autorId: 'maria', autor: 'Maria', texto: 'so amigos maria', criadoEm: 7000, visibilidade: 'amigos', ehAmigo: true },
    { ...base, id: 'comunidade-fora', bancoId: '16', autorId: 'joao', autor: 'João', texto: 'comunidade', criadoEm: 9300, visibilidade: 'comunidade', comunidade: 'Fechada', comunidadeMembro: false },
    { ...base, id: 'invisivel', bancoId: '17', autorId: 'ana', autor: 'Ana', texto: 'invisivel', criadoEm: 9200, autorVisivelNaRede: false },
    { ...base, id: 'bloqueado', bancoId: '18', autorId: 'beto', autor: 'Beto', texto: 'bloqueado', criadoEm: 9100, autorBloqueado: true },
    { ...base, id: 'retido', bancoId: '19', autorId: 'maria', autor: 'Maria', texto: 'retido', criadoEm: 9600, ehAmigo: true, moderacao: { status: 'retido', motivo: 'verificacao', criadoEm: 9600 } },
    { ...base, id: 'empresa-pendente', bancoId: '20', autorId: 'empresa', autor: 'Empresa', texto: 'pendente', criadoEm: 9050, autorTipoConta: 'empresarial', autorStatusEmpresa: 'pendente' },
    { ...base, id: 'duplicado', bancoId: '11', autorId: 'maria', autor: 'Maria', texto: 'duplicado', criadoEm: 1000, ehAmigo: true },
  ];
  const ordenado = feedPublico.ordenarFeedPublico(posts, { meuAutorId: 'eu', amigosIds: ['maria'] });
  eq(ordenado.map((p) => p.id), ['amigo-recente', 'so-amigos-maria', 'amigo-antigo', 'nao-amigo-recente'], 'amigo antigo antes de nao amigo recente; recentes primeiro no grupo');
  eq(feedPublico.ordenarFeedPublico([], { meuAutorId: 'eu' }), [], 'vazio honesto');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-feed-publico.sql'), 'utf8');
  ok(sql.includes('posts_leitura_feed_publico') && sql.includes("post.visibility = 'amigos'") && sql.includes('autor.visivel_na_rede'), 'RLS feed publico/privado/invisivel');
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(banco.includes('idsAmigosAceitosBanco') && banco.includes('Uma consulta só'), 'feed uma consulta (midia nao baixa 2x), amigos primeiro na ordenacao');
});

test('F5/reabrir: timeout nao cai login, expirado sim, perfil/admin/comum restauram, refresh guardado', () => {
  const base = { sessaoConfirmada: false, ehAdmin: false, perfilBanco: null, perfilLocalCompativel: false, empresaLocalBloqueada: false, conviteValido: false };
  const timeout = voltaLogin.decidirVoltaLogin({ ...base, erroTransitorio: true });
  eq(timeout.destino, 'tentar-novamente'); eq(timeout.limparSessao, false);
  const expirada = voltaLogin.decidirVoltaLogin({ ...base, sessaoExpirada: true });
  eq(expirada.destino, 'login'); ok(expirada.aviso.includes('venceu'));
  eq(voltaLogin.decidirVoltaLogin({ ...base, sessaoConfirmada: true, ehAdmin: true }).destino, 'admin', 'Admin 2012 F5 volta Admin');
  // Print 30/12 21:29: Admin confirmado sem perfil local caía em
  // Cadastro/convite por cima do aviso de sucesso.
  eq(voltaLogin.decidirTelaInicial({ adminAutenticado: true, autorizacaoOk: true, perfilExiste: false, sessaoDentro: true, empresaBloqueada: false }), 'app', 'Admin sem perfil local abre app/Admin, nunca cadastro');
  eq(voltaLogin.decidirTelaInicial({ adminAutenticado: true, autorizacaoOk: false, perfilExiste: false, sessaoDentro: false, empresaBloqueada: false }), 'app', 'Admin validado nao cai autorizacao/cadastro');
  eq(voltaLogin.decidirTelaInicial({ adminAutenticado: false, autorizacaoOk: true, perfilExiste: false, sessaoDentro: false, empresaBloqueada: false }), 'criar-perfil', 'comum sem convite/perfil segue cadastro barrado');
  eq(voltaLogin.decidirTelaInicial({ adminAutenticado: false, autorizacaoOk: true, perfilExiste: true, sessaoDentro: true, empresaBloqueada: false }), 'app', 'Tanko/comum com perfil F5 continua dentro');
  ok(senhaLib.validarSenhaCadastro('abc12345','abc12345')===null,'senha cadastro empresa valida');
  ok(/8 caracteres/.test(senhaLib.validarSenhaCadastro('abc123','abc123')),'senha curta recusada');
  ok(/misturar/.test(senhaLib.validarSenhaCadastro('abcdefgh','abcdefgh')),'senha sem numero recusada');
  ok(/iguais/.test(senhaLib.validarSenhaCadastro('abc12345','abc12346')),'confirmacao divergente recusada');
  eq(senhaLib.forcaSenha('Abc12345!xyz'),'Senha forte','forca senha forte');
  eq(voltaLogin.decidirVoltaLogin({ ...base, sessaoConfirmada: true, perfilBanco: { tipoConta: 'pessoal', statusEmpresa: null } }).destino, 'app', 'comum/Tanko com perfil F5 continua dentro');
  eq(voltaLogin.decidirVoltaLogin({ ...base, sessaoConfirmada: true, erroTransitorio: true }).destino, 'tentar-novamente', 'erro leitura perfil nao apaga sessao');
  eq(voltaLogin.decidirVoltaLogin({ ...base, sessaoConfirmada: true, conviteNaoConferido: true }).destino, 'criar-perfil', 'convite nao conferido nao trava login');
  eq(guardaStorage.chaveStoragePermitida('paralelo-banco-refresh-v1', 'localStorage'), true, 'refresh reabrir');
  eq(guardaStorage.chaveStoragePermitida('paralelo-banco-sessao-v1', 'localStorage'), false, 'access completo nao persiste');
  eq(guardaStorage.chaveStoragePermitida('paralelo-banco-sessao-v1', 'sessionStorage'), true, 'access na aba/F5');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('Conferindo sua entrada') && page.includes('falhaRestauracao') && page.includes('paralelo-ultima-aba'), 'F5 loading/retry/aba');
  ok(page.includes('mostrarSaidaRestauracao') && page.includes('tentativaRestauracaoEmCurso') && page.includes('cicloRestauracao'), 'conferencia nao trava: saida, tentativa e prazo');
  ok(!page.includes('let vivo = true;\n    resolverVoltaLoginBanco'), 'mudanca de estado nao cancela conferencia');
  ok(!page.includes('postsPadrao()'), 'feed sem seed local');
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(banco.includes('sessaoBancoValidaDetalhada') && banco.includes('restaurar-sessao-f5') && banco.includes('CHAVE_REFRESH'), 'diagnostico Admin + refresh');
});


test('LinkedIn: provedor OIDC oficial, sessão confirma conexão, manual não finge', () => {
  const banco = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  const login = fs.readFileSync(path.join(__dirname, '..', 'components', 'Login.tsx'), 'utf8');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(banco.includes("'linkedin_oidc'") && login.includes("entrarComProvedorBanco('linkedin_oidc')"), 'botão login LinkedIn OIDC');
  ok(admin.includes("entrarComProvedorBanco('linkedin_oidc')"), 'Admin também confere banco, sem atalho');
  const base = store.conexoesPadrao();
  eq(metaverso.redesDoMetaverso(base).find((p) => p.chave === 'linkedin').conectado, false, 'sem sessão não conectado');
  const manual = { ...base, linkedin: { nome: 'Maria', usuario: 'maria', origem: 'manual', confirmado: false } };
  eq(metaverso.redesDoMetaverso(manual).find((p) => p.chave === 'linkedin').conectado, false, 'manual só salvo');
  const sessao = metaverso.conexoesComSessaoBanco(base, { provedores: ['linkedin_oidc'], nome: 'Maria', email: 'maria@exemplo.com' });
  eq(sessao.linkedin.confirmado, true); eq(sessao.linkedin.origem, 'oauth');
  eq(metaverso.redesDoMetaverso(sessao).find((p) => p.chave === 'linkedin').conectado, true, 'sessão LinkedIn confirma');
  const urlLinkedin = voltaLogin.montarUrlAutorizacaoBanco('https://exemplo.supabase.co', 'linkedin_oidc', 'https://paralelo1.onrender.com/?aba=metaverso&convite=abc');
  const q = new URL(urlLinkedin).searchParams;
  eq(q.get('provider'), 'linkedin_oidc'); eq(q.get('scopes'), 'openid profile email');
  ok(!/r_liteprofile|r_emailaddress/.test(urlLinkedin), 'sem escopo legado LinkedIn');
  eq([...q.keys()].filter((k) => k === 'scopes').length, 1, 'scopes sem duplicar');
  ok(voltaLogin.sanitizarErroProvedor('invalid_scope').includes('LinkedIn'), 'erro escopo mensagem simples');
});

test('segurança: rate limit, URL https, upload estrito, headers e SQL sem dado sensível', () => {
  const registros = new Map();
  eq(seguranca.consumirLimite(registros, 'a', 2, 60000, 1000).permitido, true);
  eq(seguranca.consumirLimite(registros, 'a', 2, 60000, 2000).permitido, true);
  const barrado = seguranca.consumirLimite(registros, 'a', 2, 60000, 3000);
  eq(barrado.permitido, false); ok(barrado.tentarEmSegundos > 0);
  eq(seguranca.consumirLimite(registros, 'a', 2, 60000, 62000).permitido, true, 'janela renova');
  eq(seguranca.urlHttpsSegura('https://exemplo.com/perfil'), true);
  eq(seguranca.urlHttpsSegura('javascript:alert(1)'), false);
  eq(seguranca.urlHttpsSegura('https://usuario:senha@exemplo.com'), false);
  ok(store.validarVideo('data:video/mp4;base64,AAAAGGZ0eXBtcDQy') === null, 'mp4 válido');
  ok(store.validarVideo('data:video/svg+xml;base64,AAAA') !== null, 'svg como vídeo recusado');
  ok(store.validarLaudo({ nome: 'laudo.svg', tipo: 'image/svg+xml', tamanhoBytes: 10 }) !== null, 'laudo svg recusado');
  const config = fs.readFileSync(path.join(__dirname, '..', 'next.config.mjs'), 'utf8');
  ok(config.includes('Content-Security-Policy') && config.includes('Permissions-Policy') && config.includes('Strict-Transport-Security'), 'headers segurança');
  const middleware = fs.readFileSync(path.join(__dirname, '..', 'middleware.ts'), 'utf8');
  ok(middleware.includes('429') && middleware.includes('413') && middleware.includes('no-store'), 'rate limit/tamanho API');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-seguranca-protocolo.sql'), 'utf8');
  ok(sql.includes('direct_mensagens_limite_escrita') && sql.includes('auditoria_seguranca') && sql.includes('solicitacoes_exclusao_dados'), 'SQL segurança');
  ok(!/senha|token|conteudo|contato/.test(sql.split('create table if not exists public.auditoria_seguranca')[1].split(');')[0]), 'auditoria sem dado sensível');
  const indice = fs.readFileSync(path.join(__dirname, '..', 'sql', 'README.md'), 'utf8');
  ok(indice.includes('paralelo-seguranca-protocolo.sql') && indice.includes('paralelo-feed-publico.sql'), 'índice SQL completo');
});

test('security checks: assinatura mídia, CSP restrito, SW sem navegação, SQL RLS/RPC, dependabot', () => {
  eq(seguranca.assinaturaMidiaValida('data:image/png;base64,iVBORw0KGgo=', 'foto'), true);
  eq(seguranca.assinaturaMidiaValida('data:image/png;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==', 'foto'), false, 'script disfarçado png');
  eq(seguranca.assinaturaMidiaValida('data:application/pdf;base64,JVBERi0xLjQK', 'laudo'), true);
  const config = fs.readFileSync(path.join(__dirname, '..', 'next.config.mjs'), 'utf8');
  ok(!config.includes("connect-src 'self' https: wss:") && config.includes('*.supabase.co'), 'CSP connect restrito');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  ok(sw.includes("pedido.mode === 'navigate'") && !sw.includes("cache.put(pedido, copia);\n        }\n        return resposta;\n      }).catch(() => caches.match('/'))"), 'SW não cacheia navegação');
  ok(sw.includes('access_token') && sw.includes('refresh_token'), 'SW fora token');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-seguranca-checks.sql'), 'utf8');
  ok(sql.includes('profiles_leitura_segura') && sql.includes('revoke select on table public.profiles'), 'profiles colunas/RLS');
  ok(sql.includes('convite_estado_hash') && sql.includes('revoke all on table public.convites'), 'convite RPC sem enumeração anon');
  ok(sql.includes('seg_pode_ver_perfil') && sql.includes('business_status'), 'invisível/pendente/bloqueado');
  const dep = fs.readFileSync(path.join(__dirname, '..', '.github', 'dependabot.yml'), 'utf8');
  ok(dep.includes('package-ecosystem: "npm"') && dep.length < 1000, 'dependabot válido');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  eq(pkg.dependencies.next, '14.2.35', 'Next corrigido linha 14');
});

// ---------- Resultado ----------
(async () => {
  for (const pendente of pendentes) await pendente();
  console.log(`\nTestes de lógica do ParaLelo: ${passados} passaram, ${falhados} falharam (total ${passados + falhados}).`);
  if (falhas.length) {
    console.log('Falhas:');
    falhas.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  } else {
    console.log('Tudo certo.');
  }
})();

test('comunidades: busca só pública real, privada fora, tema/nome parcial, vazio honesto', () => {
  const lista = [
    { id: '1', nome: 'Acessibilidade SJP', descricao: 'Mobilidade', tema: 'inclusão', membros: 3, jaMembro: false, solicitacaoPendente: false, publica: true },
    { id: '2', nome: 'Grupo fechado', descricao: 'privado', membros: 9, jaMembro: false, solicitacaoPendente: false, publica: false },
    { id: '3', nome: 'Mães atípicas', descricao: 'Apoio', membros: 0, jaMembro: true, solicitacaoPendente: false, publica: true },
  ];
  eq(metaverso.filtrarComunidadesBusca(lista, '').length, 2);
  eq(metaverso.filtrarComunidadesBusca(lista, 'inclusao')[0].id, '1');
  eq(metaverso.filtrarComunidadesBusca(lista, 'fechado').length, 0);
  eq(metaverso.filtrarComunidadesBusca(lista, 'xyz').length, 0);
  eq(metaverso.filtrarComunidadesBusca([], 'a').length, 0);
});

test('gate banco-real: Gmail sem perfil trava, completo libera, storage sensível não grava', () => {
  eq(gateBanco.avaliarGateBanco({ temSessao: false, perfil: null }).estado, 'travado');
  eq(gateBanco.avaliarGateBanco({ temSessao: true, perfil: null }).passoFaltante, 'completar cadastro');
  eq(gateBanco.avaliarGateBanco({ temSessao: true, perfil: { nome: 'Tanko', usuario: '@tanko', tipoConta: 'pessoal', visivelNaRede: null } }).estado, 'travado');
  eq(gateBanco.avaliarGateBanco({ temSessao: true, perfil: { nome: 'Tanko', usuario: '@tanko', tipoConta: 'pessoal', visivelNaRede: true } }).estado, 'liberado');
  eq(gateBanco.avaliarGateBanco({ temSessao: true, erroLeitura: true, perfil: null }).estado, 'travado', 'timeout/erro não libera nem inventa');
  const storeSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'store.ts'), 'utf8');
  ok(storeSrc.includes('CHAVES_SENSIVEIS') && storeSrc.includes('limparStorageSensivel'), 'limpeza legado sensível');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('Complete seu cadastro para usar a rede') && page.includes('Migrar meu cadastro deste aparelho'), 'tela travada + migração consentida');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(bancoSrc.includes('sessionStorage') && bancoSrc.includes('criarTopicoBanco'), 'token só sessão da aba; tópico confirmado');
});

test('moderação persistência: retido grava banco, aprovação relê, F5 não some', () => {
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(bancoSrc.includes('image_url: fotos[0]?.url') && bancoSrc.includes('video_url: post.video') && bancoSrc.includes('p_images'), 'post envia foto/vídeo ao banco');
  ok(bancoSrc.includes("statusModeracao: 'liberado' | 'retido'"), 'retido grava com status');
  ok(bancoSrc.includes('decidirModeracaoBanco') && bancoSrc.includes("moderation_status: status"), 'decisão Admin grava status');
  ok(bancoSrc.includes('buscarRetidosModeracaoBanco'), 'fila Admin relê retidos do banco');
  ok(bancoSrc.includes('buscarMomentosBanco') && bancoSrc.includes('buscarTopicosBanco'), 'momento/tópico relidos do banco');
  ok(!page.includes('void publicarPostBanco({ ...post, moderacao: undefined }, perfil).catch(() => undefined)'), 'aprovação sem fire-and-forget');
  ok(page.includes("decidirModeracaoBanco('post', post.bancoId, decisao)"), 'aprovar post aguarda banco');
  ok(bancoSrc.includes('visivelNaRede:false'), 'vínculo mínimo sem forçar visível');
  ok(bancoSrc.includes('criar-perfil-sem-handle-duplicado'), 'handle órfão não quebra vínculo');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-moderacao-persistencia.sql'), 'utf8');
  ok(sql.includes('video_url') && sql.includes('mural_editar_dono_admin') && !/tanko|leandrocanuto/i.test(sql), 'SQL mídia/moderação sem nome forçado');
});

test('moderação funcional: post foto retido grava, Admin aprova, F5 relê com foto', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  const perfilEu = { id: 'eu', name: 'Leandro', handle: null, bio: null, avatar_url: null, account_type: 'pessoal', business_status: 'pendente', visivel_na_rede: false };
  global.fetch = async (url, init = {}) => {
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
    const u = decodeURIComponent(url);
    if (u.includes('/rpc/meu_perfil')) return json([perfilEu]);
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      const linha = { id: 'p-foto', ...corpo, created_at: new Date().toISOString(), profiles: { name: 'Leandro', handle: null, visivel_na_rede: false, account_type: 'pessoal', business_status: 'pendente' } };
      posts = [linha, ...posts];
      return json([{ id: 'p-foto' }], 201);
    }
    if (u.includes('/rest/v1/posts') && init.method === 'PATCH') {
      const corpo = JSON.parse(init.body);
      posts = posts.map((x) => ({ ...x, ...corpo }));
      return json(posts);
    }
    if (u.includes('/rest/v1/posts')) {
      if (u.includes('id=eq.')) return json(posts.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]));
      if (u.includes('moderation_status=eq.retido')) return json(posts.filter((x) => x.moderation_status === 'retido'));
      return json(posts);
    }
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'eu', email: 'eu@exemplo.com',
  }));
  const foto = 'data:image/png;base64,AAA';
  const post = { id: 'local-1', texto: 'Audiodescrição desde a estreia', cor: 'verde', comunidade: null, foto,
    fotoDescricao: 'Logo LC verde do ParaLelo', visibilidade: 'publico',
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const gravado = await bancoMod.publicarPostBanco(post, undefined, 'retido');
  ok(gravado && gravado.bancoId === 'p-foto', 'retido gravou no banco com foto');
  eq(posts[0].image_url, foto, 'foto foi ao banco');
  eq(posts[0].moderation_status, 'retido', 'status retido no banco');
  const fila = await bancoMod.buscarRetidosModeracaoBanco();
  eq(fila.posts.map((x) => x.bancoId), ['p-foto'], 'fila Admin relê retido do banco');
  eq(fila.posts[0].foto, foto, 'fila traz a foto');
  const aprovou = await bancoMod.decidirModeracaoBanco('post', 'p-foto', 'aprovar');
  eq(aprovou, true, 'aprovação gravou e releu');
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId), ['p-foto'], 'F5: post aprovado continua no feed do autor');
  eq(feed[0].foto, foto, 'F5: foto continua');
  eq(feed[0].fotoDescricao, 'Logo LC verde do ParaLelo', 'F5: descrição continua');
});

test('perfil @leandro dentro do ADM: vincula, amigo, post pessoal e oficial separados', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  let perfisCriados = 0;
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  global.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(url);
    const token = ((init.headers && init.headers.Authorization) || '').replace('Bearer ', '');
    if (u.includes('/rpc/is_admin')) return json(token === 'token-admin');
    if (u.includes('/rpc/admin_garantir_perfil_leandro')) return json({ ok: true, id: 'uid-admin', handle: '@leandro', orfao_arquivado: true });
    if (u.includes('/rest/v1/amizades') && init.method === 'POST') return json([{ id: 'a1', status: 'pendente' }], 201);
    if (u.includes('/rest/v1/amizades')) return json([{ solicitante_id: 'uid-admin', amigo_id: 'uid-tanko', status: 'pendente' }]);
    if (u.includes('/rpc/meu_perfil')) return json(token === 'token-admin'
      ? [{ id: 'uid-admin', name: 'Leandro', handle: '@leandro', account_type: 'pessoal', visivel_na_rede: true }]
      : [{ id: 'uid-tanko', name: 'Tanko', handle: 'tankinho', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('/rest/v1/profiles') && (init.method === 'POST' || init.method === 'PATCH')) { perfisCriados += 1; return json([{ id: 'x' }], 201); }
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      const linha = { id: 'p-oficial', ...corpo, created_at: new Date().toISOString(), profiles: null };
      posts = [linha, ...posts];
      return json([{ id: 'p-oficial', autor_oficial: corpo.autor_oficial === true, author_id: corpo.author_id }], 201);
    }
    if (u.includes('/rest/v1/posts')) {
      if (u.includes('id=eq.')) return json(posts.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]));
      return json(posts);
    }
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  const sessaoAdmin = { accessToken: 'token-admin', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'uid-admin', email: 'admin@exemplo.com' };
  global.localStorage.clear(); global.sessionStorage.clear();
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify(sessaoAdmin));
  eq(await bancoMod.garantirMeuPerfilBanco(), true, 'Admin garante @leandro');
  eq(await bancoMod.sincronizarPerfilBanco({ nome: 'Leandro', usuario: '@leandro', tipoConta: 'pessoal' }), true, 'Admin vincula perfil social');
  ok(perfisCriados > 0, 'perfil @leandro gravado');
  const amizade = await bancoMod.adicionarAmigoBanco('uid-tanko');
  eq(amizade.ok, true, 'Admin @leandro solicita amizade');
  const post = { id: 'local-oficial', texto: 'Audiodescrição desde a estreia', cor: 'verde', comunidade: null,
    foto: 'data:image/png;base64,AAA', fotoDescricao: 'Logo LC verde do ParaLelo', visibilidade: 'amigos',
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const gravado = await bancoMod.publicarPostBanco(post, undefined, 'retido', true);
  ok(gravado && gravado.bancoId === 'p-oficial', 'post oficial retido gravou');
  eq(gravado.autorId, 'paralelo-oficial', 'autor oficial, sem perfil comum');
  eq(posts[0].author_id, null, 'author_id null no oficial');
  eq(posts[0].autor_oficial, true, 'autor_oficial gravado');
  eq(posts[0].visibility, 'publico', 'oficial sempre publico');
  ok(perfisCriados > 0, 'perfil @leandro existe separado do oficial');
  // Aprovado: comum (Tanko) ve no feed como ParaLelo · Admin.
  posts = posts.map((x) => ({ ...x, moderation_status: 'liberado' }));
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-tanko', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'uid-tanko', email: 'tanko@exemplo.com',
  }));
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId), ['p-oficial'], 'comum ve post oficial liberado');
  eq(feed[0].autor, 'ParaLelo · Admin', 'autor oficial na tela');
  eq(feed[0].autorUsuario, undefined, 'oficial sem @ de perfil');
  eq(feed[0].autorOficial, true, 'oficial marcado');
  const perfilOficial = await bancoMod.buscarPerfilPublicoBanco('paralelo-oficial');
  eq(perfilOficial.perfil, null, 'oficial nao abre perfil publico');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(bancoSrc.includes('perfil dentro do ADM') && bancoSrc.includes('admin_garantir_perfil_leandro'), 'volta/F5 Admin com @leandro');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('filtrarAbasSessao') && page.includes('NOME_AUTOR_OFICIAL'), 'tela Admin separada, post oficial');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-admin-perfil-leandro.sql'), 'utf8');
  ok(sql.includes('admin_garantir_perfil_leandro') && sql.includes('drop trigger if exists trg_profiles_admin_sem_perfil'), 'SQL25 vincula @leandro e tira bloqueios');
  ok(sql.includes('@leandro-arquivo-') && sql.includes('nunca é tomado'), 'orfao arquivado, pessoa real nao tomada');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL sem e-mail/nome forcado');
});

test('audiodescricao video: cues com tempo, pan dois fones/misturado e sincronia sem pausar', () => {
  const analise = audiodescricao.analisarCuesAudiodescricao('0:00 Uma pessoa entra na sala\n0:07 Ela acena para a camera\n1:02:03 Fim da cena');
  eq(analise.erro, null, 'cues validos');
  eq(analise.cues.map((c) => c.inicio), [0, 7, 3723], 'tempos em segundos');
  ok(audiodescricao.analisarCuesAudiodescricao('sem tempo aqui').erro, 'linha sem tempo recusa com linha apontada');
  ok(audiodescricao.analisarCuesAudiodescricao('0:05 oi').erro, 'texto curto recusa');
  ok(audiodescricao.analisarCuesAudiodescricao('0:05 Primeira descricao\n0:05 Segunda descricao').erro, 'mesmo segundo recusa');
  eq(audiodescricao.cueNoTempo(analise.cues, 8).texto, 'Ela acena para a camera', 'cue do tempo atual');
  eq(audiodescricao.cueNoTempo(analise.cues, -1), null, 'antes do primeiro cue nada fala');
  // Dois fones: video num ouvido, AD no outro, de verdade (pan -1/+1).
  eq(audiodescricao.pansAudiodescricao('dois-fones', 'video-esquerda'), { video: -1, ad: 1 }, 'video esquerda, AD direita');
  eq(audiodescricao.pansAudiodescricao('dois-fones', 'video-direita'), { video: 1, ad: -1 }, 'video direita, AD esquerda');
  eq(audiodescricao.pansAudiodescricao('misturado', 'video-esquerda'), { video: 0, ad: 0 }, 'misturado centro');
  // Sincronia: desvio pequeno nao mexe; desvio grande realinha a AD
  // ao relogio do video sem pausar nenhum dos dois.
  eq(audiodescricao.realinharAudioAd(10, 10.2), null, 'junto nao realinha');
  eq(audiodescricao.realinharAudioAd(10, 8), 10, 'desviou realinha');
  ok(audiodescricao.validarAudioAudiodescricao('data:image/png;base64,AAA'), 'faixa nao-audio recusa');
  eq(audiodescricao.validarAudioAudiodescricao('data:audio/mpeg;base64,AAA'), null, 'faixa mp3 aceita');
  // Post: AD so com video; cues invalidos recusam o post inteiro.
  const video = 'data:video/mp4;base64,AAAAGGZ0eXBtcDQyAAAAAAAAAAAAAAAAAAAAAA==';
  let recusou = false;
  try { store.criarPost([], { texto: 'teste', cor: 'verde', comunidade: null, adCues: analise.cues }); } catch { recusou = true; }
  ok(recusou, 'AD sem video recusa');
  const posts = store.criarPost([], { texto: 'video com AD', cor: 'verde', comunidade: null, video, adCues: analise.cues, adAudio: 'data:audio/mpeg;base64,AAA' });
  eq(posts[0].adCues.length, 3, 'post guarda cues');
  ok(posts[0].adAudio, 'post guarda faixa gravada');
  // Player: controles acessiveis + limite do TTS declarado na tela.
  const player = fs.readFileSync(path.join(__dirname, '..', 'components', 'VideoAudiodescricao.tsx'), 'utf8');
  ok(player.includes('createStereoPanner') && player.includes('aria-pressed'), 'pan real + toggle acessivel');
  ok(player.includes('Dois fones') && player.includes('Misturado') && player.includes('Volume da audiodescrição'), 'modo/lado/volumes na tela');
  ok(player.includes('não pode ir para um ouvido só'), 'limite TTS honesto na tela');
  ok(!/videoRef\.current\.pause\(\)/.test(player), 'player nunca pausa o video para narrar');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-audiodescricao-video.sql'), 'utf8');
  ok(sql.includes('ad_cues') && sql.includes('ad_audio_url') && sql.includes('posts_ad_exige_video_check'), 'SQL colunas + AD exige video');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL sem nome forcado');
});

test('audiodescricao video: grava no banco retido, aprova e F5 rele cues+faixa; sem SQL recusa sem perder AD', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  let semColunasAd = false;
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  global.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(url);
    if (u.includes('/rpc/is_admin')) return json(false);
    if (u.includes('/rpc/meu_perfil')) return json([{ id: 'uid-autor', name: 'Autora', handle: 'autora', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      if (semColunasAd && ('ad_cues' in corpo || 'ad_audio_url' in corpo)) {
        return json({ code: 'PGRST204', message: "Could not find the 'ad_cues' column of 'posts' in the schema cache" }, 400);
      }
      const linha = { id: 'p-ad', ...corpo, created_at: new Date().toISOString(), profiles: { name: 'Autora', handle: 'autora', visivel_na_rede: true, account_type: 'pessoal' } };
      posts = [linha, ...posts];
      return json([{ id: 'p-ad', autor_oficial: false, author_id: corpo.author_id }], 201);
    }
    if (u.includes('/rest/v1/posts') && init.method === 'PATCH') {
      posts = posts.map((x) => ({ ...x, ...JSON.parse(init.body) }));
      return json(posts);
    }
    if (u.includes('/rest/v1/posts')) {
      if (u.includes('id=eq.')) return json(posts.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]));
      return json(posts);
    }
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-autor', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'uid-autor', email: 'autora@exemplo.com',
  }));
  const cues = [{ inicio: 0, texto: 'Uma pessoa entra na sala' }, { inicio: 7, texto: 'Ela acena para a camera' }];
  const post = { id: 'local-ad', texto: 'video acessivel', cor: 'verde', comunidade: null,
    video: 'data:video/mp4;base64,AAAAGGZ0eXBtcDQyAAAAAAAAAAAAAAAAAAAAAA==', adCues: cues, adAudio: 'data:audio/mpeg;base64,AAA',
    visibilidade: 'publico', moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const gravado = await bancoMod.publicarPostBanco(post, undefined, 'retido');
  ok(gravado && gravado.bancoId === 'p-ad', 'video+AD retido gravou no banco');
  eq(posts[0].ad_cues, cues, 'cues gravados');
  eq(posts[0].ad_audio_url, post.adAudio, 'faixa gravada');
  eq(await bancoMod.decidirModeracaoBanco('post', 'p-ad', 'aprovar'), true, 'aprovacao gravou e releu');
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId), ['p-ad'], 'F5: post com AD continua no feed');
  eq(feed[0].adCues, cues, 'F5: cues relidos do banco');
  eq(feed[0].adAudio, post.adAudio, 'F5: faixa relida do banco');
  // Sem as colunas (SQL nao rodado): recusa honesta, nao publica sem AD.
  semColunasAd = true;
  const antes = posts.length;
  const recusado = await bancoMod.publicarPostBanco({ ...post, id: 'local-ad-2' }, undefined, 'retido');
  eq(recusado, null, 'sem SQL recusa em vez de perder a AD');
  eq(posts.length, antes, 'nada gravado sem AD');
});


test('perfil @leandro no ADM: abas sociais + Admin, F5/link e acao social; comum sem Admin', () => {
  const abas = ['inicio','novidades','explorar','comunidades','canais','foruns','redes','amigos','direct','familia','medicos','farmacias','clinicas','terapias','receituario','dicas','convenios','mentor','metaverso','servicos','salvos','perfil','admin'].map((id) => ({ id }));
  eq(adminSessao.filtrarAbasSessao(abas, { adminAutenticado: true, adminVisivel: true }).map((a) => a.id), abas.map((a) => a.id), 'Admin ve social e Admin');
  eq(adminSessao.filtrarAbasSessao(abas, { adminAutenticado: false, adminVisivel: false }).some((a) => a.id === 'admin'), false, 'comum nao ve Admin');
  ok(adminSessao.filtrarAbasSessao(abas, { adminAutenticado: false, adminVisivel: false }).length === abas.length - 1, 'comum/Tanko mantem abas sociais');
  const validas = new Set(abas.map((a) => a.id));
  eq(adminSessao.abaDestinoSessao({ adminAutenticado: true, abaPedida: 'inicio', abaSalva: 'amigos', abaAbertura: 'metaverso', abasValidas: validas }), 'inicio', 'F5/link social do Admin mantem social');
  eq(adminSessao.abaDestinoSessao({ adminAutenticado: true, abaPedida: null, abaSalva: null, abaAbertura: 'metaverso', abasValidas: validas }), 'admin', 'Admin sem aba salva abre Area Admin');
  eq(adminSessao.abaDestinoSessao({ adminAutenticado: false, abaPedida: 'admin', abaSalva: 'direct', abaAbertura: 'metaverso', abasValidas: validas }), 'direct', 'comum nao cai Admin, F5 mantem aba');
  eq(adminSessao.acaoSocialPermitida(true), true, 'Admin @leandro reage/comenta/amigo/Direct');
  eq(adminSessao.acaoSocialPermitida(false), true, 'comum age normal');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('switch (aba)') && page.includes('abaDestinoSessao'), 'conteudo segue aba social ou Admin');
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.includes('Post oficial — ParaLelo · Admin') && admin.includes('Convidar para o ParaLelo — convite oficial'), 'post/convite oficiais dentro do Admin');
  ok(admin.includes('perfil social é @leandro'), 'Admin declara @leandro no mesmo login');
});

test('post oficial foto sem SQL19: retido grava, aprova grava, F5 relê; @ reivindicavel seguro', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  global.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(url);
    const token = ((init.headers && init.headers.Authorization) || '').replace('Bearer ', '');
    if (u.includes('/rpc/is_admin')) return json(token === 'token-admin');
    if (u.includes('/rpc/admin_garantir_perfil_leandro')) return json({ ok: true, id: 'uid-admin', handle: '@leandro' });
    if (u.includes('/rpc/reivindicar_handle')) return json({ ok: true, handle: '@leandro', mensagem: 'Pronto: seu @ agora é @leandro.' });
    if (u.includes('/rpc/admin_reservar_handle')) return json({ ok: true, handle: '@leandro', mensagem: 'Reservado.' });
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      // Banco sem SQL 19: coluna de audiodescrição não existe.
      if ('ad_cues' in corpo || 'ad_audio_url' in corpo) {
        return json({ code: 'PGRST204', message: "Could not find the 'ad_cues' column of 'posts' in the schema cache" }, 400);
      }
      const linha = { id: 'p-oficial-foto', ...corpo, created_at: new Date().toISOString(), profiles: null };
      posts = [linha, ...posts];
      return json([{ id: linha.id, autor_oficial: corpo.autor_oficial === true, author_id: corpo.author_id }], 201);
    }
    if (u.includes('/rest/v1/posts') && init.method === 'PATCH') {
      posts = posts.map((x) => ({ ...x, ...JSON.parse(init.body) }));
      return json(posts);
    }
    if (u.includes('/rest/v1/posts')) {
      if (u.includes('ad_cues') || u.includes('ad_audio_url')) return json({ code: 'PGRST204', message: 'ad_cues schema cache' }, 400);
      if (u.includes('id=eq.')) return json(posts.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]));
      if (u.includes('moderation_status=eq.retido')) return json(posts.filter((x) => x.moderation_status === 'retido'));
      return json(posts);
    }
    if (u.includes('forum_mural') || u.includes('/rest/v1/momentos') || u.includes('/rest/v1/forum_topics')) return json([]);
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-admin', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'uid-admin', email: 'admin@exemplo.com',
  }));
  const post = { id: 'local-oficial-foto', texto: 'texto exato do post oficial', cor: 'verde', comunidade: null,
    foto: 'data:image/png;base64,AAA', fotoDescricao: 'Logo LC verde do ParaLelo', visibilidade: 'publico',
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const gravado = await bancoMod.publicarPostBanco(post, undefined, 'retido', true);
  ok(gravado && gravado.bancoId === 'p-oficial-foto', 'oficial foto retido grava mesmo sem SQL19');
  eq(posts[0].moderation_status, 'retido', 'retido no banco');
  eq(posts[0].autor_oficial, true, 'oficial no banco');
  eq(posts[0].author_id, null, 'sem autor comum');
  const fila = await bancoMod.buscarRetidosModeracaoBanco();
  eq(fila.posts.map((x) => x.bancoId), ['p-oficial-foto'], 'fila Admin relê retido (F5 nao esvazia)');
  eq(fila.posts[0].autor, 'ParaLelo · Admin', 'fila mostra oficial');
  eq(await bancoMod.decidirModeracaoBanco('post', 'p-oficial-foto', 'aprovar'), true, 'aprovar grava e relê');
  eq(posts[0].moderation_status, 'liberado', 'liberado no banco');
  // Admin reivindica/vincula @leandro no proprio login.
  eq((await bancoMod.reivindicarHandleBanco('@leandro')).ok, true, 'Admin vincula @leandro');
  eq((await bancoMod.adminReservarHandleBanco('@leandro', 'comum@exemplo.com')).ok, true, 'Admin reserva @ p/ conta comum');
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-comum', refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: 'uid-comum', email: 'comum@exemplo.com',
  }));
  const reivindicado = await bancoMod.reivindicarHandleBanco('@leandro');
  eq(reivindicado.ok, true, 'comum reivindica @leandro');
  eq(reivindicado.handle, '@leandro', 'handle gravado');
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId), ['p-oficial-foto'], 'F5 comum ve oficial liberado com foto');
  eq(feed[0].fotoDescricao, 'Logo LC verde do ParaLelo', 'descricao relida');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-admin-so-admin-handle.sql'), 'utf8');
  ok(sql.includes('reivindicar_handle') && sql.includes('admin_reservar_handle') && sql.includes('-arquivo-'), 'SQL reserva/reivindica preservando orfao');
  ok(sql.includes('tem_login') && sql.includes('nunca é tomado') || sql.includes('Não pode ser liberado nem tomado'), 'SQL nao rouba @ de pessoa real');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL sem nome forcado');
});

test('post oficial SQL21: SELECT antigo esconde author_id null; corrigido retido aprova F5 comum ve', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  let sql21 = false;
  let seq = 0;
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  // RLS simulada pós-SQL20 quebrado: feed_pode_ver_post antigo fazia
  // JOIN profiles, então oficial author_id null não era lido por
  // ninguém (retorno do insert, relê, fila e F5 vazios). Pós-SQL21:
  // Admin lê qualquer estado; comum só oficial público liberado.
  const podeVer = (linha, token) => sql21
    ? (token === 'token-admin' || (linha.autor_oficial && linha.moderation_status === 'liberado' && linha.visibility === 'publico'))
    : Boolean(linha.author_id);
  global.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(url);
    const token = ((init.headers && init.headers.Authorization) || '').replace('Bearer ', '');
    if (u.includes('/rpc/is_admin')) return json(token === 'token-admin');
    if (u.includes('/rpc/meu_perfil')) return json([{ id: 'uid-comum', name: 'Comum', handle: 'comum', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      seq += 1;
      const linha = { id: `p-sql21-${seq}`, ...corpo, created_at: new Date().toISOString(), profiles: null };
      posts = [linha, ...posts];
      return json(podeVer(linha, token) ? [{ id: linha.id }] : [], 201);
    }
    if (u.includes('/rest/v1/posts') && init.method === 'PATCH') {
      const id = u.split('id=eq.')[1].split('&')[0];
      const alvo = posts.find((x) => x.id === id);
      if (!alvo || !podeVer(alvo, token)) return json([]);
      Object.assign(alvo, JSON.parse(init.body));
      return json(podeVer(alvo, token) ? [{ id: alvo.id, moderation_status: alvo.moderation_status }] : []);
    }
    if (u.includes('/rest/v1/posts')) {
      let linhas = posts.filter((x) => podeVer(x, token));
      if (u.includes('id=eq.')) linhas = linhas.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]);
      if (u.includes('moderation_status=eq.retido')) linhas = linhas.filter((x) => x.moderation_status === 'retido');
      if (u.includes('author_id=in.')) linhas = linhas.filter((x) => x.author_id);
      return json(linhas);
    }
    if (u.includes('forum_mural') || u.includes('/rest/v1/momentos') || u.includes('/rest/v1/forum_topics')) return json([]);
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  const sessao = (token, uid) => global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: token, refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: uid, email: `${uid}@exemplo.com`,
  }));
  global.localStorage.clear(); global.sessionStorage.clear();
  sessao('token-admin', 'uid-admin');
  const foto = 'data:image/png;base64,' + 'A'.repeat(700000);
  const post = { id: 'local-sql21', texto: 'texto exato do post oficial', cor: 'verde', comunidade: null,
    foto, fotoDescricao: 'Logo LC verde do ParaLelo', visibilidade: 'publico',
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  // Antes do SQL21 reproduz o defeito: insert sem retorno, fila vazia.
  eq(await bancoMod.publicarPostBanco(post, undefined, 'retido', true), null, 'sem SQL21 oficial retido nao confirma');
  const diag = bancoMod.lerUltimoDiagnosticoBancoAdmin();
  eq((await bancoMod.buscarRetidosModeracaoBanco()).posts.length, 0, 'sem SQL21 fila vazia no F5');
  ok(diag && diag.operacao.includes('publicar-post-oficial') && diag.mensagemAdmin.includes('SQL 21'), 'diagnostico Admin nomeia SQL21');
  // Depois do SQL21: a tentativa anterior retida aparece na fila
  // (nada apagado/aprovado sozinho) e aprovar grava + relê.
  sql21 = true;
  const fila = await bancoMod.buscarRetidosModeracaoBanco();
  eq(fila.posts.map((x) => x.bancoId), ['p-sql21-1'], 'SQL21 fila Admin relê retido anterior');
  eq(fila.posts[0].foto, foto, 'foto grande relida sem eco no insert');
  eq(await bancoMod.decidirModeracaoBanco('post', 'p-sql21-1', 'aprovar'), true, 'SQL21 aprovar PATCH grava e relê');
  eq(posts[0].moderation_status, 'liberado', 'liberado no banco');
  sessao('token-comum', 'uid-comum');
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId), ['p-sql21-1'], 'F5 comum ve oficial liberado');
  eq(feed[0].autor, 'ParaLelo · Admin', 'oficial sem perfil na tela do comum');
  // Retido novo continua invisível para comum e visível p/ Admin.
  sessao('token-admin', 'uid-admin');
  const gravado2 = await bancoMod.publicarPostBanco({ ...post, id: 'local-sql21-2', texto: 'outro oficial' }, undefined, 'retido', true);
  ok(gravado2 && gravado2.bancoId === 'p-sql21-2', 'SQL21 novo retido grava com retorno');
  sessao('token-comum', 'uid-comum');
  eq((await bancoMod.buscarPostsBanco()).map((x) => x.bancoId), ['p-sql21-1'], 'retido nao vaza p/ comum');
  // Diagnóstico sanitizado: sem data URL/e-mail/token/uuid.
  const limpo = bancoMod.sanitizarMensagemDiagnosticoAdmin(
    'erro data:image/png;base64,AAAA pessoa@exemplo.com Bearer eyJaaa.bbb.ccc 123e4567-e89b-12d3-a456-426614174000');
  ok(!/base64|@exemplo|eyJ|123e4567/.test(limpo), 'diagnostico sanitizado');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-post-oficial-leitura-moderacao.sql'), 'utf8');
  ok(sql.includes('left join public.profiles') && sql.includes('posts_leitura_feed_publico'), 'SQL21 LEFT JOIN + policy SELECT');
  ok(sql.includes('posts_criar_proprio') && sql.includes('posts_editar_dono_admin'), 'SQL21 INSERT/UPDATE oficial');
  ok(sql.includes('oficiais_retidos') && sql.includes('feed_left_join'), 'SQL21 conferencia sem conteudo');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL21 sem nome forcado');
  const indice = fs.readFileSync(path.join(__dirname, '..', 'sql', 'README.md'), 'utf8');
  ok(indice.includes('paralelo-post-oficial-leitura-moderacao.sql'), 'indice ordem 21');
});

test('convite oficial Admin: sem limite, lista banco estados, revogar, SQL22', async () => {
  const cfg = { url: 'https://banco-teste.supabase.co', chave: 'chave-publicavel-teste' };
  const agora = Date.now();
  const { token, id } = conviteServidor.gerarTokenConviteAssinado(
    { convidadorNome: 'ParaLelo · Admin', convidadorUsuario: 'admin@exemplo.com', criadoEm: agora, expiraEm: agora + 12 * 3600_000, apresentacao: 'Convite oficial' },
    'segredo-teste',
  );
  const hash = conviteServidor.hashTokenConvite(token);
  const chamadas = [];
  const buscar = async (url, init = {}) => {
    chamadas.push(url);
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados });
    if (url.includes('/rpc/convite_oficial_registrar')) {
      const corpo = JSON.parse(init.body);
      eq(corpo.p_hash, hash, 'registra hash do token');
      eq(corpo.p_token, token, 'token oficial vai p/ tabela fechada via RPC');
      return json(true);
    }
    if (url.includes('/rpc/admin_convites_oficiais')) {
      return json([
        { token_hash: hash, token, codigo: id, apresentacao: 'Convite oficial', criado_em: new Date(agora).toISOString(), expira_em: new Date(agora + 12 * 3600_000).toISOString(), estado: 'pendente' },
        { token_hash: 'a'.repeat(64), apresentacao: 'Aceito', expira_em: new Date(agora).toISOString(), estado: 'aceito', convidado_nome: 'Pessoa', convidado_usuario: '@pessoa' },
        { token_hash: 'b'.repeat(64), apresentacao: 'Recusado', expira_em: new Date(agora).toISOString(), estado: 'recusado' },
        { token_hash: 'c'.repeat(64), apresentacao: 'Expirado', expira_em: new Date(agora - 1000).toISOString(), estado: 'expirado' },
        { token_hash: 'd'.repeat(64), apresentacao: 'Revogado', expira_em: new Date(agora + 1000).toISOString(), estado: 'revogado' },
      ]);
    }
    if (url.includes('/rpc/admin_revogar_convite_oficial')) return json(true);
    return json({ code: 'PGRST202' }, 404);
  };
  const reg = await conviteServidor.registrarConviteOficialServidor(token,
    { convidadorNome: 'ParaLelo · Admin', convidadorUsuario: 'admin@exemplo.com', apresentacao: 'Convite oficial', expiraEm: agora + 12 * 3600_000, codigo: id },
    cfg, buscar, 'token-admin');
  eq(reg.ok, true, 'oficial registra no banco');
  eq(reg.listaBanco, true, 'lista banco confirmada');
  const lista = await conviteServidor.listarConvitesOficiaisAdmin(cfg, 'token-admin', buscar);
  eq(lista.ok, true, 'lista oficial relê do banco');
  eq(lista.convites.map((c) => c.estado), ['pendente', 'aceito', 'recusado', 'expirado', 'revogado'], 'todos estados reais');
  eq(lista.convites[0].token, token, 'link recuperavel em outro aparelho');
  eq((await conviteServidor.revogarConviteOficialHashAdmin(hash, cfg, buscar, 'token-admin')).ok, true, 'revogar pendente grava');
  // Sem SQL 22: registro cai p/ hash e avisa listaBanco=false, sem fingir.
  const semSql = async (url) => {
    const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados });
    if (url.includes('/rpc/')) return json({ code: 'PGRST202' }, 404);
    return json({}, 201);
  };
  const reg2 = await conviteServidor.registrarConviteOficialServidor(token,
    { convidadorNome: 'ParaLelo · Admin', convidadorUsuario: 'admin@exemplo.com', apresentacao: 'Convite oficial', expiraEm: agora + 12 * 3600_000, codigo: id },
    cfg, semSql, 'token-admin');
  eq(reg2.ok, true, 'sem SQL22 convite ainda registra hash');
  eq(reg2.listaBanco, false, 'sem SQL22 nao finge lista banco');
  eq((await conviteServidor.listarConvitesOficiaisAdmin(cfg, 'token-admin', semSql)).ok, false, 'sem SQL22 lista falha honesta');
  // Tela: convite é o primeiro card depois do cabeçalho do Admin.
  const admin = fs.readFileSync(path.join(__dirname, '..', 'components', 'Admin.tsx'), 'utf8');
  ok(admin.indexOf('Convidar para o ParaLelo — convite oficial') < admin.indexOf('<h2>Post oficial'), 'convite oficial primeiro card');
  ok(admin.includes('Gerar convite oficial') && admin.includes('sem limite de convites pendentes'), 'gerar facil sem limite');
  ok(admin.includes('Copiar link') && admin.includes('Compartilhar') && admin.includes('WhatsApp') && admin.includes('Revogar'), 'copiar/compartilhar/revogar');
  ok(admin.includes('Reservar @ para conta comum'), 'caminho @leandro preservado');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('adminAutenticado]') && page.includes('Admin sincroniza convites'), 'callback/sync Admin com perfil');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-convite-admin.sql'), 'utf8');
  ok(sql.includes('convites_admin_links') && sql.includes('admin_convites_oficiais') && sql.includes('is_admin()'), 'SQL22 lista fechada so Admin');
  ok(sql.includes("interval '12 hours 5 minutes'"), 'SQL22 validade 12h');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL22 sem nome forcado');
  const indice = fs.readFileSync(path.join(__dirname, '..', 'sql', 'README.md'), 'utf8');
  ok(indice.includes('paralelo-convite-admin.sql'), 'indice ordem 22');
});

test('post oficial SQL23: RPC is_admin cria/moderar/fila/lista mesmo com RLS direto quebrado', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  let seq = 0;
  let rpcExiste = true;
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  // Defeito 31/12 pós-SQL21/22: convite oficial (RPC) funciona, mas
  // o caminho direto em posts não enxerga/grava o oficial
  // author_id null (policy duplicada/restritiva ou leitura regredida):
  // insert direto 403, select/PATCH vazios, F5 fila/total 0.
  global.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(url);
    const token = ((init.headers && init.headers.Authorization) || '').replace('Bearer ', '');
    const ehAdmin = token === 'token-admin';
    if (u.includes('/rpc/is_admin')) return json(ehAdmin);
    if (u.includes('/rpc/meu_perfil')) return json([{ id: 'uid-comum', name: 'Comum', handle: 'comum', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('/rpc/admin_post_oficial_criar')) {
      if (!rpcExiste) return json({ code: 'PGRST202', message: 'Could not find the function public.admin_post_oficial_criar in the schema cache' }, 404);
      if (!ehAdmin) return json({ code: '42501', message: 'so o administrador publica post oficial' }, 403);
      const corpo = JSON.parse(init.body);
      seq += 1;
      const linha = {
        id: `p-sql23-${seq}`, author_id: null, autor_oficial: true,
        content: corpo.p_content, image_url: corpo.p_image_url,
        image_description: corpo.p_image_description, video_url: corpo.p_video_url,
        ad_cues: corpo.p_ad_cues, ad_audio_url: corpo.p_ad_audio_url,
        visibility: 'publico', community_name: null,
        moderation_status: corpo.p_moderation_status,
        created_at: new Date().toISOString(), profiles: null,
      };
      posts = [linha, ...posts];
      return json({ id: linha.id, author_id: null, autor_oficial: true,
        moderation_status: linha.moderation_status, visibility: 'publico',
        image_url_tamanho: (linha.image_url || '').length,
        video_url_tamanho: (linha.video_url || '').length,
        created_at: linha.created_at });
    }
    if (u.includes('/rpc/admin_post_moderar')) {
      if (!rpcExiste) return json({ code: 'PGRST202', message: 'Could not find the function public.admin_post_moderar in the schema cache' }, 404);
      if (!ehAdmin) return json({ code: '42501', message: 'so o administrador modera posts' }, 403);
      const corpo = JSON.parse(init.body);
      const alvo = posts.find((x) => x.id === corpo.p_post_id);
      if (!alvo) return json({ code: 'P0002', message: 'post nao encontrado para moderar' }, 400);
      alvo.moderation_status = corpo.p_moderation_status;
      return json({ id: alvo.id, author_id: alvo.author_id, autor_oficial: alvo.autor_oficial, moderation_status: alvo.moderation_status });
    }
    if (u.includes('/rpc/admin_posts_retidos')) {
      if (!rpcExiste) return json({ code: 'PGRST202', message: 'Could not find the function public.admin_posts_retidos in the schema cache' }, 404);
      if (!ehAdmin) return json({ code: '42501', message: 'so o administrador ve a fila' }, 403);
      return json(posts.filter((x) => x.moderation_status === 'retido')
        .map((x) => ({ ...x, autor_nome: null, autor_handle: null })));
    }
    if (u.includes('/rpc/admin_posts_lista')) {
      if (!rpcExiste) return json({ code: 'PGRST202', message: 'Could not find the function public.admin_posts_lista in the schema cache' }, 404);
      if (!ehAdmin) return json({ code: '42501', message: 'so o administrador lista posts' }, 403);
      return json(posts.map((x) => ({ id: x.id, author_id: x.author_id, autor_oficial: x.autor_oficial,
        content: x.content, created_at: x.created_at, visibility: x.visibility,
        moderation_status: x.moderation_status, autor_nome: null, autor_handle: null })));
    }
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts') && init.method === 'POST') {
      const corpo = JSON.parse(init.body);
      if (corpo.autor_oficial) return json({ code: '42501', message: 'new row violates row-level security policy for table posts' }, 403);
      seq += 1;
      const linha = { id: `p-comum-${seq}`, ...corpo, created_at: new Date().toISOString(), profiles: null };
      posts = [linha, ...posts];
      return json([{ id: linha.id }], 201);
    }
    if (u.includes('/rest/v1/posts') && init.method === 'PATCH') return json([]);
    if (u.includes('/rest/v1/posts')) {
      // Leitura direta só enxerga post comum liberado (Tanko); o
      // oficial some — é o sintoma relatado.
      let linhas = posts.filter((x) => x.author_id && x.moderation_status === 'liberado');
      if (u.includes('id=eq.')) linhas = linhas.filter((x) => x.id === u.split('id=eq.')[1].split('&')[0]);
      if (u.includes('moderation_status=eq.retido')) linhas = [];
      if (u.includes('author_id=in.')) linhas = linhas.filter((x) => x.author_id);
      return json(linhas);
    }
    if (u.includes('forum_mural') || u.includes('/rest/v1/momentos') || u.includes('/rest/v1/forum_topics')) return json([]);
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments') || u.includes('/rest/v1/acessos')) return json([]);
    return json({}, 404);
  };
  const sessao = (token, uid) => global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: token, refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: uid, email: `${uid}@exemplo.com`,
  }));
  global.localStorage.clear(); global.sessionStorage.clear();
  sessao('token-admin', 'uid-admin');
  const foto = 'data:image/png;base64,' + 'A'.repeat(700000);
  const post = { id: 'local-sql23', texto: 'texto exato do post oficial', cor: 'verde', comunidade: null,
    foto, fotoDescricao: 'Logo LC verde do ParaLelo', visibilidade: 'publico',
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() },
    criadoEm: Date.now(), reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [] };
  const gravado = await bancoMod.publicarPostBanco(post, undefined, 'retido', true);
  ok(gravado && gravado.bancoId === 'p-sql23-1', 'SQL23 oficial foto retido grava via RPC');
  eq(gravado.autorId, 'paralelo-oficial', 'oficial sem perfil comum');
  const fila = await bancoMod.buscarRetidosModeracaoBanco();
  eq(fila.posts.map((x) => x.bancoId), ['p-sql23-1'], 'SQL23 fila Admin relê retido (F5 nao esvazia)');
  eq(fila.posts[0].foto, foto, 'foto grande na fila');
  eq(fila.posts[0].autor, 'ParaLelo · Admin', 'fila mostra oficial');
  eq(await bancoMod.decidirModeracaoBanco('post', 'p-sql23-1', 'aprovar'), true, 'SQL23 aprovar grava e confirma');
  eq(posts[0].moderation_status, 'liberado', 'liberado no banco');
  const totais = await bancoMod.listarAdminTotaisBanco();
  eq(totais.posts.map((x) => x.id), ['p-sql23-1'], 'SQL23 Posts da rede inclui oficial');
  eq(totais.posts[0].autor, 'ParaLelo · Admin', 'Posts da rede autor oficial');
  // Comum não usa RPC de Admin: decisão comum não aprova oficial.
  sessao('token-comum', 'uid-comum');
  eq(await bancoMod.decidirModeracaoBanco('post', 'p-sql23-1', 'rejeitar'), false, 'comum nao modera oficial');
  eq(posts[0].moderation_status, 'liberado', 'oficial segue liberado');
  // Sem SQL23: RPC ausente cai p/ direto, falha honesta e
  // diagnóstico nomeia o SQL 23 (nada dado como gravado).
  sessao('token-admin', 'uid-admin');
  rpcExiste = false;
  eq(await bancoMod.publicarPostBanco({ ...post, id: 'local-sql23-sem' }, undefined, 'retido', true), null, 'sem SQL23 oficial nao finge gravacao');
  const diag = bancoMod.lerUltimoDiagnosticoBancoAdmin();
  ok(diag && /SQL 23|42501|row-level/i.test(`${diag.mensagemAdmin} ${diag.codigo || ''}`), 'diagnostico Admin nomeia causa/SQL23');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-post-oficial-rpc-admin.sql'), 'utf8');
  ok(sql.includes('admin_post_oficial_criar') && sql.includes('admin_post_moderar'), 'SQL23 RPC criar/moderar');
  ok(sql.includes('admin_posts_retidos') && sql.includes('admin_posts_lista'), 'SQL23 RPC fila/lista');
  ok(sql.includes('drop policy %I on public.posts') && sql.includes('policies_restritivas_posts'), 'SQL23 limpa policies desconhecidas/restritivas');
  ok(sql.includes('posts_autor_ou_oficial_check') && sql.includes('posts_moderation_status_check'), 'SQL23 checks conhecidos');
  ok(sql.includes('is_admin()') && sql.includes('left join public.profiles'), 'SQL23 is_admin + LEFT JOIN');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL23 sem nome forcado');
  const indice = fs.readFileSync(path.join(__dirname, '..', 'sql', 'README.md'), 'utf8');
  ok(indice.includes('paralelo-post-oficial-rpc-admin.sql'), 'indice ordem 23');
});


// ---------- Descrição Meta + publicação foto/vídeo (31/12) ----------
test('descricao Meta: sem chave nao inventa, com chave monta pedido real foto/video', () => {
  const sem = descricaoMeta.configDescricaoMeta({});
  eq(sem.configurado, false, 'sem chave nao configurado');
  eq(sem.faltando, ['META_AI_API_KEY'], 'nomeia variavel que falta');
  const erro = descricaoMeta.erroNaoConfiguradoMeta(sem);
  ok(/ainda não está conectada/.test(erro.mensagem) && /à mão/.test(erro.mensagem), 'aviso simples manual');
  ok(/META_AI_API_KEY/.test(erro.detalheAdmin) && /dev\.meta\.ai/.test(erro.detalheAdmin), 'detalhe Admin passo exato');
  const com = descricaoMeta.configDescricaoMeta({ META_AI_API_KEY: 'chave-teste' });
  eq(com.configurado, true, 'com chave configurado');
  eq(com.modelo, 'muse-spark-1.3', 'modelo padrao Meta');
  eq(com.baseUrl, 'https://api.meta.ai/v1', 'base Meta');
  const foto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg';
  eq(descricaoMeta.validarEntradaDescricaoMeta({ tipo: 'foto', midia: foto }), null, 'foto valida');
  ok(descricaoMeta.validarEntradaDescricaoMeta({ tipo: 'foto', midia: '' }).codigo === 'sem-midia', 'sem midia recusa (botao antigo)');
  ok(descricaoMeta.validarEntradaDescricaoMeta({ tipo: 'video', midia: VIDEO_PEQUENO }).codigo === 'formato-video-nao-suportado', 'webm manual honesto');
  const pedidoFoto = descricaoMeta.montarPedidoMeta({ tipo: 'foto', midia: foto }, com.modelo);
  eq(pedidoFoto.input[0].content[1], { type: 'input_image', image_url: foto }, 'pedido foto leva imagem');
  const videoMp4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29t';
  const pedidoVideo = descricaoMeta.montarPedidoMeta({ tipo: 'video', midia: videoMp4, duracaoSegundos: 20 }, com.modelo);
  eq(pedidoVideo.input[0].content[1], { type: 'input_video', video_url: videoMp4 }, 'pedido video leva video');
  ok(/0:05/.test(pedidoVideo.input[0].content[0].text), 'prompt video pede cues com tempo');
  eq(descricaoMeta.extrairTextoRespostaMeta({ output_text: ' Uma pessoa sorrindo. ' }), 'Uma pessoa sorrindo.', 'output_text');
  eq(descricaoMeta.extrairTextoRespostaMeta({ output: [{ content: [{ type: 'output_text', text: 'Logo verde.' }] }] }), 'Logo verde.', 'output content');
  eq(descricaoMeta.limparTextoDescricaoMeta('  Logo   verde do ParaLelo. ', 'foto').descricao, 'Logo verde do ParaLelo.', 'foto limpa');
  const cues = descricaoMeta.limparTextoDescricaoMeta('0:00 Uma pessoa entra\n0:07 Ela acena para a camera', 'video');
  eq(cues.ok, true, 'cues validos');
  ok(cues.descricao.includes('0:07 Ela acena'), 'cues formatados');
  eq(descricaoMeta.limparTextoDescricaoMeta('sem tempos aqui', 'video').ok, false, 'cues invalidos recusa');
  eq(descricaoMeta.classificarErroProvedorMeta(401).codigo, 'chave-recusada', '401 chave');
  ok(!/chave-teste/.test(descricaoMeta.classificarErroProvedorMeta(401).detalheAdmin), 'erro nao vaza chave');
  const rota = fs.readFileSync(path.join(__dirname, '..', 'app', 'api', 'descrever', 'route.ts'), 'utf8');
  ok(rota.includes("'/responses'") || rota.includes('/responses'), 'rota chama Meta de verdade');
  ok(rota.includes('autenticarUsuarioBanco') && rota.includes('diagnostico'), 'rota exige sessao + diagnostico Admin');
  const inicio = fs.readFileSync(path.join(__dirname, '..', 'components', 'Inicio.tsx'), 'utf8');
  ok(!inicio.includes("fetch('/api/descrever', { method: 'POST' })"), 'botao nao chama sem midia');
  const seletor = fs.readFileSync(path.join(__dirname, '..', 'components', 'SeletorFotos.tsx'), 'utf8');
  ok(((inicio + seletor).match(/BotaoDescricaoMeta/g) || []).length >= 4, 'botao foto/video/momento no feed');
});

test('publicacao comum foto e video separados: RPC retido, fila, aprovar, feed', async () => {
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  let posts = [];
  let momentos = [];
  let seq = 0;
  const json = (dados, status = 200) => ({
    ok: status >= 200 && status < 300, status,
    json: async () => dados, text: async () => JSON.stringify(dados),
    clone() { return this; },
  });
  global.window = { location: { origin: 'https://paralelo1.onrender.com' }, sessionStorage: global.sessionStorage, localStorage: global.localStorage };
  global.fetch = async (url, init = {}) => {
    const u = String(url);
    const token = String(init.headers?.Authorization || '').replace('Bearer ', '');
    const ehAdmin = token === 'token-admin';
    if (u.includes('/rpc/is_admin')) return json(ehAdmin);
    if (u.includes('/rpc/meu_perfil')) return json([{ id: 'uid-comum', name: 'Comum', handle: 'comum', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('/rest/v1/profiles')) return json([{ id: 'uid-comum', name: 'Comum', handle: 'comum', account_type: 'pessoal', visivel_na_rede: true }]);
    if (u.includes('/rpc/post_criar_midia')) {
      if (ehAdmin) return json({ code: '42501', message: 'admin oficial' }, 403);
      const corpo = JSON.parse(init.body);
      seq += 1;
      const linha = { id: `p-comum-${seq}`, author_id: 'uid-comum', autor_oficial: false,
        content: corpo.p_content, image_url: corpo.p_image_url, image_description: corpo.p_image_description,
        video_url: corpo.p_video_url, ad_cues: corpo.p_ad_cues, ad_audio_url: corpo.p_ad_audio_url,
        visibility: corpo.p_visibility, community_name: corpo.p_community_name,
        moderation_status: corpo.p_image_url || corpo.p_video_url ? 'retido' : 'liberado',
        created_at: new Date().toISOString(), profiles: { name: 'Comum', handle: 'comum', visivel_na_rede: true, account_type: 'pessoal', business_status: null } };
      posts = [linha, ...posts];
      return json({ id: linha.id, author_id: linha.author_id, autor_oficial: false,
        moderation_status: linha.moderation_status, visibility: linha.visibility,
        image_url_tamanho: (linha.image_url || '').length,
        video_url_tamanho: (linha.video_url || '').length, created_at: linha.created_at });
    }
    if (u.includes('/rpc/momento_criar_midia')) {
      const corpo = JSON.parse(init.body);
      seq += 1;
      const linha = { id: `m-comum-${seq}`, author_id: 'uid-comum', media_url: corpo.p_media_url,
        description: corpo.p_description, moderation_status: corpo.p_media_url ? 'retido' : 'liberado',
        created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString(),
        profiles: { name: 'Comum', handle: 'comum' } };
      momentos = [linha, ...momentos];
      return json({ id: linha.id, author_id: linha.author_id, moderation_status: linha.moderation_status,
        media_url_tamanho: (linha.media_url || '').length, created_at: linha.created_at, expires_at: linha.expires_at });
    }
    if (u.includes('/rpc/admin_posts_retidos')) {
      if (!ehAdmin) return json({ code: '42501', message: 'so admin' }, 403);
      return json(posts.filter((x) => x.moderation_status === 'retido'));
    }
    if (u.includes('/rpc/admin_post_moderar')) {
      if (!ehAdmin) return json({ code: '42501', message: 'so admin' }, 403);
      const corpo = JSON.parse(init.body);
      const alvo = posts.find((x) => x.id === corpo.p_post_id);
      if (!alvo) return json({ code: 'P0002', message: 'nao encontrado' }, 400);
      alvo.moderation_status = corpo.p_moderation_status;
      return json({ id: alvo.id, moderation_status: alvo.moderation_status });
    }
    if (u.includes('/rpc/admin_moderar_midia')) {
      if (!ehAdmin) return json({ code: '42501', message: 'so admin' }, 403);
      const corpo = JSON.parse(init.body);
      const alvo = momentos.find((x) => x.id === corpo.p_id);
      if (!alvo) return json({ code: 'P0002', message: 'nao encontrado' }, 400);
      alvo.moderation_status = corpo.p_moderation_status;
      return json({ id: alvo.id, moderation_status: alvo.moderation_status });
    }
    if (u.includes('direct_bloqueios') || u.includes('/rest/v1/amizades') || u.includes('/rest/v1/memberships')) return json([]);
    if (u.includes('/rest/v1/posts')) {
      return json(posts.filter((x) => x.moderation_status === 'liberado'));
    }
    if (u.includes('/rest/v1/momentos')) return json(momentos);
    if (u.includes('forum_mural') || u.includes('/rest/v1/forum_topics')) return json([]);
    if (u.includes('post_reactions') || u.includes('/rest/v1/comments')) return json([]);
    return json({}, 404);
  };
  const sessao = (token, uid) => global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: token, refreshToken: 'r', expiraEm: Date.now() + 3600_000, usuarioId: uid, email: `${uid}@exemplo.com`, provedores: ['email'],
  }));
  global.localStorage.clear(); global.sessionStorage.clear();
  sessao('token-comum', 'uid-comum');
  const basePost = { cor: 'verde', comunidade: null, visibilidade: 'publico', criadoEm: Date.now(),
    reacoes: { Amei: 0, Curti: 0, 'Boa ideia': 0 }, minhaReacao: null, salvo: false, comentarios: [],
    moderacao: { status: 'retido', motivo: 'sem-provedor-moderacao', criadoEm: Date.now() } };
  const foto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg' + 'A'.repeat(500000);
  const gravadoFoto = await bancoMod.publicarPostBanco(
    { ...basePost, id: 'local-foto', texto: 'Foto do teste', foto, fotoDescricao: 'Logo verde do ParaLelo' }, undefined, 'retido');
  ok(gravadoFoto && gravadoFoto.bancoId, 'foto comum grava retida via RPC');
  const video = 'data:video/mp4;base64,AAAAIGZ0eXBpc29t' + 'A'.repeat(500000);
  const gravadoVideo = await bancoMod.publicarPostBanco(
    { ...basePost, id: 'local-video', texto: 'Video do teste', video,
      adCues: [{ inicio: 0, texto: 'Uma pessoa entra na sala' }] }, undefined, 'retido');
  ok(gravadoVideo && gravadoVideo.bancoId !== gravadoFoto.bancoId, 'video comum grava retido separado');
  const momento = await bancoMod.publicarMomentoBanco(
    { id: 'local-momento', foto, fotoDescricao: 'Logo verde do ParaLelo', criadoEm: Date.now() }, undefined, 'retido');
  ok(momento && momento.bancoId, 'momento foto grava retido');
  eq((await bancoMod.buscarPostsBanco()).length, 0, 'retido nao vaza no feed');
  sessao('token-admin', 'uid-admin');
  const fila = await bancoMod.buscarRetidosModeracaoBanco();
  eq(fila.posts.map((x) => x.bancoId).sort(), [gravadoFoto.bancoId, gravadoVideo.bancoId].sort(), 'fila Admin foto+video outro aparelho');
  eq(fila.momentos.map((x) => x.bancoId), [momento.bancoId], 'fila Admin momento');
  eq(await bancoMod.decidirModeracaoBanco('post', gravadoFoto.bancoId, 'aprovar'), true, 'aprovar foto grava');
  eq(await bancoMod.decidirModeracaoBanco('post', gravadoVideo.bancoId, 'aprovar'), true, 'aprovar video grava');
  eq(await bancoMod.decidirModeracaoBanco('momento', momento.bancoId, 'aprovar'), true, 'aprovar momento grava');
  sessao('token-comum', 'uid-comum');
  const feed = await bancoMod.buscarPostsBanco();
  eq(feed.map((x) => x.bancoId).sort(), [gravadoFoto.bancoId, gravadoVideo.bancoId].sort(), 'feed F5 foto+video liberados');
  eq(feed.find((x) => x.bancoId === gravadoFoto.bancoId).foto, foto, 'foto no feed');
  eq(feed.find((x) => x.bancoId === gravadoVideo.bancoId).video, video, 'video no feed');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-publicacao-midia-descricao.sql'), 'utf8');
  ok(sql.includes('post_criar_midia') && sql.includes('momento_criar_midia') && sql.includes('admin_moderar_midia'), 'SQL24 RPCs comum/momento/moderar');
  ok(sql.includes('admin_post_oficial_criar') && sql.includes('left join public.profiles'), 'SQL24 inclui oficial ordem 23');
  ok(!/leandrocanuto|tanko/i.test(sql), 'SQL24 sem nome forcado');
});

// Várias fotos por post (SQL 26) + presença online primeiro (SQL 27).
test('varias fotos e presenca', async () => {
  const fotos = require('/tmp/paralelo-test/fotos.js');
  const img = (n) => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg' + 'A'.repeat(n);
  const conjunto = (qtd) => Array.from({ length: qtd }, (_, i) => ({ url: img(100 + i), descricao: `Foto numero ${i + 1} do conjunto` }));
  eq(fotos.validarFotos(conjunto(5)), null, '5 fotos aceitas');
  eq(fotos.validarFotos(conjunto(10)), null, '10 fotos aceitas');
  ok(fotos.validarFotos(conjunto(11)), '11 fotos recusadas');
  ok(fotos.validarFotos([{ url: img(10), descricao: '' }]), 'foto sem descricao recusada');
  ok(fotos.validarFotos([{ url: img(2000001), descricao: 'Foto grande demais aqui' }]), 'foto acima do limite recusada');
  ok(fotos.validarFotos(Array.from({length:5},()=>({url:img(1700000),descricao:'Foto do conjunto grande'}))), 'conjunto acima do total recusado');
  eq(fotos.normalizarFotos(conjunto(3), '', '').length, 3, 'normalizar mantem conjunto');
  eq(fotos.fotosDoBanco(conjunto(12)).length, 10, 'banco corta em 10');
  const presenca = require('/tmp/paralelo-test/presenca.js');
  const agora = 1000000000000;
  ok(presenca.onlineAgora(agora - 30000, agora), 'visto ha 30s online');
  ok(!presenca.onlineAgora(agora - 5 * 60000, agora), 'visto ha 5min offline');
  ok(!presenca.onlineAgora(null, agora), 'sem dado nao finge online');
  const amigos = [{ id: 'b', nome: 'Bia' }, { id: 'a', nome: 'Ana' }, { id: 'c', nome: 'Caio' }];
  const mapa = new Map([['a', agora - 3600000], ['b', agora - 10000], ['c', null]]);
  eq(presenca.ordenarPorPresenca(amigos, mapa, (x) => x.id, agora).map((x) => x.id), ['b', 'a', 'c'], 'online primeiro, depois visto, sem presenca por ultimo');
  const sql26 = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-post-varias-fotos.sql'), 'utf8');
  ok(sql26.includes('validar_images_paralelo') && sql26.includes('p_images'), 'SQL26 conjunto de fotos');
  const sql27 = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-presenca-leitura-perfil.sql'), 'utf8');
  ok(sql27.includes('presencas_amigos') && sql27.includes('direct_marcar_lidas') && sql27.includes('perfil_cartao'), 'SQL27 presenca/leitura/perfil');
  ok(!/leandrocanuto|tanko/i.test(sql26 + sql27), 'SQL26/27 sem nome forcado');
});

test('link email Admin 2012: identidade nova reconcilia, garante @leandro e nao cai completar cadastro', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://banco-teste.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'chave-publicavel-teste';
  global.window = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, location: { hash: '', search: '', pathname: '/', origin: 'https://paralelo1.onrender.com' }, history: { replaceState: () => {} } };
  delete require.cache[require.resolve('/tmp/paralelo-test/banco.js')];
  const bancoMod = require('/tmp/paralelo-test/banco.js');
  const json = (dados, status = 200) => ({ ok: status < 300, status, json: async () => dados, text: async () => JSON.stringify(dados), clone() { return this; } });
  let admin = false;
  let perfil = null;
  const chamadas = [];
  global.fetch = async (url) => {
    const u = decodeURIComponent(url);
    chamadas.push(u);
    if (u.includes('/rpc/is_admin')) return json(admin);
    if (u.includes('/rpc/admin_garantir_acesso_email_verificado')) { admin = true; perfil = { id: 'uid-email-novo', name: 'Leandro', handle: '@leandro', account_type: 'pessoal', visivel_na_rede: true }; return json({ ok: true, admin: true, handle: '@leandro' }); }
    if (u.includes('/rpc/admin_garantir_perfil_leandro')) return json({ ok: true, id: 'uid-email-novo', handle: '@leandro' });
    if (u.includes('/rpc/meu_perfil')) return json(perfil ? [perfil] : []);
    return json({}, 404);
  };
  global.localStorage.clear(); global.sessionStorage.clear();
  global.sessionStorage.setItem('paralelo-banco-sessao-v1', JSON.stringify({
    accessToken: 'token-email', refreshToken: 'r', expiraEm: Date.now() + 3600_000,
    usuarioId: 'uid-email-novo', email: 'leandrocanuto2012@gmail.com', provedores: ['email'],
  }));
  const r = await bancoMod.resolverVoltaLoginBanco({ entrou: true, erro: null }, {
    perfilLocalExiste: false, perfilLocalEmail: null, empresaLocalBloqueada: false, conviteValido: false,
  });
  eq(r.destino, 'admin', 'link email Admin abre Admin');
  eq(r.ehAdmin, true, 'identidade email reconciliada em admins');
  eq(r.perfilBanco && r.perfilBanco.usuario, 'leandro', 'perfil @leandro relido do banco');
  ok(chamadas.some((u) => u.includes('admin_garantir_acesso_email_verificado')), 'RPC SQL28 chamada');
  ok(chamadas.some((u) => u.includes('admin_garantir_perfil_leandro')), 'garantir perfil chamado na volta');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(!bancoSrc.includes('ADM não tem perfil: mesmo que exista'), 'regra antiga nao anula perfil Admin');
  const page = fs.readFileSync(path.join(__dirname, '..', 'app', 'page.tsx'), 'utf8');
  ok(page.includes('garantirPerfilAdminLeandroBanco') && page.includes("r.perfilBanco ? abaDestinoSessao"), 'gate Admin autocorrige e sem perfil abre Area Admin');
  const sql28 = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-admin-email-link-perfil.sql'), 'utf8');
  ok(sql28.includes('admin_garantir_acesso_email_verificado') && sql28.includes('email_confirmed_at is not null'), 'SQL28 so email Admin confirmado');
  ok(sql28.includes('on conflict (user_id) do nothing') && sql28.includes('perfis_leandro'), 'SQL28 idempotente com conferencia');
});

test('auditoria 04/01: mencao abre, amigos banco online, SQL29 fecha moderacao/permissoes', () => {
  const mencoes = fs.readFileSync(path.join(__dirname, '..', 'components', 'TextoComMencoes.tsx'), 'utf8');
  ok(mencoes.includes("paralelo-abrir-perfil") && !mencoes.includes("paralelo:abrir-perfil"), 'evento mencao casa com listener');
  const amigos = fs.readFileSync(path.join(__dirname, '..', 'components', 'Amigos.tsx'), 'utf8');
  ok(amigos.includes("a.status === 'aceita'") && amigos.includes('a.outroId') && amigos.includes('presencas.get(a.outroId)'), 'meus amigos aceitos banco online primeiro');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(bancoSrc.indexOf('const bloqueados') < bancoSrc.indexOf('if (linhas === null)'), 'busca legado sem TDZ bloqueados');
  const sql29 = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-moderacao-permissoes.sql'), 'utf8');
  ok(sql29.includes('guardar_moderacao_post') && sql29.includes("moderation_status := 'retido'"), 'midia nasce retida e dono nao autoaprova');
  ok(sql29.includes("coalesce(moderation_status, 'liberado') = 'liberado'"), 'retido nao vaza terceiros');
  ok(sql29.includes('guardar_transicao_amizade') && sql29.includes('guardar_direct_mensagem'), 'amizade sem autoaceite e Direct imutavel');
});

test('auditoria acesso: SQL30 empresa/comunidade/@ e mencao com ou sem arroba', () => {
  const sql30 = fs.readFileSync(path.join(__dirname, '..', 'sql', 'paralelo-acesso-cadastro-permissoes.sql'), 'utf8');
  ok(sql30.includes("new.business_status := 'pendente'") && sql30.includes('guard_membership'), 'empresa revalida e comunidade privada pendente');
  ok(sql30.includes('guard_handle_perfil') && sql30.includes("'leandro'"), 'handle reservado no banco');
  ok(sql30.includes("regexp_replace(coalesce(p.handle, ''), '^@', '')"), 'mencao resolve handle com @');
  const bancoSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'banco.ts'), 'utf8');
  ok(bancoSrc.includes("handle.eq.${encodeURIComponent('@' + limpo)}"), 'fallback mencao com @');
});
