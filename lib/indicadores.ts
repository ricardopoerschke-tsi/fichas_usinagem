import type { Peca } from "../types/peca";
import { normalizarTexto } from "../sequencing/regrasFluxoProdutivo";

export function dia(valor: string | undefined, hoje: Date) {
  const texto = normalizarTexto(valor).split(/[ t]/)[0];
  if (texto === "hoje") return hoje.getTime();
  if (texto === "amanha") return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1).getTime();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(texto);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!br && !iso) return null;
  const d = Number(br ? br[1] : iso![3]);
  const m = Number((br ?? iso)![2]) - 1;
  const ano = Number(br ? br[3] : iso![1]);
  const a = ano < 100 ? ano + 2000 : ano;
  const data = new Date(a, m, d);
  return data.getFullYear() === a && data.getMonth() === m && data.getDate() === d
    ? data.getTime() : null;
}

export function prazo(valor: string, hoje: Date) {
  const limite = dia(valor, hoje);
  if (limite === null) return "semData";
  if (limite < hoje.getTime()) return "atrasadas";
  const proximo = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 3);
  return limite <= proximo.getTime() ? "proximas" : "noPrazo";
}

export function buscar(peca: Peca, busca: string) {
  return [peca.desenho, peca.ordemMes, peca.ordem, peca.descricao]
    .some(valor => normalizarTexto(valor).includes(normalizarTexto(busca)));
}
