import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./ecras/Login.jsx";
import Termos from "./ecras/Termos.jsx";
import Inicio from "./ecras/Inicio.jsx";
import Procurar from "./ecras/Procurar.jsx";
import Resultados from "./ecras/Resultados.jsx";
import DetalheViagem from "./ecras/DetalheViagem.jsx";
import Pedidos from "./ecras/Pedidos.jsx";
import OferecerBoleia from "./ecras/OferecerBoleia.jsx";
import Viagens from "./ecras/Viagens.jsx";
import GerirPedidos from "./ecras/GerirPedidos.jsx";
import Shuttle from "./ecras/Shuttle.jsx";
import Pontos from "./ecras/Pontos.jsx";
import Beneficios from "./ecras/Beneficios.jsx";
import Notificacoes from "./ecras/Notificacoes.jsx";
import Perfil from "./ecras/Perfil.jsx";
import Operador from "./operador/Operador.jsx";

const ECRAS = {
  inicio: Inicio,
  procurar: Procurar,
  resultados: Resultados,
  detalhe: DetalheViagem,
  pedidos: Pedidos,
  oferecer: OferecerBoleia,
  viagens: Viagens,
  gerirPedidos: GerirPedidos,
  shuttle: Shuttle,
  pontos: Pontos,
  beneficios: Beneficios,
  notificacoes: Notificacoes,
  perfil: Perfil,
  termos: Termos,
};

function lerSessao() {
  try {
    return JSON.parse(localStorage.getItem("urbanmove_sessao"));
  } catch {
    return null;
  }
}

export default function App() {
  const [utilizador, setUtilizadorEstado] = useState(lerSessao);
  const [historico, setHistorico] = useState([{ ecra: "inicio", dados: {} }]);
  const [resumo, setResumo] = useState(null);

  const setUtilizador = useCallback((u) => {
    setUtilizadorEstado(u);
    try {
      if (u) localStorage.setItem("urbanmove_sessao", JSON.stringify(u));
      else localStorage.removeItem("urbanmove_sessao");
    } catch {
      /* sem armazenamento: a sessão fica só em memória */
    }
  }, []);

  // Resumo (pontos e notificações por ler) usado na barra de cima e no início
  const atualizarResumo = useCallback(async () => {
    if (!utilizador || utilizador.papel === "operador") return;
    try {
      setResumo(await api.get(`/utilizadores/${utilizador.id}/resumo`));
    } catch {
      /* o ecrã mostra o erro quando for preciso */
    }
  }, [utilizador]);

  const atual = historico[historico.length - 1];

  useEffect(() => {
    atualizarResumo();
  }, [atualizarResumo, atual]);

  // Navegação: os separadores do menu limpam o histórico, os outros ecrãs empilham
  const ir = useCallback((ecra, dados = {}) => {
    const separadores = ["inicio", "procurar", "pedidos", "viagens", "shuttle", "pontos"];
    setHistorico((h) => (separadores.includes(ecra) ? [{ ecra, dados }] : [...h, { ecra, dados }]));
  }, []);

  const voltar = useCallback(() => {
    setHistorico((h) => (h.length > 1 ? h.slice(0, -1) : [{ ecra: "inicio", dados: {} }]));
  }, []);

  const sair = useCallback(() => {
    setUtilizador(null);
    setResumo(null);
    setHistorico([{ ecra: "inicio", dados: {} }]);
  }, [setUtilizador]);

  const entrar = (u) => {
    setUtilizador(u);
    setHistorico([{ ecra: u.termos_aceites ? "inicio" : "termos", dados: { primeiraVez: true } }]);
  };

  if (!utilizador) return <Login aoEntrar={entrar} />;
  if (utilizador.papel === "operador") return <Operador utilizador={utilizador} sair={sair} />;

  const app = { utilizador, setUtilizador, resumo, atualizarResumo, ir, voltar, sair, podeVoltar: historico.length > 1 };
  const Ecra = utilizador.termos_aceites ? ECRAS[atual.ecra] || Inicio : Termos;
  return <Ecra key={historico.length + atual.ecra} app={app} dados={atual.dados} />;
}
