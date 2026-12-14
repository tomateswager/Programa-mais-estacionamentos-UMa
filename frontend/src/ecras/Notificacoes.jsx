import { useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Carregar } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { haQuanto } from "../util.js";

export default function Notificacoes({ app }) {
  const { utilizador, ir, voltar, atualizarResumo } = app;
  const [notificacoes, setNotificacoes] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    lista(`/utilizadores/${utilizador.id}/notificacoes`)
      .then(async (n) => {
        setNotificacoes(n);
        // Ao abrir, ficam todas lidas (o destaque das novas mantém-se neste ecrã)
        await api.post(`/utilizadores/${utilizador.id}/notificacoes/lidas`);
        atualizarResumo();
      })
      .catch((e) => setErro(e.message));
  }, [utilizador.id, atualizarResumo]);

  return (
    <Telemovel app={app} titulo="Notificações" voltar={voltar}>
      <Aviso tipo="e">{erro}</Aviso>
      {!notificacoes && !erro && <Carregar />}
      {notificacoes?.length === 0 && <div className="vazio">Não tem notificações.</div>}
      {notificacoes?.map((n) => (
        <button
          key={n.id}
          className={`notificacao ${n.prioritaria ? "prio" : ""} ${!n.lida ? "nova" : ""}`}
          onClick={() => n.destino && ir(n.destino)}
        >
          <div className="linha inicio" style={{ width: "100%" }}>
            <strong className="cresce" style={{ fontSize: 13.5 }}>
              {n.titulo}
            </strong>
            <span className="texto-pequeno" style={{ fontSize: 11.5 }}>
              {haQuanto(n.criado_em)}
            </span>
          </div>
          <p>{n.texto}</p>
        </button>
      ))}
    </Telemovel>
  );
}
