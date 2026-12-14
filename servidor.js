import express from "express";
import cors from "cors";
import pkg from "pg";
import dotenv from "dotenv";

dotenv.config();
const { Pool, types } = pkg;

// As datas (DATE) chegam como texto "AAAA-MM-DD" (evita problemas de fuso horário)
types.setTypeParser(1082, (valor) => valor);

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/urbanmove",
});

// Palavra-passe das contas de demonstração (o protótipo não liga ao serviço de autenticação da UMa)
const PALAVRA_PASSE_DEMO = "uma2026";
const LIMITE_VIAGENS_PONTOS_DIA = 4;
const INTERVALO_PEDIDOS_MINUTOS = 60;
const AVISO_CANCELAMENTO_TARDIO_MINUTOS = 30;
const PONTOS_PASSAGEIRO = 10;
const PONTOS_CONDUTOR_BASE = 10;
const PONTOS_CONDUTOR_POR_PASSAGEIRO = 5;
const PONTOS_SHUTTLE = 10;

// ---------------------------------------------------------------------------
// Funções auxiliares
// ---------------------------------------------------------------------------

// Traduz erros da base de dados que chegam sem mensagem (ex.: PostgreSQL desligado)
function mensagemBD(err) {
  const codigo = err?.code || err?.errors?.[0]?.code;
  if (codigo === "ECONNREFUSED") {
    return "Sem ligação à base de dados. Confirme que o PostgreSQL está ligado (porta 5432) e corra o EXECUTAR.bat.";
  }
  if (codigo === "28P01") return "Password do PostgreSQL errada (o protótipo usa o utilizador postgres com a password postgres).";
  if (codigo === "3D000") return "A base de dados urbanmove não existe. Corra o EXECUTAR.bat (ou preparar_bd.bat).";
  if (codigo === "42P01") return "Faltam tabelas na base de dados. Corra o EXECUTAR.bat (ou preparar_bd.bat).";
  return null;
}

function erro(res, estado, mensagem) {
  return res.status(estado).json({ erro: mensagem || "Erro inesperado no servidor." });
}

// Cria uma notificação para um utilizador (RF de notificações)
async function notificar(db, utilizadorId, titulo, texto, destino = null, prioritaria = false) {
  await db.query(
    `INSERT INTO notificacoes (utilizador_id, titulo, texto, destino, prioritaria)
     VALUES ($1, $2, $3, $4, $5)`,
    [utilizadorId, titulo, texto, destino, prioritaria]
  );
}

// Quantas viagens com pontos o utilizador já teve hoje (limite de 4 por dia)
async function viagensComPontosHoje(db, utilizadorId) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM movimentos_pontos
     WHERE utilizador_id = $1 AND data_movimento = CURRENT_DATE AND conta_limite_diario = TRUE`,
    [utilizadorId]
  );
  return rows[0].total;
}

// Atribui pontos respeitando o limite diário. Devolve os pontos dados (0 se já atingiu o limite).
async function atribuirPontos(db, utilizadorId, pontos, titulo, detalhe, contaLimite = true) {
  if (contaLimite && (await viagensComPontosHoje(db, utilizadorId)) >= LIMITE_VIAGENS_PONTOS_DIA) {
    return 0;
  }
  await db.query(`UPDATE utilizadores SET pontos = pontos + $1 WHERE id = $2`, [pontos, utilizadorId]);
  await db.query(
    `INSERT INTO movimentos_pontos (utilizador_id, titulo, detalhe, delta, conta_limite_diario)
     VALUES ($1, $2, $3, $4, $5)`,
    [utilizadorId, titulo, detalhe, pontos, contaLimite]
  );
  return pontos;
}

// Minutos que faltam para o utilizador poder fazer novo pedido (0 = pode pedir)
async function minutosAteNovoPedido(db, utilizadorId) {
  const { rows } = await db.query(
    `SELECT EXTRACT(EPOCH FROM (NOW() - criado_em)) / 60 AS minutos_passados
     FROM pedidos_boleia
     WHERE passageiro_id = $1
     ORDER BY criado_em DESC
     LIMIT 1`,
    [utilizadorId]
  );
  if (rows.length === 0) return 0;
  const passados = Number(rows[0].minutos_passados);
  return passados >= INTERVALO_PEDIDOS_MINUTOS ? 0 : Math.ceil(INTERVALO_PEDIDOS_MINUTOS - passados);
}

function formatarHora(hora) {
  return String(hora).slice(0, 5);
}

function formatarData(data) {
  const [a, m, d] = data.split("-");
  return `${d}/${m}`;
}

// Campos da viagem calculados na BD (minutos até à partida, já passou?)
const CAMPOS_TEMPO_VIAGEM = `
  EXTRACT(EPOCH FROM ((v.data_viagem + v.hora_partida) - NOW())) / 60 AS minutos_ate_partida`;

// ---------------------------------------------------------------------------
// Sessão e perfil
// ---------------------------------------------------------------------------

// Entrar com a conta institucional (no protótipo basta o e-mail institucional)
app.post("/api/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!/@(student\.)?uma\.pt$/.test(email)) {
    return erro(res, 400, "Use o seu e-mail institucional da UMa (@uma.pt ou @student.uma.pt).");
  }
  if (!req.body.palavraPasse) {
    return erro(res, 400, "Indique a palavra-passe.");
  }
  try {
    const { rows } = await pool.query(`SELECT * FROM utilizadores WHERE LOWER(email) = $1`, [email]);
    if (rows.length === 0) {
      return erro(res, 404, "Conta não encontrada. Só membros da UMa podem usar a plataforma.");
    }
    if (req.body.palavraPasse !== PALAVRA_PASSE_DEMO) {
      return erro(res, 401, "Palavra-passe incorreta.");
    }
    res.json(rows[0]);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.post("/api/utilizadores/:utilizadorId/termos", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `UPDATE utilizadores SET termos_aceites = TRUE WHERE id = $1 RETURNING *`,
      [req.params.utilizadorId]
    );
    res.json(rows[0]);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.get("/api/utilizadores/:utilizadorId/perfil", async (req, res) => {
  const { utilizadorId } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT id, nome, email, numero_cartao, papel, telefone, veiculo, lugares_veiculo,
              origem_habitual, hora_ida_habitual, hora_regresso_habitual, pontos, termos_aceites
       FROM utilizadores
       WHERE id = $1`,
      [utilizadorId]
    );
    if (rows.length === 0) {
      return erro(res, 404, "Utilizador não encontrado.");
    }
    res.json(rows[0]);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.patch("/api/utilizadores/:utilizadorId/perfil", async (req, res) => {
  const { utilizadorId } = req.params;
  const { telefone, veiculo, lugaresVeiculo, origemHabitual, horaIdaHabitual, horaRegressoHabitual } =
    req.body;

  if (lugaresVeiculo != null && (Number(lugaresVeiculo) < 0 || Number(lugaresVeiculo) > 4)) {
    return erro(res, 400, "O veículo pode ter no máximo 4 lugares para passageiros.");
  }

  try {
    const { rows } = await pool.query(
      `UPDATE utilizadores
       SET telefone = COALESCE($1, telefone),
           veiculo = CASE WHEN $2::text IS NULL THEN veiculo ELSE NULLIF($2, '') END,
           lugares_veiculo = COALESCE($3, lugares_veiculo),
           origem_habitual = COALESCE($4, origem_habitual),
           hora_ida_habitual = COALESCE($5, hora_ida_habitual),
           hora_regresso_habitual = COALESCE($6, hora_regresso_habitual)
       WHERE id = $7
       RETURNING id, nome, email, numero_cartao, papel, telefone, veiculo, lugares_veiculo,
                 origem_habitual, hora_ida_habitual, hora_regresso_habitual, pontos, termos_aceites`,
      [
        telefone ?? null,
        veiculo ?? null,
        lugaresVeiculo ?? null,
        origemHabitual ?? null,
        horaIdaHabitual ?? null,
        horaRegressoHabitual ?? null,
        utilizadorId,
      ]
    );
    if (rows.length === 0) {
      return erro(res, 404, "Utilizador não encontrado.");
    }
    res.json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

// Resumo para o ecrã inicial
app.get("/api/utilizadores/:utilizadorId/resumo", async (req, res) => {
  const id = req.params.utilizadorId;
  try {
    const user = await pool.query(`SELECT pontos FROM utilizadores WHERE id = $1`, [id]);
    if (user.rows.length === 0) return erro(res, 404, "Utilizador não encontrado.");

    const porDecidir = await pool.query(
      `SELECT COUNT(*)::int AS total FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       WHERE v.condutor_id = $1 AND p.estado = 'Pendente' AND v.estado = 'Publicada'`,
      [id]
    );
    const proximas = await pool.query(
      `SELECT p.id, p.estado, v.origem, v.destino, v.data_viagem, v.hora_partida, u.nome AS condutor_nome
       FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       JOIN utilizadores u ON u.id = v.condutor_id
       WHERE p.passageiro_id = $1 AND p.estado IN ('Pendente', 'Aceite')
         AND v.estado = 'Publicada' AND (v.data_viagem + v.hora_partida) > NOW()
       ORDER BY v.data_viagem, v.hora_partida`,
      [id]
    );
    const porConfirmar = await pool.query(
      `SELECT COUNT(*)::int AS total FROM pedidos_boleia
       WHERE passageiro_id = $1 AND estado = 'Concluida_Por_Confirmar'`,
      [id]
    );
    const realizacaoPorConfirmar = await pool.query(
      `SELECT COUNT(*)::int AS total FROM viagens_boleia
       WHERE condutor_id = $1 AND estado = 'Publicada' AND (data_viagem + hora_partida) < NOW()`,
      [id]
    );
    const naoLidas = await pool.query(
      `SELECT COUNT(*)::int AS total FROM notificacoes WHERE utilizador_id = $1 AND lida = FALSE`,
      [id]
    );
    const shuttle = await pool.query(
      `SELECT * FROM viagens_shuttle
       WHERE sentido = 'Centro -> Campus' AND estado IN ('Programada', 'Em curso')
         AND (data_viagem + hora_partida + adiamento_min * INTERVAL '1 minute') > NOW()
       ORDER BY data_viagem, hora_partida LIMIT 1`
    );

    res.json({
      pontos: user.rows[0].pontos,
      pedidosPorDecidir: porDecidir.rows[0].total,
      boleiasPedidas: proximas.rows.length,
      participacoesPorConfirmar: porConfirmar.rows[0].total,
      realizacoesPorConfirmar: realizacaoPorConfirmar.rows[0].total,
      notificacoesNaoLidas: naoLidas.rows[0].total,
      proximasDeslocacoes: proximas.rows,
      proximoShuttle: shuttle.rows[0] || null,
    });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// ---------------------------------------------------------------------------
// Notificações
// ---------------------------------------------------------------------------

app.get("/api/utilizadores/:utilizadorId/notificacoes", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM notificacoes WHERE utilizador_id = $1
       ORDER BY prioritaria AND NOT lida DESC, criado_em DESC LIMIT 50`,
      [req.params.utilizadorId]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.post("/api/utilizadores/:utilizadorId/notificacoes/lidas", async (req, res) => {
  try {
    await pool.query(`UPDATE notificacoes SET lida = TRUE WHERE utilizador_id = $1`, [
      req.params.utilizadorId,
    ]);
    res.json({ ok: true });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// ---------------------------------------------------------------------------
// Boleias — passageiro
// ---------------------------------------------------------------------------

// 1. Pesquisar boleias publicadas, futuras e com lugares livres (não mostra as do próprio)
app.get("/api/boleias", async (req, res) => {
  const { origem, destino, data, horaInicio, horaFim, utilizadorId } = req.query;
  if (horaInicio && horaFim && horaInicio > horaFim) {
    return erro(res, 400, "Intervalo horário inválido: a hora de início tem de ser anterior à hora de fim.");
  }
  try {
    const { rows } = await pool.query(
      `SELECT v.*, u.nome AS condutor_nome, u.papel AS condutor_papel, u.veiculo AS condutor_veiculo
       FROM viagens_boleia v
       JOIN utilizadores u ON u.id = v.condutor_id
       WHERE v.estado = 'Publicada'
         AND v.lugares_livres > 0
         AND (v.data_viagem + v.hora_partida) > NOW()
         AND ($1::text IS NULL OR LOWER(v.origem) = LOWER($1) OR LOWER($1) = ANY(SELECT LOWER(x) FROM unnest(v.pontos_recolha) x))
         AND ($2::text IS NULL OR LOWER(v.destino) = LOWER($2))
         AND ($3::date IS NULL OR v.data_viagem = $3)
         AND ($4::time IS NULL OR v.hora_partida >= $4)
         AND ($5::time IS NULL OR v.hora_partida <= $5)
         AND ($6::int IS NULL OR v.condutor_id <> $6)
       ORDER BY v.data_viagem, v.hora_partida`,
      [origem || null, destino || null, data || null, horaInicio || null, horaFim || null, utilizadorId || null]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Locais conhecidos (origens, destinos e pontos de recolha) para as listas de escolha
app.get("/api/locais", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT local FROM (
         SELECT origem AS local FROM viagens_boleia
         UNION SELECT destino FROM viagens_boleia
         UNION SELECT unnest(pontos_recolha) FROM viagens_boleia
         UNION SELECT nome FROM paragens_shuttle
       ) l ORDER BY local`
    );
    res.json(rows.map((r) => r.local));
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Detalhe de uma viagem (com o estado do pedido do utilizador e o contacto só se aceite)
app.get("/api/boleias/:viagemId", async (req, res) => {
  const { viagemId } = req.params;
  const { utilizadorId } = req.query;
  try {
    const { rows } = await pool.query(
      `SELECT v.*, u.nome AS condutor_nome, u.papel AS condutor_papel, u.veiculo AS condutor_veiculo,
              u.telefone AS condutor_telefone, ${CAMPOS_TEMPO_VIAGEM}
       FROM viagens_boleia v JOIN utilizadores u ON u.id = v.condutor_id
       WHERE v.id = $1`,
      [viagemId]
    );
    if (rows.length === 0) return erro(res, 404, "Viagem não encontrada.");
    const viagem = rows[0];

    let meuPedido = null;
    if (utilizadorId) {
      const p = await pool.query(
        `SELECT * FROM pedidos_boleia WHERE viagem_id = $1 AND passageiro_id = $2`,
        [viagemId, utilizadorId]
      );
      meuPedido = p.rows[0] || null;
    }
    const contactoVisivel = meuPedido && ["Aceite", "Concluida_Por_Confirmar", "Confirmada"].includes(meuPedido.estado);
    if (!contactoVisivel) viagem.condutor_telefone = null;

    res.json({
      ...viagem,
      meuPedido,
      minutosAteNovoPedido: utilizadorId ? await minutosAteNovoPedido(pool, utilizadorId) : 0,
    });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Minutos que faltam para poder fazer novo pedido
app.get("/api/utilizadores/:utilizadorId/intervalo-pedidos", async (req, res) => {
  try {
    res.json({ minutos: await minutosAteNovoPedido(pool, req.params.utilizadorId) });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// 2. Criar pedido de boleia (valida intervalo de 60 minutos desde o último pedido criado)
app.post("/api/boleias/:viagemId/pedidos", async (req, res) => {
  const { viagemId } = req.params;
  const { passageiroId, pontoRecolha } = req.body;

  try {
    const viagemRes = await pool.query(
      `SELECT v.*, u.nome AS condutor_nome, ${CAMPOS_TEMPO_VIAGEM}
       FROM viagens_boleia v JOIN utilizadores u ON u.id = v.condutor_id WHERE v.id = $1`,
      [viagemId]
    );
    if (viagemRes.rows.length === 0) return erro(res, 404, "Viagem não encontrada.");
    const viagem = viagemRes.rows[0];

    if (Number(viagem.condutor_id) === Number(passageiroId)) {
      return erro(res, 400, "Não pode pedir lugar na sua própria viagem.");
    }
    if (viagem.estado !== "Publicada" || Number(viagem.minutos_ate_partida) <= 0) {
      return erro(res, 409, "Esta viagem já não está disponível.");
    }
    if (viagem.lugares_livres <= 0) {
      return erro(res, 409, "Esta viagem já não tem lugares livres.");
    }
    if (pontoRecolha && !viagem.pontos_recolha.includes(pontoRecolha)) {
      return erro(res, 400, "Escolha um dos pontos de recolha da viagem.");
    }

    const jaPediu = await pool.query(
      `SELECT id FROM pedidos_boleia WHERE viagem_id = $1 AND passageiro_id = $2`,
      [viagemId, passageiroId]
    );
    if (jaPediu.rows.length > 0) {
      return erro(res, 409, "Já fez um pedido para esta viagem.");
    }

    const minutos = await minutosAteNovoPedido(pool, passageiroId);
    if (minutos > 0) {
      return res.status(429).json({
        erro: `Só pode fazer um novo pedido daqui a ${minutos} minutos. Entre dois pedidos de boleia tem de haver pelo menos ${INTERVALO_PEDIDOS_MINUTOS} minutos.`,
        minutos,
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO pedidos_boleia (viagem_id, passageiro_id, ponto_recolha)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [viagemId, passageiroId, pontoRecolha || viagem.pontos_recolha[0]]
    );

    const passageiro = await pool.query(`SELECT nome FROM utilizadores WHERE id = $1`, [passageiroId]);
    await notificar(
      pool,
      viagem.condutor_id,
      "Novo pedido de lugar",
      `${passageiro.rows[0].nome} pediu lugar na sua viagem de ${formatarData(viagem.data_viagem)} às ${formatarHora(viagem.hora_partida)}.`,
      "viagens"
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

// Os meus pedidos (passageiro). O contacto do condutor só aparece depois de aceite.
app.get("/api/utilizadores/:utilizadorId/pedidos", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, v.origem, v.destino, v.data_viagem, v.hora_partida, v.estado AS estado_viagem,
              u.nome AS condutor_nome,
              CASE WHEN p.estado IN ('Aceite', 'Concluida_Por_Confirmar', 'Confirmada')
                   THEN u.telefone END AS condutor_telefone,
              ${CAMPOS_TEMPO_VIAGEM}
       FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       JOIN utilizadores u ON u.id = v.condutor_id
       WHERE p.passageiro_id = $1
       ORDER BY v.data_viagem DESC, v.hora_partida DESC`,
      [req.params.utilizadorId]
    );
    res.json({
      pedidos: rows,
      minutosAteNovoPedido: await minutosAteNovoPedido(pool, req.params.utilizadorId),
    });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// 8. Cancelar pedido/reserva (devolve lugar se estava Aceite; não reinicia o intervalo de 60 min)
app.patch("/api/pedidos/:pedidoId/cancelar", async (req, res) => {
  const { pedidoId } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const pedidoRes = await client.query(
      `SELECT p.*, v.condutor_id, v.data_viagem, v.hora_partida, u.nome AS passageiro_nome,
              EXTRACT(EPOCH FROM ((v.data_viagem + v.hora_partida) - NOW())) / 60 AS minutos_ate_partida
       FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       JOIN utilizadores u ON u.id = p.passageiro_id
       WHERE p.id = $1
       FOR UPDATE OF p`,
      [pedidoId]
    );

    if (pedidoRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Pedido não encontrado.");
    }

    const pedido = pedidoRes.rows[0];
    if (Number(req.body.utilizadorId) !== Number(pedido.passageiro_id)) {
      await client.query("ROLLBACK");
      return erro(res, 403, "Só o passageiro que fez o pedido o pode cancelar.");
    }
    if (!["Pendente", "Aceite"].includes(pedido.estado)) {
      await client.query("ROLLBACK");
      return erro(res, 409, "Este pedido já não pode ser cancelado.");
    }
    if (Number(pedido.minutos_ate_partida) <= 0) {
      await client.query("ROLLBACK");
      return erro(res, 409, "A viagem já começou, por isso a reserva já não pode ser cancelada.");
    }
    const foiTardio = Number(pedido.minutos_ate_partida) < AVISO_CANCELAMENTO_TARDIO_MINUTOS;

    if (pedido.estado === "Aceite") {
      await client.query(
        `UPDATE viagens_boleia
         SET lugares_livres = LEAST(lugares_totais, lugares_livres + 1)
         WHERE id = $1`,
        [pedido.viagem_id]
      );
    }

    const atualizado = await client.query(
      `UPDATE pedidos_boleia SET estado = 'Cancelado' WHERE id = $1 RETURNING *`,
      [pedidoId]
    );

    await notificar(
      client,
      pedido.condutor_id,
      foiTardio ? "[Cancelamento tardio] Passageiro cancelou" : "Reserva cancelada",
      `${pedido.passageiro_nome} cancelou o lugar na viagem de ${formatarData(pedido.data_viagem)} às ${formatarHora(pedido.hora_partida)}. O lugar voltou a ficar livre.`,
      "viagens",
      foiTardio
    );

    await client.query("COMMIT");
    res.json({ pedido: atualizado.rows[0], cancelamentoTardio: foiTardio });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// 9. Confirmar participação numa boleia concluída (confirmação bilateral)
//    Passageiro: +10 pontos. Condutor: +5 por cada passageiro que confirma.
app.post("/api/pedidos/:pedidoId/confirmar", async (req, res) => {
  const { pedidoId } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const pedidoRes = await client.query(
      `SELECT p.*, v.condutor_id, v.pontos_condutor, v.data_viagem, v.hora_partida,
              c.nome AS condutor_nome, u.nome AS passageiro_nome
       FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       JOIN utilizadores c ON c.id = v.condutor_id
       JOIN utilizadores u ON u.id = p.passageiro_id
       WHERE p.id = $1 FOR UPDATE OF p`,
      [pedidoId]
    );

    if (pedidoRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Pedido não encontrado.");
    }

    const pedido = pedidoRes.rows[0];
    if (pedido.estado !== "Concluida_Por_Confirmar" || !pedido.confirmado_condutor) {
      await client.query("ROLLBACK");
      return erro(res, 409, "Só pode confirmar viagens que o condutor já marcou como realizadas.");
    }

    let pontosGanhos = 0;
    if (!pedido.pontos_atribuidos) {
      pontosGanhos = await atribuirPontos(
        client,
        pedido.passageiro_id,
        PONTOS_PASSAGEIRO,
        `Boleia com ${pedido.condutor_nome}`,
        "passageiro • participação confirmada"
      );
      // Bónus do condutor (só se recebeu os pontos base desta viagem)
      if (pedido.pontos_condutor) {
        await atribuirPontos(
          client,
          pedido.condutor_id,
          PONTOS_CONDUTOR_POR_PASSAGEIRO,
          `Passageiro confirmado: ${pedido.passageiro_nome}`,
          `viagem de ${formatarData(pedido.data_viagem)} às ${formatarHora(pedido.hora_partida)}`,
          false
        );
        await notificar(
          client,
          pedido.condutor_id,
          `+${PONTOS_CONDUTOR_POR_PASSAGEIRO} pontos`,
          `${pedido.passageiro_nome} confirmou que viajou consigo.`,
          "pontos"
        );
      }
    }

    const atualizado = await client.query(
      `UPDATE pedidos_boleia
       SET estado = 'Confirmada', confirmado_passageiro = TRUE, pontos_atribuidos = TRUE
       WHERE id = $1 RETURNING *`,
      [pedidoId]
    );

    await client.query("COMMIT");
    res.json({
      pedido: atualizado.rows[0],
      pontosGanhos,
      viagensComPontosHoje: await viagensComPontosHoje(pool, pedido.passageiro_id),
    });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// Passageiro indica que não participou (não recebe pontos, condutor não recebe bónus)
app.post("/api/pedidos/:pedidoId/nao-participei", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `UPDATE pedidos_boleia SET estado = 'Nao_Participou'
       WHERE id = $1 AND estado = 'Concluida_Por_Confirmar' RETURNING *`,
      [req.params.pedidoId]
    );
    if (rows.length === 0) return erro(res, 409, "Este pedido não está à espera de confirmação.");
    res.json(rows[0]);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// ---------------------------------------------------------------------------
// Boleias — condutor
// ---------------------------------------------------------------------------

// 7. Publicar nova boleia (condutor)
app.post("/api/boleias", async (req, res) => {
  const { condutorId, origem, destino, dataViagem, horaPartida, pontosRecolha, lugaresTotais } = req.body;

  const erros = {};
  if (!origem) erros.origem = "Indique a origem.";
  if (!destino) erros.destino = "Indique o destino.";
  if (origem && destino && origem === destino) erros.destino = "O destino tem de ser diferente da origem.";
  if (!dataViagem) erros.data = "Indique a data.";
  if (!horaPartida) erros.hora = "Indique a hora de partida.";
  if (!Array.isArray(pontosRecolha) || pontosRecolha.length === 0)
    erros.pontosRecolha = "Indique pelo menos um ponto de recolha.";

  try {
    const condutor = await pool.query(`SELECT veiculo, lugares_veiculo FROM utilizadores WHERE id = $1`, [
      condutorId,
    ]);
    if (condutor.rows.length === 0) return erro(res, 404, "Utilizador não encontrado.");
    const { veiculo, lugares_veiculo } = condutor.rows[0];
    if (!veiculo) erros.lugares = "Registe um veículo no seu perfil antes de oferecer boleia.";

    const lugaresNum = Number(lugaresTotais);
    if (!lugaresNum || lugaresNum < 1) erros.lugares = "Indique quantos lugares oferece.";
    else if (lugaresNum > Math.min(4, lugares_veiculo || 4))
      erros.lugares = `O seu veículo só tem ${Math.min(4, lugares_veiculo)} lugares para passageiros.`;

    if (dataViagem && horaPartida) {
      const futuro = await pool.query(`SELECT ($1::date + $2::time) > NOW() AS ok`, [dataViagem, horaPartida]);
      if (!futuro.rows[0].ok) erros.hora = "A partida tem de ser no futuro.";
    }

    if (Object.keys(erros).length > 0) {
      return res.status(400).json({ erro: "Corrija os campos assinalados antes de publicar.", erros });
    }

    const { rows } = await pool.query(
      `INSERT INTO viagens_boleia
        (condutor_id, origem, destino, data_viagem, hora_partida, pontos_recolha, lugares_totais, lugares_livres, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7, 'Publicada')
       RETURNING *`,
      [condutorId, origem.trim(), destino.trim(), dataViagem, horaPartida, pontosRecolha, lugaresNum]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

// As minhas viagens (condutor), com o número de pedidos
app.get("/api/utilizadores/:utilizadorId/viagens", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT v.*, ${CAMPOS_TEMPO_VIAGEM},
              COUNT(p.id) FILTER (WHERE p.estado = 'Pendente')::int AS pedidos_pendentes,
              COUNT(p.id) FILTER (WHERE p.estado = 'Aceite')::int AS passageiros_aceites,
              COUNT(p.id) FILTER (WHERE p.estado IN ('Concluida_Por_Confirmar', 'Confirmada'))::int AS passageiros_realizados,
              COUNT(p.id) FILTER (WHERE p.estado = 'Confirmada')::int AS passageiros_confirmados,
              STRING_AGG(u.nome, ', ') FILTER (WHERE p.estado IN ('Aceite', 'Concluida_Por_Confirmar', 'Confirmada')) AS nomes_passageiros
       FROM viagens_boleia v
       LEFT JOIN pedidos_boleia p ON p.viagem_id = v.id
       LEFT JOIN utilizadores u ON u.id = p.passageiro_id
       WHERE v.condutor_id = $1
       GROUP BY v.id
       ORDER BY v.data_viagem DESC, v.hora_partida DESC`,
      [req.params.utilizadorId]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Pedidos de uma viagem (visão do condutor)
app.get("/api/boleias/:viagemId/pedidos", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, u.nome AS passageiro_nome, u.papel AS passageiro_papel,
              CASE WHEN p.estado IN ('Aceite', 'Concluida_Por_Confirmar', 'Confirmada')
                   THEN u.telefone END AS passageiro_telefone
       FROM pedidos_boleia p JOIN utilizadores u ON u.id = p.passageiro_id
       WHERE p.viagem_id = $1
       ORDER BY p.estado = 'Pendente' DESC, p.criado_em`,
      [req.params.viagemId]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// 3. Aceitar ou recusar pedido (desbloqueia contacto apenas quando Aceite)
app.patch("/api/pedidos/:pedidoId/resposta", async (req, res) => {
  const { pedidoId } = req.params;
  const { decisao } = req.body; // 'Aceite' | 'Recusado'
  if (!["Aceite", "Recusado"].includes(decisao)) return erro(res, 400, "Decisão inválida.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const pedidoRes = await client.query(
      `SELECT p.*, v.condutor_id, v.data_viagem, v.hora_partida, u.nome AS condutor_nome
       FROM pedidos_boleia p
       JOIN viagens_boleia v ON v.id = p.viagem_id
       JOIN utilizadores u ON u.id = v.condutor_id
       WHERE p.id = $1 FOR UPDATE OF p`,
      [pedidoId]
    );
    if (pedidoRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Pedido não encontrado.");
    }

    const pedido = pedidoRes.rows[0];
    if (Number(req.body.utilizadorId) !== Number(pedido.condutor_id)) {
      await client.query("ROLLBACK");
      return erro(res, 403, "Só o condutor desta viagem pode aceitar ou recusar pedidos.");
    }
    if (pedido.estado !== "Pendente") {
      await client.query("ROLLBACK");
      return erro(res, 409, "Este pedido já foi decidido ou cancelado.");
    }

    if (decisao === "Aceite") {
      const vagaRes = await client.query(
        `UPDATE viagens_boleia
         SET lugares_livres = lugares_livres - 1
         WHERE id = $1 AND lugares_livres > 0
         RETURNING id`,
        [pedido.viagem_id]
      );
      if (vagaRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return erro(res, 409, "Sem lugares livres nesta viagem.");
      }
    }

    const atualizado = await client.query(
      `UPDATE pedidos_boleia SET estado = $1 WHERE id = $2 RETURNING *`,
      [decisao, pedidoId]
    );

    const quando = `${formatarData(pedido.data_viagem)} às ${formatarHora(pedido.hora_partida)}`;
    await notificar(
      client,
      pedido.passageiro_id,
      decisao === "Aceite" ? "Pedido aceite" : "Pedido recusado",
      decisao === "Aceite"
        ? `${pedido.condutor_nome} aceitou o seu pedido para ${quando}. Já pode ver o contacto.`
        : `${pedido.condutor_nome} recusou o seu pedido para ${quando}. Procure outra boleia ou o shuttle.`,
      "pedidos"
    );

    await client.query("COMMIT");
    res.json(atualizado.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// Cancelar viagem (condutor). Menos de 30 min antes da partida = cancelamento tardio.
app.patch("/api/boleias/:viagemId/cancelar", async (req, res) => {
  const { viagemId } = req.params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const viagemRes = await client.query(
      `SELECT v.*, u.nome AS condutor_nome, ${CAMPOS_TEMPO_VIAGEM}
       FROM viagens_boleia v JOIN utilizadores u ON u.id = v.condutor_id
       WHERE v.id = $1 FOR UPDATE OF v`,
      [viagemId]
    );
    if (viagemRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Viagem não encontrada.");
    }
    const viagem = viagemRes.rows[0];
    if (Number(req.body.utilizadorId) !== Number(viagem.condutor_id)) {
      await client.query("ROLLBACK");
      return erro(res, 403, "Só o condutor pode cancelar esta viagem.");
    }
    if (viagem.estado !== "Publicada" || Number(viagem.minutos_ate_partida) <= 0) {
      await client.query("ROLLBACK");
      return erro(res, 409, "Esta viagem já não pode ser cancelada.");
    }

    const tardio = Number(viagem.minutos_ate_partida) < AVISO_CANCELAMENTO_TARDIO_MINUTOS;
    await client.query(`UPDATE viagens_boleia SET estado = $1 WHERE id = $2`, [
      tardio ? "Cancelada_Tardio" : "Cancelada",
      viagemId,
    ]);

    const afetados = await client.query(
      `UPDATE pedidos_boleia SET estado = 'Cancelado'
       WHERE viagem_id = $1 AND estado IN ('Pendente', 'Aceite')
       RETURNING passageiro_id`,
      [viagemId]
    );

    const trajeto = `${viagem.origem} → ${viagem.destino}`;
    const quando = `${formatarData(viagem.data_viagem)} às ${formatarHora(viagem.hora_partida)}`;
    for (const p of afetados.rows) {
      await notificar(
        client,
        p.passageiro_id,
        tardio ? `[Cancelamento tardio] Boleia das ${formatarHora(viagem.hora_partida)} cancelada` : "Boleia cancelada",
        tardio
          ? `${viagem.condutor_nome} cancelou a viagem ${trajeto} a menos de 30 minutos da partida. Procure alternativa no shuttle.`
          : `${viagem.condutor_nome} cancelou a viagem ${trajeto} de ${quando}.`,
        tardio ? "shuttle" : "pedidos",
        tardio
      );
    }

    await client.query("COMMIT");
    res.json({ cancelada: true, cancelamentoTardio: tardio, passageirosNotificados: afetados.rows.length });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// Concluir viagem (condutor marca quem viajou). Condutor: +10 pontos base.
app.post("/api/boleias/:viagemId/concluir", async (req, res) => {
  const { viagemId } = req.params;
  const pedidosRealizados = (req.body.pedidosRealizados || []).map(Number);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const viagemRes = await client.query(
      `SELECT v.*, u.nome AS condutor_nome, ${CAMPOS_TEMPO_VIAGEM}
       FROM viagens_boleia v JOIN utilizadores u ON u.id = v.condutor_id
       WHERE v.id = $1 FOR UPDATE OF v`,
      [viagemId]
    );
    if (viagemRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Viagem não encontrada.");
    }
    const viagem = viagemRes.rows[0];
    if (viagem.estado !== "Publicada") {
      await client.query("ROLLBACK");
      return erro(res, 409, "Esta viagem já foi concluída ou cancelada.");
    }
    if (Number(viagem.minutos_ate_partida) > 0) {
      await client.query("ROLLBACK");
      return erro(res, 409, "Só pode confirmar a realização depois da hora de partida.");
    }

    const aceites = await client.query(
      `SELECT id, passageiro_id FROM pedidos_boleia WHERE viagem_id = $1 AND estado = 'Aceite'`,
      [viagemId]
    );

    let realizados = 0;
    for (const p of aceites.rows) {
      if (pedidosRealizados.includes(p.id)) {
        realizados++;
        await client.query(
          `UPDATE pedidos_boleia SET estado = 'Concluida_Por_Confirmar', confirmado_condutor = TRUE WHERE id = $1`,
          [p.id]
        );
        await notificar(
          client,
          p.passageiro_id,
          "Confirme a sua participação",
          `A viagem com ${viagem.condutor_nome} foi concluída. Confirme para receber ${PONTOS_PASSAGEIRO} pontos.`,
          "pedidos"
        );
      } else {
        await client.query(`UPDATE pedidos_boleia SET estado = 'Nao_Compareceu' WHERE id = $1`, [p.id]);
      }
    }
    await client.query(`UPDATE pedidos_boleia SET estado = 'Recusado' WHERE viagem_id = $1 AND estado = 'Pendente'`, [
      viagemId,
    ]);

    let pontosBase = 0;
    if (realizados > 0) {
      pontosBase = await atribuirPontos(
        client,
        viagem.condutor_id,
        PONTOS_CONDUTOR_BASE,
        `Boleia como condutor`,
        `${viagem.origem} → ${viagem.destino} • ${realizados} passageiro(s)`
      );
    }
    await client.query(`UPDATE viagens_boleia SET estado = 'Concluida', pontos_condutor = $1 WHERE id = $2`, [
      pontosBase > 0,
      viagemId,
    ]);

    await client.query("COMMIT");
    res.json({
      concluida: true,
      passageiros: realizados,
      pontosBase,
      pontosPossiveis: pontosBase > 0 ? pontosBase + realizados * PONTOS_CONDUTOR_POR_PASSAGEIRO : 0,
      limiteAtingido: realizados > 0 && pontosBase === 0,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// ---------------------------------------------------------------------------
// Pontos e benefícios
// ---------------------------------------------------------------------------

// 11. Saldo e movimentos de pontos do utilizador
app.get("/api/utilizadores/:utilizadorId/pontos", async (req, res) => {
  const { utilizadorId } = req.params;
  try {
    const userRes = await pool.query(`SELECT pontos FROM utilizadores WHERE id = $1`, [utilizadorId]);
    if (userRes.rows.length === 0) {
      return erro(res, 404, "Utilizador não encontrado.");
    }
    const movRes = await pool.query(
      `SELECT * FROM movimentos_pontos WHERE utilizador_id = $1 ORDER BY criado_em DESC, id DESC`,
      [utilizadorId]
    );
    res.json({
      saldo: userRes.rows[0].pontos,
      viagensComPontosHoje: await viagensComPontosHoje(pool, utilizadorId),
      limiteDiario: LIMITE_VIAGENS_PONTOS_DIA,
      movimentos: movRes.rows,
    });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.get("/api/beneficios", async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM beneficios WHERE validade >= CURRENT_DATE ORDER BY custo`);
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.get("/api/utilizadores/:utilizadorId/resgates", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, b.titulo, b.local_uso, b.custo, b.validade
       FROM resgates r JOIN beneficios b ON b.id = r.beneficio_id
       WHERE r.utilizador_id = $1 ORDER BY r.criado_em DESC`,
      [req.params.utilizadorId]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// 6. Resgatar benefício com código único UM-XXXXXX
app.post("/api/beneficios/:beneficioId/resgatar", async (req, res) => {
  const { beneficioId } = req.params;
  const { utilizadorId } = req.body;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const benRes = await client.query(`SELECT * FROM beneficios WHERE id = $1`, [beneficioId]);
    const userRes = await client.query(`SELECT pontos FROM utilizadores WHERE id = $1 FOR UPDATE`, [utilizadorId]);

    if (benRes.rows.length === 0 || userRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Benefício ou utilizador inválido.");
    }

    const beneficio = benRes.rows[0];
    if (userRes.rows[0].pontos < beneficio.custo) {
      await client.query("ROLLBACK");
      return erro(res, 400, `Saldo de pontos insuficiente: faltam ${beneficio.custo - userRes.rows[0].pontos} pontos.`);
    }

    // Código único: repete se por acaso já existir
    let codigo;
    do {
      codigo = `UM-${Math.random().toString(16).substring(2, 8).toUpperCase().padEnd(6, "0")}`;
    } while ((await client.query(`SELECT 1 FROM resgates WHERE codigo = $1`, [codigo])).rows.length > 0);

    await client.query(`UPDATE utilizadores SET pontos = pontos - $1 WHERE id = $2`, [beneficio.custo, utilizadorId]);
    await client.query(
      `INSERT INTO movimentos_pontos (utilizador_id, titulo, detalhe, delta, conta_limite_diario)
       VALUES ($1, $2, $3, $4, FALSE)`,
      [utilizadorId, `Resgate: ${beneficio.titulo}`, `código ${codigo}`, -beneficio.custo]
    );
    const resgate = await client.query(
      `INSERT INTO resgates (utilizador_id, beneficio_id, codigo) VALUES ($1, $2, $3) RETURNING *`,
      [utilizadorId, beneficioId, codigo]
    );

    await client.query("COMMIT");
    const saldo = userRes.rows[0].pontos - beneficio.custo;
    res.status(201).json({ ...resgate.rows[0], titulo: beneficio.titulo, custo: beneficio.custo, validade: beneficio.validade, saldo });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// ---------------------------------------------------------------------------
// Shuttle
// ---------------------------------------------------------------------------

app.get("/api/shuttle/paragens", async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM paragens_shuttle ORDER BY ordem`);
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

app.post("/api/shuttle/paragens", async (req, res) => {
  const { nome, minutosDesdePartida } = req.body;
  if (!nome || minutosDesdePartida == null) return erro(res, 400, "Indique o nome e o tempo desde a partida.");
  try {
    const { rows } = await pool.query(
      `INSERT INTO paragens_shuttle (nome, ordem, minutos_desde_partida)
       VALUES ($1, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM paragens_shuttle), $2) RETURNING *`,
      [nome.trim(), Number(minutosDesdePartida)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

app.patch("/api/shuttle/paragens/:paragemId", async (req, res) => {
  const { nome, minutosDesdePartida, ordem } = req.body;
  try {
    // Se mudar a ordem, troca com a paragem que estava nessa posição
    if (ordem != null) {
      await pool.query(
        `UPDATE paragens_shuttle SET ordem = (SELECT ordem FROM paragens_shuttle WHERE id = $2)
         WHERE ordem = $1 AND id <> $2`,
        [ordem, req.params.paragemId]
      );
    }
    const { rows } = await pool.query(
      `UPDATE paragens_shuttle
       SET nome = COALESCE($1, nome), minutos_desde_partida = COALESCE($2, minutos_desde_partida), ordem = COALESCE($3, ordem)
       WHERE id = $4 RETURNING *`,
      [nome || null, minutosDesdePartida ?? null, ordem ?? null, req.params.paragemId]
    );
    if (rows.length === 0) return erro(res, 404, "Paragem não encontrada.");
    res.json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

app.delete("/api/shuttle/paragens/:paragemId", async (req, res) => {
  try {
    const total = await pool.query(`SELECT COUNT(*)::int AS n FROM paragens_shuttle`);
    if (total.rows[0].n <= 2) return erro(res, 409, "A rota tem de ter pelo menos 2 paragens.");
    await pool.query(`DELETE FROM paragens_shuttle WHERE id = $1`, [req.params.paragemId]);
    res.json({ removida: true });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Viagens do shuttle de um dia (opcionalmente só de um sentido)
app.get("/api/shuttle/viagens", async (req, res) => {
  const { data, sentido } = req.query;
  try {
    const { rows } = await pool.query(
      `SELECT s.*, (s.hora_partida + s.adiamento_min * INTERVAL '1 minute')::time AS hora_efetiva,
              COUNT(e.id)::int AS embarques
       FROM viagens_shuttle s
       LEFT JOIN embarques_shuttle e ON e.viagem_shuttle_id = s.id
       WHERE s.data_viagem = COALESCE($1::date, CURRENT_DATE)
         AND ($2::text IS NULL OR s.sentido = $2)
       GROUP BY s.id
       ORDER BY s.hora_partida`,
      [data || null, sentido || null]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// Notifica todos os utilizadores (não operadores) de uma alteração ao shuttle
async function notificarAlteracaoShuttle(db, titulo, texto) {
  const users = await db.query(`SELECT id FROM utilizadores WHERE papel <> 'operador'`);
  for (const u of users.rows) await notificar(db, u.id, titulo, texto, "shuttle");
}

// Nova viagem do shuttle (operador)
app.post("/api/shuttle/viagens", async (req, res) => {
  const { sentido, data, hora } = req.body;
  if (!["Centro -> Campus", "Campus -> Centro"].includes(sentido) || !data || !hora) {
    return erro(res, 400, "Indique o sentido, a data e a hora da viagem.");
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO viagens_shuttle (sentido, data_viagem, hora_partida) VALUES ($1, $2, $3) RETURNING *`,
      [sentido, data, hora]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

// Iniciar, adiar, alterar horário ou cancelar uma viagem do shuttle (operador)
app.patch("/api/shuttle/viagens/:viagemId", async (req, res) => {
  const { viagemId } = req.params;
  const { acao, hora, adiamento } = req.body;
  try {
    const atual = await pool.query(`SELECT * FROM viagens_shuttle WHERE id = $1`, [viagemId]);
    if (atual.rows.length === 0) return erro(res, 404, "Viagem do shuttle não encontrada.");
    const v = atual.rows[0];
    if (["Concluida", "Cancelada"].includes(v.estado)) return erro(res, 409, "Esta viagem já terminou.");
    const sentido = v.sentido.replace("->", "→");

    let rows;
    if (acao === "iniciar") {
      ({ rows } = await pool.query(`UPDATE viagens_shuttle SET estado = 'Em curso' WHERE id = $1 RETURNING *`, [viagemId]));
    } else if (acao === "cancelar") {
      ({ rows } = await pool.query(`UPDATE viagens_shuttle SET estado = 'Cancelada' WHERE id = $1 RETURNING *`, [viagemId]));
      await notificarAlteracaoShuttle(pool, "Shuttle cancelado", `A partida das ${formatarHora(v.hora_partida)} (${sentido}) foi cancelada.`);
    } else if (acao === "alterar" && hora) {
      ({ rows } = await pool.query(
        `UPDATE viagens_shuttle SET hora_partida = $1, adiamento_min = 0 WHERE id = $2 RETURNING *`,
        [hora, viagemId]
      ));
      await notificarAlteracaoShuttle(pool, "Horário do shuttle alterado", `A partida das ${formatarHora(v.hora_partida)} (${sentido}) passou para as ${formatarHora(hora)}.`);
    } else if (acao === "adiar" && Number(adiamento) > 0) {
      ({ rows } = await pool.query(
        `UPDATE viagens_shuttle SET adiamento_min = adiamento_min + $1 WHERE id = $2 RETURNING *`,
        [Number(adiamento), viagemId]
      ));
      await notificarAlteracaoShuttle(pool, "Shuttle adiado", `A partida das ${formatarHora(v.hora_partida)} (${sentido}) foi adiada ${Number(adiamento)} minutos.`);
    } else {
      return erro(res, 400, "Ação inválida.");
    }
    res.json(rows[0]);
  } catch (err) {
    erro(res, 400, err.message);
  }
});

app.get("/api/shuttle/viagens/:viagemId/embarques", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT e.*, u.nome AS utilizador_nome
       FROM embarques_shuttle e LEFT JOIN utilizadores u ON u.numero_cartao = e.numero_cartao
       WHERE e.viagem_shuttle_id = $1 ORDER BY e.hora_embarque DESC`,
      [req.params.viagemId]
    );
    res.json(rows);
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

// 4. Endpoint do leitor de cartões do Shuttle (idempotente: 201 novo / 200 duplicado)
//    O leitor só envia: leitor, viagem, n.º do cartão e hora do embarque.
app.post("/api/shuttle/embarques", async (req, res) => {
  const { leitor, viagem, cartao, hora } = req.body;
  if (!leitor || !viagem || !cartao || !hora) return erro(res, 400, "Mensagem do leitor incompleta.");
  try {
    const v = await pool.query(`SELECT estado FROM viagens_shuttle WHERE id = $1`, [viagem]);
    if (v.rows.length === 0) return erro(res, 404, "Viagem do shuttle não encontrada.");
    if (v.rows[0].estado !== "Em curso") return erro(res, 409, "Só se registam embarques em viagens em curso.");

    const insertRes = await pool.query(
      `INSERT INTO embarques_shuttle (viagem_shuttle_id, numero_cartao, leitor_id, hora_embarque)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (viagem_shuttle_id, numero_cartao) DO NOTHING
       RETURNING *`,
      [viagem, cartao, leitor, hora]
    );

    if (insertRes.rows.length === 0) {
      return res.status(200).json({
        status: "ja_processado",
        mensagem: "Leitura repetida ignorada (não conta duas vezes).",
      });
    }

    return res.status(201).json({ status: "registado", embarque: insertRes.rows[0] });
  } catch (err) {
    erro(res, 400, err.message);
  }
});

// 5. Concluir viagem do shuttle e atribuir +10 pontos por embarque (máx. 4 viagens/dia)
app.post("/api/shuttle/viagens/:viagemId/concluir", async (req, res) => {
  const { viagemId } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const v = await client.query(`SELECT * FROM viagens_shuttle WHERE id = $1 FOR UPDATE`, [viagemId]);
    if (v.rows.length === 0) {
      await client.query("ROLLBACK");
      return erro(res, 404, "Viagem do shuttle não encontrada.");
    }
    if (v.rows[0].pontos_atribuidos || v.rows[0].estado === "Concluida") {
      await client.query("ROLLBACK");
      return erro(res, 409, "Esta viagem já foi concluída.");
    }

    await client.query(
      `UPDATE viagens_shuttle SET estado = 'Concluida', pontos_atribuidos = TRUE WHERE id = $1`,
      [viagemId]
    );

    const embarques = await client.query(
      `SELECT u.id AS utilizador_id
       FROM embarques_shuttle e
       JOIN utilizadores u ON u.numero_cartao = e.numero_cartao
       WHERE e.viagem_shuttle_id = $1`,
      [viagemId]
    );

    let comPontos = 0;
    const hora = formatarHora(v.rows[0].hora_partida);
    for (const row of embarques.rows) {
      const dados = await atribuirPontos(
        client,
        row.utilizador_id,
        PONTOS_SHUTTLE,
        `Shuttle ${hora}`,
        `${v.rows[0].sentido.replace("->", "→")} • cartão UMa`
      );
      if (dados > 0) {
        comPontos++;
        await notificar(client, row.utilizador_id, `+${PONTOS_SHUTTLE} pontos`, `Embarque no shuttle das ${hora} registado (cartão UMa).`, "pontos");
      }
    }

    await client.query("COMMIT");
    res.json({ concluida: true, totalEmbarques: embarques.rows.length, comPontos });
  } catch (err) {
    await client.query("ROLLBACK");
    erro(res, 500, mensagemBD(err) || err.message);
  } finally {
    client.release();
  }
});

// Indicadores de utilização (operador) — últimos 7 dias
app.get("/api/operador/indicadores", async (req, res) => {
  try {
    const embarques = await pool.query(
      `SELECT COUNT(*)::int AS n FROM embarques_shuttle e JOIN viagens_shuttle s ON s.id = e.viagem_shuttle_id
       WHERE s.data_viagem > CURRENT_DATE - 7`
    );
    const boleias = await pool.query(
      `SELECT COUNT(*)::int AS n FROM viagens_boleia WHERE estado = 'Concluida' AND data_viagem > CURRENT_DATE - 7`
    );
    const media = await pool.query(
      `SELECT ROUND(AVG(n), 1) AS media FROM (
         SELECT COUNT(p.id) AS n FROM viagens_boleia v
         JOIN pedidos_boleia p ON p.viagem_id = v.id AND p.estado IN ('Concluida_Por_Confirmar', 'Confirmada')
         WHERE v.estado = 'Concluida' GROUP BY v.id) x`
    );
    const tardios = await pool.query(
      `SELECT COUNT(*)::int AS n FROM viagens_boleia WHERE estado = 'Cancelada_Tardio' AND data_viagem > CURRENT_DATE - 7`
    );
    const porViagem = await pool.query(
      `SELECT TO_CHAR(s.hora_partida, 'HH24:MI') AS hora, s.sentido, COUNT(e.id)::int AS embarques
       FROM viagens_shuttle s LEFT JOIN embarques_shuttle e ON e.viagem_shuttle_id = s.id
       WHERE s.data_viagem = CURRENT_DATE
       GROUP BY s.id ORDER BY s.hora_partida`
    );
    res.json({
      embarquesShuttle: embarques.rows[0].n,
      boleiasConcluidas: boleias.rows[0].n,
      passageirosPorBoleia: Number(media.rows[0].media || 0),
      cancelamentosTardios: tardios.rows[0].n,
      embarquesPorViagem: porViagem.rows,
    });
  } catch (err) {
    erro(res, 500, mensagemBD(err) || err.message);
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`API UrbanMove a correr em http://localhost:${PORT}`);
  pool.query("SELECT 1 FROM utilizadores LIMIT 1").then(
    () => console.log("Ligação à base de dados OK."),
    (err) => console.error("ATENÇÃO: " + (mensagemBD(err) || err.message))
  );
});
