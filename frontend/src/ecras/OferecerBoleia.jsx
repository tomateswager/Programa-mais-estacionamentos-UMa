import { useEffect, useState } from "react";
import { api, lista } from "../api.js";
import { Aviso, Botao, Campo } from "../componentes/Base.jsx";
import Telemovel from "../componentes/Telemovel.jsx";
import { hojeISO } from "../util.js";

const LOCAIS_BASE = ["Centro do Funchal", "Campus da Penteada", "Lido", "Avenida Arriaga", "Rua Dr. Pita", "Rua da Carreira", "Avenida do Mar (Centro)"];

export default function OferecerBoleia({ app }) {
  const { utilizador, ir, voltar } = app;
  const maxLugares = Math.min(4, utilizador.lugares_veiculo || 0);
  const [locais, setLocais] = useState(LOCAIS_BASE);
  const [f, setF] = useState({
    origem: "",
    destino: "Campus da Penteada",
    data: hojeISO(1),
    hora: "",
    pontos: [],
    lugares: Math.min(3, maxLugares) || 1,
  });
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState("");
  const [aPublicar, setAPublicar] = useState(false);

  useEffect(() => {
    lista("/locais")
      .then((l) => setLocais([...new Set([...LOCAIS_BASE, ...l])].sort()))
      .catch(() => {});
  }, []);

  const muda = (campo) => (e) => {
    setF({ ...f, [campo]: e.target.value });
    setErros({ ...erros, [campo === "data" ? "data" : campo]: undefined });
  };
  const alternaPonto = (p) => {
    setF({ ...f, pontos: f.pontos.includes(p) ? f.pontos.filter((x) => x !== p) : [...f.pontos, p] });
    setErros({ ...erros, pontosRecolha: undefined });
  };

  // Validação no próprio formulário (o servidor volta a validar)
  function validar() {
    const e = {};
    if (!f.origem) e.origem = "Indique a origem.";
    if (!f.destino) e.destino = "Indique o destino.";
    else if (f.origem && f.origem === f.destino) e.destino = "O destino tem de ser diferente da origem.";
    if (!f.hora) e.hora = "Indique a hora de partida.";
    if (f.pontos.length === 0) e.pontosRecolha = "Indique pelo menos um ponto de recolha.";
    return e;
  }

  async function publicar(e) {
    e.preventDefault();
    const e1 = validar();
    setErros(e1);
    if (Object.keys(e1).length > 0) {
      setErroGeral("Corrija os campos assinalados antes de publicar.");
      return;
    }
    setAPublicar(true);
    try {
      await api.post("/boleias", {
        condutorId: utilizador.id,
        origem: f.origem,
        destino: f.destino,
        dataViagem: f.data,
        horaPartida: f.hora,
        pontosRecolha: f.pontos,
        lugaresTotais: Number(f.lugares),
      });
      ir("viagens", { mensagem: "Viagem publicada. Já aparece nas pesquisas de boleia." });
    } catch (err) {
      setErros(err.dados?.erros || {});
      setErroGeral(err.message);
    } finally {
      setAPublicar(false);
    }
  }

  return (
    <Telemovel app={app} titulo="Oferecer boleia" voltar={voltar} separador="viagens">
      {!utilizador.veiculo ? (
        <>
          <Aviso tipo="a">Para oferecer boleia tem de registar o seu veículo no perfil.</Aviso>
          <Botao largo onClick={() => ir("perfil")}>
            Registar veículo
          </Botao>
        </>
      ) : (
        <>
          <Aviso tipo="e">{erroGeral}</Aviso>
          <form className="cartao" style={{ gap: 10 }} onSubmit={publicar} noValidate>
            <Campo rotulo="Origem" erro={erros.origem}>
              <select value={f.origem} onChange={muda("origem")}>
                <option value="">Escolha a origem</option>
                {locais.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Destino" erro={erros.destino}>
              <select value={f.destino} onChange={muda("destino")}>
                {locais.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </Campo>
            <div className="linha inicio" style={{ gap: 10 }}>
              <div className="cresce">
                <Campo rotulo="Data" erro={erros.data}>
                  <input type="date" value={f.data} min={hojeISO()} onChange={muda("data")} />
                </Campo>
              </div>
              <div className="cresce">
                <Campo rotulo="Hora de partida" erro={erros.hora}>
                  <input type="time" value={f.hora} onChange={muda("hora")} />
                </Campo>
              </div>
            </div>
            <Campo rotulo="Pontos de recolha" erro={erros.pontosRecolha}>
              <div className="chips">
                {locais
                  .filter((l) => l !== f.destino)
                  .map((p) => (
                    <button type="button" key={p} className={`chip ${f.pontos.includes(p) ? "on" : ""}`} onClick={() => alternaPonto(p)}>
                      {f.pontos.includes(p) ? "✓ " : ""}
                      {p}
                    </button>
                  ))}
              </div>
            </Campo>
            <Campo
              rotulo="Lugares disponíveis"
              erro={erros.lugares}
              ajuda={`O seu ${utilizador.veiculo.split(",")[0]} tem ${maxLugares} lugares para passageiros.`}
            >
              <select value={f.lugares} onChange={muda("lugares")}>
                {Array.from({ length: maxLugares }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Campo>
            <Botao type="submit" largo disabled={aPublicar}>
              {aPublicar ? "A publicar…" : "Publicar viagem"}
            </Botao>
          </form>
        </>
      )}
    </Telemovel>
  );
}
