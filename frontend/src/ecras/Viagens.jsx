import { useCallback, useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Carregar, Estado, Janela } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCurta, hora } from "../util.js";

export default function Viagens({ app, dados }) {
  const { utilizador, ir, atualizarResumo } = app;
  const [viagens, setViagens] = useState(null);
  const [mensagem, setMensagem] = useState(dados.mensagem ? { tipo: "s", texto: dados.mensagem } : null);
  const [aCancelar, setACancelar] = useState(null);
  const [aConcluir, setAConcluir] = useState(null); // { viagem, passageiros, marcados }

  const carregar = useCallback(async () => {
    try {
      setViagens(await lista(`/utilizadores/${utilizador.id}/viagens`));
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }, [utilizador.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function cancelar() {
    const v = aCancelar;
    setACancelar(null);
    try {
      const r = await api.patch(`/boleias/${v.id}/cancelar`, { utilizadorId: utilizador.id });
      setMensagem(
        r.cancelamentoTardio
          ? { tipo: "a", texto: `Viagem cancelada. Como faltavam menos de 30 minutos, ficou registado como cancelamento tardio e ${r.passageirosNotificados} passageiro(s) receberam uma notificação prioritária.` }
          : { tipo: "s", texto: `Viagem cancelada. ${r.passageirosNotificados} passageiro(s) foram notificados.` }
      );
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregar();
    atualizarResumo();
  }

  async function abrirConcluir(v) {
    try {
      const pedidos = await lista(`/boleias/${v.id}/pedidos`);
      const passageiros = pedidos.filter((p) => p.estado === "Aceite");
      setAConcluir({ viagem: v, passageiros, marcados: passageiros.map((p) => p.id) });
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }

  async function concluir() {
    const { viagem, marcados } = aConcluir;
    setAConcluir(null);
    try {
      const r = await api.post(`/boleias/${viagem.id}/concluir`, { pedidosRealizados: marcados });
      let texto;
      if (r.passageiros === 0) texto = "Viagem concluída sem passageiros. Não foram atribuídos pontos.";
      else if (r.limiteAtingido) texto = `Viagem concluída com ${r.passageiros} passageiro(s). Já atingiu o limite de 4 viagens com pontos hoje.`;
      else
        texto = `Viagem concluída. Recebeu ${r.pontosBase} pontos e vai receber mais 5 por cada passageiro que confirmar (até ${r.pontosPossiveis} pontos).`;
      setMensagem({ tipo: r.limiteAtingido ? "a" : "s", texto });
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregar();
    atualizarResumo();
  }

  const lista_ = viagens || [];
  const proximas = lista_.filter((v) => v.estado === "Publicada" && Number(v.minutos_ate_partida) > 0).reverse();
  const porConfirmar = lista_.filter((v) => v.estado === "Publicada" && Number(v.minutos_ate_partida) <= 0);
  const historico = lista_.filter((v) => v.estado !== "Publicada");

  const Viagem = ({ v, texto, children }) => (
    <div className="cartao" style={{ gap: 7 }}>
      <div className="cartao-topo">
        <strong>
          {v.origem} → {v.destino === "Campus da Penteada" ? "Campus" : v.destino}
        </strong>
        <Estado estado={v.estado} />
      </div>
      <div className="texto-cinza">
        {dataCurta(v.data_viagem)} · {hora(v.hora_partida)} · {texto}
      </div>
      {children}
    </div>
  );

  return (
    <Telemovel
      app={app}
      titulo="As minhas viagens"
      separador="viagens"
      modal={
        (aCancelar && (
          <Janela titulo="Cancelar viagem?" aoFechar={() => setACancelar(null)}>
            <p>
              {aCancelar.origem} → {aCancelar.destino} · {dataCurta(aCancelar.data_viagem)} · {hora(aCancelar.hora_partida)}
              <br />
              {aCancelar.passageiros_aceites + aCancelar.pedidos_pendentes} passageiro(s) com pedido serão notificados.
            </p>
            {Number(aCancelar.minutos_ate_partida) < 30 && (
              <Aviso tipo="a">
                Faltam menos de 30 minutos para a partida. Este cancelamento fica registado como tardio e os passageiros recebem uma notificação prioritária.
              </Aviso>
            )}
            <div className="botoes">
              <Botao tipo="s" onClick={() => setACancelar(null)}>
                Voltar
              </Botao>
              <Botao tipo="d" onClick={cancelar}>
                Cancelar viagem
              </Botao>
            </div>
          </Janela>
        )) ||
        (aConcluir && (
          <Janela titulo="Confirmar realização" aoFechar={() => setAConcluir(null)}>
            <p>
              {aConcluir.viagem.origem} → {aConcluir.viagem.destino} · {dataCurta(aConcluir.viagem.data_viagem)} · {hora(aConcluir.viagem.hora_partida)}
              <br />
              {aConcluir.passageiros.length > 0 ? "Marque os passageiros que viajaram consigo:" : "Esta viagem não tinha passageiros aceites."}
            </p>
            {aConcluir.passageiros.map((p) => (
              <label className="caixa" key={p.id}>
                <input
                  type="checkbox"
                  checked={aConcluir.marcados.includes(p.id)}
                  onChange={(e) =>
                    setAConcluir({
                      ...aConcluir,
                      marcados: e.target.checked ? [...aConcluir.marcados, p.id] : aConcluir.marcados.filter((x) => x !== p.id),
                    })
                  }
                />
                {p.passageiro_nome}
              </label>
            ))}
            <Aviso tipo="i">
              Recebe 10 pontos + 5 por cada passageiro que também confirmar (confirmação bilateral). Máximo de 4 viagens com pontos por dia.
            </Aviso>
            <div className="botoes">
              <Botao tipo="s" onClick={() => setAConcluir(null)}>
                Voltar
              </Botao>
              <Botao onClick={concluir}>Concluir viagem</Botao>
            </div>
          </Janela>
        ))
      }
    >
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      <Botao largo onClick={() => ir("oferecer")}>
        + Oferecer boleia
      </Botao>
      {!viagens ? (
        <Carregar />
      ) : (
        <>
          <div className="seccao">Próximas</div>
          {proximas.length === 0 && <div className="vazio">Não tem viagens publicadas.</div>}
          {proximas.map((v) => {
            const ocupados = v.lugares_totais - v.lugares_livres;
            const tardio = Number(v.minutos_ate_partida) < 30;
            return (
              <Viagem
                key={v.id}
                v={v}
                texto={`${tardio ? `daqui a ${Math.max(1, Math.round(v.minutos_ate_partida))} min · ` : ""}lugares ocupados ${ocupados}/${v.lugares_totais}${v.pedidos_pendentes ? ` · ${v.pedidos_pendentes} ${v.pedidos_pendentes === 1 ? "pedido pendente" : "pedidos pendentes"}` : ""}`}
              >
                {tardio && <span style={{ fontSize: 12, color: "var(--ambar)" }}>Faltam menos de 30 min: um cancelamento agora conta como tardio.</span>}
                <div className="botoes">
                  <Botao pequeno onClick={() => ir("gerirPedidos", { viagemId: v.id })}>
                    {v.pedidos_pendentes ? `Ver pedidos (${v.pedidos_pendentes})` : "Ver pedidos"}
                  </Botao>
                  <Botao pequeno tipo="d" onClick={() => setACancelar(v)}>
                    Cancelar viagem
                  </Botao>
                </div>
              </Viagem>
            );
          })}

          <div className="seccao">Por confirmar</div>
          {porConfirmar.length === 0 && <div className="vazio">Nenhuma viagem à espera de confirmação.</div>}
          {porConfirmar.map((v) => (
            <Viagem key={v.id} v={{ ...v, estado: "Em curso" }} texto={v.nomes_passageiros || "sem passageiros"}>
              <Botao pequeno onClick={() => abrirConcluir(v)}>
                Confirmar realização
              </Botao>
            </Viagem>
          ))}

          <div className="seccao">Histórico</div>
          {historico.length === 0 && <div className="vazio">Ainda não tem viagens concluídas.</div>}
          {historico.map((v) => (
            <Viagem
              key={v.id}
              v={v}
              texto={v.estado === "Concluida" ? `${v.passageiros_realizados} passageiro(s) · ${v.passageiros_confirmados} confirmaram` : "viagem cancelada"}
            >
              {v.estado === "Concluida" && v.pontos_condutor && (
                <span className="pontos-mais">
                  +{10 + 5 * v.passageiros_confirmados} pontos (10 + 5 × {v.passageiros_confirmados})
                </span>
              )}
            </Viagem>
          ))}
        </>
      )}
    </Telemovel>
  );
}
