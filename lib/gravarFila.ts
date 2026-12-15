import { consultarPlanilha } from "./planilhas";
import { normalizarPecaFila } from "./fichas";
import { obterChavePeca } from "../sequencing/congelamento";
import { machinesById } from "./machines";

const servidor = globalThis as typeof globalThis & { gravacoesFichas?: Set<string> };
const gravacoes = servidor.gravacoesFichas ??= new Set<string>();

function falha(error: string, status: number) {
  return Response.json({ success: false, error }, { status });
}

export async function gravarFila(
  id: string, base: unknown, enviar: () => Promise<Response>
) {
  if (!Object.hasOwn(machinesById, id) || !Array.isArray(base) ||
      !base.every(chave => typeof chave === "string")) {
    return falha("Reabra a máquina para atualizar a fila antes de gravar.", 400);
  }
  if (gravacoes.has(id)) return falha("Gravação em andamento. Aguarde e tente novamente.", 409);
  gravacoes.add(id);
  try {
    const leitura = await consultarPlanilha(id, "fila");
    if (!leitura.ok) return falha("Não foi possível conferir a fila. Tente novamente.", 503);
    const atual: string[] = (await leitura.json()).map(normalizarPecaFila).map(obterChavePeca);
    if (atual.length !== base.length || atual.some((chave, i) => chave !== base[i])) {
      return falha("Outra alteração foi detectada na planilha. Revise a fila antes de gravar.", 409);
    }
    return await enviar();
  } finally {
    gravacoes.delete(id);
  }
}
