import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Aviso, Botao, Carregar } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCurta } from "../util.js";

export default function Pontos({ app }) {
  const { utilizador, ir } = app;
  const [info, setInfo] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get(`/utilizadores/${utilizador.id}/pontos`)
      .then(setInfo)
      .catch((e) => setErro(e.message));
  }, [utilizador.id]);

  return (
    <Telemovel app={app} titulo="Pontos" separador="pontos">
      <Aviso tipo="e">{erro}</Aviso>
      {!info ? (
        !erro && <Carregar />
      ) : (
        <>
          <div className="cartao destaque saldo">
            <span style={{ fontSize: 13, color: "var(--verde-texto)" }}>Saldo</span>
            <span className="valor">{info.saldo} pontos</span>
            <span style={{ fontSize: 13, color: "var(--verde-texto)" }}>
              Hoje: {info.viagensComPontosHoje} de {info.limiteDiario} viagens com pontos
            </span>
            <div className="barra-progresso">
              <div style={{ width: `${(100 * Math.min(info.viagensComPontosHoje, info.limiteDiario)) / info.limiteDiario}%` }} />
            </div>
          </div>
          <Botao largo onClick={() => ir("beneficios")}>
            Ver benefícios
          </Botao>
          <div className="cartao">
            <strong>Como ganhar pontos</strong>
            <div className="texto-cinza" style={{ lineHeight: 1.5 }}>
              • Passageiro de boleia: 10 pontos (depois de confirmar)
              <br />• Condutor: 10 pontos + 5 por passageiro confirmado
              <br />• Shuttle: 10 pontos por embarque com cartão
              <br />• Máximo de 4 viagens com pontos por dia
            </div>
          </div>
          <div className="cartao" style={{ gap: 0, padding: "8px 14px" }}>
            <strong style={{ padding: "6px 0" }}>Movimentos</strong>
            <div className="lista-itens">
              {info.movimentos.length === 0 && <div className="vazio">Ainda não tem movimentos.</div>}
              {info.movimentos.map((m) => (
                <div className="item" key={m.id}>
                  <div className="cresce">
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.titulo}</div>
                    <div className="texto-pequeno" style={{ fontSize: 11.5 }}>
                      {dataCurta(m.data_movimento)} · {m.detalhe}
                    </div>
                  </div>
                  <span className={m.delta < 0 ? "pontos-menos" : "pontos-mais"} style={{ fontSize: 14 }}>
                    {m.delta > 0 ? `+${m.delta}` : `−${Math.abs(m.delta)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </Telemovel>
  );
}
