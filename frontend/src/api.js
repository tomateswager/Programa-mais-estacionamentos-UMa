// Ligação ao servidor Node/Express (servidor.js)
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function pedido(metodo, caminho, corpo) {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}/api${caminho}`, {
      method: metodo,
      headers: corpo ? { "Content-Type": "application/json" } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error("Não foi possível ligar ao servidor. Confirme que o servidor (node servidor.js) está a correr.");
  }
  const dados = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(dados.erro || "Ocorreu um erro.");
    e.estado = res.status;
    e.dados = dados;
    throw e;
  }
  return { ...dados, _estado: res.status, ...(Array.isArray(dados) ? { lista: dados } : {}) };
}

export const api = {
  get: (c) => pedido("GET", c),
  post: (c, b = {}) => pedido("POST", c, b),
  patch: (c, b = {}) => pedido("PATCH", c, b),
  del: (c) => pedido("DELETE", c),
};

// GET que devolve listas
export async function lista(caminho) {
  const r = await api.get(caminho);
  return r.lista || [];
}
