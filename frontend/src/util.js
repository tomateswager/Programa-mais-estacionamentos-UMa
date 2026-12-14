const DIAS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
const DIAS_LONGOS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

export function hojeISO(deslocamento = 0) {
  const d = new Date();
  d.setDate(d.getDate() + deslocamento);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function paraData(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

// "amanhã", "hoje", "ontem" ou "sex. 04/12"
export function dataCurta(iso) {
  if (!iso) return "";
  if (iso === hojeISO()) return "hoje";
  if (iso === hojeISO(1)) return "amanhã";
  if (iso === hojeISO(-1)) return "ontem";
  const d = paraData(iso);
  return `${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function dataLonga(iso) {
  const d = paraData(iso);
  return `${DIAS_LONGOS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function dataCampo(iso) {
  const d = paraData(iso);
  return `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export const hora = (h) => (h ? String(h).slice(0, 5) : "");

export function somarMinutos(h, minutos) {
  const [hh, mm] = hora(h).split(":").map(Number);
  const total = (((hh * 60 + mm + minutos) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const sentidoTexto = (s) => s.replace("->", "→");

export function haQuanto(ts) {
  const min = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export const PAPEIS = { estudante: "Estudante", docente: "Docente", funcionario: "Funcionário(a)", operador: "Operador" };

// Estados -> texto e cor do "badge"
export const ESTADOS = {
  Pendente: ["Pendente", "am"],
  Aceite: ["Aceite", "vd"],
  Recusado: ["Recusado", "vm"],
  Cancelado: ["Cancelado", "vm"],
  Concluida_Por_Confirmar: ["Por confirmar", "am"],
  Confirmada: ["Confirmada", "vd"],
  Nao_Participou: ["Não participou", "cz"],
  Nao_Compareceu: ["Não compareceu", "cz"],
  Publicada: ["Publicada", "az"],
  Concluida: ["Concluída", "cz"],
  Cancelada: ["Cancelada", "vm"],
  Cancelada_Tardio: ["Cancelada (tardio)", "vm"],
  Programada: ["Programada", "az"],
  "Em curso": ["Em curso", "am"],
};
