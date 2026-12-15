import { gravarFila } from "@/lib/gravarFila";
import { NextResponse } from "next/server";
import { obterConfiguracaoAppsScript } from "@/lib/appsScriptConfig";

export async function POST(request: Request) {
  try {
    const { url: appsScriptUrl, token } = obterConfiguracaoAppsScript();
    const { maquinaId, desenhos, pecas, base } = await request.json();

    return await gravarFila(maquinaId, base, async () => {
      const response = await fetch(appsScriptUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
        },
        body: JSON.stringify({
          token,
          acao: "produzidas",
          base,
          maquinaId,
          desenhos,
          pecas,
        }),
      });

      const result = await response.json();

      return NextResponse.json(result, { status: result.conflito ? 409 : response.status });
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Erro ao mover peças produzidas",
      },
      { status: 500 }
    );
  }
}
