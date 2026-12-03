import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import { cleanDigits } from "@/lib/credithub";

const CREDITHUB_API_URL = (
  process.env.CREDITHUB_API_URL || "https://credithub-api-production.up.railway.app"
).replace(/\/+$/, "");
const GELUK_BOT_API_KEY = process.env.GELUK_BOT_API_KEY || "geluk_bot_secret_2026_auth";

export const maxDuration = 60;

async function requireSession() {
  const session = await getServerSession(authOptions);
  if (!session) return null;
  const role = (session.user as any)?.role;
  if (role === "INVESTOR" || role === "CONTADOR") return null;
  return session;
}

/**
 * GET /api/credito/pdf?id=<consultationId> ou ?documento=<cpf|cnpj>
 * Baixa o relatório completo em PDF gerado pela credithub-api.
 */
export async function GET(request: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    const rawDoc = searchParams.get("documento")?.trim();

    let targetUrl = "";
    if (id) {
      targetUrl = `${CREDITHUB_API_URL}/pdf/id/${encodeURIComponent(id)}`;
    } else if (rawDoc) {
      const digits = cleanDigits(rawDoc);
      if (digits.length !== 11 && digits.length !== 14) {
        return NextResponse.json({ error: "Documento inválido." }, { status: 400 });
      }
      targetUrl = `${CREDITHUB_API_URL}/pdf/documento/${digits}?autoFetch=false`;
    } else {
      return NextResponse.json({ error: "Informe ?id= ou ?documento= para gerar o PDF." }, { status: 400 });
    }

    const upstream = await fetch(targetUrl, {
      method: "GET",
      headers: {
        "x-api-key": GELUK_BOT_API_KEY,
        Accept: "application/pdf",
      },
      cache: "no-store",
    });

    if (!upstream.ok) {
      const errJson = await upstream.json().catch(() => null);
      return NextResponse.json(
        { error: errJson?.error || `Falha ao gerar PDF (HTTP ${upstream.status}).` },
        { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
      );
    }

    const pdfBuffer = await upstream.arrayBuffer();
    const disposition =
      upstream.headers.get("content-disposition") ||
      `attachment; filename="Geluk_Credito_${id || cleanDigits(rawDoc)}.pdf"`;

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    console.error("[API Credito PDF Error]:", error);
    return NextResponse.json({ error: error?.message || "Erro ao gerar PDF." }, { status: 500 });
  }
}
