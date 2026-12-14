import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Aviso, Botao, Carregar, Estado, Janela } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCurta, hora } from "../util.js";

export default function Pedidos({ app }) {
  const { utilizador, atualizarResumo, ir } = app;
  const [info, setInfo] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  const [aCancelar, setACancelar] = useState(null);

  const carregar = useCallback(async () => {
    try {
      setInfo(await api.get(`/utilizadores/${utilizador.id}/pedidos`));
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }, [utilizador.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function acao(fn) {
    try {
      setMensagem(await fn());
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    await carregar();
    atualizarResumo();
  }

  const confirmar = (p) =>
    acao(async () => {
      const r = await api.post(`/pedidos/${p.id}/confirmar`);
      return r.pontosGanhos > 0
        ? { tipo: "s", texto: `Participação confirmada: recebeu ${r.pontosGanhos} pontos. Já tem ${r.viagensComPontosHoje} de 4 viagens com pontos hoje.` }
        : { tipo: "a", texto: "Participação confirmada. Já atingiu o limite de 4 viagens com pontos hoje, por isso esta não deu pontos." };
    });

  const naoParticipei = (p) =>
    acao(async () => {
      await api.post(`/pedidos/${p.id}/nao-participei`);
      return { tipo: "i", texto: "Registado: não participou nesta viagem. Não foram atribuídos pontos." };
    });

  const cancelar = () => {
    const p = aCancelar;
    setACancelar(null);
    acao(async () => {
      await api.patch(`/pedidos/${p.id}/cancelar`, { utilizadorId: utilizador.id });
      return {
        tipo: "s",
        texto: `${p.estado === "Aceite" ? "Reserva cancelada" : "Pedido cancelado"}. O cancelamento não reinicia o intervalo de 60 minutos entre pedidos.`,
      };
    });
  };

  const pedidos = info?.pedidos || [];
  const porConfirmar = pedidos.filter((p) => p.estado === "Concluida_Por_Confirmar");
  const ativos = pedidos.filter((p) => ["Pendente", "Aceite"].includes(p.estado) && Number(p.minutos_ate_partida) > 0);
  const historico = pedidos.filter((p) => !porConfirmar.includes(p) && !ativos.includes(p));

  const Pedido = ({ p, children }) => (
    <div className="cartao">
      <div className="cartao-topo">
        <strong>
          {p.origem} → {p.destino === "Campus da Penteada" ? "Campus" : p.destino}
        </strong>
        <Estado estado={p.estado} />
      </div>
      <div className="texto-cinza">
        {dataCurta(p.data_viagem)} · {hora(p.hora_partida)} · {p.condutor_nome} · recolha em {p.ponto_recolha}
      </div>
      {children}
    </div>
  );

  return (
    <Telemovel
      app={app}
      titulo="Os meus pedidos"
      separador="pedidos"
      modal={
        aCancelar && (
          <Janela titulo={aCancelar.estado === "Aceite" ? "Cancelar reserva?" : "Cancelar pedido?"} aoFechar={() => setACancelar(null)}>
            <p>
              {aCancelar.origem} → {aCancelar.destino} · {dataCurta(aCancelar.data_viagem)} · {hora(aCancelar.hora_partida)}
              <br />
              O condutor será notificado{aCancelar.estado === "Aceite" ? " e o lugar volta a ficar livre" : ""}.
            </p>
            <Aviso tipo="i">Cancelar não reinicia o intervalo de 60 minutos entre pedidos.</Aviso>
            <div className="botoes">
              <Botao tipo="s" onClick={() => setACancelar(null)}>
                Voltar
              </Botao>
              <Botao tipo="d" onClick={cancelar}>
                Confirmar cancelamento
              </Botao>
            </div>
          </Janela>
        )
      }
    >
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      {!info ? (
        !mensagem && <Carregar />
      ) : (
        <>
          {info.minutosAteNovoPedido > 0 ? (
            <Aviso tipo="i">Pode fazer um novo pedido daqui a {info.minutosAteNovoPedido} min.</Aviso>
          ) : (
            <Aviso tipo="s" acao={<Botao pequeno onClick={() => ir("procurar")}>Procurar</Botao>}>
              Já pode fazer um novo pedido de boleia.
            </Aviso>
          )}

          {porConfirmar.map((p) => (
            <div className="cartao ambar" key={p.id} style={{ gap: 8 }}>
              <strong style={{ color: "var(--ambar)", fontSize: 15 }}>Confirmar participação</strong>
              <div style={{ fontSize: 13 }}>
                {p.condutor_nome} · {p.origem} → {p.destino === "Campus da Penteada" ? "Campus" : p.destino} · {dataCurta(p.data_viagem)} · {hora(p.hora_partida)}
              </div>
              <div className="linha">
                <Estado estado="Concluida" />
                <span className="texto-pequeno">O condutor marcou-a como realizada</span>
              </div>
              <div className="botoes">
                <Botao pequeno onClick={() => confirmar(p)}>
                  Sim, fiz esta viagem
                </Botao>
                <Botao pequeno tipo="s" onClick={() => naoParticipei(p)}>
                  Não participei
                </Botao>
              </div>
            </div>
          ))}

          <div className="seccao">Pedidos ativos</div>
          {ativos.length === 0 && <div className="vazio">Não tem pedidos ativos.</div>}
          {ativos.map((p) => (
            <Pedido p={p} key={p.id}>
              {p.condutor_telefone && <div className="contacto">Contacto: {p.condutor_nome} · {p.condutor_telefone}</div>}
              <div>
                <Botao pequeno tipo="d" onClick={() => setACancelar(p)}>
                  {p.estado === "Aceite" ? "Cancelar reserva" : "Cancelar pedido"}
                </Botao>
              </div>
            </Pedido>
          ))}

          <div className="seccao">Histórico</div>
          {historico.length === 0 && <div className="vazio">Sem pedidos anteriores.</div>}
          {historico.map((p) => (
            <Pedido p={p} key={p.id}>
              {p.estado === "Confirmada" && <span className="pontos-mais">+10 pontos</span>}
            </Pedido>
          ))}
        </>
      )}
    </Telemovel>
  );
}
