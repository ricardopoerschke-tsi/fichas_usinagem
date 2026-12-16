import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { criarLote } from "./loteQRCode";
import type { Peca } from "../types/peca";

type Resultado = { status: "Adicionada" | "Já lida"; detalhe: string; peca?: Peca };
type Registro = {
  id: string;
  maquinaId: string;
  codigo: string;
  data: number;
  resultado?: Resultado | { status: "Erro"; detalhe: string };
};

// Um único processo Node atende a instalação local. O arquivo fica fora do build.
export function criarFilaLeituras<T>(
  pasta: string,
  consultar: (codigo: string) => Promise<T>,
  gravar: (maquinaId: string, ficha: T) => Promise<Resultado>,
) {
  const arquivo = join(pasta, "fila.json");
  const dados: Registro[] = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : [];
  const registros = new Map(dados.map(item => [item.id, item]));
  function persistir() {
    mkdirSync(pasta, { recursive: true });
    writeFileSync(arquivo + ".tmp", JSON.stringify([...registros.values()]), { flush: true });
    renameSync(arquivo + ".tmp", arquivo);
  }
  function concluir(id: string, resultado: Registro["resultado"]) {
    const item = registros.get(id)!;
    item.resultado = resultado;
    item.data = Date.now();
    if (resultado?.status !== "Erro") item.codigo = "";
    try {
      persistir();
    } catch (erro) {
      console.error("Falha ao registrar resultado do QR", erro);
    }
  }

  function novoLote(maquinaId: string) {
    return criarLote(
      id => consultar(registros.get(id)!.codigo),
      async (id, ficha) => concluir(id, await gravar(maquinaId, ficha)),
      (id, erro) => concluir(id, { status: "Erro", detalhe: erro instanceof Error ? erro.message : "Falha ao salvar" }),
    );
  }
  const lotes = new Map<string, ReturnType<typeof novoLote>>();
  function iniciar(item: Registro) {
    let lote = lotes.get(item.maquinaId);
    if (!lote) {
      lote = novoLote(item.maquinaId);
      lotes.set(item.maquinaId, lote);
    }
    lote.repetir(item.id);
  }
  for (const item of dados) if (!item.resultado) iniciar(item);

  return {
    receber(id: string, maquinaId: string, codigo: string) {
      if (registros.has(id)) return;
      const limite = Date.now() - 7 * 86400000;
      for (const [chave, item] of registros) {
        if (item.resultado && item.data < limite) registros.delete(chave);
      }
      const item = { id, maquinaId, codigo, data: Date.now() };
      registros.set(id, item);
      try {
        persistir();
      } catch (erro) {
        registros.delete(id);
        throw erro;
      }
      iniciar(item);
    },
    consultar(ids: string[]) {
      return ids.map(id => {
        const item = registros.get(id);
        return { id, ...(item ? item.resultado ?? { status: "Pendente" }
          : { status: "Erro", detalhe: "Registro não encontrado. Confira a fila." }) };
      });
    },
  };
}
