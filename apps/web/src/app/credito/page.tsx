import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "../api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { formatDocument, parseCreditHubPayload } from "@/lib/credithub";
import CreditoView from "./CreditoView";

export const dynamic = "force-dynamic";

export default async function CreditoPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  const userRole = (session.user as any)?.role;
  if (userRole === "INVESTOR" || userRole === "CONTADOR") {
    redirect("/");
  }

  const recentRecords = await prisma.creditConsultation.findMany({
    where: { status: "SUCCESS" },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      client: { select: { id: true, name: true } },
    },
  });

  const initialHistory = recentRecords.map((r) => {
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

  return (
    <div className="container-full responsive-p" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="responsive-header-flex" style={{ marginBottom: "2rem" }}>
        <div>
          <h1 className="text-gradient" style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "-0.02em" }}>
            Crédito
          </h1>
          <p style={{ color: "var(--text-secondary)", marginTop: "0.25rem", fontSize: "0.9rem" }}>
            Consultas cadastrais e de risco via CreditHub (CNPJ e CPF) com histórico inteligente na base Geluk
          </p>
        </div>
      </header>

      <CreditoView initialHistory={initialHistory} />
    </div>
  );
}
