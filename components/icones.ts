import { Gem, HandCoins, HardHat, Leaf, Milk, Package, Receipt, Syringe, Wheat, type LucideIcon } from "lucide-react";
import type { Categoria, TipoLancamento } from "@/lib/tipos";

export const ICONE_CATEGORIA: Record<Categoria, LucideIcon> = {
  racao: Wheat,
  volumoso: Leaf,
  sal_mineral: Gem,
  saude: Syringe,
  mao_de_obra: HardHat,
  outros: Package,
};

export const ICONE_TIPO: Record<TipoLancamento, LucideIcon> = {
  gasto: Receipt,
  leite: Milk,
  venda: HandCoins,
};
