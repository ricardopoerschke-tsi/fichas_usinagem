import { memo } from "react";
import type { Machine } from "@/types/machine";
import type { Peca } from "@/types/peca";
import type { Setup } from "@/types/painel";
import { formatarDataHoje } from "@/lib/data";

type Props = {
  maquina: Machine;
  sequencia: Peca[];
  setupAtual: Setup;
  quantidade: number;
};

export const ImpressaoSequencia = memo(function ImpressaoSequencia({
  maquina, sequencia, setupAtual, quantidade,
}: Props) {
  const itensImpressao = sequencia.slice(0, quantidade);

  return (
    <>
      <div className="print-header hidden">
        <h1>Sequência {maquina.numero} - {maquina.nome}</h1>
        <p>Setup considerado: {setupAtual === "morsa" ? "Morsa" : "Mesa de vácuo"}</p>
        <p>Peças pendentes: {itensImpressao.length}</p>
        <p>Data de impressão: {formatarDataHoje()}</p>
      </div>

      <div className="print-list hidden">
        <div className="print-row print-row-header">
          <span>☐</span>
          <span>Nº</span>
          <span>Desenho</span>
          <span>Ordem MES</span>
          <span>Descrição</span>
          <span>Ordem</span>
          <span>Material</span>
          <span>Dimensões</span>
          <span>Qtd</span>
        </div>

        {itensImpressao.map((peca, index) => (
          <div key={`print-${peca.desenho}-${index}`} className="print-row">
            <span>☐</span>
            <span>{String(index + 1).padStart(2, "0")}</span>
            <span>{peca.desenho}</span>
            <span>{peca.ordemMes?.trim() || "-"}</span>
            <span>{peca.descricao}</span>
            <span>{peca.ordem?.trim() || "-"}</span>
            <span>{peca.material}</span>
            <span>{peca.dimensoes}</span>
            <span>{peca.quantidade}</span>
          </div>
        ))}
      </div>
    </>
  );
});
