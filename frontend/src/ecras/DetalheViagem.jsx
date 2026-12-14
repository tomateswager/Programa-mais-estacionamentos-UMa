import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Aviso, Botao, Campo, Carregar, DadoDetalhe, Estado, Janela } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { PAPEIS, dataCurta, dataLonga, hora } from "../util.js";

export default function DetalheViagem({ app, dados }) {
  const { utilizador, ir, voltar, atualizarResumo } = app;
  const [viagem, setViagem] = useState(null);
  const [ponto, setPonto] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [mensagem, setMensagem] = useState(null); // { tipo, texto }

  const carregar = useCallback(async () => {
    try {
      const v = await api.get(`/boleias/${dados.viagemId}?utilizadorId=${utilizador.id}`);
      setViagem(v);
      setPonto((p) => p || v.pontos_recolha[0]);
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
  }, [dados.viagemId, utilizador.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function pedirLugar() {
    setConfirmar(false);
    try {
      await api.post(`/boleias/${viagem.id}/pedidos`, { passageiroId: utilizador.id, pontoRecolha: ponto });
      setMensagem({ tipo: "s", texto: "Pedido enviado. Fica pendente até o condutor o aceitar ou recusar. Será notificado da decisão." });
      atualizarResumo();
    } catch (e) {
      setMensagem({ tipo: "e", texto: e.message });
    }
    carregar();
  }

  if (!viagem)
    return (
      <Telemovel app={app} titulo="Detalhe da viagem" voltar={voltar} separador="procurar">
        {mensagem ? <Aviso tipo="e">{mensagem.texto}</Aviso> : <Carregar />}
      </Telemovel>
    );

  const meu = viagem.meuPedido;
  const espera = viagem.minutosAteNovoPedido;
  const disponivel = viagem.estado === "Publicada" && viagem.lugares_livres > 0 && Number(viagem.minutos_ate_partida) > 0;
  const propria = viagem.condutor_id === utilizador.id;
  const podePedir = !meu && !propria && disponivel && espera === 0;

  return (
    <Telemovel
      app={app}
      titulo="Detalhe da viagem"
      voltar={voltar}
      separador="procurar"
      modal={
        confirmar && (
          <Janela titulo="Confirmar pedido de lugar" aoFechar={() => setConfirmar(false)}>
            <p>
              {viagem.origem} → {viagem.destino}
              <br />
              {dataLonga(viagem.data_viagem)} · {hora(viagem.hora_partida)} · {viagem.condutor_nome}
              <br />
              Recolha em: <b>{ponto}</b>
            </p>
            <Aviso tipo="a">Depois de enviar, só pode fazer outro pedido de boleia daqui a 60 minutos.</Aviso>
            <div className="botoes">
              <Botao tipo="s" onClick={() => setConfirmar(false)}>
                Voltar
              </Botao>
              <Botao onClick={pedirLugar}>Confirmar pedido</Botao>
            </div>
          </Janela>
        )
      }
    >
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      {!mensagem && !meu && !propria && espera > 0 && (
        <Aviso tipo="e">
          Só pode fazer um novo pedido daqui a {espera} minutos. Entre dois pedidos de boleia tem de haver pelo menos 60 minutos.
        </Aviso>
      )}

      <div className="cartao" style={{ gap: 12, padding: 16 }}>
        <div className="cartao-topo">
          <span style={{ fontSize: 18, fontWeight: 700 }}>
            {viagem.origem} → {viagem.destino}
          </span>
          <Estado estado={viagem.estado} />
        </div>
        <DadoDetalhe rotulo="Partida" valor={`${dataLonga(viagem.data_viagem)} · ${hora(viagem.hora_partida)}`} />
        <DadoDetalhe rotulo="Pontos de recolha" valor={viagem.pontos_recolha.join(" · ")} />
        <DadoDetalhe rotulo="Lugares disponíveis" valor={`${viagem.lugares_livres} de ${viagem.lugares_totais}`} />
        <DadoDetalhe rotulo="Condutor(a)" valor={`${viagem.condutor_nome} (${(PAPEIS[viagem.condutor_papel] || "").toLowerCase()})`} />
        <DadoDetalhe rotulo="Veículo" valor={viagem.condutor_veiculo || "—"} />
        <DadoDetalhe
          rotulo="Contacto"
          valor={viagem.condutor_telefone || "Disponível depois de o condutor aceitar o seu pedido."}
          cinza={!viagem.condutor_telefone}
        />
      </div>

      {meu ? (
        <>
          <div className="cartao" style={{ flexDirection: "row", alignItems: "center" }}>
            <span className="cresce" style={{ fontWeight: 600 }}>
              O seu pedido · recolha em {meu.ponto_recolha}
            </span>
            <Estado estado={meu.estado} />
          </div>
          <Botao largo onClick={() => ir("pedidos")}>
            Ver os meus pedidos
          </Botao>
          <Botao tipo="s" largo onClick={() => ir("procurar")}>
            Pedir lugar noutra viagem
          </Botao>
        </>
      ) : propria ? (
        <Aviso tipo="i">Esta viagem é sua. Pode gerir os pedidos em «As minhas viagens».</Aviso>
      ) : (
        <>
          {disponivel && viagem.pontos_recolha.length > 1 && (
            <Campo rotulo="Onde quer ser recolhido?">
              <select value={ponto} onChange={(e) => setPonto(e.target.value)}>
                {viagem.pontos_recolha.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Campo>
          )}
          <Botao largo disabled={!podePedir} onClick={() => setConfirmar(true)}>
            Solicitar lugar
          </Botao>
          {!disponivel ? (
            <p className="texto-pequeno centro">Esta viagem já não aceita pedidos.</p>
          ) : espera > 0 ? (
            <button className="link centro" onClick={() => ir("pedidos")}>
              Ver o pedido que já fez ›
            </button>
          ) : (
            <p className="texto-pequeno centro">O lugar só fica garantido depois de o condutor aceitar o pedido.</p>
          )}
        </>
      )}
      <p className="texto-pequeno centro">Viagem de {dataCurta(viagem.data_viagem)}.</p>
    </Telemovel>
  );
}
