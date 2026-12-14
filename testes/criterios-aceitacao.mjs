// Executa os critérios de aceitação (CA) do relatório contra a API do protótipo.
// Uso (com o servidor a correr e a BD acabada de preparar):
//   node testes/criterios-aceitacao.mjs . http://localhost:3001
// Atenção: altera os dados da base de dados; corra preparar_bd.bat no fim.
import { createRequire } from "module";
const [, , pasta, API = "http://localhost:3999"] = process.argv;
const require = createRequire(pasta + "/package.json");
const { Pool } = require("pg");
const db = new Pool({ connectionString: "postgres://postgres:postgres@localhost:5432/urbanmove" });

const resultados = [];
function ca(id, descricao, ok, detalhe = "") {
  resultados.push({ id, descricao, ok, detalhe });
}
async function api(metodo, caminho, corpo) {
  if (corpo && corpo.utilizadorId === undefined && (corpo.condutorId || corpo.passageiroId))
    corpo = { ...corpo, utilizadorId: corpo.condutorId ?? corpo.passageiroId };
  const r = await fetch(API + "/api" + caminho, {
    method: metodo,
    headers: corpo ? { "Content-Type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let dados = null;
  try { dados = await r.json(); } catch {}
  return { s: r.status, d: dados };
}
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const uid = async (email) => (await q("SELECT id FROM utilizadores WHERE email=$1", [email]))[0].id;
const liberar = (id) => q("UPDATE pedidos_boleia SET criado_em = NOW() - INTERVAL '3 hours' WHERE passageiro_id=$1", [id]);
const livres = async (v) => (await q("SELECT lugares_livres FROM viagens_boleia WHERE id=$1", [v]))[0].lugares_livres;
const dia = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
async function novaViagem(condutorId, lugares = 3, diasFrente = 3, hora = "10:00") {
  const r = await api("POST", "/boleias", {
    condutorId, origem: "Centro do Funchal", destino: "Campus da Penteada",
    dataViagem: dia(diasFrente), horaPartida: hora, pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: lugares,
  });
  return r.d.id;
}
async function pedir(viagemId, passageiroId) {
  await liberar(passageiroId);
  return api("POST", `/boleias/${viagemId}/pedidos`, { passageiroId, pontoRecolha: "Rua Dr. Pita" });
}
// coloca a partida de uma viagem daqui a N minutos (negativo = já partiu)
const partidaEm = (v, min) =>
  q(`UPDATE viagens_boleia SET data_viagem = (NOW() + $2 * INTERVAL '1 minute')::date,
       hora_partida = (NOW() + $2 * INTERVAL '1 minute')::time WHERE id=$1`, [v, min]);

const rita = await uid("rita.gomes@student.uma.pt");
const ana = await uid("ana.sousa@uma.pt");
const luis = await uid("luis.abreu@student.uma.pt");
const miguel = await uid("miguel.andrade@student.uma.pt");
const sofia = await uid("sofia.martins@student.uma.pt");
const joao = await uid("joao.pereira@student.uma.pt");

// ---------------- RF-01 ----------------
let r = await api("POST", "/login", { email: "rita.gomes@student.uma.pt", palavraPasse: "uma2026" });
ca("CA-01.01", "Autenticação com conta institucional válida", r.s === 200 && r.d.id === rita);
r = await api("POST", "/login", { email: "rita@gmail.com", palavraPasse: "x" });
ca("CA-01.02", "Endereço não institucional é recusado", r.s === 400, r.d?.erro);
r = await api("POST", "/login", { email: "rita.gomes@student.uma.pt", palavraPasse: "palavra-errada" });
ca("CA-01.03", "Credenciais inválidas são recusadas", r.s >= 400, `respondeu ${r.s} (qualquer palavra-passe é aceite)`);
r = await api("GET", `/utilizadores/${rita}/pedidos`);
ca("CA-01.04", "Funcionalidades reservadas exigem autenticação (na API)", r.s === 401 || r.s === 403,
  `GET sem sessão respondeu ${r.s}; no frontend o ecrã de entrada aparece sempre sem sessão`);

// ---------------- RF-04 ----------------
r = await api("POST", "/boleias", { condutorId: ana, origem: "Centro do Funchal", destino: "Campus da Penteada",
  dataViagem: dia(3), horaPartida: "11:00", pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: 2 });
ca("CA-04.01", "Publicação com dados válidos", r.s === 201 && r.d.estado === "Publicada" && r.d.lugares_livres === 2);
r = await api("POST", "/boleias", { condutorId: ana, destino: "Campus da Penteada", dataViagem: dia(3), horaPartida: "11:00", pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: 2 });
ca("CA-04.02", "Campos obrigatórios em falta", r.s === 400 && !!r.d.erros?.origem, r.d?.erro);
const r0 = await api("POST", "/boleias", { condutorId: ana, origem: "Centro do Funchal", destino: "Campus da Penteada", dataViagem: dia(3), horaPartida: "11:00", pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: 0 });
const r9 = await api("POST", "/boleias", { condutorId: ana, origem: "Centro do Funchal", destino: "Campus da Penteada", dataViagem: dia(3), horaPartida: "11:00", pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: 9 });
ca("CA-04.03", "Capacidade inválida (0 e 9 lugares)", r0.s === 400 && r9.s === 400);
r = await api("POST", "/boleias", { condutorId: ana, origem: "Centro do Funchal", destino: "Campus da Penteada", dataViagem: dia(-1), horaPartida: "11:00", pontosRecolha: ["Rua Dr. Pita"], lugaresTotais: 2 });
ca("CA-04.04", "Data/hora de partida no passado", r.s === 400 && !!r.d.erros?.hora);

// ---------------- RF-06 ----------------
const vPesq = await novaViagem(luis, 1, 4, "08:30");
r = await api("GET", `/boleias?origem=Centro do Funchal&destino=Campus da Penteada&data=${dia(4)}&horaInicio=08:00&horaFim=09:00&utilizadorId=${rita}`);
ca("CA-06.01", "Pesquisa devolve viagens compatíveis", r.s === 200 && r.d.some((v) => v.id === vPesq));
r = await api("GET", `/boleias?origem=Centro do Funchal&destino=Campus da Penteada&data=${dia(400)}&utilizadorId=${rita}`);
ca("CA-06.02", "Pesquisa sem resultados", r.s === 200 && r.d.length === 0);
const pCheio = await pedir(vPesq, sofia);
await api("PATCH", `/pedidos/${pCheio.d.id}/resposta`, { decisao: "Aceite", condutorId: luis });
r = await api("GET", `/boleias?origem=Centro do Funchal&destino=Campus da Penteada&data=${dia(4)}&utilizadorId=${rita}`);
ca("CA-06.03", "Viagens sem lugares livres são excluídas", !r.d.some((v) => v.id === vPesq));
r = await api("GET", `/boleias?origem=Centro do Funchal&destino=Campus da Penteada&data=${dia(3)}&horaInicio=12:00&horaFim=13:00&utilizadorId=${rita}`);
ca("CA-06.04", "Viagens fora da data/intervalo são excluídas", r.d.every((v) => v.hora_partida >= "12:00" && v.hora_partida <= "13:00"));
r = await api("GET", `/boleias?origem=Centro do Funchal&destino=Campus da Penteada&data=${dia(3)}&horaInicio=10:00&horaFim=08:00&utilizadorId=${rita}`);
ca("CA-06.05", "Intervalo horário inválido (início depois do fim) é recusado", r.s === 400, `respondeu ${r.s} com ${Array.isArray(r.d) ? r.d.length + " resultados" : "?"}`);

// ---------------- RF-09 ----------------
const v9 = await novaViagem(ana, 2, 5);
const antes9 = await livres(v9);
r = await pedir(v9, joao);
ca("CA-09.01", "Submissão válida fica Pendente", r.s === 201 && r.d.estado === "Pendente");
const p9 = r.d.id;
r = await pedir(vPesq, joao);
ca("CA-09.02", "Viagem sem lugares livres", r.s === 409, r.d?.erro);
r = await pedir(v9, ana);
ca("CA-09.03", "Pedido na própria viagem", r.s === 400, r.d?.erro);
r = await pedir(v9, joao);
ca("CA-09.04", "Pedido ativo duplicado", r.s === 409, r.d?.erro);
ca("CA-09.05", "Pedido pendente não reduz lugares", (await livres(v9)) === antes9);

// ---------------- RF-12 / RF-13 ----------------
const v12 = await novaViagem(ana, 1, 6);
const pa = (await pedir(v12, joao)).d.id;
const pb = (await pedir(v12, sofia)).d.id;
const pc = (await pedir(v12, miguel)).d.id;
r = await api("PATCH", `/pedidos/${pa}/resposta`, { decisao: "Aceite", condutorId: ana });
ca("CA-12.01", "Aceitar pedido pendente com lugares", r.s === 200 && r.d.estado === "Aceite");
ca("CA-13.01", "Aceitação reduz um lugar", (await livres(v12)) === 0);
r = await api("PATCH", `/pedidos/${pb}/resposta`, { decisao: "Recusado", condutorId: ana });
ca("CA-12.02", "Recusar pedido pendente", r.s === 200 && r.d.estado === "Recusado");
r = await api("PATCH", `/pedidos/${pc}/resposta`, { decisao: "Aceite", condutorId: ana });
ca("CA-12.03", "Aceitar sem lugares livres", r.s === 409, r.d?.erro);
ca("CA-13.04", "Nunca ultrapassa a capacidade", (await livres(v12)) === 0);
r = await api("PATCH", `/pedidos/${pa}/resposta`, { decisao: "Aceite", condutorId: ana });
ca("CA-12.04", "Responder a pedido que já não está pendente", r.s === 409);
ca("CA-13.05", "Não altera lugares duas vezes para o mesmo pedido", (await livres(v12)) === 0);
const v12b = await novaViagem(ana, 2, 6, "15:00");
const pd = (await pedir(v12b, luis)).d.id;
r = await api("PATCH", `/pedidos/${pd}/resposta`, { decisao: "Aceite", condutorId: rita, utilizadorId: rita });
ca("CA-12.05", "Decisão por quem não é o condutor é recusada", r.s === 403, `a Rita aceitou um pedido da viagem da Ana (respondeu ${r.s})`);
r = await api("PATCH", `/pedidos/${pa}/cancelar`, { passageiroId: joao });
ca("CA-13.02", "Cancelar reserva aceite repõe o lugar", r.s === 200 && (await livres(v12)) === 1);
const antes13 = await livres(v9);
await api("PATCH", `/pedidos/${p9}/cancelar`, { passageiroId: joao });
ca("CA-13.03", "Recusa/cancelamento de pendente mantém lugares", (await livres(v9)) === antes13 && (await livres(v12)) === 1);

// ---------------- RF-16 ----------------
const paragens = await api("GET", "/shuttle/paragens");
let sv = await api("GET", "/shuttle/viagens");
const temSentido = (s) => Array.isArray(sv.d) && sv.d.some((v) => v.sentido === s);
ca("CA-16.01", "Horários e paragens Centro→Campus", paragens.s === 200 && paragens.d.length >= 2 && temSentido("Centro -> Campus"));
ca("CA-16.02", "Horários e paragens Campus→Centro", paragens.s === 200 && temSentido("Campus -> Centro"));
const prog = sv.d.find((v) => v.estado === "Programada");
r = await api("PATCH", `/shuttle/viagens/${prog.id}`, { acao: "alterar", hora: "21:30" });
sv = await api("GET", "/shuttle/viagens");
ca("CA-16.03", "Alteração de horário do operador aparece", sv.d.some((v) => v.id === prog.id && String(v.hora_partida).startsWith("21:30")), `PATCH respondeu ${r.s}`);
const prog2 = sv.d.find((v) => v.estado === "Programada" && v.id !== prog.id);
await api("PATCH", `/shuttle/viagens/${prog2.id}`, { acao: "cancelar" });
sv = await api("GET", "/shuttle/viagens");
ca("CA-16.04", "Viagem cancelada aparece como cancelada", sv.d.some((v) => v.id === prog2.id && v.estado === "Cancelada"));

// ---------------- RF-27 ----------------
const v27 = await novaViagem(luis, 3, 7);
const v27b = await novaViagem(miguel, 3, 7, "12:00");
await q("DELETE FROM pedidos_boleia WHERE passageiro_id=$1", [sofia]);
r = await api("POST", `/boleias/${v27}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
ca("CA-27.01", "Primeiro pedido é aceite", r.s === 201);
const p27 = r.d.id;
r = await api("POST", `/boleias/${v27b}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
ca("CA-27.02", "Novo pedido antes dos 60 min é recusado com tempo restante", r.s === 429 && r.d?.minutos > 0, r.d?.erro);
// CA-27.05: cancelar o anterior não contorna
await api("PATCH", `/pedidos/${p27}/cancelar`, { passageiroId: sofia });
r = await api("POST", `/boleias/${v27b}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
ca("CA-27.05", "Cancelar o pedido anterior não contorna a regra", r.s === 429);
// CA-27.06: a tentativa falhada não reinicia o período
await q("UPDATE pedidos_boleia SET criado_em = NOW() - INTERVAL '50 minutes' WHERE id=$1", [p27]);
await api("POST", `/boleias/${v27b}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
const rest = await api("GET", `/utilizadores/${sofia}/intervalo-pedidos`);
ca("CA-27.06", "Tentativa inválida não reinicia o bloqueio", JSON.stringify(rest.d).match(/\b(10|11)\b/) !== null, JSON.stringify(rest.d));
await q("UPDATE pedidos_boleia SET criado_em = NOW() - INTERVAL '60 minutes' WHERE id=$1", [p27]);
r = await api("POST", `/boleias/${v27b}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
ca("CA-27.03", "Pedido exatamente aos 60 minutos é aceite", r.s === 201, `respondeu ${r.s}`);
const v27c = await novaViagem(ana, 3, 7, "16:00");
await q("UPDATE pedidos_boleia SET criado_em = NOW() - INTERVAL '61 minutes' WHERE passageiro_id=$1", [sofia]);
r = await api("POST", `/boleias/${v27c}/pedidos`, { passageiroId: sofia, pontoRecolha: "Rua Dr. Pita" });
ca("CA-27.04", "Pedido depois dos 60 minutos é aceite", r.s === 201);

// ---------------- RF-38 ----------------
const v38 = await novaViagem(ana, 3, 8);
let p = (await pedir(v38, luis)).d.id;
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: luis });
ca("CA-38.01", "Cancelar pedido pendente", r.s === 200 && r.d.pedido.estado === "Cancelado");
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: luis });
ca("CA-38.06", "Cancelar reserva já cancelada é recusado", r.s === 409);
const v38b = await novaViagem(ana, 3, 8, "14:00");
p = (await pedir(v38b, miguel)).d.id;
await api("PATCH", `/pedidos/${p}/resposta`, { decisao: "Aceite", condutorId: ana });
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: miguel });
ca("CA-38.02", "Cancelar reserva aceite repõe lugar", r.s === 200 && (await livres(v38b)) === 3);
const v38c = await novaViagem(ana, 3, 8, "16:00");
p = (await pedir(v38c, joao)).d.id;
await partidaEm(v38c, 20);
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: joao });
ca("CA-38.03", "Cancelamento a menos de 30 min é tardio", r.s === 200 && r.d.cancelamentoTardio === true);
const v38d = await novaViagem(ana, 3, 9, "16:00");
p = (await pedir(v38d, joao)).d.id;
await partidaEm(v38d, 30.1);
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: joao });
ca("CA-38.04", "Cancelamento exatamente aos 30 min não é tardio", r.s === 200 && r.d.cancelamentoTardio === false);
const v38e = await novaViagem(ana, 3, 9, "18:00");
p = (await pedir(v38e, joao)).d.id;
await api("PATCH", `/pedidos/${p}/resposta`, { decisao: "Aceite", condutorId: ana });
await partidaEm(v38e, -10);
r = await api("PATCH", `/pedidos/${p}/cancelar`, { passageiroId: joao });
ca("CA-38.05", "Cancelar depois de a viagem começar é recusado", r.s === 409, `respondeu ${r.s}${r.d?.cancelamentoTardio !== undefined ? " e cancelou a reserva" : ""}`);

// ---------------- RF-39 ----------------
const v39a = await novaViagem(ana, 3, 10);
r = await api("PATCH", `/boleias/${v39a}/cancelar`, { condutorId: ana });
const est = (await q("SELECT estado FROM viagens_boleia WHERE id=$1", [v39a]))[0].estado;
ca("CA-39.01", "Cancelar viagem sem reservas", r.s === 200 && est === "Cancelada");
const v39b = await novaViagem(ana, 3, 10, "12:00");
const pp = (await pedir(v39b, luis)).d.id;
const pac = (await pedir(v39b, miguel)).d.id;
await api("PATCH", `/pedidos/${pac}/resposta`, { decisao: "Aceite", condutorId: ana });
r = await api("PATCH", `/boleias/${v39b}/cancelar`, { condutorId: ana });
const ests = await q("SELECT estado FROM pedidos_boleia WHERE id = ANY($1)", [[pp, pac]]);
ca("CA-39.02", "Cancelar viagem com pendentes e aceites", r.s === 200 && ests.every((e) => e.estado === "Cancelado") && r.d.passageirosNotificados === 2);
r = await pedir(v39b, joao);
ca("CA-39.04", "Reserva numa viagem cancelada é recusada", r.s === 409, r.d?.erro);
const v39c = await novaViagem(ana, 3, 10, "14:00");
await partidaEm(v39c, 15);
r = await api("PATCH", `/boleias/${v39c}/cancelar`, { condutorId: ana });
ca("CA-39.03", "Cancelamento tardio da viagem", r.s === 200 && r.d.cancelamentoTardio === true);
const v39d = await novaViagem(ana, 3, 10, "16:00");
r = await api("PATCH", `/boleias/${v39d}/cancelar`, { condutorId: rita, utilizadorId: rita });
ca("CA-39.05", "Cancelamento por outro utilizador é recusado", r.s === 403, `a Rita cancelou a viagem da Ana (respondeu ${r.s})`);
const v39e = await novaViagem(ana, 3, 10, "18:00");
await partidaEm(v39e, -5);
r = await api("PATCH", `/boleias/${v39e}/cancelar`, { condutorId: ana });
ca("CA-39.06", "Cancelar viagem já iniciada é recusado", r.s === 409);

// ---------------- relatório ----------------
resultados.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
const falhas = resultados.filter((x) => !x.ok);
for (const x of resultados) console.log(`${x.ok ? "OK   " : "FALHA"} ${x.id} ${x.descricao}${!x.ok && x.detalhe ? "  -> " + x.detalhe : ""}`);
console.log(`\n${resultados.length - falhas.length}/${resultados.length} critérios cumpridos`);
await db.end();
