export type Papel = "produtor" | "tecnico" | "admin";
export type TipoLancamento = "gasto" | "leite" | "venda";
export type Categoria =
  | "racao"
  | "volumoso"
  | "sal_mineral"
  | "saude"
  | "mao_de_obra"
  | "outros";

export const NOME_CATEGORIA: Record<Categoria, string> = {
  racao: "Ração",
  volumoso: "Volumoso (silagem, capim, feno)",
  sal_mineral: "Sal mineral",
  saude: "Saúde (vacina, remédio, veterinário)",
  mao_de_obra: "Mão de obra",
  outros: "Outros",
};

export const NOME_TIPO: Record<TipoLancamento, string> = {
  gasto: "Gasto",
  leite: "Leite tirado",
  venda: "Venda de leite",
};

export interface Usuario {
  id: string;
  nome: string;
  telefone: string | null;
  papel: Papel;
  consentimento_lgpd_em: string | null;
}

export interface Propriedade {
  id: string;
  produtor_id: string;
  nome: string;
  municipio: string | null;
  area_ha: number | null;
  latitude: number | null;
  longitude: number | null;
  preco_leite_referencia: number | null;
}

export interface Lote {
  id: string;
  propriedade_id: string;
  nome: string;
  qtd_animais: number;
  categoria: string | null;
}

export interface Pasto {
  id: string;
  propriedade_id: string;
  nome: string;
  area_ha: number | null;
  tipo_capim: string | null;
}

export interface Lancamento {
  id?: string;
  propriedade_id: string;
  lote_id?: string | null;
  tipo: TipoLancamento;
  categoria?: Categoria | null;
  valor?: number | null;
  litros?: number | null;
  quantidade?: number | null;
  unidade?: string | null;
  data: string; // AAAA-MM-DD
  origem: "voz" | "texto" | "whatsapp" | "telegram";
  texto_original?: string | null;
  sync_id: string;
}

export interface ResultadoTriagem {
  fotos_adequadas: boolean;
  problema_fotos: string | null;
  resumo: string;
  indicios: { titulo: string; explicacao: string }[];
  confianca: "baixa" | "media" | "alta";
  motivo_confianca: string;
  recomenda_tecnico: boolean;
  urgencia: "baixa" | "media" | "alta";
  proximos_passos: string[];
  aviso: string;
}

export interface Triagem {
  id: string;
  pasto_id: string;
  foto_urls: string[];
  respostas: Record<string, string>;
  resultado: ResultadoTriagem | null;
  data: string;
}

export type StatusVisita = "solicitada" | "agendada" | "realizada" | "cancelada";

export const NOME_STATUS: Record<StatusVisita, string> = {
  solicitada: "Solicitada",
  agendada: "Agendada",
  realizada: "Realizada",
  cancelada: "Cancelada",
};

export interface Visita {
  id: string;
  propriedade_id: string;
  pasto_id: string | null;
  triagem_id: string | null;
  tecnico_id: string | null;
  status: StatusVisita;
  motivo: string | null;
  melhor_dia: string | null;
  data_agendada: string | null;
  observacoes: string | null;
  laudo_url: string | null;
  criado_em: string;
}

export interface MensagemChat {
  papel: "produtor" | "assistente";
  texto: string;
  em: string;
  /** de onde veio a mensagem; sem valor = app */
  canal?: "app" | "whatsapp" | "telegram";
}

export const AVISO_LABORATORIO =
  "A foto não substitui a análise de solo em laboratório nem a visita de um técnico.";
