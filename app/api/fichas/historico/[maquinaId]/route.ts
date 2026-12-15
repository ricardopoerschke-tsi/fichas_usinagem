import { consultarPlanilha } from "@/lib/planilhas";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ maquinaId: string }> }
) {
  const { maquinaId } = await params;
  return consultarPlanilha(maquinaId, "historico");
}
