import { join } from "node:path";
import { criarFilaLeituras } from "@/lib/filaLeituras";
import { machinesById } from "@/lib/machines";
import { extrairLargura } from "@/lib/fichas";
import { POST as ler } from "../qrcode/route";
import { POST as adicionar } from "../adicionar/route";

type FichaQRCode = {
  quantidadeCorte: string;
  quantidade: string;
  material: string;
  dimensoes: string;
  observacoes: string;
  desenho: string;
  descricao: string;
  projeto: string;
  ordemFabricacao: string;
  referencia: string;
  numeroMaquina: string;
  secao: string;
  solicitacao: string;
  codigoGpp: string;
  materialUrgente: string;
  peso: string;
  motivo: string;
  responsavel: string;
  ordemMes: string;
  dataSolicitado: string;
  prazoUsinagem: string;
  dataEntrada: string;
};


async function executar(acao: typeof ler, dados: object) {
  const resposta = await acao(new Request("http://localhost/", {
    method: "POST", body: JSON.stringify(dados),
  }));
  const resultado = await resposta.json();
  if (!resposta.ok || !resultado.success) throw new Error(resultado.error || "Falha ao processar ficha");
  return resultado;
}

async function salvar(maquinaId: string, ficha: FichaQRCode) {
  const detalhe = `${ficha.desenho} · MES ${ficha.ordemMes}`;
  const resultado = await executar(adicionar, { maquinaId, ficha })
    .catch(erro => { throw new Error(`${detalhe} · ${erro.message}`); });
  if (resultado.duplicada) {
    return { status: "Já lida" as const, detalhe: detalhe + (resultado.atualizada ? " · Prazo atualizado" : "") };
  }
  return {
    status: "Adicionada" as const,
    detalhe,
    peca: {
      desenho: ficha.desenho,
      descricao: ficha.descricao,
      dimensoes: ficha.dimensoes,
      largura: extrairLargura(ficha.dimensoes),
      prazo: ficha.prazoUsinagem || ficha.dataEntrada,
      quantidade: ficha.quantidade,
      ordem: ficha.ordemFabricacao,
      ordemMes: ficha.ordemMes,
      observacoes: [
        ficha.observacoes,
        ficha.referencia ? `Referência: ${ficha.referencia}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      material: ficha.material,
      urgente: Boolean(ficha.materialUrgente?.trim()) &&
        normalizarTexto(ficha.materialUrgente) !== "nao se aplica",
    },
  };
}

function normalizarTexto(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function iniciarFila() {
  return criarFilaLeituras(join(process.cwd(), ".fila-qr"), async urlQr => {
    const resultado = await executar(ler, { urlQr });
    if (!resultado.ficha) throw new Error("Ficha não encontrada");
    return resultado.ficha as FichaQRCode;
  }, salvar);
}

const servidor = globalThis as typeof globalThis & { filaQR?: ReturnType<typeof iniciarFila> };

export async function POST(request: Request) {
  const body = await request.json();
  const fila = servidor.filaQR ??= iniciarFila();
  if (Array.isArray(body.ids) && body.ids.every((id: unknown) => typeof id === "string")) {
    return Response.json(fila.consultar(body.ids));
  }
  const { id, maquinaId, codigo } = body;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) ||
      typeof maquinaId !== "string" || !Object.hasOwn(machinesById, maquinaId) ||
      typeof codigo !== "string" || codigo.length > 4096 ||
      !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]+(?:\/|$)/.test(codigo)) {
    return Response.json({ error: "Confira o QR Code da ficha." }, { status: 400 });
  }
  fila.receber(id, maquinaId, codigo);
  return Response.json({ recebido: true }, { status: 202 });
}
