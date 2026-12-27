// Forca da Família — servidor central (Etapa 1)
// Node puro, sem dependências. Guarda as salas em memória.
// Serve também os arquivos do cliente (PWA) na mesma porta.
// Mesma arquitetura provada da Adedonha da Família.
//
// Fases da sala: 'espera' -> 'rodada' -> 'resultado' -> 'rodada' (próxima
// rodada direto, sem voltar à configuração) ... -> 'fim-partida'.
// O servidor é a fonte da verdade: sorteia a palavra, controla os turnos e
// o cronômetro, apura os pontos. A palavra NUNCA sai do servidor durante a
// rodada — o cliente só recebe a máscara (letras reveladas e espaços).
//
// Regras combinadas:
// - Turnos: cada jogador, na sua vez, chuta uma letra. Acertou: +10 por
//   ocorrência e CONTINUA na vez (pode passar voluntariamente). Errou:
//   desenha uma parte do boneco e passa a vez.
// - Completar a palavra com letra: +30 de bônus. Chutar a palavra inteira
//   e acertar: +10 por letra ainda escondida + 50 de bônus. Errar o chute
//   da palavra: desenha uma parte e passa a vez (sem perder pontos).
// - Acento não importa: chutar "A" revela A, Á, À, Â e Ã. Ç conta como C.
// - Se os erros completarem o boneco, a forca vence a rodada.
// - Cronômetro por turno opcional: estourou, passa a vez (sem erro).

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORTA = process.env.PORT || 3000;
const PASTA_CLIENTE = path.join(__dirname, '..', 'cliente');
const MAX_JOGADORES = 8;
const MIN_JOGADORES = 2;
// Avatares por jogador: mesma grade da Adedonha. O servidor só aceita
// avatar desta lista; qualquer outra coisa cai no padrão.
const AVATARES = ['🐝','🦁','🐸','🦊','🐙','🦄','🐢','🦉','🐶','🐱','🐼','🐵','🦋','🐞','🦜','🐠','🚀','⚽','🎸','🌵','🍍','👑','🎩','🌻','🍉','🚗','✈️','🎲','🏀','🍦','⭐','❤️'];
const AVATAR_PADRAO = '🐝';
function validarAvatar(avatar) {
  return AVATARES.includes(avatar) ? avatar : AVATAR_PADRAO;
}

// Banco de palavras por tema (pt-BR). Sem repetir na sala até esgotar o tema.
const TEMAS = {
  animais: { rotulo: 'Animais', emoji: '🦁', palavras: [
    'cachorro','gato','cavalo','vaca','porco','galinha','pato','ovelha','cabra','coelho',
    'tartaruga','jacaré','macaco','elefante','girafa','leão','tigre','zebra','hipopótamo','rinoceronte',
    'canguru','pinguim','coruja','águia','tubarão','baleia','golfinho','polvo','borboleta','formiga',
    'aranha','caranguejo','camaleão','preguiça','tamanduá','capivara','arara','tucano','beija-flor','abelha',
  ]},
  frutas: { rotulo: 'Frutas', emoji: '🍍', palavras: [
    'banana','maçã','laranja','limão','mamão','manga','abacaxi','melancia','morango','uva',
    'pera','pêssego','ameixa','goiaba','maracujá','acerola','caju','umbu','seriguela','graviola',
    'jaca','pitanga','jabuticaba','romã','figo','caqui','abacate','coco','açaí','cupuaçu',
    'tamarindo','carambola','lichia','framboesa','amora','cereja','melão','tangerina','mexerica','kiwi',
  ]},
  profissoes: { rotulo: 'Profissões', emoji: '👩‍🏫', palavras: [
    'professor','médico','enfermeiro','dentista','advogado','engenheiro','arquiteto','pedreiro','eletricista','encanador',
    'mecânico','motorista','cozinheiro','garçom','padeiro','açougueiro','barbeiro','cabeleireiro','policial','bombeiro',
    'carteiro','fazendeiro','pescador','artesão','músico','cantor','ator','escritor','jornalista','fotógrafo',
    'programador','veterinário','farmacêutico','psicólogo','contador','juiz','vereador','apicultor','costureira','vigia',
  ]},
  lugares: { rotulo: 'Lugares do Brasil', emoji: '🇧🇷', palavras: [
    'João Pessoa','Recife','Fortaleza','Natal','Maceió','Aracaju','Salvador','Teresina','São Luís','Belém',
    'Manaus','Brasília','Goiânia','Curitiba','Florianópolis','Porto Alegre','São Paulo','Rio de Janeiro','Belo Horizonte','Vitória',
    'Cuiabá','Campo Grande','Palmas','Macapá','Boa Vista','Rio Branco','Porto Velho','Olinda','Caruaru','Campina Grande',
    'Mossoró','Sobral','Petrolina','Juazeiro do Norte','Feira de Santana','Parnaíba','Crato','Quixadá','Patos','Sousa',
  ]},
  casa: { rotulo: 'Objetos da casa', emoji: '🏠', palavras: [
    'cadeira','mesa','sofá','cama','armário','geladeira','fogão','micro-ondas','liquidificador','televisão',
    'ventilador','chuveiro','espelho','toalha','travesseiro','cobertor','lâmpada','vassoura','panela','frigideira',
    'prato','copo','garfo','colher','faca','tesoura','relógio','telefone','computador','impressora',
    'mochila','guarda-chuva','chave','porta','janela','tapete','cortina','balde','ferro de passar','máquina de lavar',
  ]},
  natureza: { rotulo: 'Abelhas e natureza', emoji: '🐝', palavras: [
    'abelha','uruçu','jandaíra','jataí','tiúba','canudo','mirim','mel','favo','colmeia',
    'caixa','rainha','operária','zangão','pólen','néctar','própolis','cera','ferrão','meliponário',
    'flor','jardim','quintal','árvore','folha','rio','mar','praia','sol','lua',
    'estrela','chuva','vento','nuvem','montanha','floresta','campo','semente','terra','cachoeira',
  ]},
  historias: { rotulo: 'Personagens e histórias', emoji: '📚', palavras: [
    'Cinderela','Branca de Neve','Chapeuzinho Vermelho','João e Maria','Pinóquio','Peter Pan','Alice','Robin Hood','Rei Arthur','Dom Quixote',
    'Saci-Pererê','Curupira','Iara','Boitatá','Caipora','Boto','Sherlock Holmes','Drácula','Frankenstein','Rapunzel',
    'Bela Adormecida','Gato de Botas','Patinho Feio','Três Porquinhos','Pé de Feijão','Aladim','Simbad','Hércules','Zeus','Atena',
    'Poseidon','Medusa','Minotauro','Fênix','Unicórnio','Dragão','Sereia','Pirata','Tesouro','Castelo',
  ]},
};

// Dificuldade: erros permitidos + preferência de tamanho da palavra.
// fácil: palavras mais curtas e 8 erros; normal: qualquer, 6 erros;
// difícil: palavras mais longas e só 5 erros.
const DIFICULDADES = {
  facil: { rotulo: 'Fácil', maxErros: 8, maxLetras: 7 },
  normal: { rotulo: 'Normal', maxErros: 6 },
  dificil: { rotulo: 'Difícil', maxErros: 5, minLetras: 8 },
};

const CONFIG_PADRAO = {
  tema: 'sorteado',        // 'sorteado' ou chave de TEMAS
  rodadasPartida: 5,       // 0 = partida livre; 3, 5, 10 na tela
  tempoTurnoSegundos: 30,  // 0 = sem cronômetro; 15 ou 30 na tela
  dificuldade: 'normal',
};

// salas: codigo -> { codigo, jogadores, fase, config, rodada, numeroRodada,
//   palavrasUsadas: {tema: [palavras]}, placar, historico, rodadasConcluidas }
const salas = new Map();

// Ranking geral da família: acumulado entre partidas, por nome do jogador.
// LIMITAÇÃO HONESTA (mesma da Adedonha): fica na memória do servidor
// gratuito — se ele reiniciar ou dormir, o ranking zera.
const rankingGeral = new Map();

function visaoRanking() {
  return [...rankingGeral.values()]
    .sort((a, b) => b.pontos - a.pontos || b.vitorias - a.vitorias ||
      a.nome.localeCompare(b.nome, 'pt-BR'));
}

function alimentarRanking(sala) {
  const placar = visaoPlacar(sala);
  for (const entrada of placar) {
    const chave = normalizarTexto(entrada.nome);
    const geral = rankingGeral.get(chave) ||
      { nome: entrada.nome, avatar: AVATAR_PADRAO, pontos: 0, partidas: 0, vitorias: 0 };
    geral.nome = entrada.nome;
    if (entrada.avatar) geral.avatar = entrada.avatar;
    geral.pontos += entrada.pontos;
    geral.partidas += 1;
    if (entrada.lider) geral.vitorias += 1;
    rankingGeral.set(chave, geral);
  }
}

const LETRAS_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0, 1 (confundem)
function gerarCodigo() {
  let codigo;
  do {
    codigo = Array.from({ length: 6 }, () =>
      LETRAS_CODIGO[crypto.randomInt(LETRAS_CODIGO.length)]
    ).join('');
  } while (salas.has(codigo));
  return codigo;
}

// Texto comparável: sem acento (Ç vira C), minúsculas, espaços arrumados.
function normalizarTexto(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/-/g, ' ').replace(/\s+/g, ' ');
}

// Letra-base de um caractere da palavra: 'Á' -> 'A', 'Ç' -> 'C'.
// Espaço e hífen não são letras: já nascem revelados.
function letraBase(caractere) {
  const limpo = caractere.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^[A-Za-z]$/.test(limpo) ? limpo.toUpperCase() : null;
}

function contarLetras(palavra) {
  return [...palavra].filter(c => letraBase(c)).length;
}

// Máscara para o cliente: array com a letra revelada, ' ' / '-' já visíveis
// ou null onde ainda está escondido. A palavra em si nunca vai junto.
function mascaraDaPalavra(rodada) {
  return [...rodada.palavra].map(c => {
    const base = letraBase(c);
    if (!base) return c;
    return rodada.letrasCertas.includes(base) || rodada.revelada ? c.toUpperCase() : null;
  });
}

function palavraCompleta(rodada) {
  return [...rodada.palavra].every(c => {
    const base = letraBase(c);
    return !base || rodada.letrasCertas.includes(base);
  });
}

function sortearPalavra(sala) {
  // Gancho só para os testes automatizados (variável de ambiente que o
  // servidor de verdade não define): fixa a palavra para conferir a conta.
  if (process.env.FORCA_PALAVRA_FIXA) {
    return { tema: 'natureza', palavra: process.env.FORCA_PALAVRA_FIXA };
  }
  const chaves = Object.keys(TEMAS);
  const tema = sala.config.tema === 'sorteado'
    ? chaves[crypto.randomInt(chaves.length)]
    : sala.config.tema;
  const dif = DIFICULDADES[sala.config.dificuldade];
  const usadas = sala.palavrasUsadas[tema] || (sala.palavrasUsadas[tema] = []);
  let disponiveis = TEMAS[tema].palavras.filter(p => !usadas.includes(p));
  if (disponiveis.length === 0) { // esgotou o tema: começa ciclo novo
    sala.palavrasUsadas[tema] = [];
    disponiveis = [...TEMAS[tema].palavras];
  }
  // Preferência de tamanho da dificuldade; se sobrar pouca opção, vale tudo.
  let pool = disponiveis;
  if (dif.maxLetras) pool = disponiveis.filter(p => contarLetras(p) <= dif.maxLetras);
  if (dif.minLetras) pool = disponiveis.filter(p => contarLetras(p) >= dif.minLetras);
  if (pool.length < 8) pool = disponiveis;
  const palavra = pool[crypto.randomInt(pool.length)];
  sala.palavrasUsadas[tema].push(palavra);
  return { tema, palavra };
}

function registrarEvento(rodada, tipo, jogador, extra = {}) {
  rodada.ultimoEvento = {
    id: (rodada.ultimoEvento ? rodada.ultimoEvento.id : 0) + 1,
    tipo,
    nome: jogador ? jogador.nome : null,
    avatar: jogador ? jogador.avatar : null,
    ...extra,
  };
}

function reiniciarCronometro(sala) {
  const tempo = sala.config.tempoTurnoSegundos;
  sala.rodada.turnoTerminaEm = tempo > 0 ? Date.now() + tempo * 1000 : null;
}

// Passa a vez para o próximo jogador presente na ordem da rodada.
// Quem entrou no meio já foi acrescentado ao fim da ordem.
function avancarVez(sala) {
  const r = sala.rodada;
  const presentes = new Set(sala.jogadores.map(j => j.id));
  if (presentes.size === 0) { r.vezDe = null; return; }
  // Anda a partir da posição de quem estava na vez na ordem original —
  // inclusive quando essa pessoa acabou de sair da sala.
  const atual = r.ordem.indexOf(r.vezDe);
  for (let passo = 1; passo <= r.ordem.length; passo++) {
    const candidato = r.ordem[(atual + passo) % r.ordem.length];
    if (presentes.has(candidato)) { r.vezDe = candidato; break; }
  }
  reiniciarCronometro(sala);
}

// Se quem está na vez saiu/sumiu, a vez anda sozinha — a partida não trava.
function garantirVez(sala) {
  if (sala.fase !== 'rodada' || !sala.rodada) return;
  if (sala.jogadores.length === 0) return;
  if (!sala.jogadores.some(j => j.id === sala.rodada.vezDe)) avancarVez(sala);
}

function encerrarRodada(sala, vencedor, motivo) {
  const r = sala.rodada;
  r.revelada = true;
  r.vencedor = vencedor ? { id: vencedor.id, nome: vencedor.nome, avatar: vencedor.avatar } : null;
  r.motivoFim = motivo; // 'completou' | 'palavra' | 'forca'
  const pontosPorNome = {};
  for (const [id, nome] of Object.entries(r.nomes)) {
    const total = r.pontos[id] || 0;
    pontosPorNome[nome] = total;
    const chave = normalizarTexto(nome);
    const entrada = sala.placar[chave] || { nome, pontos: 0 };
    entrada.nome = nome;
    entrada.avatar = r.avatares[id] || AVATAR_PADRAO;
    entrada.pontos += total;
    sala.placar[chave] = entrada;
  }
  sala.rodadasConcluidas += 1;
  sala.historico.push({
    numero: sala.rodadasConcluidas,
    tema: TEMAS[r.tema].rotulo,
    palavra: r.palavra.toUpperCase(),
    vencedor: vencedor ? vencedor.nome : null,
    pontos: pontosPorNome,
  });
  const fimDaPartida = sala.config.rodadasPartida > 0 &&
    sala.rodadasConcluidas >= sala.config.rodadasPartida;
  sala.fase = fimDaPartida ? 'fim-partida' : 'resultado';
  if (fimDaPartida) alimentarRanking(sala);
}

function comecarRodada(sala) {
  const { tema, palavra } = sortearPalavra(sala);
  sala.numeroRodada += 1;
  // Quem começa a rodada gira: cada rodada, o próximo da ordem de entrada.
  const ordem = sala.jogadores.map(j => j.id);
  const inicio = (sala.numeroRodada - 1) % ordem.length;
  sala.rodada = {
    numero: sala.numeroRodada,
    numeroNaPartida: sala.rodadasConcluidas + 1,
    tema,
    palavra,
    letrasCertas: [],
    letrasErradas: [],
    erros: 0,
    maxErros: DIFICULDADES[sala.config.dificuldade].maxErros,
    ordem,
    vezDe: ordem[inicio],
    turnoTerminaEm: null,
    pontos: {},
    nomes: {},
    avatares: {},
    revelada: false,
    vencedor: null,
    motivoFim: null,
    ultimoEvento: null,
  };
  for (const j of sala.jogadores) {
    sala.rodada.pontos[j.id] = 0;
    sala.rodada.nomes[j.id] = j.nome;
    sala.rodada.avatares[j.id] = j.avatar;
  }
  reiniciarCronometro(sala);
  sala.fase = 'rodada';
}

function zerarPartida(sala) {
  sala.placar = {};
  sala.historico = [];
  sala.rodadasConcluidas = 0;
}

// Avança conforme o relógio: cronômetro do turno estourou, passa a vez.
function atualizarFase(sala) {
  garantirVez(sala);
  if (sala.fase === 'rodada' && sala.rodada && sala.rodada.turnoTerminaEm &&
      Date.now() >= sala.rodada.turnoTerminaEm) {
    const quemEstava = sala.jogadores.find(j => j.id === sala.rodada.vezDe);
    registrarEvento(sala.rodada, 'tempo', quemEstava,
      { texto: quemEstava ? `O tempo de ${quemEstava.nome} acabou!` : 'O tempo acabou!' });
    avancarVez(sala);
  }
}

function limparSalasVelhas() {
  const agora = Date.now();
  for (const [codigo, sala] of salas) {
    // remove jogadores sem sinal há mais de 60s (placar e histórico ficam)
    sala.jogadores = sala.jogadores.filter(j => agora - j.ultimoSinal < 60000);
    if (sala.jogadores.length === 0) { salas.delete(codigo); continue; }
    if (!sala.jogadores.some(j => j.anfitriao)) sala.jogadores[0].anfitriao = true;
    atualizarFase(sala);
  }
}
setInterval(limparSalasVelhas, 1000);

// Placar ordenado: quem está na sala (mesmo com 0) + quem já pontuou e saiu.
function visaoPlacar(sala) {
  const porNome = new Map();
  for (const entrada of Object.values(sala.placar))
    porNome.set(normalizarTexto(entrada.nome),
      { nome: entrada.nome, avatar: entrada.avatar || AVATAR_PADRAO,
        pontos: entrada.pontos, presente: false, jogadorId: null });
  for (const j of sala.jogadores) {
    const chave = normalizarTexto(j.nome);
    const entrada = porNome.get(chave) || { nome: j.nome, pontos: 0 };
    entrada.nome = j.nome;
    entrada.avatar = j.avatar || AVATAR_PADRAO;
    entrada.presente = true;
    entrada.jogadorId = j.id;
    porNome.set(chave, entrada);
  }
  const lista = [...porNome.values()]
    .sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR'));
  const maior = lista.length ? lista[0].pontos : 0;
  for (const entrada of lista)
    entrada.lider = sala.historico.length > 0 && entrada.pontos === maior;
  return lista;
}

function visaoPartida(sala) {
  const total = sala.config.rodadasPartida > 0 ? sala.config.rodadasPartida : null;
  return {
    rodadasTotal: total, // null = partida livre
    concluidas: sala.rodadasConcluidas,
    rodadaAtual: sala.rodadasConcluidas + (sala.fase === 'rodada' ? 1 : 0),
  };
}

function visaoRodada(sala) {
  const r = sala.rodada;
  if (!r) return null;
  const vez = sala.jogadores.find(j => j.id === r.vezDe);
  return {
    numero: r.numero,
    numeroNaPartida: r.numeroNaPartida,
    tema: r.tema,
    temaRotulo: TEMAS[r.tema].rotulo,
    temaEmoji: TEMAS[r.tema].emoji,
    mascara: mascaraDaPalavra(r),
    // A palavra só é revelada quando a rodada termina.
    palavra: r.revelada ? r.palavra.toUpperCase() : null,
    letrasCertas: r.letrasCertas,
    letrasErradas: r.letrasErradas,
    erros: r.erros,
    maxErros: r.maxErros,
    vezDe: vez ? { id: vez.id, nome: vez.nome, avatar: vez.avatar } : null,
    turnoTerminaEm: r.turnoTerminaEm,
    agoraServidor: Date.now(),
    tempoRestanteMs: r.turnoTerminaEm ? Math.max(0, r.turnoTerminaEm - Date.now()) : null,
    pontosRodada: Object.keys(r.nomes).map(id => ({
      jogadorId: id, nome: r.nomes[id],
      avatar: r.avatares[id] || AVATAR_PADRAO, pontos: r.pontos[id] || 0,
    })).sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR')),
    vencedor: r.vencedor,
    motivoFim: r.motivoFim,
    ultimoEvento: r.ultimoEvento,
  };
}

function visaoSala(sala) {
  atualizarFase(sala);
  const placar = visaoPlacar(sala);
  return {
    codigo: sala.codigo,
    fase: sala.fase,
    config: sala.config,
    temas: Object.entries(TEMAS).map(([chave, t]) =>
      ({ chave, rotulo: t.rotulo, emoji: t.emoji })),
    partida: visaoPartida(sala),
    placar,
    historico: sala.historico,
    campeoes: sala.fase === 'fim-partida'
      ? placar.filter(p => p.lider).map(p => p.nome) : null,
    jogadores: sala.jogadores.map(j => ({
      id: j.id, nome: j.nome, avatar: j.avatar || AVATAR_PADRAO, anfitriao: j.anfitriao,
    })),
    total: sala.jogadores.length,
    minimo: MIN_JOGADORES,
    maximo: MAX_JOGADORES,
    rodada: visaoRodada(sala),
  };
}

function responderJson(res, status, objeto) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(objeto));
}

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let dados = '';
    req.on('data', parte => { dados += parte; if (dados.length > 100000) req.destroy(); });
    req.on('end', () => {
      try { resolve(dados ? JSON.parse(dados) : {}); }
      catch { reject(new Error('corpo invalido')); }
    });
    req.on('error', reject);
  });
}

function nomeValido(nome) {
  return typeof nome === 'string' && nome.trim().length >= 1 && nome.trim().length <= 20;
}

// A tela oferece tema sorteado ou fixo, partida livre/3/5/10 rodadas,
// cronômetro desligado/15/30s e 3 dificuldades. O servidor aceita tempos
// de 1 a 120s e partidas de até 20 rodadas (flexibilidade e teste).
function validarConfig(bruta, atual) {
  if (!bruta || typeof bruta !== 'object') return { config: atual };
  const config = { ...atual };
  if (bruta.tema !== undefined) {
    if (bruta.tema !== 'sorteado' && !TEMAS[bruta.tema])
      return { erro: 'Escolha um tema da lista ou deixe o tema sorteado.' };
    config.tema = bruta.tema;
  }
  if (bruta.rodadasPartida !== undefined) {
    if (!Number.isInteger(bruta.rodadasPartida) || bruta.rodadasPartida < 0 || bruta.rodadasPartida > 20)
      return { erro: 'A partida pode ser livre ou ter de 1 a 20 rodadas.' };
    config.rodadasPartida = bruta.rodadasPartida;
  }
  if (bruta.tempoTurnoSegundos !== undefined) {
    if (!Number.isInteger(bruta.tempoTurnoSegundos) || bruta.tempoTurnoSegundos < 0 || bruta.tempoTurnoSegundos > 120)
      return { erro: 'O tempo por turno é desligado, 15 ou 30 segundos.' };
    config.tempoTurnoSegundos = bruta.tempoTurnoSegundos;
  }
  if (bruta.dificuldade !== undefined) {
    if (!DIFICULDADES[bruta.dificuldade])
      return { erro: 'A dificuldade é fácil, normal ou difícil.' };
    config.dificuldade = bruta.dificuldade;
  }
  return { config };
}

async function tratarApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/ranking') {
    return responderJson(res, 200, { ranking: visaoRanking() });
  }

  // POST /api/salas {nome, avatar} -> cria sala
  if (req.method === 'POST' && url.pathname === '/api/salas') {
    const { nome, avatar } = await lerCorpo(req);
    if (!nomeValido(nome)) return responderJson(res, 400, { erro: 'Escreva seu nome para criar a sala.' });
    const codigo = gerarCodigo();
    const jogador = { id: crypto.randomUUID(), nome: nome.trim(),
      avatar: validarAvatar(avatar), anfitriao: true, ultimoSinal: Date.now() };
    const sala = {
      codigo, jogadores: [jogador], criadaEm: Date.now(),
      fase: 'espera', config: { ...CONFIG_PADRAO }, rodada: null,
      numeroRodada: 0, palavrasUsadas: {}, placar: {}, historico: [],
      rodadasConcluidas: 0,
    };
    salas.set(codigo, sala);
    return responderJson(res, 201, { voce: { id: jogador.id }, sala: visaoSala(sala) });
  }

  const m = url.pathname.match(/^\/api\/salas\/([A-Za-z0-9]{6})(\/entrar|\/sair|\/sinal|\/config|\/iniciar|\/chutar-letra|\/chutar-palavra|\/passar-vez|\/nova-rodada|\/voltar-espera|\/zerar-placar|\/nova-partida|\/zerar-ranking)?$/);
  if (!m) return responderJson(res, 404, { erro: 'Caminho não encontrado.' });
  const codigo = m[1].toUpperCase();
  const acao = m[2] || '';
  const sala = salas.get(codigo);

  if (req.method === 'GET' && acao === '') {
    if (!sala) return responderJson(res, 404, { erro: 'Não achei nenhuma sala com esse código. Confira as letras e tente de novo.' });
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  if (req.method !== 'POST') return responderJson(res, 405, { erro: 'Método não permitido.' });
  const corpo = await lerCorpo(req);

  // POST /entrar {nome, avatar}
  if (acao === '/entrar') {
    const { nome, avatar } = corpo;
    if (!nomeValido(nome)) return responderJson(res, 400, { erro: 'Escreva seu nome para entrar na sala.' });
    if (!sala) return responderJson(res, 404, { erro: 'Não achei nenhuma sala com esse código. Confira as letras e tente de novo.' });
    atualizarFase(sala);
    if (sala.jogadores.length >= MAX_JOGADORES) return responderJson(res, 409, { erro: 'Essa sala já está cheia (8 jogadores).' });
    if (sala.jogadores.some(j => j.nome.toLowerCase() === nome.trim().toLowerCase()))
      return responderJson(res, 409, { erro: 'Já tem alguém com esse nome na sala. Use outro nome ou um apelido.' });
    const jogador = { id: crypto.randomUUID(), nome: nome.trim(),
      avatar: validarAvatar(avatar), anfitriao: false, ultimoSinal: Date.now() };
    sala.jogadores.push(jogador);
    // Quem entra no meio da rodada entra no fim da fila de turnos e já joga.
    if (sala.rodada && sala.fase === 'rodada') {
      sala.rodada.ordem.push(jogador.id);
      sala.rodada.pontos[jogador.id] = 0;
      sala.rodada.nomes[jogador.id] = jogador.nome;
      sala.rodada.avatares[jogador.id] = jogador.avatar;
    }
    return responderJson(res, 200, { voce: { id: jogador.id }, sala: visaoSala(sala) });
  }

  if (!sala) return responderJson(res, 404, { erro: 'A sala não existe mais. Crie uma nova ou entre com outro código.' });
  atualizarFase(sala);
  const jogador = sala.jogadores.find(j => j.id === corpo.jogadorId);
  if (!jogador) return responderJson(res, 404, { erro: 'Você não está mais nessa sala. Entre de novo com o código.' });
  jogador.ultimoSinal = Date.now();

  // POST /sinal {jogadorId} -> "estou aqui" + estado atual (reconexão também)
  if (acao === '/sinal') {
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // POST /sair {jogadorId}
  if (acao === '/sair') {
    const eraVezDele = sala.rodada && sala.rodada.vezDe === jogador.id;
    sala.jogadores = sala.jogadores.filter(j => j.id !== jogador.id);
    if (sala.jogadores.length === 0) salas.delete(codigo);
    else {
      if (!sala.jogadores.some(j => j.anfitriao)) sala.jogadores[0].anfitriao = true;
      if (eraVezDele) garantirVez(sala);
    }
    return responderJson(res, 200, { ok: true });
  }

  // POST /config {jogadorId, config} -> só o anfitrião, só na espera
  if (acao === '/config') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião muda a configuração da partida.' });
    if (sala.fase !== 'espera') return responderJson(res, 409, { erro: 'A configuração só muda na sala de espera.' });
    const { config, erro } = validarConfig(corpo.config, sala.config);
    if (erro) return responderJson(res, 400, { erro });
    sala.config = config;
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // POST /iniciar {jogadorId, config?} -> só o anfitrião, da sala de espera
  if (acao === '/iniciar') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião começa a partida.' });
    if (sala.fase !== 'espera') return responderJson(res, 409, { erro: 'Já tem uma rodada acontecendo.' });
    if (sala.jogadores.length < MIN_JOGADORES)
      return responderJson(res, 409, { erro: 'A forca é coletiva: precisa de pelo menos 2 jogadores na sala. Chame a família pelo código!' });
    const { config, erro } = validarConfig(corpo.config, sala.config);
    if (erro) return responderJson(res, 400, { erro });
    sala.config = config;
    comecarRodada(sala);
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // Daqui em diante: jogadas da rodada, só quem está na vez.
  if (acao === '/chutar-letra' || acao === '/chutar-palavra' || acao === '/passar-vez') {
    if (sala.fase !== 'rodada' || !sala.rodada)
      return responderJson(res, 409, { erro: 'Não tem rodada acontecendo agora.' });
    garantirVez(sala);
    if (sala.rodada.vezDe !== jogador.id) {
      const vez = sala.jogadores.find(j => j.id === sala.rodada.vezDe);
      return responderJson(res, 409, {
        erro: vez ? `Agora é a vez de ${vez.nome}. Aguenta aí!` : 'Aguarde a sua vez.' });
    }
    const r = sala.rodada;

    if (acao === '/passar-vez') {
      registrarEvento(r, 'passou', jogador, { texto: `${jogador.nome} passou a vez.` });
      avancarVez(sala);
      return responderJson(res, 200, { sala: visaoSala(sala) });
    }

    if (acao === '/chutar-letra') {
      const base = typeof corpo.letra === 'string' && corpo.letra.trim().length === 1
        ? letraBase(corpo.letra.trim()) : null;
      if (!base) return responderJson(res, 400, { erro: 'Chute uma letra de A a Z.' });
      if (r.letrasCertas.includes(base) || r.letrasErradas.includes(base))
        return responderJson(res, 409, { erro: `A letra ${base} já foi chutada. Escolha outra.` });
      const ocorrencias = [...r.palavra].filter(c => letraBase(c) === base).length;
      if (ocorrencias > 0) {
        r.letrasCertas.push(base);
        let pontos = ocorrencias * 10;
        const completou = palavraCompleta(r);
        if (completou) pontos += 30;
        r.pontos[jogador.id] = (r.pontos[jogador.id] || 0) + pontos;
        registrarEvento(r, 'acerto', jogador,
          { letra: base, pontos, texto: `${jogador.nome} acertou a letra ${base}! +${pontos}` });
        if (completou) encerrarRodada(sala, jogador, 'completou');
        else reiniciarCronometro(sala); // acertou, continua na vez
      } else {
        r.letrasErradas.push(base);
        r.erros += 1;
        registrarEvento(r, 'erro', jogador,
          { letra: base, texto: `${jogador.nome} chutou ${base}... não tem!` });
        if (r.erros >= r.maxErros) encerrarRodada(sala, null, 'forca');
        else avancarVez(sala);
      }
      return responderJson(res, 200, { sala: visaoSala(sala) });
    }

    // /chutar-palavra {palavra}
    const chute = typeof corpo.palavra === 'string' ? corpo.palavra.trim() : '';
    if (!chute) return responderJson(res, 400, { erro: 'Escreva a palavra que você acha que é.' });
    if (normalizarTexto(chute) === normalizarTexto(r.palavra)) {
      const escondidas = [...r.palavra].filter(c => {
        const base = letraBase(c);
        return base && !r.letrasCertas.includes(base);
      }).length;
      const pontos = escondidas * 10 + 50;
      r.pontos[jogador.id] = (r.pontos[jogador.id] || 0) + pontos;
      // Revela tudo para a tela de resultado.
      for (const c of r.palavra) {
        const base = letraBase(c);
        if (base && !r.letrasCertas.includes(base)) r.letrasCertas.push(base);
      }
      registrarEvento(r, 'palavra-certa', jogador,
        { pontos, texto: `${jogador.nome} chutou a palavra e acertou! +${pontos}` });
      encerrarRodada(sala, jogador, 'palavra');
    } else {
      r.erros += 1;
      registrarEvento(r, 'palavra-errada', jogador,
        { texto: `${jogador.nome} chutou a palavra... errou!` });
      if (r.erros >= r.maxErros) encerrarRodada(sala, null, 'forca');
      else avancarVez(sala);
    }
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // POST /nova-rodada {jogadorId} -> do resultado, próxima rodada direto
  if (acao === '/nova-rodada') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião chama a próxima rodada.' });
    if (sala.fase !== 'resultado') return responderJson(res, 409, { erro: 'A rodada ainda não terminou.' });
    if (sala.jogadores.length < MIN_JOGADORES)
      return responderJson(res, 409, { erro: 'Precisa de pelo menos 2 jogadores para a próxima rodada.' });
    comecarRodada(sala);
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // POST /voltar-espera {jogadorId} -> do resultado, volta à espera
  // (mudar configuração ou zerar placar), mantendo placar e histórico.
  if (acao === '/voltar-espera') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião volta para a sala de espera.' });
    if (sala.fase !== 'resultado') return responderJson(res, 409, { erro: 'A rodada ainda não terminou.' });
    sala.fase = 'espera';
    sala.rodada = null;
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  // POST /nova-partida {jogadorId} -> fim da partida: zera e volta à espera
  if (acao === '/nova-partida') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião começa uma nova partida.' });
    if (sala.fase !== 'fim-partida') return responderJson(res, 409, { erro: 'A partida ainda não terminou.' });
    zerarPartida(sala);
    sala.fase = 'espera';
    sala.rodada = null;
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  if (acao === '/zerar-ranking') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião zera o ranking geral.' });
    rankingGeral.clear();
    return responderJson(res, 200, { ranking: visaoRanking() });
  }

  // POST /zerar-placar {jogadorId} -> só o anfitrião, na sala de espera
  if (acao === '/zerar-placar') {
    if (!jogador.anfitriao) return responderJson(res, 403, { erro: 'Só o anfitrião zera o placar.' });
    if (sala.fase !== 'espera') return responderJson(res, 409, { erro: 'O placar só zera na sala de espera.' });
    zerarPartida(sala);
    return responderJson(res, 200, { sala: visaoSala(sala) });
  }

  return responderJson(res, 405, { erro: 'Método não permitido.' });
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function servirArquivo(res, url) {
  let caminho = url.pathname === '/' ? '/index.html' : url.pathname;
  caminho = path.normalize(caminho).replace(/^(\.\.[/\\])+/, '');
  const arquivo = path.join(PASTA_CLIENTE, caminho);
  if (!arquivo.startsWith(PASTA_CLIENTE)) { res.writeHead(403); return res.end('Proibido'); }
  fs.readFile(arquivo, (erro, conteudo) => {
    if (erro) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    res.end(conteudo);
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await tratarApi(req, res, url);
    else servirArquivo(res, url);
  } catch (e) {
    responderJson(res, 500, { erro: 'Algo deu errado no servidor. Tente de novo.' });
  }
});

servidor.listen(PORTA, () => {
  console.log(`Forca da Família rodando em http://localhost:${PORTA}`);
});
