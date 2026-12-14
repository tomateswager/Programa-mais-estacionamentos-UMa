import { useEffect, useState } from "react";
import { lista } from "../api.js";
import { Aviso, Campo, Carregar, Estado } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCampo, hojeISO, hora } from "../util.js";

const SENTIDOS = [
  ["Centro -> Campus", "Centro → Campus"],
  ["Campus -> Centro", "Campus → Centro"],
];

export default function Shuttle({ app }) {
  const [sentido, setSentido] = useState("Centro -> Campus");
  const [data, setData] = useState(hojeISO());
  const [paragens, setParagens] = useState([]);
  const [viagens, setViagens] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    lista("/shuttle/paragens").then(setParagens).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    setViagens(null);
    lista(`/shuttle/viagens?data=${data}&sentido=${encodeURIComponent(sentido)}`)
      .then(setViagens)
      .catch((e) => setErro(e.message));
  }, [data, sentido]);

  // No regresso as paragens são as mesmas, pela ordem inversa
  const total = paragens.length ? paragens[paragens.length - 1].minutos_desde_partida : 0;
  const rota =
    sentido === "Centro -> Campus"
      ? paragens.map((p) => [p.nome, p.minutos_desde_partida])
      : [...paragens].reverse().map((p) => [p.nome, total - p.minutos_desde_partida]);

  return (
    <Telemovel app={app} titulo="Shuttle UMa" separador="shuttle">
      <Aviso tipo="e">{erro}</Aviso>
      <div className="segmentado">
        {SENTIDOS.map(([v, t]) => (
          <button key={v} className={sentido === v ? "on" : ""} onClick={() => setSentido(v)}>
            {t}
          </button>
        ))}
      </div>
      <Campo rotulo="Data">
        <input type="date" value={data} min={hojeISO()} onChange={(e) => setData(e.target.value || hojeISO())} />
      </Campo>

      <div className="cartao" style={{ gap: 0, padding: "12px 14px" }}>
        <strong style={{ marginBottom: 4 }}>Paragens</strong>
        {rota.map(([nome, min], i) => (
          <div className="paragem" key={nome}>
            <i className={i === 0 || i === rota.length - 1 ? "cheio" : ""} />
            <span className="cresce" style={{ fontWeight: i === rota.length - 1 ? 700 : 500 }}>
              {nome}
            </span>
            <span className="texto-cinza">{min === 0 ? "0 min" : `+${min} min`}</span>
          </div>
        ))}
      </div>

      <div className="cartao" style={{ gap: 0, padding: "8px 14px" }}>
        <strong style={{ padding: "6px 0" }}>Partidas · {dataCampo(data)}</strong>
        {!viagens ? (
          <Carregar />
        ) : viagens.length === 0 ? (
          <div className="vazio">Sem partidas neste dia e sentido.</div>
        ) : (
          <div className="lista-itens">
            {viagens.map((v) => (
              <div className="item" key={v.id}>
                <div className="cresce">
                  <div style={{ fontSize: 15, fontWeight: 700, textDecoration: v.estado === "Cancelada" ? "line-through" : "none" }}>
                    {hora(v.hora_partida)}
                  </div>
                  {v.adiamento_min > 0 && v.estado !== "Concluida" && (
                    <div style={{ fontSize: 11.5, color: "var(--ambar)" }}>
                      Partida adiada {v.adiamento_min} minutos ({hora(v.hora_efetiva)})
                    </div>
                  )}
                </div>
                {v.adiamento_min > 0 && v.estado === "Programada" ? (
                  <Estado estado="x" texto="Adiada" cor="am" />
                ) : (
                  <Estado estado={v.estado} texto={v.estado === "Concluida" ? "Realizada" : undefined} />
                )}
              </div>
            ))}
          </div>
        )}
        <div className="texto-pequeno" style={{ padding: "6px 0" }}>
          {viagens ? `${viagens.length} viagens neste sentido (8 por dia nos dois sentidos)` : ""}
        </div>
      </div>
      <Aviso tipo="i">Passe o cartão UMa no leitor ao entrar: recebe 10 pontos por viagem (máx. 4 viagens com pontos por dia).</Aviso>
    </Telemovel>
  );
}
