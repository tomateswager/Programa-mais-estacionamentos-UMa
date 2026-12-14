import { useEffect, useState } from "react";
import { lista } from "../api.js";
import { Aviso, Carregar } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCurta, hora } from "../util.js";

export default function Resultados({ app, dados }) {
  const { utilizador, ir, voltar } = app;
  const f = dados.filtros;
  const [viagens, setViagens] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const p = new URLSearchParams({ ...f, utilizadorId: utilizador.id });
    lista(`/boleias?${p}`)
      .then(setViagens)
      .catch((e) => setErro(e.message));
  }, [f, utilizador.id]);

  return (
    <Telemovel app={app} titulo="Resultados" voltar={voltar} separador="procurar">
      <button className="cartao clicavel" style={{ padding: "8px 12px" }} onClick={voltar}>
        <span className="texto-cinza">
          {f.origem} → {f.destino === "Campus da Penteada" ? "Campus" : f.destino} · {dataCurta(f.data)} · {f.horaInicio}–{f.horaFim}
        </span>
      </button>
      <Aviso tipo="e">{erro}</Aviso>
      {!viagens && !erro && <Carregar />}
      {viagens && (
        <>
          <div style={{ fontSize: 16, fontWeight: 700 }}>
            {viagens.length} {viagens.length === 1 ? "viagem encontrada" : "viagens encontradas"}
          </div>
          {viagens.map((v) => (
            <button key={v.id} className="cartao clicavel" onClick={() => ir("detalhe", { viagemId: v.id })}>
              <div className="linha" style={{ gap: 12, width: "100%" }}>
                <span className="hora-grande">{hora(v.hora_partida)}</span>
                <div className="cresce">
                  <div style={{ fontWeight: 700 }}>
                    {v.origem} → {v.destino}
                  </div>
                  <div className="texto-pequeno">Recolha: {v.pontos_recolha.join(", ")}</div>
                  <div className="texto-pequeno">Condutor: {v.condutor_nome}</div>
                </div>
                <div className="centro">
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{v.lugares_livres}</div>
                  <div className="texto-pequeno">{v.lugares_livres === 1 ? "lugar" : "lugares"}</div>
                </div>
              </div>
            </button>
          ))}
          {viagens.length === 0 && (
            <Aviso tipo="i">
              Não há boleias com lugares livres nesse intervalo. Experimente outra hora ou{" "}
              <button className="link" onClick={() => ir("shuttle")}>
                veja os horários do shuttle
              </button>
              .
            </Aviso>
          )}
          <p className="texto-pequeno">Só aparecem viagens publicadas, com lugares livres e partida dentro do intervalo escolhido.</p>
        </>
      )}
    </Telemovel>
  );
}
