import { useEffect, useState } from "react";
import { lista } from "../api.js";
import { Aviso, Botao, Campo } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { hojeISO, hora, somarMinutos } from "../util.js";

export default function Procurar({ app, dados }) {
  const { utilizador, ir } = app;
  const ida = hora(utilizador.hora_ida_habitual || "08:00");
  const [locais, setLocais] = useState([]);
  const [erro, setErro] = useState("");
  const [filtros, setFiltros] = useState(
    dados.filtros || {
      origem: utilizador.origem_habitual || "Centro do Funchal",
      destino: "Campus da Penteada",
      data: hojeISO(1),
      horaInicio: somarMinutos(ida, -30),
      horaFim: somarMinutos(ida, 90),
    }
  );

  useEffect(() => {
    lista("/locais").then(setLocais).catch(() => {});
  }, []);

  const muda = (campo) => (e) => setFiltros({ ...filtros, [campo]: e.target.value });
  const opcoes = [...new Set([...locais, filtros.origem, filtros.destino])].sort();

  return (
    <Telemovel app={app} titulo="Procurar boleia" separador="procurar">
      <form
        className="cartao"
        style={{ gap: 12, padding: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (filtros.horaInicio && filtros.horaFim && filtros.horaInicio > filtros.horaFim) {
            setErro("Intervalo horário inválido: a hora de início tem de ser anterior à hora de fim.");
            return;
          }
          setErro("");
          ir("resultados", { filtros });
        }}
      >
        <Campo rotulo="De (origem ou ponto de recolha)">
          <select value={filtros.origem} onChange={muda("origem")}>
            {opcoes.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Campo>
        <button
          type="button"
          className="link"
          onClick={() => setFiltros({ ...filtros, origem: filtros.destino, destino: filtros.origem })}
        >
          ⇅ Trocar origem e destino
        </button>
        <Campo rotulo="Para">
          <select value={filtros.destino} onChange={muda("destino")}>
            {opcoes.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Data">
          <input type="date" value={filtros.data} min={hojeISO()} onChange={muda("data")} required />
        </Campo>
        <div className="linha inicio" style={{ gap: 10 }}>
          <div className="cresce">
            <Campo rotulo="Partida a partir das">
              <input type="time" value={filtros.horaInicio} onChange={muda("horaInicio")} />
            </Campo>
          </div>
          <div className="cresce">
            <Campo rotulo="até às">
              <input type="time" value={filtros.horaFim} onChange={muda("horaFim")} />
            </Campo>
          </div>
        </div>
        <Aviso tipo="e">{erro}</Aviso>
        <Botao type="submit" largo>
          Pesquisar
        </Botao>
      </form>
      <button className="link" style={{ color: "var(--cinza)", fontWeight: 400 }} onClick={() => ir("perfil")}>
        Os campos foram preenchidos com as suas preferências (alterar no perfil).
      </button>
      <button className="cartao clicavel verde" onClick={() => ir("shuttle")} style={{ gap: 4 }}>
        <strong style={{ color: "var(--verde-escuro)" }}>Não encontra boleia?</strong>
        <span style={{ color: "var(--verde-escuro)", fontSize: 13 }}>Consulte os horários do shuttle entre o centro e o campus.</span>
      </button>
    </Telemovel>
  );
}
