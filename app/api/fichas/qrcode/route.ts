import { NextResponse } from "next/server";
import { obterConfiguracaoAppsScript } from "@/lib/appsScriptConfig";
const GOOGLE_SHEETS_URL =
  /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]+(?:\/|$)/;

export async function POST(request: Request) {
  try {
    const { url: appsScriptUrl, token } = obterConfiguracaoAppsScript();
    const body = await request.json();
    const urlQr = String(body?.urlQr ?? "").trim();

    if (!GOOGLE_SHEETS_URL.test(urlQr)) {
      return NextResponse.json(
        {
          success: false,
          error: "O QR Code não contém um link válido do Google Sheets",
        },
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
        acao: "lerFichaQr",
        urlQr,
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
        {
          success: false,
          error: "Resposta inválida do Apps Script",
        },
        { status: 502 }
      );
    }

    if (!result || typeof result !== "object" || Array.isArray(result)) {
      return NextResponse.json(
        {
          success: false,
          error: "Resposta inesperada do Apps Script",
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
      return NextResponse.json(
        {
          ...appsScriptResult,
          success: false,
          error:
            appsScriptResult.error || "Não foi possível ler a ficha do QR Code",
        },
        { status: response.ok ? 422 : response.status }
      );
    }

    return NextResponse.json(appsScriptResult);
  } catch (error) {
    console.error("Erro ao ler ficha do QR Code", error);

    return NextResponse.json(
      {
        success: false,
        error: "Erro ao consultar a ficha do QR Code",
      },
      { status: 500 }
    );
  }
}
