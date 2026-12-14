import { useCallback, useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Carregar, Estado } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { PAPEIS, dataCurta, hora } from "../util.js";

export default function GerirPedidos({ app, dados }) {
  const { utilizador, voltar, atualizarResumo } = app;
  const [viagem, setViagem] = useState(null);
  const [pedidos, setPedidos] = useState(null);
  const [mensagem, setMensagem] = useState(null);

  const carregar = useCallback(async () => {
    try {
      setViagem(await api.get(`/boleias/${dados.viagemId}?utilizadorId=${utilizador.id}`));
      setPedidos(await lista(`/boleias/${dados.viagemId}/pedidos`));
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }, [dados.viagemId, utilizador.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function responder(p, decisao) {
    try {
      await api.patch(`/pedidos/${p.id}/resposta`, { decisao, utilizadorId: utilizador.id });
      setMensagem(
        decisao === "Aceite"
          ? { tipo: "s", texto: `Pedido aceite. ${p.passageiro_nome} foi notificado(a) e já vê o seu contacto.` }
          : { tipo: "i", texto: `Pedido recusado. ${p.passageiro_nome} foi notificado(a).` }
      );
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregar();
    atualizarResumo();
  }

  const semLugares = viagem && viagem.lugares_livres === 0;

  return (
    <Telemovel app={app} titulo="Pedidos da viagem" voltar={voltar} separador="viagens">
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      {!viagem || !pedidos ? (
        !mensagem && <Carregar />
      ) : (
        <>
          <div className="cartao" style={{ gap: 4 }}>
            <strong style={{ fontSize: 15 }}>
              {viagem.origem} → {viagem.destino === "Campus da Penteada" ? "Campus" : viagem.destino}
            </strong>
            <span className="texto-cinza">
              {dataCurta(viagem.data_viagem)} · {hora(viagem.hora_partida)} · {viagem.pontos_recolha.join(", ")}
            </span>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              Lugares ocupados: {viagem.lugares_totais - viagem.lugares_livres} de {viagem.lugares_totais}
            </span>
          </div>
          <div className="seccao">Pedidos</div>
          {pedidos.length === 0 && <div className="vazio">Ainda ninguém pediu lugar nesta viagem.</div>}
          {pedidos.map((p) => (
            <div className="cartao" key={p.id} style={{ gap: 8 }}>
              <div className="cartao-topo">
                <strong>{p.passageiro_nome}</strong>
                <Estado estado={p.estado} />
              </div>
              <span className="texto-cinza">
                {PAPEIS[p.passageiro_papel]} · recolha em {p.ponto_recolha} · pedido às{" "}
                {new Date(p.criado_em).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}
              </span>
              {p.passageiro_telefone && <div className="contacto">Contacto: {p.passageiro_telefone}</div>}
              {p.estado === "Pendente" && (
                <div className="botoes">
                  <Botao pequeno disabled={semLugares} onClick={() => responder(p, "Aceite")}>
                    Aceitar
                  </Botao>
                  <Botao pequeno tipo="d" onClick={() => responder(p, "Recusado")}>
                    Recusar
                  </Botao>
                </div>
              )}
            </div>
          ))}
          {semLugares && pedidos.some((p) => p.estado === "Pendente") && <Aviso tipo="a">A viagem já não tem lugares livres.</Aviso>}
          <p className="texto-pequeno">O contacto de cada passageiro só aparece depois de aceitar o pedido.</p>
        </>
      )}
    </Telemovel>
  );
}
