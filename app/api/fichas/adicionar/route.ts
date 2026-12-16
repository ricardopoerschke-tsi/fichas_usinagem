import { NextResponse } from "next/server";
import { machinesById } from "@/lib/machines";
import { obterConfiguracaoAppsScript } from "@/lib/appsScriptConfig";

export async function POST(request: Request) {
  try {
    const { url: appsScriptUrl, token } = obterConfiguracaoAppsScript();
    const body = await request.json();
    const maquinaId = String(body?.maquinaId ?? "");
    const ficha = body?.ficha;

    if (!Object.hasOwn(machinesById, maquinaId)) {
      return NextResponse.json(
        { success: false, error: "Máquina inválida ou não informada" },
        { status: 400 }
      );
    }

    if (
      !ficha ||
      typeof ficha !== "object" ||
      typeof ficha.desenho !== "string" ||
      !ficha.desenho.trim() ||
      typeof ficha.ordemMes !== "string" ||
      !ficha.ordemMes.trim()
    ) {
      return NextResponse.json(
        { success: false, error: "A ficha precisa ter Desenho e MES" },
        { status: 400 }
      );
    }

    const response = await fetch(appsScriptUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        token,
        acao: "adicionarFicha",
        maquinaId,
        ficha,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
    });

    const responseText = await response.text();
    let result: unknown;

    try {
      result = JSON.parse(responseText);
    } catch {
      return NextResponse.json(
        { success: false, error: "Resposta inválida do Apps Script" },
        { status: 502 }
      );
    }

    if (!result || typeof result !== "object" || Array.isArray(result)) {
      return NextResponse.json(
        { success: false, error: "Resposta inesperada do Apps Script" },
        { status: 502 }
      );
    }

    const appsScriptResult = result as {
      success?: boolean;
      error?: string;
      [key: string]: unknown;
    };

    if (!response.ok || !appsScriptResult.success) {
      return NextResponse.json(
        {
          ...appsScriptResult,
          success: false,
          error: appsScriptResult.error || "Não foi possível adicionar a ficha",
        },
        { status: response.ok ? 422 : response.status }
      );
    }

    return NextResponse.json(appsScriptResult);
  } catch (error) {
    console.error("Erro ao adicionar ficha", error);

    return NextResponse.json(
      { success: false, error: "Erro ao adicionar ficha à fila" },
      { status: 500 }
    );
  }
}
