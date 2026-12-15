import { gravarFila } from "@/lib/gravarFila";
import { NextResponse } from "next/server";
import { machinesById } from "@/lib/machines";
import { obterConfiguracaoAppsScript } from "@/lib/appsScriptConfig";

type ItemSequencia = {
  sequencia: number;
  desenho: string;
  ordemMes?: string;
};

function isItemSequencia(item: unknown): item is ItemSequencia {
  if (!item || typeof item !== "object") return false;

  const candidato = item as Partial<ItemSequencia>;

  return (
    Number.isInteger(candidato.sequencia) &&
    Number(candidato.sequencia) > 0 &&
    typeof candidato.desenho === "string" &&
    candidato.desenho.trim().length > 0 &&
    (candidato.ordemMes === undefined || typeof candidato.ordemMes === "string")
  );
}

export async function POST(request: Request) {
  try {
    const { url: appsScriptUrl, token } = obterConfiguracaoAppsScript();
    const body = await request.json();
    const maquinaId = String(body?.maquinaId ?? "");
    const sequencia = body?.sequencia;
    const base = body?.base;

    if (!Object.hasOwn(machinesById, maquinaId)) {
      return NextResponse.json(
        {
          success: false,
          error: `Maquina nao cadastrada: ${maquinaId || "nao informada"}`,
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(sequencia) || !sequencia.every(isItemSequencia)) {
      return NextResponse.json(
        {
          success: false,
          error: "Payload de sequencia invalido",
          details:
            "Esperado: { maquinaId, sequencia: [{ sequencia, desenho, ordemMes? }] }",
        },
        { status: 400 }
      );
    }

    const payload = {
      token,
      acao: "salvarSequencia",
      base,
      maquinaId,
      sequencia: sequencia.map(
        ({ sequencia, desenho, ordemMes }: ItemSequencia) => ({
          sequencia,
          desenho,
          ordemMes: ordemMes ?? "",
        })
      ),
    };

    return await gravarFila(maquinaId, base, async () => {
      const response = await fetch(appsScriptUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
        },
        body: JSON.stringify(payload),
      });

      const responseText = await response.text();
      let result: unknown;

      try {
        result = JSON.parse(responseText);
      } catch {
        console.error("Resposta invalida do Apps Script ao persistir sequencia", {
          status: response.status,
          statusText: response.statusText,
          resposta: responseText,
          maquinaId,
        });

        return NextResponse.json(
          {
            success: false,
            error: "Resposta invalida do Apps Script",
            details: responseText,
          },
          { status: 502 }
        );
      }

      if (!result || typeof result !== "object" || Array.isArray(result)) {
        console.error("Resposta inesperada do Apps Script", {
          status: response.status,
          statusText: response.statusText,
          resposta: result,
          maquinaId,
        });

        return NextResponse.json(
          {
            success: false,
            error: "Resposta inesperada do Apps Script",
            details: result,
          },
          { status: 502 }
        );
      }

      const appsScriptResult = result as {
        success?: boolean;
        error?: string;
        [key: string]: unknown;
      };

      if (!response.ok || !appsScriptResult.success) {
        console.error("Apps Script falhou ao persistir sequencia", {
          status: response.status,
          statusText: response.statusText,
          resposta: appsScriptResult,
          maquinaId,
        });

        return NextResponse.json(
          {
            ...appsScriptResult,
            success: false,
            error: appsScriptResult.error || "Apps Script nao persistiu a sequencia",
          },
          { status: appsScriptResult.conflito ? 409 : response.ok ? 502 : response.status }
        );
      }

      return NextResponse.json(appsScriptResult);
    });
  } catch (error) {
    console.error("Erro ao salvar sequencia", error);

    return NextResponse.json(
      {
        success: false,
        error: "Erro ao salvar sequência",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
