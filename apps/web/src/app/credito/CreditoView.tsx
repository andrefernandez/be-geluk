"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Clock,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Building2,
  User,
  Scale,
  FileWarning,
  Users,
  MapPin,
  Phone,
  Mail,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  FileDown,
} from "lucide-react";
import type { StructuredCreditReport } from "@/lib/credithub";

interface RecentHistoryItem {
  id: string;
  document: string;
  documentFormatted: string;
  documentType: "CPF" | "CNPJ";
  nome: string;
  situacao: string;
  protestos: number;
  protestosValor?: number;
  dividas: number;
  dividasValor?: number;
  ccf: number;
  processos: number;
  liminar: boolean;
  clientId: string | null;
  clientName: string | null;
  requestedBy: string | null;
  createdAt: string;
}

interface ConsultationMeta {
  id: string;
  document: string;
  documentFormatted: string;
  documentType: "CPF" | "CNPJ";
  provider: string;
  status: string;
  requestedBy: string | null;
  clientId: string | null;
  client: { id: string; name: string; cnpj: string | null; status: string } | null;
  createdAt: string;
}

interface DocumentVersionItem {
  id: string;
  createdAt: string;
  requestedBy: string | null;
}

function formatMoney(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function maskCpfCnpj(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export default function CreditoView({ initialHistory }: { initialHistory: RecentHistoryItem[] }) {
  const [inputDoc, setInputDoc] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [fromDatabase, setFromDatabase] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);
  const [consultation, setConsultation] = useState<ConsultationMeta | null>(null);
  const [report, setReport] = useState<StructuredCreditReport | null>(null);
  const [docVersions, setDocVersions] = useState<DocumentVersionItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<RecentHistoryItem[]>(initialHistory);

  const [poloFilter, setPoloFilter] = useState<"ALL" | "PASSIVO" | "ATIVO">("ALL");
  const [processoSearch, setProcessoSearch] = useState("");
  const [expandedProc, setExpandedProc] = useState<string | null>(null);
  const [showAllProcessos, setShowAllProcessos] = useState(false);

  async function refreshRecentList() {
    try {
      const res = await fetch("/api/credito", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.items)) setRecentHistory(json.items);
      }
    } catch (_) {}
  }

  async function handleDownloadPdf(consultationId: string, docDigits: string) {
    setError(null);
    setDownloadingPdfId(consultationId);
    try {
      const res = await fetch(`/api/credito/pdf?id=${encodeURIComponent(consultationId)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        setError(errJson?.error || "Não foi possível gerar o PDF.");
        return;
      }
      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") || "";
      const match = disp.match(/filename="?([^"]+)"?/i);
      const fileName = match?.[1] || `Geluk_Credito_${docDigits}.pdf`;

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err: any) {
      setError(err?.message || "Erro ao baixar PDF.");
    } finally {
      setDownloadingPdfId(null);
    }
  }

  async function runConsultation(docValue: string, forceRefresh = false) {
    const clean = docValue.replace(/\D/g, "");
    if (clean.length !== 11 && clean.length !== 14) {
      setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      return;
    }

    setError(null);
    setJustRefreshed(false);
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch("/api/credito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documento: clean, forceRefresh }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Não foi possível realizar a consulta.");
        return;
      }

      setInputDoc(maskCpfCnpj(clean));
      setFromDatabase(Boolean(json.fromDatabase));
      setJustRefreshed(!json.fromDatabase);
      setConsultation(json.consultation);
      setReport(json.structured);
      setDocVersions(Array.isArray(json.history) ? json.history : []);
      setExpandedProc(null);
      setShowAllProcessos(false);
      setPoloFilter("ALL");
      setProcessoSearch("");

      if (!json.fromDatabase) {
        refreshRecentList();
      }
    } catch (err: any) {
      setError(err?.message || "Erro de rede ao consultar.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadSavedById(id: string) {
    setError(null);
    setLoading(true);
    setJustRefreshed(false);
    try {
      const res = await fetch(`/api/credito?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Erro ao carregar consulta salva.");
        return;
      }
      setInputDoc(maskCpfCnpj(json.consultation.document));
      setFromDatabase(true);
      setConsultation(json.consultation);
      setReport(json.structured);
      setDocVersions(Array.isArray(json.history) ? json.history : []);
      setExpandedProc(null);
      setShowAllProcessos(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(err?.message || "Erro ao carregar consulta.");
    } finally {
      setLoading(false);
    }
  }

  const filteredProcessos = useMemo(() => {
    if (!report) return [];
    return report.indicadores.processos.lista.filter((p) => {
      if (poloFilter === "PASSIVO" && !p.poloConsultado.toUpperCase().includes("PASSIVO")) return false;
      if (poloFilter === "ATIVO" && !p.poloConsultado.toUpperCase().includes("ATIVO")) return false;
      if (processoSearch.trim()) {
        const q = processoSearch.trim().toLowerCase();
        const hay = `${p.numero} ${p.tribunal} ${p.classe} ${p.assunto} ${p.ultimoMovimentoDescricao} ${p.partes.map((x) => x.nome).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report, poloFilter, processoSearch]);

  const visibleProcessos = showAllProcessos ? filteredProcessos : filteredProcessos.slice(0, 8);

  const situacaoAtiva = report?.identificacao.situacao?.toUpperCase().includes("ATIV") || report?.identificacao.situacao?.toUpperCase().includes("REGULAR");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      {/* Barra de Busca Principal */}
      <section className="glass-panel" style={{ padding: "1.5rem" }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runConsultation(inputDoc, false);
          }}
          style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}
        >
          <div style={{ position: "relative", flex: "1 1 300px" }}>
            <Search
              size={18}
              style={{
                position: "absolute",
                left: "0.9rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-tertiary)",
              }}
            />
            <input
              type="text"
              value={inputDoc}
              onChange={(e) => setInputDoc(maskCpfCnpj(e.target.value))}
              placeholder="Digite o CNPJ ou CPF (ex: 41.515.095/0001-63 ou 000.000.000-00)"
              className="glass-input"
              style={{ paddingLeft: "2.65rem", fontSize: "0.95rem", fontWeight: 500 }}
              disabled={loading || refreshing}
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading || refreshing}
            style={{ minWidth: "165px", height: "44px" }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="spin-icon" /> Consultando...
              </>
            ) : (
              <>
                <Search size={16} /> Consultar
              </>
            )}
          </button>
        </form>

        <p style={{ marginTop: "0.65rem", fontSize: "0.78rem", color: "var(--text-tertiary)" }}>
          Primeiro buscamos automaticamente na base de dados Geluk para evitar consumo desnecessário de créditos. Se já existir consulta salva, você escolhe se deseja atualizar na CreditHub.
        </p>

        {error && (
          <div
            style={{
              marginTop: "1rem",
              padding: "0.85rem 1rem",
              borderRadius: "var(--radius-sm)",
              background: "rgba(225, 29, 72, 0.08)",
              border: "1px solid rgba(225, 29, 72, 0.25)",
              color: "var(--accent-red)",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Resultado Estruturado */}
      {report && consultation && (
        <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Banner de Origem (Base de Dados com Botão Atualizar vs Atualizado Agora) */}
          {fromDatabase ? (
            <div
              style={{
                padding: "1rem 1.25rem",
                borderRadius: "var(--radius-md)",
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div
                  style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "50%",
                    background: "#e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Clock size={18} color="#0f172a" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--text-primary)" }}>
                    Registro já salvo na sua base de dados
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    Última consulta realizada em <strong>{formatDateTimeBR(consultation.createdAt)}</strong>
                    {consultation.requestedBy ? ` (por ${consultation.requestedBy})` : ""}. Deseja consultar novamente na CreditHub para atualizar?
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                {docVersions.length > 1 && (
                  <select
                    className="glass-input"
                    style={{ width: "auto", padding: "0.5rem 0.75rem", fontSize: "0.78rem" }}
                    value={consultation.id}
                    onChange={(e) => loadSavedById(e.target.value)}
                  >
                    {docVersions.map((v, idx) => (
                      <option key={v.id} value={v.id}>
                        {idx === 0 ? "Mais recente: " : "Histórico: "}
                        {formatDateTimeBR(v.createdAt)}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => runConsultation(consultation.document, true)}
                  disabled={refreshing}
                  className="btn-primary"
                  style={{ padding: "0.65rem 1.15rem" }}
                >
                  {refreshing ? (
                    <>
                      <Loader2 size={15} className="spin-icon" /> Atualizando...
                    </>
                  ) : (
                    <>
                      <RefreshCw size={15} /> Atualizar consulta
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                padding: "0.9rem 1.25rem",
                borderRadius: "var(--radius-md)",
                background: "rgba(16, 185, 129, 0.08)",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "#047857", fontSize: "0.86rem", fontWeight: 600 }}>
                <CheckCircle2 size={18} />
                <span>
                  {justRefreshed
                    ? `Consulta ao vivo realizada na CreditHub e salva no banco em ${formatDateTimeBR(consultation.createdAt)}.`
                    : `Dados atualizados em ${formatDateTimeBR(consultation.createdAt)}.`}
                </span>
              </div>
            </div>
          )}

          {/* Cabeçalho Principal do Documento */}
          <section className="glass-panel" style={{ padding: "1.75rem" }}>
            <div className="flex-between" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "1rem", alignItems: "flex-start" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--bg-tertiary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {report.documentType === "CNPJ" ? <Building2 size={24} /> : <User size={24} />}
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                    <h2 style={{ fontSize: "1.35rem", fontWeight: 800, color: "var(--text-primary)" }}>
                      {report.identificacao.nome}
                    </h2>
                    <span
                      style={{
                        padding: "0.2rem 0.65rem",
                        borderRadius: "999px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        background: situacaoAtiva ? "rgba(16, 185, 129, 0.12)" : "rgba(225, 29, 72, 0.12)",
                        color: situacaoAtiva ? "#059669" : "var(--accent-red)",
                      }}
                    >
                      {report.identificacao.situacao}
                    </span>
                    <span
                      style={{
                        padding: "0.2rem 0.6rem",
                        borderRadius: "999px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        background: "var(--bg-tertiary)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {report.documentType}
                    </span>
                  </div>

                  {report.identificacao.nomeFantasia && (
                    <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginTop: "0.15rem" }}>
                      Fantasia: <strong>{report.identificacao.nomeFantasia}</strong>
                    </p>
                  )}

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "1rem",
                      marginTop: "0.5rem",
                      fontSize: "0.84rem",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>
                      <strong>{report.documentType}:</strong> {report.documentFormatted}
                    </span>
                    {report.identificacao.dataAberturaOuNascimento && (
                      <span>
                        <strong>{report.documentType === "CNPJ" ? "Abertura:" : "Nascimento:"}</strong>{" "}
                        {report.identificacao.dataAberturaOuNascimento}
                        {report.identificacao.idade ? ` (${report.identificacao.idade} anos)` : ""}
                      </span>
                    )}
                    {report.identificacao.capitalSocial !== null && (
                      <span>
                        <strong>Capital Social:</strong> {formatMoney(report.identificacao.capitalSocial)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(consultation.id, consultation.document)}
                  disabled={downloadingPdfId === consultation.id}
                  className="btn-primary"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", padding: "0.6rem 1.05rem" }}
                >
                  {downloadingPdfId === consultation.id ? (
                    <>
                      <Loader2 size={14} className="spin-icon" /> Gerando PDF...
                    </>
                  ) : (
                    <>
                      <FileDown size={15} /> Salvar em PDF
                    </>
                  )}
                </button>

                {consultation.client && (
                  <Link
                    href={`/clientes/${consultation.client.id}`}
                    className="btn-secondary"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", padding: "0.55rem 0.95rem" }}
                  >
                    <ExternalLink size={14} /> Ver Cedente ({consultation.client.name})
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Cards de Indicadores de Crédito & Risco */}
          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "1rem",
            }}
          >
            <KpiRiskCard
              title="Protestos"
              value={String(report.indicadores.protestos.qtd)}
              subtitle={
                report.indicadores.protestos.qtd === 0
                  ? "Nenhum protesto encontrado"
                  : report.indicadores.protestos.valorTotal > 0
                    ? `Total: ${formatMoney(report.indicadores.protestos.valorTotal)} • ${report.indicadores.protestos.cartorios.length} cartório(s)`
                    : `Valor não divulgado pelo cartório • ${report.indicadores.protestos.cartorios.length} cartório(s)`
              }
              status={report.indicadores.protestos.qtd > 0 ? "danger" : "ok"}
              icon={<FileWarning size={18} />}
            />

            <KpiRiskCard
              title="Dívidas / Pendências"
              value={String(report.indicadores.dividas.qtd)}
              subtitle={
                report.indicadores.dividas.qtd === 0
                  ? "Total: R$ 0,00"
                  : `Total: ${formatMoney(report.indicadores.dividas.valorTotal)}`
              }
              status={report.indicadores.dividas.qtd > 0 ? "danger" : "ok"}
              icon={<AlertTriangle size={18} />}
            />

            <KpiRiskCard
              title="CCF (Cheques s/ Fundo)"
              value={String(report.indicadores.ccf.qtd)}
              subtitle={report.indicadores.ccf.qtd === 0 ? "Sem ocorrências no Bacen" : `${report.indicadores.ccf.bancos.length} banco(s)`}
              status={report.indicadores.ccf.qtd > 0 ? "danger" : "ok"}
              icon={<ShieldCheck size={18} />}
            />

            <KpiRiskCard
              title="Processos Judiciais"
              value={String(report.indicadores.processos.totalEncontrados)}
              subtitle={`${report.indicadores.processos.ocorrenciasConsideradas} considerados • ${report.indicadores.processos.arquivadosDefinitivamente} arquivados`}
              status={
                report.indicadores.processos.ocorrenciasConsideradas > 0
                  ? "warn"
                  : report.indicadores.processos.totalEncontrados > 0
                    ? "neutral"
                    : "ok"
              }
              icon={<Scale size={18} />}
            />

            <KpiRiskCard
              title="Indícios de Liminar"
              value={report.indicadores.liminar.indiciosDeLiminar || report.indicadores.liminar.indicioPotencial ? "ALERTA" : "Sem indício"}
              subtitle={
                report.indicadores.liminar.indiciosDeLiminar
                  ? "Indício detectado"
                  : report.indicadores.liminar.indicioPotencial
                    ? "Indício potencial"
                    : "Nenhuma liminar identificada"
              }
              status={
                report.indicadores.liminar.indiciosDeLiminar
                  ? "danger"
                  : report.indicadores.liminar.indicioPotencial
                    ? "warn"
                    : "ok"
              }
              icon={<ShieldAlert size={18} />}
            />
          </section>

          {/* Parecer de Liminar (quando disponível) */}
          {report.indicadores.liminar.reason && (
            <section
              className="glass-panel"
              style={{
                padding: "1rem 1.25rem",
                background:
                  report.indicadores.liminar.indiciosDeLiminar || report.indicadores.liminar.indicioPotencial
                    ? "rgba(217, 119, 6, 0.06)"
                    : "var(--card-bg)",
              }}
            >
              <div style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: "0.35rem" }}>
                Análise de Liminar (Serasa × CENPROT × Processos)
              </div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{report.indicadores.liminar.reason}</p>
            </section>
          )}

          {/* Grid: Dados Cadastrais + Contato */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "1.25rem" }}>
            <section className="glass-panel" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Dados Cadastrais
              </h3>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", fontSize: "0.84rem" }}>
                <InfoField label="Situação RFB" value={report.identificacao.situacao} />
                <InfoField label="Data da Situação" value={report.identificacao.dataSituacao || "—"} />
                {report.documentType === "CNPJ" ? (
                  <>
                    <InfoField label="Porte" value={report.identificacao.porte || "—"} />
                    <InfoField label="Tipo" value={report.identificacao.tipoEmpresa || "—"} />
                    <InfoField label="Natureza Jurídica" value={report.identificacao.naturezaJuridica || "—"} span2 />
                    <InfoField label="Capital Social" value={formatMoney(report.identificacao.capitalSocial)} />
                    <InfoField label="Regime Tributário" value={report.identificacao.regimeTributario || "—"} />
                  </>
                ) : (
                  <>
                    <InfoField label="Nome da Mãe" value={report.identificacao.nomeMae || "—"} span2 />
                    <InfoField label="Sexo" value={report.identificacao.sexo || "—"} />
                    <InfoField label="Data Nascimento" value={report.identificacao.dataAberturaOuNascimento || "—"} />
                  </>
                )}
              </div>

              {report.identificacao.cnaePrincipal && (
                <div style={{ paddingTop: "0.75rem", borderTop: "1px solid var(--card-border)" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)" }}>
                    CNAE Principal
                  </div>
                  <div style={{ fontSize: "0.84rem", fontWeight: 600, marginTop: "0.2rem" }}>
                    {report.identificacao.cnaePrincipal.codigo ? `${report.identificacao.cnaePrincipal.codigo} — ` : ""}
                    {report.identificacao.cnaePrincipal.descricao}
                  </div>
                </div>
              )}

              {report.identificacao.cnaesSecundarios.length > 0 && (
                <div style={{ paddingTop: "0.5rem" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: "0.3rem" }}>
                    CNAEs Secundários ({report.identificacao.cnaesSecundarios.length})
                  </div>
                  <ul style={{ paddingLeft: "1.1rem", fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                    {report.identificacao.cnaesSecundarios.map((c, i) => (
                      <li key={i}>
                        {c.codigo ? <strong>{c.codigo}</strong> : null} {c.codigo ? "— " : ""}
                        {c.descricao}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Contato & Endereços */}
            <section className="glass-panel" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Endereços e Contatos
              </h3>

              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.74rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: "0.35rem" }}>
                  <MapPin size={14} /> Endereços
                </div>
                {report.contato.enderecos.length === 0 ? (
                  <p style={{ fontSize: "0.84rem", color: "var(--text-tertiary)" }}>Nenhum endereço informado.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                    {report.contato.enderecos.map((end, idx) => (
                      <div key={idx} style={{ fontSize: "0.84rem", color: "var(--text-secondary)", padding: "0.55rem 0.75rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-xs)", border: "1px solid var(--card-border)" }}>
                        {end.formatado}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.74rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: "0.35rem" }}>
                  <Phone size={14} /> Telefones
                </div>
                {report.contato.telefones.length === 0 ? (
                  <p style={{ fontSize: "0.84rem", color: "var(--text-tertiary)" }}>Nenhum telefone informado.</p>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                    {report.contato.telefones.map((tel, idx) => (
                      <span key={idx} style={{ fontSize: "0.82rem", padding: "0.3rem 0.65rem", background: "var(--bg-tertiary)", borderRadius: "var(--radius-xs)", fontWeight: 600 }}>
                        {tel}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.74rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: "0.35rem" }}>
                  <Mail size={14} /> E-mails
                </div>
                {report.contato.emails.length === 0 ? (
                  <p style={{ fontSize: "0.84rem", color: "var(--text-tertiary)" }}>Nenhum e-mail informado.</p>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                    {report.contato.emails.map((em, idx) => (
                      <span key={idx} style={{ fontSize: "0.82rem", padding: "0.3rem 0.65rem", background: "var(--bg-tertiary)", borderRadius: "var(--radius-xs)", fontWeight: 600 }}>
                        {em}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ marginTop: "auto", paddingTop: "0.75rem", borderTop: "1px solid var(--card-border)", fontSize: "0.78rem", color: "var(--text-tertiary)" }}>
                Passagens registradas no bureau: <strong>{report.historicoConsultasCount}</strong>
              </div>
            </section>
          </div>

          {/* Quadro Societário (QSA) */}
          {report.socios.length > 0 && (
            <section className="glass-panel" style={{ padding: "1.5rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <Users size={18} />
                <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Quadro Societário ({report.socios.length})
                </h3>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left" }}>Nome</th>
                      <th style={{ textAlign: "left" }}>Documento</th>
                      <th style={{ textAlign: "left" }}>Qualificação</th>
                      <th style={{ textAlign: "left" }}>Entrada</th>
                      <th style={{ textAlign: "right" }}>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.socios.map((s, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{s.nome}</td>
                        <td>{s.documentoFormatado || "—"}</td>
                        <td>{s.qualificacao}</td>
                        <td>{s.dataEntrada || "—"}</td>
                        <td style={{ textAlign: "right" }}>
                          {s.documento && (s.documento.length === 11 || s.documento.length === 14) ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: "0.35rem 0.7rem", fontSize: "0.7rem" }}
                              onClick={() => runConsultation(s.documento, false)}
                              disabled={loading || refreshing}
                            >
                              Consultar {s.documento.length === 11 ? "CPF" : "CNPJ"}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Participações em Empresas (especialmente útil para CPF) */}
          {report.participacoes.length > 0 && (
            <section className="glass-panel" style={{ padding: "1.5rem" }}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: "1rem" }}>
                Participações em Empresas ({report.participacoes.length})
              </h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left" }}>Empresa</th>
                      <th style={{ textAlign: "left" }}>CNPJ</th>
                      <th style={{ textAlign: "left" }}>Qualificação</th>
                      <th style={{ textAlign: "left" }}>Situação</th>
                      <th style={{ textAlign: "right" }}>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.participacoes.map((p, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{p.razaoSocial}</td>
                        <td>{p.cnpjFormatado || "—"}</td>
                        <td>{p.qualificacao || "—"}</td>
                        <td>{p.situacao || "—"}</td>
                        <td style={{ textAlign: "right" }}>
                          {p.cnpj.length === 14 ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: "0.35rem 0.7rem", fontSize: "0.7rem" }}
                              onClick={() => runConsultation(p.cnpj, false)}
                              disabled={loading || refreshing}
                            >
                              Consultar CNPJ
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Detalhes de Protestos, Dívidas e CCF (quando existirem) */}
          {(report.indicadores.protestos.cartorios.length > 0 ||
            report.indicadores.protestos.qtd > 0 ||
            report.indicadores.dividas.lista.length > 0 ||
            report.indicadores.dividas.qtd > 0 ||
            report.indicadores.ccf.bancos.length > 0 ||
            report.indicadores.ccf.qtd > 0) && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {/* Protestos */}
              {(report.indicadores.protestos.cartorios.length > 0 || report.indicadores.protestos.qtd > 0) && (
                <section className="glass-panel" style={{ padding: "1.5rem", borderColor: "rgba(225, 29, 72, 0.3)" }}>
                  <div className="flex-between" style={{ flexWrap: "wrap", marginBottom: "1rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <FileWarning size={18} color="var(--accent-red)" />
                      <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", color: "var(--accent-red)" }}>
                        Detalhamento de Protestos ({report.indicadores.protestos.qtd})
                      </h3>
                    </div>
                    <div
                      style={{
                        padding: "0.35rem 0.85rem",
                        borderRadius: "var(--radius-sm)",
                        background: "rgba(225, 29, 72, 0.1)",
                        color: "var(--accent-red)",
                        fontWeight: 800,
                        fontSize: "0.9rem",
                      }}
                    >
                      {report.indicadores.protestos.valorTotal > 0
                        ? `Valor Total: ${formatMoney(report.indicadores.protestos.valorTotal)}`
                        : "Valor não divulgado pelo cartório"}
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    {report.indicadores.protestos.cartorios.map((c, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "1rem",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid rgba(225, 29, 72, 0.22)",
                          background: "rgba(225, 29, 72, 0.02)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.75rem",
                        }}
                      >
                        <div className="flex-between" style={{ flexWrap: "wrap" }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "var(--text-primary)" }}>{c.cartorio}</div>
                            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "0.15rem" }}>
                              {[
                                [c.cidade, c.uf].filter(Boolean).join("/"),
                                c.endereco,
                                c.bairro,
                                c.telefone ? `Tel: ${c.telefone}` : "",
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </div>
                          </div>
                          <div style={{ textAlign: "right", fontSize: "0.82rem" }}>
                            <div style={{ fontWeight: 800, color: "var(--accent-red)" }}>
                              {c.quantidade} protesto{c.quantidade !== 1 ? "s" : ""} •{" "}
                              {c.valorTotal > 0 ? formatMoney(c.valorTotal) : "Valor não divulgado"}
                            </div>
                          </div>
                        </div>

                        {c.itens.length === 0 && (
                          <div style={{ fontSize: "0.78rem", color: "var(--text-tertiary)", fontStyle: "italic" }}>
                            Este cartório ({c.uf || "UF"}) não divulga os valores individuais dos títulos na consulta CENPROT simples.
                          </div>
                        )}

                        {c.itens.length > 0 && (
                          <div style={{ overflowX: "auto", background: "#ffffff", borderRadius: "var(--radius-xs)", border: "1px solid var(--card-border)" }}>
                            <table style={{ width: "100%", borderCollapse: "collapse" }}>
                              <thead>
                                <tr>
                                  <th style={{ textAlign: "left", width: "50px" }}>#</th>
                                  <th style={{ textAlign: "right" }}>Valor Protestado</th>
                                  <th style={{ textAlign: "left" }}>Data</th>
                                  <th style={{ textAlign: "left" }}>Cedente / Apresentante</th>
                                  <th style={{ textAlign: "right" }}>Custas</th>
                                  <th style={{ textAlign: "center" }}>Anuência</th>
                                </tr>
                              </thead>
                              <tbody>
                                {c.itens.map((it, i) => (
                                  <tr key={i}>
                                    <td style={{ fontWeight: 700 }}>{i + 1}</td>
                                    <td style={{ textAlign: "right", fontWeight: 800, color: "var(--accent-red)", whiteSpace: "nowrap" }}>
                                      {formatMoney(it.valor)}
                                    </td>
                                    <td>{it.data || "—"}</td>
                                    <td>{[it.cedente, it.apresentante].filter(Boolean).join(" / ") || "Não informado"}</td>
                                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                      {it.custas && it.custas > 0 ? formatMoney(it.custas) : "—"}
                                    </td>
                                    <td style={{ textAlign: "center" }}>{it.temAnuencia ? "Sim" : "Não"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Dívidas Públicas / Pendências */}
              {(report.indicadores.dividas.lista.length > 0 || report.indicadores.dividas.qtd > 0) && (
                <section className="glass-panel" style={{ padding: "1.5rem", borderColor: "rgba(225, 29, 72, 0.3)" }}>
                  <div className="flex-between" style={{ flexWrap: "wrap", marginBottom: "1rem" }}>
                    <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", color: "var(--accent-red)" }}>
                      Dívidas / Pendências ({report.indicadores.dividas.qtd})
                    </h3>
                    <div
                      style={{
                        padding: "0.35rem 0.85rem",
                        borderRadius: "var(--radius-sm)",
                        background: "rgba(225, 29, 72, 0.1)",
                        color: "var(--accent-red)",
                        fontWeight: 800,
                        fontSize: "0.9rem",
                      }}
                    >
                      Valor Total: {formatMoney(report.indicadores.dividas.valorTotal)}
                    </div>
                  </div>
                  {report.indicadores.dividas.lista.length > 0 && (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: "left" }}>Credor / Origem</th>
                            <th style={{ textAlign: "right" }}>Valor</th>
                            <th style={{ textAlign: "left" }}>Data</th>
                            <th style={{ textAlign: "left" }}>Detalhes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.indicadores.dividas.lista.map((dv, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                                {dv.credor} {dv.origem ? `(${dv.origem})` : ""}
                              </td>
                              <td style={{ textAlign: "right", fontWeight: 800, color: "var(--accent-red)", whiteSpace: "nowrap" }}>
                                {dv.valor !== null ? formatMoney(dv.valor) : "—"}
                              </td>
                              <td>{dv.data || "—"}</td>
                              <td>{dv.detalhe || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* CCF (Cheques sem Fundo) */}
              {(report.indicadores.ccf.bancos.length > 0 || report.indicadores.ccf.qtd > 0) && (
                <section className="glass-panel" style={{ padding: "1.5rem", borderColor: "rgba(225, 29, 72, 0.3)" }}>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", color: "var(--accent-red)", marginBottom: "0.85rem" }}>
                    CCF — Cheques sem Fundo ({report.indicadores.ccf.qtd} registro{report.indicadores.ccf.qtd !== 1 ? "s" : ""})
                  </h3>
                  {report.indicadores.ccf.bancos.length > 0 && (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: "left" }}>Banco</th>
                            <th style={{ textAlign: "left" }}>Agência</th>
                            <th style={{ textAlign: "center" }}>Quantidade</th>
                            <th style={{ textAlign: "left" }}>Última Ocorrência</th>
                            <th style={{ textAlign: "left" }}>Detalhes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.indicadores.ccf.bancos.map((b, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{b.banco}</td>
                              <td>{b.agencia || "—"}</td>
                              <td style={{ textAlign: "center", fontWeight: 800, color: "var(--accent-red)" }}>{b.quantidade}</td>
                              <td>{b.dataUltimaOcorrencia || "—"}</td>
                              <td>{b.detalhe || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* Processos Judiciais */}
          <section className="glass-panel" style={{ padding: "1.5rem" }}>
            <div className="flex-between" style={{ flexWrap: "wrap", marginBottom: "1rem" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Scale size={18} />
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Processos Judiciais ({report.indicadores.processos.totalEncontrados})
                  </h3>
                </div>
                <p style={{ fontSize: "0.8rem", color: "var(--text-tertiary)", marginTop: "0.2rem" }}>
                  {report.indicadores.processos.ocorrenciasConsideradas} considerados •{" "}
                  {report.indicadores.processos.arquivadosDefinitivamente} arquivados definitivamente •{" "}
                  {report.indicadores.processos.suspensos} suspensos
                </p>
              </div>

              {report.indicadores.processos.lista.length > 0 && (
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    type="text"
                    value={processoSearch}
                    onChange={(e) => setProcessoSearch(e.target.value)}
                    placeholder="Filtrar processo, assunto, parte..."
                    className="glass-input"
                    style={{ width: "220px", padding: "0.45rem 0.75rem", fontSize: "0.8rem" }}
                  />
                  {(["ALL", "PASSIVO", "ATIVO"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPoloFilter(p)}
                      style={{
                        padding: "0.45rem 0.75rem",
                        borderRadius: "var(--radius-xs)",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        border: "1px solid var(--card-border)",
                        background: poloFilter === p ? "#000000" : "#ffffff",
                        color: poloFilter === p ? "#ffffff" : "var(--text-secondary)",
                      }}
                    >
                      {p === "ALL" ? "Todos" : p === "PASSIVO" ? "Polo Passivo (Réu)" : "Polo Ativo (Autor)"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredProcessos.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: "var(--text-tertiary)" }}>
                Nenhum processo encontrado com o filtro atual.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                {visibleProcessos.map((proc) => {
                  const isExpanded = expandedProc === proc.numero;
                  const isPassivo = proc.poloConsultado.toUpperCase().includes("PASSIVO");
                  return (
                    <div
                      key={proc.numero}
                      style={{
                        border: "1px solid var(--card-border)",
                        borderRadius: "var(--radius-sm)",
                        background: "var(--bg-secondary)",
                        overflow: "hidden",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedProc(isExpanded ? null : proc.numero)}
                        style={{
                          width: "100%",
                          padding: "0.85rem 1rem",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "0.75rem",
                          textAlign: "left",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "0.86rem", color: "var(--text-primary)" }}>{proc.numero}</strong>
                            {proc.tribunal && (
                              <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "0.1rem 0.45rem", borderRadius: "4px", background: "#e4e4e7", color: "#27272a" }}>
                                {proc.tribunal}
                              </span>
                            )}
                            <span
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                padding: "0.1rem 0.45rem",
                                borderRadius: "4px",
                                background: isPassivo ? "rgba(225,29,72,0.1)" : "rgba(16,185,129,0.1)",
                                color: isPassivo ? "var(--accent-red)" : "#059669",
                              }}
                            >
                              {proc.poloConsultado}
                            </span>
                            {proc.valorAcao !== null && (
                              <span style={{ fontSize: "0.76rem", fontWeight: 700, color: "var(--text-primary)" }}>
                                {formatMoney(proc.valorAcao)}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                            {[proc.classe, proc.assunto].filter(Boolean).join(" • ") || "Sem assunto detalhado"}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-tertiary)", flexShrink: 0 }}>
                          <span style={{ fontSize: "0.75rem" }}>{formatShortDate(proc.dataAjuizamento)}</span>
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </button>

                      {isExpanded && (
                        <div style={{ padding: "0.85rem 1rem", borderTop: "1px solid var(--card-border)", background: "#ffffff", fontSize: "0.82rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                          <div>
                            <strong>Tribunal / Grau:</strong> {[proc.tribunalNome || proc.tribunal, proc.grau].filter(Boolean).join(" — ") || "—"}
                          </div>
                          {proc.situacao && (
                            <div>
                              <strong>Situação:</strong> {proc.situacao}
                            </div>
                          )}
                          {proc.ultimoMovimentoDescricao && (
                            <div>
                              <strong>Último Movimento ({formatShortDate(proc.ultimoMovimentoData)}):</strong> {proc.ultimoMovimentoDescricao}
                            </div>
                          )}
                          {proc.partes.length > 0 && (
                            <div>
                              <strong>Partes:</strong>
                              <ul style={{ marginTop: "0.25rem", paddingLeft: "1.1rem", display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                                {proc.partes.map((pt, idx) => (
                                  <li key={idx}>
                                    <span style={{ fontWeight: 600 }}>{pt.tipo || pt.polo}:</span> {pt.nome}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredProcessos.length > 8 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ alignSelf: "center", marginTop: "0.5rem" }}
                    onClick={() => setShowAllProcessos(!showAllProcessos)}
                  >
                    {showAllProcessos ? "Mostrar menos" : `Ver todos os ${filteredProcessos.length} processos`}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Histórico Recente de Consultas na Base */}
      <section className="glass-panel" style={{ padding: "1.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <History size={18} />
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Consultas Recentes na Base ({recentHistory.length})
            </h3>
          </div>
          <span style={{ fontSize: "0.78rem", color: "var(--text-tertiary)" }}>
            Clique em qualquer item para visualizar sem gastar créditos
          </span>
        </div>

        {recentHistory.length === 0 ? (
          <p style={{ fontSize: "0.86rem", color: "var(--text-tertiary)" }}>
            Nenhuma consulta registrada ainda. Digite um CNPJ ou CPF acima para iniciar.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Razão Social / Nome</th>
                  <th style={{ textAlign: "left" }}>Documento</th>
                  <th style={{ textAlign: "left" }}>Situação</th>
                  <th style={{ textAlign: "center" }}>Protestos</th>
                  <th style={{ textAlign: "center" }}>Dívidas</th>
                  <th style={{ textAlign: "center" }}>Processos</th>
                  <th style={{ textAlign: "left" }}>Consultado em</th>
                  <th style={{ textAlign: "right" }}>Abrir</th>
                </tr>
              </thead>
              <tbody>
                {recentHistory.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => loadSavedById(item.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{item.nome}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{item.documentFormatted}</td>
                    <td>
                      <span
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          padding: "0.15rem 0.5rem",
                          borderRadius: "999px",
                          background: item.situacao.toUpperCase().includes("ATIV") || item.situacao.toUpperCase().includes("REGULAR")
                            ? "rgba(16,185,129,0.12)"
                            : "rgba(225,29,72,0.12)",
                          color: item.situacao.toUpperCase().includes("ATIV") || item.situacao.toUpperCase().includes("REGULAR")
                            ? "#059669"
                            : "var(--accent-red)",
                        }}
                      >
                        {item.situacao}
                      </span>
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 700, color: item.protestos > 0 ? "var(--accent-red)" : "#059669", whiteSpace: "nowrap" }}>
                      {item.protestos > 0 && item.protestosValor
                        ? `${item.protestos} (${formatMoney(item.protestosValor)})`
                        : item.protestos}
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 700, color: item.dividas > 0 ? "var(--accent-red)" : "#059669", whiteSpace: "nowrap" }}>
                      {item.dividas > 0 && item.dividasValor
                        ? `${item.dividas} (${formatMoney(item.dividasValor)})`
                        : item.dividas}
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 700 }}>{item.processos}</td>
                    <td style={{ whiteSpace: "nowrap", fontSize: "0.78rem" }}>{formatDateTimeBR(item.createdAt)}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "0.35rem 0.65rem", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}
                          disabled={downloadingPdfId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadPdf(item.id, item.document);
                          }}
                        >
                          {downloadingPdfId === item.id ? <Loader2 size={12} className="spin-icon" /> : <FileDown size={12} />}
                          PDF
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "0.35rem 0.7rem", fontSize: "0.7rem" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            loadSavedById(item.id);
                          }}
                        >
                          Ver ficha
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <style jsx>{`
        .spin-icon {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}

function KpiRiskCard({
  title,
  value,
  subtitle,
  status,
  icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  status: "ok" | "warn" | "danger" | "neutral";
  icon: React.ReactNode;
}) {
  const colorMap = {
    ok: { accent: "#059669", bg: "rgba(16, 185, 129, 0.08)" },
    warn: { accent: "#d97706", bg: "rgba(217, 119, 6, 0.08)" },
    danger: { accent: "#e11d48", bg: "rgba(225, 29, 72, 0.08)" },
    neutral: { accent: "#3f3f46", bg: "#f4f4f5" },
  }[status];

  return (
    <div className="glass-card" style={{ padding: "1.2rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-tertiary)" }}>
          {title}
        </span>
        <span
          style={{
            width: "30px",
            height: "30px",
            borderRadius: "var(--radius-sm)",
            background: colorMap.bg,
            color: colorMap.accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon}
        </span>
      </div>
      <div style={{ fontSize: "1.55rem", fontWeight: 800, color: colorMap.accent, lineHeight: 1.15 }}>{value}</div>
      <div style={{ fontSize: "0.76rem", color: "var(--text-tertiary)" }}>{subtitle}</div>
    </div>
  );
}

function InfoField({ label, value, span2 }: { label: string; value: string; span2?: boolean }) {
  return (
    <div style={span2 ? { gridColumn: "1 / -1" } : undefined}>
      <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-tertiary)" }}>{label}</div>
      <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "0.15rem" }}>{value}</div>
    </div>
  );
}
