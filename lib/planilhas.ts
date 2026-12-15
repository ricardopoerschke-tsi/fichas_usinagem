import { NextResponse } from "next/server";
import Papa from "papaparse";
import type { Peca } from "@/types/peca";
import { machinesById } from "./machines";

const SHEET_ID = "11T23VDaDuo001eioqpcYVdQhTVUBMAoqKLXTx0j1rv0";

type Linha = Record<string, string>;

function converter5825(linhas: Linha[], historico: boolean): Peca[] {
  return linhas
    .filter((linha) => !historico || linha.Desenho?.trim())
    .map((linha) => ({
      desenho: linha.Desenho ?? "",
      descricao: linha.Descrição ?? "",
      dimensoes: linha.Dimensões ?? "",
      largura: 0,
      prazo: linha.Prazo ?? "",
      quantidade: linha.Quantidade ?? "",
      urgente: !historico && (linha.Observações ?? "").toLowerCase().includes("urgente"),
      ordem: linha.Ordem ?? "",
      observacoes: linha.Observações ?? "",
      material: linha.Material ?? "",
      ...(historico
        ? { dataProduzido: linha["Data Produção"] ?? "" }
        : { ordemMes: linha["Ordem mes"] ?? "" }),
    }));
}

export async function consultarPlanilha(id: string, tipo: "fila" | "historico") {
  if (!Object.hasOwn(machinesById, id)) {
    return NextResponse.json({ error: "Máquina não cadastrada" }, { status: 404 });
  }

  const maquina = machinesById[id];
  const historico = tipo === "historico";
  const aba = historico ? maquina.historySheetName : maquina.sheetName;
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}`;
  // A exportação por gid preserva valores alfanuméricos como M2 na fila da 1572.
  const url = id === "1572" && !historico
    ? `${base}/export?format=csv&gid=170376597`
    : `${base}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(aba)}`;

  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const error = historico && id !== "5825"
      ? "Erro ao buscar historico"
      : "Erro ao buscar planilha";
    return NextResponse.json({ error }, { status: 500 });
  }

  const { data } = Papa.parse<Linha>(await response.text(), {
    header: true,
    skipEmptyLines: true,
  });
  return NextResponse.json(id === "5825" ? converter5825(data, historico) : data);
}
