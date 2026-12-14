import { useCallback, useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Campo, Estado } from "../componentes/Base.jsx";
import { dataLonga, hojeISO, hora, sentidoTexto } from "../util.js";

const MENU = [
  ["viagens", "Viagens"],
  ["rotas", "Rotas e paragens"],
  ["indicadores", "Indicadores"],
  ["leitor", "Simulador do leitor"],
];

export default function Operador({ utilizador, sair }) {
  const [vista, setVista] = useState("viagens");
  const [viagemLeitor, setViagemLeitor] = useState(null);

  return (
    <div className="operador">
      <nav className="nav-operador">
        <div className="marca">
          <strong>UrbanMove</strong>
          <span>Operador do shuttle</span>
        </div>
        {MENU.map(([id, nome]) => (
          <button key={id} className={vista === id ? "on" : ""} onClick={() => setVista(id)}>
            {nome}
          </button>
        ))}
        <button className="sair" onClick={sair}>
          {utilizador.nome} · Terminar sessão
        </button>
      </nav>
      <div className="corpo-operador">
        {vista === "viagens" && (
          <ViagensShuttle
            abrirLeitor={(id) => {
              setViagemLeitor(id);
              setVista("leitor");
            }}
          />
        )}
        {vista === "rotas" && <Rotas />}
        {vista === "indicadores" && <Indicadores />}
        {vista === "leitor" && <SimuladorLeitor viagemInicial={viagemLeitor} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function ViagensShuttle({ abrirLeitor }) {
  const [data, setData] = useState(hojeISO());
  const [sentido, setSentido] = useState("");
  const [viagens, setViagens] = useState([]);
  const [mensagem, setMensagem] = useState(null);
  const [aEditar, setAEditar] = useState(null); // { id, hora }
  const [nova, setNova] = useState(null);

  const carregar = useCallback(async () => {
    try {
      setViagens(await lista(`/shuttle/viagens?data=${data}${sentido ? `&sentido=${encodeURIComponent(sentido)}` : ""}`));
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }, [data, sentido]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function executar(fn, texto) {
    try {
      const r = await fn();
      setMensagem({ tipo: "s", texto: typeof texto === "function" ? texto(r) : texto });
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    setAEditar(null);
    carregar();
  }

  const acao = (v, a, extra = {}, texto) => executar(() => api.patch(`/shuttle/viagens/${v.id}`, { acao: a, ...extra }), texto);

  return (
    <>
      <h1>Viagens do shuttle</h1>
      <p className="texto-cinza" style={{ fontSize: 14 }}>
        {dataLonga(data)} · {viagens.length} viagens
      </p>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      <div className="filtros">
        <Campo rotulo="Data">
          <input type="date" value={data} onChange={(e) => setData(e.target.value || hojeISO())} />
        </Campo>
        <Campo rotulo="Sentido">
          <select value={sentido} onChange={(e) => setSentido(e.target.value)}>
            <option value="">Todos</option>
            <option value="Centro -> Campus">Centro → Campus</option>
            <option value="Campus -> Centro">Campus → Centro</option>
          </select>
        </Campo>
        <span style={{ flex: 1 }} />
        <Botao onClick={() => setNova({ sentido: "Centro -> Campus", hora: "21:00" })}>+ Nova viagem</Botao>
      </div>

      {nova && (
        <div className="cartao" style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
          <Campo rotulo="Sentido">
            <select value={nova.sentido} onChange={(e) => setNova({ ...nova, sentido: e.target.value })}>
              <option value="Centro -> Campus">Centro → Campus</option>
              <option value="Campus -> Centro">Campus → Centro</option>
            </select>
          </Campo>
          <Campo rotulo="Hora">
            <input type="time" value={nova.hora} onChange={(e) => setNova({ ...nova, hora: e.target.value })} />
          </Campo>
          <Botao
            onClick={() => {
              const n = nova;
              setNova(null);
              executar(() => api.post("/shuttle/viagens", { sentido: n.sentido, data, hora: n.hora }), `Viagem das ${n.hora} criada.`);
            }}
          >
            Criar
          </Botao>
          <Botao tipo="s" onClick={() => setNova(null)}>
            Cancelar
          </Botao>
        </div>
      )}

      <table className="tabela">
        <thead>
          <tr>
            <th style={{ width: 90 }}>Hora</th>
            <th style={{ width: 200 }}>Sentido</th>
            <th style={{ width: 130 }}>Estado</th>
            <th style={{ width: 120 }}>Embarques</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {viagens.map((v) => (
            <tr key={v.id}>
              <td>
                <b>{hora(v.hora_partida)}</b>
              </td>
              <td>{sentidoTexto(v.sentido)}</td>
              <td>
                <Estado estado={v.estado} />
              </td>
              <td>{v.estado === "Programada" || v.estado === "Cancelada" ? "—" : `${v.embarques} ${v.embarques === 1 ? "embarque" : "embarques"}`}</td>
              <td>
                <div className="acoes">
                  {v.adiamento_min > 0 && <span style={{ color: "var(--ambar)", fontSize: 12.5 }}>Partida adiada {v.adiamento_min} min</span>}
                  {v.estado === "Em curso" && (
                    <>
                      <Botao
                        pequeno
                        onClick={() =>
                          executar(
                            () => api.post(`/shuttle/viagens/${v.id}/concluir`),
                            (r) => `Viagem das ${hora(v.hora_partida)} concluída: ${r.totalEmbarques} participações válidas, ${r.comPontos} com pontos atribuídos (10 pontos cada).`
                          )
                        }
                      >
                        Concluir viagem
                      </Botao>
                      <Botao pequeno tipo="s" onClick={() => abrirLeitor(v.id)}>
                        Ver embarques
                      </Botao>
                    </>
                  )}
                  {v.estado === "Programada" &&
                    (aEditar?.id === v.id ? (
                      <>
                        <input type="time" value={aEditar.hora} onChange={(e) => setAEditar({ ...aEditar, hora: e.target.value })} />
                        <Botao pequeno onClick={() => acao(v, "alterar", { hora: aEditar.hora }, `Horário alterado para as ${aEditar.hora}. Os utilizadores foram notificados.`)}>
                          Guardar
                        </Botao>
                        <Botao pequeno tipo="s" onClick={() => setAEditar(null)}>
                          Voltar
                        </Botao>
                      </>
                    ) : (
                      <>
                        <Botao pequeno onClick={() => acao(v, "iniciar", {}, `Viagem das ${hora(v.hora_partida)} iniciada. O leitor já aceita embarques.`)}>
                          Iniciar
                        </Botao>
                        <Botao pequeno tipo="s" onClick={() => setAEditar({ id: v.id, hora: hora(v.hora_partida) })}>
                          Alterar horário
                        </Botao>
                        <Botao pequeno tipo="s" onClick={() => acao(v, "adiar", { adiamento: 5 }, "Partida adiada 5 minutos. Os utilizadores foram notificados.")}>
                          Adiar 5 min
                        </Botao>
                        <Botao pequeno tipo="d" onClick={() => acao(v, "cancelar", {}, `Viagem das ${hora(v.hora_partida)} cancelada. Os utilizadores foram notificados.`)}>
                          Cancelar
                        </Botao>
                      </>
                    ))}
                </div>
              </td>
            </tr>
          ))}
          {viagens.length === 0 && (
            <tr>
              <td colSpan={5} className="vazio">
                Sem viagens neste dia.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="texto-cinza">Alterar o horário, adiar ou cancelar uma viagem envia notificação aos utilizadores.</p>
    </>
  );
}

// ---------------------------------------------------------------------------
function SimuladorLeitor({ viagemInicial }) {
  const [viagens, setViagens] = useState([]);
  const [utilizadores] = useState([
    ["2150101", "Rita Gomes"],
    ["2149877", "Miguel Andrade"],
    ["2148912", "Luís Abreu"],
    ["2150442", "Sofia Martins"],
    ["2150555", "Carla Freitas"],
    ["2150777", "João Pereira"],
    ["1042108", "Ana Sousa"],
  ]);
  const [leitor, setLeitor] = useState("LEITOR-01");
  const [viagem, setViagem] = useState(viagemInicial || "");
  const [cartao, setCartao] = useState("2150101");
  const [registo, setRegisto] = useState([]);
  const [embarques, setEmbarques] = useState([]);
  const [mensagem, setMensagem] = useState(null);

  useEffect(() => {
    lista(`/shuttle/viagens?data=${hojeISO()}`)
      .then((v) => {
        const emCurso = v.filter((x) => x.estado === "Em curso");
        setViagens(emCurso);
        setViagem((atual) => atual || emCurso[0]?.id || "");
      })
      .catch((e) => setMensagem({ tipo: "e", texto: e.message }));
  }, []);

  const carregarEmbarques = useCallback(() => {
    if (viagem) lista(`/shuttle/viagens/${viagem}/embarques`).then(setEmbarques).catch(() => {});
  }, [viagem]);
  useEffect(carregarEmbarques, [carregarEmbarques]);

  const agora = () => {
    const d = new Date();
    return `${hojeISO()}T${d.toTimeString().slice(0, 8)}`;
  };
  const mensagemLeitor = { leitor, viagem: Number(viagem), cartao, hora: agora() };

  async function passarCartao() {
    const corpo = { ...mensagemLeitor, hora: agora() };
    const nome = utilizadores.find((u) => u[0] === cartao)?.[1] || "desconhecido";
    try {
      const r = await api.post("/shuttle/embarques", corpo);
      setRegisto((l) => [{ hora: corpo.hora.slice(11), cartao, nome, codigo: r._estado, resultado: r.status === "registado" ? "registado" : "ja_processado · leitura repetida ignorada (não conta duas vezes)" }, ...l]);
      setMensagem(
        r.status === "registado"
          ? { tipo: "s", texto: `Embarque registado: cartão ${cartao} (${nome}) na viagem #${viagem}. Os pontos são atribuídos quando a viagem for concluída.` }
          : { tipo: "i", texto: `Leitura repetida do cartão ${cartao}: ignorada, não conta duas vezes.` }
      );
    } catch (e) {
      setRegisto((l) => [{ hora: corpo.hora.slice(11), cartao, nome, codigo: e.estado, resultado: e.message }, ...l]);
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregarEmbarques();
  }

  return (
    <>
      <h1>Simulador do leitor de cartões</h1>
      <p className="texto-cinza" style={{ fontSize: 14 }}>
        Simula o leitor instalado no shuttle. O leitor só envia o n.º institucional, a viagem e a hora do embarque.
      </p>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      <div className="duas-colunas">
        <div className="cartao" style={{ gap: 14, padding: 24 }}>
          <Campo rotulo="Leitor">
            <select value={leitor} onChange={(e) => setLeitor(e.target.value)}>
              <option value="LEITOR-01">LEITOR-01 · Shuttle 1</option>
              <option value="LEITOR-02">LEITOR-02 · Shuttle 2</option>
            </select>
          </Campo>
          <Campo rotulo="Viagem" ajuda={viagens.length === 0 ? "Não há viagens em curso. Inicie uma em «Viagens»." : undefined}>
            <select value={viagem} onChange={(e) => setViagem(Number(e.target.value))}>
              {viagens.map((v) => (
                <option key={v.id} value={v.id}>
                  #{v.id} · {hora(v.hora_partida)} · {sentidoTexto(v.sentido)} (em curso)
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="N.º do cartão UMa">
            <select value={cartao} onChange={(e) => setCartao(e.target.value)}>
              {utilizadores.map(([c, n]) => (
                <option key={c} value={c}>
                  {c} · {n}
                </option>
              ))}
            </select>
          </Campo>
          <div>
            <Botao onClick={passarCartao} disabled={!viagem}>
              Passar cartão
            </Botao>
          </div>
        </div>
        <div className="cartao" style={{ padding: 20 }}>
          <strong>Mensagem enviada pelo leitor</strong>
          <div className="mensagem-leitor">{`POST /api/shuttle/embarques\n${JSON.stringify(mensagemLeitor, null, 2)}`}</div>
        </div>
      </div>

      <h2 style={{ fontSize: 17 }}>Registo de leituras</h2>
      <table className="tabela">
        <thead>
          <tr>
            <th style={{ width: 110 }}>Hora</th>
            <th style={{ width: 120 }}>Cartão</th>
            <th style={{ width: 200 }}>Utilizador</th>
            <th style={{ width: 120 }}>Resposta</th>
            <th>Resultado</th>
          </tr>
        </thead>
        <tbody>
          {registo.length === 0 && (
            <tr>
              <td colSpan={5} className="vazio">
                Passe um cartão para ver a resposta do servidor (201 = registado, 200 = leitura repetida).
              </td>
            </tr>
          )}
          {registo.map((r, i) => (
            <tr key={i}>
              <td>{r.hora}</td>
              <td>{r.cartao}</td>
              <td>{r.nome}</td>
              <td>
                <Estado estado="x" texto={String(r.codigo)} cor={r.codigo === 201 ? "vd" : r.codigo === 200 ? "cz" : "vm"} />
              </td>
              <td>{r.resultado}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 style={{ fontSize: 17 }}>Embarques da viagem #{viagem || "—"}</h2>
      <table className="tabela">
        <thead>
          <tr>
            <th style={{ width: 160 }}>Hora</th>
            <th style={{ width: 120 }}>Cartão</th>
            <th style={{ width: 200 }}>Utilizador</th>
            <th>Leitor</th>
          </tr>
        </thead>
        <tbody>
          {embarques.map((e) => (
            <tr key={e.id}>
              <td>{new Date(e.hora_embarque).toLocaleTimeString("pt-PT")}</td>
              <td>{e.numero_cartao}</td>
              <td>{e.utilizador_nome || "—"}</td>
              <td>{e.leitor_id}</td>
            </tr>
          ))}
          {embarques.length === 0 && (
            <tr>
              <td colSpan={4} className="vazio">
                Ainda sem embarques.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

// ---------------------------------------------------------------------------
function Indicadores() {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    api.get("/operador/indicadores").then(setD).catch((e) => setErro(e.message));
  }, []);
  const max = Math.max(1, ...(d?.embarquesPorViagem || []).map((x) => x.embarques));

  return (
    <>
      <h1>Indicadores de utilização</h1>
      <p className="texto-cinza" style={{ fontSize: 14 }}>
        Últimos 7 dias
      </p>
      <Aviso tipo="e">{erro}</Aviso>
      {d && (
        <>
          <div className="kpis">
            <div className="cartao">
              <strong>{d.embarquesShuttle}</strong>
              <span className="texto-cinza">embarques no shuttle</span>
            </div>
            <div className="cartao">
              <strong>{d.boleiasConcluidas}</strong>
              <span className="texto-cinza">boleias concluídas</span>
            </div>
            <div className="cartao">
              <strong>{String(d.passageirosPorBoleia).replace(".", ",")}</strong>
              <span className="texto-cinza">passageiros por boleia</span>
            </div>
            <div className="cartao">
              <strong>{d.cancelamentosTardios}</strong>
              <span className="texto-cinza">cancelamentos tardios</span>
            </div>
          </div>
          <div className="cartao" style={{ padding: 20 }}>
            <strong style={{ fontSize: 15 }}>Embarques por viagem (hoje)</strong>
            <div className="grafico">
              {d.embarquesPorViagem.map((x) => (
                <div key={x.hora + x.sentido} title={sentidoTexto(x.sentido)}>
                  <b>{x.embarques}</b>
                  <div className="barra" style={{ height: `${(160 * x.embarques) / max + 2}px` }} />
                  <span className="texto-cinza">{x.hora}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
function Rotas() {
  const [paragens, setParagens] = useState([]);
  const [editar, setEditar] = useState(null); // paragem em edição (ou nova)
  const [mensagem, setMensagem] = useState(null);

  const carregar = useCallback(() => {
    lista("/shuttle/paragens")
      .then(setParagens)
      .catch((e) => setMensagem({ tipo: "e", texto: e.message }));
  }, []);
  useEffect(carregar, [carregar]);

  async function executar(fn, texto) {
    try {
      await fn();
      setMensagem({ tipo: "s", texto });
      setEditar(null);
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregar();
  }

  function guardar() {
    const corpo = { nome: editar.nome, minutosDesdePartida: Number(editar.minutos_desde_partida), ordem: Number(editar.ordem) };
    if (editar.id) executar(() => api.patch(`/shuttle/paragens/${editar.id}`, corpo), "Paragem guardada. Os horários na app já mostram a alteração.");
    else executar(() => api.post("/shuttle/paragens", corpo), "Paragem adicionada à rota.");
  }

  return (
    <>
      <h1>Rotas e paragens</h1>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      <div className="duas-colunas">
        <div className="cartao" style={{ gap: 0 }}>
          <strong style={{ fontSize: 15, marginBottom: 6 }}>Rota Centro → Campus</strong>
          <div className="lista-itens">
            {paragens.map((p) => (
              <div className="item" key={p.id} style={{ padding: "10px 0", gap: 12 }}>
                <b style={{ color: "var(--verde)" }}>{p.ordem}</b>
                <span className="cresce" style={{ fontWeight: 500 }}>
                  {p.nome}
                </span>
                <span className="texto-cinza">{p.minutos_desde_partida === 0 ? "0 min" : `+${p.minutos_desde_partida} min`}</span>
                <button className="link" onClick={() => setEditar({ ...p })}>
                  Editar
                </button>
              </div>
            ))}
          </div>
          <span className="texto-pequeno" style={{ marginTop: 8 }}>
            Rota Campus → Centro: mesmas paragens em sentido inverso
          </span>
          <div style={{ marginTop: 10 }}>
            <Botao pequeno tipo="s" onClick={() => setEditar({ nome: "", minutos_desde_partida: 0, ordem: paragens.length + 1 })}>
              + Adicionar paragem
            </Botao>
          </div>
        </div>
        <div className="cartao" style={{ gap: 12, padding: 20 }}>
          <strong style={{ fontSize: 15 }}>{editar?.id ? "Editar paragem" : editar ? "Nova paragem" : "Editar paragem"}</strong>
          {!editar ? (
            <span className="texto-cinza">Escolha «Editar» numa paragem da rota.</span>
          ) : (
            <>
              <Campo rotulo="Nome">
                <input value={editar.nome} onChange={(e) => setEditar({ ...editar, nome: e.target.value })} />
              </Campo>
              <Campo rotulo="Tempo desde a partida (min)">
                <input type="number" min="0" value={editar.minutos_desde_partida} onChange={(e) => setEditar({ ...editar, minutos_desde_partida: e.target.value })} />
              </Campo>
              {editar.id && (
                <Campo rotulo="Ordem na rota">
                  <select value={editar.ordem} onChange={(e) => setEditar({ ...editar, ordem: e.target.value })}>
                    {paragens.map((p) => (
                      <option key={p.id}>{p.ordem}</option>
                    ))}
                  </select>
                </Campo>
              )}
              <div className="linha">
                <Botao onClick={guardar} disabled={!editar.nome}>
                  Guardar
                </Botao>
                {editar.id && (
                  <Botao tipo="d" onClick={() => executar(() => api.del(`/shuttle/paragens/${editar.id}`), "Paragem removida.")}>
                    Remover paragem
                  </Botao>
                )}
                <Botao tipo="s" onClick={() => setEditar(null)}>
                  Cancelar
                </Botao>
              </div>
            </>
          )}
          <span className="texto-pequeno">As alterações aparecem logo nos horários que os utilizadores veem na app.</span>
        </div>
      </div>
    </>
  );
}
