import { Aviso, Botao, Carregar, Estado } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { dataCurta, hora, somarMinutos } from "../util.js";

export default function Inicio({ app }) {
  const { utilizador, resumo, ir } = app;

  return (
    <Telemovel app={app} titulo="UrbanMove" separador="inicio">
      <div className="titulo">Olá, {utilizador.nome.split(" ")[0]}</div>
      {!resumo ? (
        <Carregar />
      ) : (
        <>
          <div className="resumo">
            <button className="cartao destaque" onClick={() => ir("pontos")}>
              <span className="numero">{resumo.pontos}</span>
              <span className="texto-pequeno">pontos</span>
            </button>
            <button className="cartao" onClick={() => ir("viagens")}>
              <span className="numero">{resumo.pedidosPorDecidir}</span>
              <span className="texto-pequeno">{resumo.pedidosPorDecidir === 1 ? "pedido por decidir" : "pedidos por decidir"}</span>
            </button>
            <button className="cartao" onClick={() => ir("pedidos")}>
              <span className="numero">{resumo.boleiasPedidas}</span>
              <span className="texto-pequeno">{resumo.boleiasPedidas === 1 ? "boleia pedida" : "boleias pedidas"}</span>
            </button>
          </div>

          {resumo.participacoesPorConfirmar > 0 && (
            <Aviso tipo="a" acao={<Botao pequeno onClick={() => ir("pedidos")}>Confirmar</Botao>}>
              Tem {resumo.participacoesPorConfirmar} {resumo.participacoesPorConfirmar === 1 ? "viagem concluída" : "viagens concluídas"} à espera da sua confirmação.
            </Aviso>
          )}
          {resumo.realizacoesPorConfirmar > 0 && (
            <Aviso tipo="a" acao={<Botao pequeno onClick={() => ir("viagens")}>Ver</Botao>}>
              Tem {resumo.realizacoesPorConfirmar} {resumo.realizacoesPorConfirmar === 1 ? "viagem como condutor" : "viagens como condutor"} por marcar como realizada.
            </Aviso>
          )}

          <div className="botoes">
            <Botao onClick={() => ir("procurar")}>Procurar boleia</Botao>
            <Botao tipo="s" onClick={() => ir("oferecer")}>
              Oferecer boleia
            </Botao>
          </div>

          <div className="cartao" style={{ gap: 0 }}>
            <div className="seccao">Próximas deslocações</div>
            <div className="lista-itens">
              {resumo.proximasDeslocacoes.length === 0 && <div className="vazio">Ainda não tem boleias marcadas.</div>}
              {resumo.proximasDeslocacoes.map((d) => (
                <div className="item clicavel" key={d.id} onClick={() => ir("pedidos")} style={{ alignItems: "flex-start" }}>
                  <div className="cresce">
                    <div style={{ fontWeight: 600 }}>
                      {d.origem} → {d.destino === "Campus da Penteada" ? "Campus" : d.destino}
                    </div>
                    <div className="texto-pequeno">
                      {dataCurta(d.data_viagem)} · {hora(d.hora_partida)} · boleia de {d.condutor_nome}
                    </div>
                  </div>
                  <Estado estado={d.estado} />
                </div>
              ))}
            </div>
          </div>

          <button className="cartao clicavel" onClick={() => ir("shuttle")} style={{ gap: 4 }}>
            <div className="linha" style={{ width: "100%" }}>
              <span className="seccao cresce">Shuttle UMa</span>
              <span className="link">Ver horários ›</span>
            </div>
            <div className="texto-cinza" style={{ fontSize: 13 }}>
              {resumo.proximoShuttle
                ? `Próxima partida para o campus: ${dataCurta(resumo.proximoShuttle.data_viagem) === "hoje" ? "" : dataCurta(resumo.proximoShuttle.data_viagem) + " "}${somarMinutos(resumo.proximoShuttle.hora_partida, resumo.proximoShuttle.adiamento_min)} · Avenida do Mar (Centro)`
                : "Sem mais partidas para o campus hoje."}
            </div>
          </button>
        </>
      )}
    </Telemovel>
  );
}
