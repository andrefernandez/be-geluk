import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import {
  cleanDigits,
  detectDocumentType,
  formatDocument,
  isValidCNPJ,
  isValidCPF,
  parseCreditHubPayload,
} from "@/lib/credithub";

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

async function getDocumentHistorySummary(digits: string) {
  const rows = await prisma.creditConsultation.findMany({
    where: { document: digits, status: "SUCCESS" },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      document: true,
      documentType: true,
      status: true,
      requestedBy: true,
      clientId: true,
      createdAt: true,
    },
  });
  return rows;
}

/**
 * GET /api/credito
 * - Sem parâmetros: lista histórico recente de consultas salvas no banco (sem gastar crédito).
 * - ?id=<consultationId>: carrega uma consulta específica salva no banco com dados estruturados.
 * - ?documento=<cpf|cnpj>: procura na base de dados primeiro (sem chamar CreditHub).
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

    if (id) {
      const record = await prisma.creditConsultation.findUnique({
        where: { id },
        include: {
          client: { select: { id: true, name: true, cnpj: true, status: true } },
        },
      });
      if (!record) {
        return NextResponse.json({ error: "Consulta não encontrada." }, { status: 404 });
      }
      const docType = (record.documentType === "CPF" ? "CPF" : "CNPJ") as "CPF" | "CNPJ";
      const structured = parseCreditHubPayload(record.response, record.document, docType);
      const history = await getDocumentHistorySummary(record.document);
      return NextResponse.json({
        success: true,
        fromDatabase: true,
        consultation: {
          id: record.id,
          document: record.document,
          documentFormatted: formatDocument(record.document),
          documentType: docType,
          provider: record.provider,
          status: record.status,
          requestedBy: record.requestedBy,
          clientId: record.clientId,
          client: record.client,
          createdAt: record.createdAt.toISOString(),
        },
        structured,
        history,
      });
    }

    if (rawDoc) {
      const digits = cleanDigits(rawDoc);
      const docType = detectDocumentType(digits);
      if (!docType) {
        return NextResponse.json(
          { error: "Documento inválido. Informe um CPF (11 dígitos) ou CNPJ (14 dígitos)." },
          { status: 400 }
        );
      }

      const latest = await prisma.creditConsultation.findFirst({
        where: { document: digits, status: "SUCCESS" },
        orderBy: { createdAt: "desc" },
        include: {
          client: { select: { id: true, name: true, cnpj: true, status: true } },
        },
      });

      if (!latest) {
        return NextResponse.json({
          success: true,
          foundInDb: false,
          document: digits,
          documentFormatted: formatDocument(digits),
          documentType: docType,
        });
      }

      const structured = parseCreditHubPayload(latest.response, latest.document, docType);
      const history = await getDocumentHistorySummary(digits);
      return NextResponse.json({
        success: true,
        foundInDb: true,
        fromDatabase: true,
        consultation: {
          id: latest.id,
          document: latest.document,
          documentFormatted: formatDocument(latest.document),
          documentType: docType,
          provider: latest.provider,
          status: latest.status,
          requestedBy: latest.requestedBy,
          clientId: latest.clientId,
          client: latest.client,
          createdAt: latest.createdAt.toISOString(),
        },
        structured,
        history,
      });
    }

    // Listagem recente (últimas 30 consultas bem-sucedidas)
    const recent = await prisma.creditConsultation.findMany({
      where: { status: "SUCCESS" },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        client: { select: { id: true, name: true } },
      },
    });

    const items = recent.map((r) => {
      const docType = (r.documentType === "CPF" ? "CPF" : "CNPJ") as "CPF" | "CNPJ";
      const parsed = parseCreditHubPayload(r.response, r.document, docType);
      return {
        id: r.id,
        document: r.document,
        documentFormatted: formatDocument(r.document),
        documentType: docType,
        nome: parsed.identificacao.nome,
        situacao: parsed.identificacao.situacao,
        protestos: parsed.indicadores.protestos.qtd,
        protestosValor: parsed.indicadores.protestos.valorTotal,
        dividas: parsed.indicadores.dividas.qtd,
        dividasValor: parsed.indicadores.dividas.valorTotal,
        ccf: parsed.indicadores.ccf.qtd,
        processos: parsed.indicadores.processos.totalEncontrados,
        liminar: parsed.indicadores.liminar.indiciosDeLiminar || parsed.indicadores.liminar.indicioPotencial,
        clientId: r.clientId,
        clientName: r.client?.name || null,
        requestedBy: r.requestedBy,
        createdAt: r.createdAt.toISOString(),
      };
    });

    return NextResponse.json({ success: true, items });
  } catch (error: any) {
    console.error("[API Credito GET Error]:", error);
    return NextResponse.json({ error: error?.message || "Erro ao consultar base de crédito." }, { status: 500 });
  }
}

/**
 * POST /api/credito
 * Body: { documento: string, forceRefresh?: boolean }
 * - Se forceRefresh = false (padrão): busca primeiro no banco Neon.
 *   - Se encontrar, retorna imediatamente da base (fromDatabase: true) SEM gastar crédito!
 *   - Se NÃO encontrar, consulta na CreditHub (Railway credithub-api), salva no banco e retorna.
 * - Se forceRefresh = true: força nova consulta ao vivo na CreditHub e salva nova versão no banco.
 */
export async function POST(request: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawDoc = String(body?.documento || "");
    const forceRefresh = Boolean(body?.forceRefresh);
    const digits = cleanDigits(rawDoc);
    const docType = detectDocumentType(digits);

    if (!docType) {
      return NextResponse.json(
        { error: "Documento inválido. Informe um CPF (11 dígitos) ou CNPJ (14 dígitos)." },
        { status: 400 }
      );
    }

    const valid = docType === "CPF" ? isValidCPF(digits) : isValidCNPJ(digits);
    if (!valid) {
      return NextResponse.json(
        { error: `${docType} inválido (dígitos verificadores não conferem).` },
        { status: 400 }
      );
    }

    // 1. Sempre checa a base de dados primeiro quando não for atualização forçada
    if (!forceRefresh) {
      const existing = await prisma.creditConsultation.findFirst({
        where: { document: digits, status: "SUCCESS" },
        orderBy: { createdAt: "desc" },
        include: {
          client: { select: { id: true, name: true, cnpj: true, status: true } },
        },
      });

      if (existing) {
        const structured = parseCreditHubPayload(existing.response, existing.document, docType);
        const history = await getDocumentHistorySummary(digits);
        return NextResponse.json({
          success: true,
          fromDatabase: true,
          refreshed: false,
          consultation: {
            id: existing.id,
            document: existing.document,
            documentFormatted: formatDocument(existing.document),
            documentType: docType,
            provider: existing.provider,
            status: existing.status,
            requestedBy: existing.requestedBy,
            clientId: existing.clientId,
            client: existing.client,
            createdAt: existing.createdAt.toISOString(),
          },
          structured,
          history,
        });
      }
    }

    // 2. Consulta ao vivo via credithub-api no Railway (que já persiste na tabela CreditConsultation no Neon)
    const requester = session.user?.email || session.user?.name || "admin-web";
    const upstreamUrl = `${CREDITHUB_API_URL}/consulta/${digits}?requestedBy=${encodeURIComponent(requester)}`;

    const upstreamRes = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        "x-api-key": GELUK_BOT_API_KEY,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    const upstreamJson = await upstreamRes.json().catch(() => null);

    if (!upstreamRes.ok || !upstreamJson?.success) {
      return NextResponse.json(
        {
          error: upstreamJson?.error || `Erro ao consultar CreditHub (HTTP ${upstreamRes.status}).`,
        },
        { status: upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502 }
      );
    }

    // Busca o registro salvo com relacionamento Client atualizado
    let clientRecord = null;
    if (upstreamJson.clientId) {
      clientRecord = await prisma.client.findUnique({
        where: { id: upstreamJson.clientId },
        select: { id: true, name: true, cnpj: true, status: true },
      });
    }

    const structured = parseCreditHubPayload(upstreamJson.data, digits, docType);
    const history = await getDocumentHistorySummary(digits);

    return NextResponse.json({
      success: true,
      fromDatabase: false,
      refreshed: forceRefresh,
      consultation: {
        id: upstreamJson.consultationId,
        document: digits,
        documentFormatted: formatDocument(digits),
        documentType: docType,
        provider: "CREDITHUB",
        status: "SUCCESS",
        requestedBy: requester,
        clientId: upstreamJson.clientId || null,
        client: clientRecord,
        createdAt: upstreamJson.consultedAt || new Date().toISOString(),
      },
      structured,
      history,
    });
  } catch (error: any) {
    console.error("[API Credito POST Error]:", error);
    return NextResponse.json({ error: error?.message || "Erro ao realizar consulta de crédito." }, { status: 500 });
  }
}
