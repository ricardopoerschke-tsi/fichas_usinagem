import { type Peca } from "@/types/peca";

type LinhaApi = Partial<Peca> &
  Record<string, string | number | boolean | null | undefined>;

export async function carregarFichas(url: string, historico = false): Promise<Peca[]> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data)) {
    throw new Error(data?.error || "Resposta inválida da planilha");
  }
  if (!historico) return data.map(normalizarPecaFila);
  return data.map((item: LinhaApi) => {
    const dimensoes = obterTexto(item, "dimensoes", "Dimensões");
    return {
      ...normalizarPecaFila(item),
      largura: extrairLargura(dimensoes),
      urgente: false,
      dataProduzido: obterTexto(item, "dataProduzido", "Data Produção"),
    };
  });
}

function obterTexto(item: LinhaApi, ...campos: string[]): string {
  for (const campo of campos) {
    const valor = item[campo];

    if (valor !== undefined && valor !== null && String(valor).trim() !== "") {
      return String(valor);
    }
  }

  return "";
}

export function normalizarPecaFila(item: LinhaApi): Peca {
  const dimensoes = obterTexto(item, "dimensoes", "Dimensões");
  const observacoes = obterTexto(item, "observacoes", "Observações");
  const ordemMes = obterTexto(
    item,
    "ordemMes",
    "Ordem mes",
    "Ordem MES",
    "Ordem Mes"
  );

  return {
    desenho: obterTexto(item, "desenho", "Desenho"),
    descricao: obterTexto(item, "descricao", "Descrição"),
    dimensoes,
    largura:
      typeof item.largura === "number" ? item.largura : extrairLargura(dimensoes),
    prazo: obterTexto(item, "prazo", "Prazo"),
    quantidade: obterTexto(item, "quantidade", "Quantidade"),
    ordem: obterTexto(item, "ordem", "Ordem"),
    ordemMes,
    observacoes,
    material: obterTexto(item, "material", "Material"),
    urgente:
      item.urgente === true ||
      String(item.urgente).toLowerCase() === "true" ||
      observacoes.toLowerCase().includes("urgente"),
  };
}

export function extrairLargura(dimensoes: string): number {
  const partes = dimensoes
    .replace(",", ".")
    .split("x")
    .map((p) => parseFloat(p.trim()));

  if (partes.length < 2) return 0;

  return partes[1] || 0;
}
