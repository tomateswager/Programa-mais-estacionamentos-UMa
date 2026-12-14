import { useCallback, useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Carregar, Estado, Janela } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";

const dataPt = (iso) => iso.split("-").reverse().join("/");

export default function Beneficios({ app }) {
  const { utilizador, voltar, resumo, atualizarResumo } = app;
  const [beneficios, setBeneficios] = useState(null);
  const [resgates, setResgates] = useState([]);
  const [escolhido, setEscolhido] = useState(null);
  const [ultimo, setUltimo] = useState(null);
  const [erro, setErro] = useState("");
  const saldo = resumo?.pontos ?? utilizador.pontos;

  const carregar = useCallback(async () => {
    try {
      setBeneficios(await lista("/beneficios"));
      setResgates(await lista(`/utilizadores/${utilizador.id}/resgates`));
    } catch (e) {
      setErro(e.message);
    }
  }, [utilizador.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function resgatar() {
    const b = escolhido;
    setEscolhido(null);
    setErro("");
    try {
      setUltimo(await api.post(`/beneficios/${b.id}/resgatar`, { utilizadorId: utilizador.id }));
      await atualizarResumo();
      carregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <Telemovel
      app={app}
      titulo="Benefícios"
      voltar={voltar}
      separador="pontos"
      modal={
        escolhido && (
          <Janela titulo="Confirmar resgate" aoFechar={() => setEscolhido(null)}>
            <p>
              {escolhido.titulo} · {escolhido.custo} pontos
              <br />
              Saldo atual: {saldo} pontos → depois do resgate: {saldo - escolhido.custo} pontos
            </p>
            <Aviso tipo="i">O código gerado só pode ser usado uma vez.</Aviso>
            <div className="botoes">
              <Botao tipo="s" onClick={() => setEscolhido(null)}>
                Voltar
              </Botao>
              <Botao onClick={resgatar}>Resgatar</Botao>
            </div>
          </Janela>
        )
      }
    >
      <Aviso tipo="e">{erro}</Aviso>
      {ultimo ? (
        <>
          <Aviso tipo="s">
            Resgate efetuado. Foram descontados {ultimo.custo} pontos: o seu saldo é agora {ultimo.saldo} pontos.
          </Aviso>
          <div className="cartao" style={{ alignItems: "center", padding: 20, gap: 8 }}>
            <strong style={{ fontSize: 16 }}>{ultimo.titulo}</strong>
            <span className="texto-cinza">Mostre este código no local</span>
            <span className="codigo">{ultimo.codigo}</span>
            <span className="texto-pequeno">Válido até {dataPt(ultimo.validade)} · usa-se uma vez</span>
          </div>
          <Botao tipo="s" largo onClick={() => setUltimo(null)}>
            Voltar aos benefícios
          </Botao>
        </>
      ) : (
        <>
          <Aviso tipo="i">Tem {saldo} pontos. Os pontos não têm valor monetário.</Aviso>
          {!beneficios && !erro && <Carregar />}
          {beneficios?.map((b) => (
            <div className="cartao" key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <div className="cresce">
                <strong>{b.titulo}</strong>
                <div className="texto-pequeno">{b.local_uso}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                <strong style={{ color: "var(--verde)" }}>{b.custo} pts</strong>
                {saldo >= b.custo ? (
                  <Botao pequeno onClick={() => setEscolhido(b)}>
                    Resgatar
                  </Botao>
                ) : (
                  <span className="texto-pequeno" style={{ fontSize: 11.5 }}>
                    Faltam {b.custo - saldo} pts
                  </span>
                )}
              </div>
            </div>
          ))}
        </>
      )}
      <div className="cartao" style={{ gap: 0, padding: "8px 14px" }}>
        <strong style={{ padding: "6px 0" }}>Os meus resgates</strong>
        <div className="lista-itens">
          {resgates.length === 0 && <div className="vazio">Ainda não resgatou benefícios.</div>}
          {resgates.map((r) => (
            <div className="item" key={r.id}>
              <span className="cresce" style={{ fontSize: 13 }}>
                {r.titulo} · {r.codigo}
              </span>
              <Estado estado="x" texto={r.estado} cor={r.estado === "Ativo" ? "vd" : "cz"} />
            </div>
          ))}
        </div>
      </div>
    </Telemovel>
  );
}
