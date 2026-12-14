import { useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Campo } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { PAPEIS, hora } from "../util.js";

export default function Perfil({ app }) {
  const { utilizador, setUtilizador, ir, voltar, sair } = app;
  const [locais, setLocais] = useState([]);
  const [f, setF] = useState({
    origemHabitual: utilizador.origem_habitual || "",
    horaIdaHabitual: hora(utilizador.hora_ida_habitual),
    horaRegressoHabitual: hora(utilizador.hora_regresso_habitual),
    telefone: utilizador.telefone || "",
    veiculo: utilizador.veiculo || "",
    lugaresVeiculo: utilizador.lugares_veiculo || 3,
  });
  const [editarVeiculo, setEditarVeiculo] = useState(false);
  const [mensagem, setMensagem] = useState(null);

  useEffect(() => {
    lista("/locais").then(setLocais).catch(() => {});
  }, []);

  const muda = (c) => (e) => setF({ ...f, [c]: e.target.value });

  async function guardar() {
    try {
      const u = await api.patch(`/utilizadores/${utilizador.id}/perfil`, {
        ...f,
        lugaresVeiculo: f.veiculo ? Number(f.lugaresVeiculo) : 0,
      });
      setUtilizador({ ...utilizador, ...u });
      setEditarVeiculo(false);
      setMensagem({ tipo: "s", texto: "Alterações guardadas. A pesquisa de boleias passa a usar estas preferências." });
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }

  return (
    <Telemovel app={app} titulo="Perfil" voltar={voltar}>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      <div className="linha" style={{ gap: 12 }}>
        <div
          style={{ background: "var(--verde)", color: "#fff", borderRadius: 99, width: 56, height: 56, display: "grid", placeItems: "center", fontSize: 22, fontWeight: 700 }}
        >
          {utilizador.nome[0]}
        </div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{utilizador.nome}</div>
          <div className="texto-cinza" style={{ fontSize: 13 }}>
            {PAPEIS[utilizador.papel]} · n.º {utilizador.numero_cartao}
          </div>
          <div className="texto-cinza">{utilizador.email}</div>
        </div>
      </div>

      <div className="cartao" style={{ gap: 10 }}>
        <strong>Preferências de deslocação</strong>
        <Campo rotulo="Origem habitual">
          <select value={f.origemHabitual} onChange={muda("origemHabitual")}>
            {[...new Set([...locais, f.origemHabitual])].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Campo>
        <div className="linha inicio" style={{ gap: 10 }}>
          <div className="cresce">
            <Campo rotulo="Ida">
              <input type="time" value={f.horaIdaHabitual} onChange={muda("horaIdaHabitual")} />
            </Campo>
          </div>
          <div className="cresce">
            <Campo rotulo="Regresso">
              <input type="time" value={f.horaRegressoHabitual} onChange={muda("horaRegressoHabitual")} />
            </Campo>
          </div>
        </div>
        <Campo rotulo="Telefone (só visível após aceitar)">
          <input value={f.telefone} onChange={muda("telefone")} />
        </Campo>
      </div>

      <div className="cartao" style={{ gap: 8 }}>
        <strong>Veículo (para oferecer boleias)</strong>
        {editarVeiculo ? (
          <>
            <Campo rotulo="Marca, modelo e cor">
              <input value={f.veiculo} placeholder="ex.: Renault Clio, cinzento" onChange={muda("veiculo")} />
            </Campo>
            <Campo rotulo="Lugares para passageiros">
              <select value={f.lugaresVeiculo} onChange={muda("lugaresVeiculo")}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Campo>
          </>
        ) : (
          <span className="texto-cinza" style={{ fontSize: 13 }}>
            {utilizador.veiculo ? `${utilizador.veiculo} · ${utilizador.lugares_veiculo} lugares para passageiros` : "Sem veículo registado"}
          </span>
        )}
        {!editarVeiculo && (
          <div>
            <Botao pequeno tipo="s" onClick={() => setEditarVeiculo(true)}>
              {utilizador.veiculo ? "Alterar veículo" : "Adicionar veículo"}
            </Botao>
          </div>
        )}
      </div>

      <Botao largo onClick={guardar}>
        Guardar alterações
      </Botao>
      <button className="link" onClick={() => ir("termos")}>
        Termos de utilização ›
      </button>
      <Botao tipo="d" largo onClick={sair}>
        Terminar sessão
      </Botao>
    </Telemovel>
  );
}
