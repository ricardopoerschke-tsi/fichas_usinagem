import { type Peca } from "@/types/peca";

export function getSetupLabel(peca: Peca) {
  return peca.largura <= 400 ? "Morsa" : "Vácuo";
}

export function usaSetupMorsaVacuo(maquinaId: string) {
  return maquinaId === "6064";
}
