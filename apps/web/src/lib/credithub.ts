export interface CreditHubAddress {
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  formatado: string;
}

export interface CreditHubSocio {
  nome: string;
  documento: string;
  documentoFormatado: string;
  qualificacao: string;
  dataEntrada: string;
  dataSaida: string;
  participacao: string;
}

export interface CreditHubParticipacao {
  cnpj: string;
  cnpjFormatado: string;
  razaoSocial: string;
  qualificacao: string;
  participacao: string;
  situacao: string;
  dataEntrada: string;
}

export interface CreditHubProcesso {
  numero: string;
  tribunal: string;
  tribunalNome: string;
  grau: string;
  classe: string;
  assunto: string;
  valorAcao: number | null;
  dataAjuizamento: string;
  ultimoMovimentoData: string;
  ultimoMovimentoDescricao: string;
  poloConsultado: string;
  situacao: string;
  partes: Array<{
    polo: string;
    tipo: string;
    nome: string;
    documento: string;
  }>;
}

export interface CreditHubDivida {
  credor: string;
  valor: number | null;
  data: string;
  origem: string;
  detalhe: string;
}

export interface CreditHubProtestoItem {
  valor: number | null;
  custas: number | null;
  data: string;
  cedente: string;
  apresentante: string;
  temAnuencia: boolean;
  chave: string;
}

export interface CreditHubCartorio {
  cartorio: string;
  cidade: string;
  uf: string;
  endereco: string;
  bairro: string;
  telefone: string;
  quantidade: number;
  valorTotal: number;
  data: string;
  itens: CreditHubProtestoItem[];
}

export interface CreditHubCcfBanco {
  banco: string;
  agencia: string;
  quantidade: number;
  dataUltimaOcorrencia: string;
  detalhe: string;
}

export interface StructuredCreditReport {
  document: string;
  documentFormatted: string;
  documentType: "CPF" | "CNPJ";
  completed: boolean;
  identificacao: {
    nome: string;
    nomeFantasia: string;
    situacao: string;
    dataSituacao: string;
    motivoSituacao: string;
    dataAberturaOuNascimento: string;
    idade: number | null;
    porte: string;
    tipoEmpresa: string;
    naturezaJuridica: string;
    capitalSocial: number | null;
    regimeTributario: string;
    site: string;
    nomeMae: string;
    sexo: string;
    cnaePrincipal: { codigo: string; descricao: string } | null;
    cnaesSecundarios: Array<{ codigo: string; descricao: string }>;
  };
  contato: {
    enderecos: CreditHubAddress[];
    telefones: string[];
    emails: string[];
  };
  socios: CreditHubSocio[];
  participacoes: CreditHubParticipacao[];
  indicadores: {
    protestos: {
      qtd: number;
      valorTotal: number;
      cartorios: CreditHubCartorio[];
    };
    dividas: {
      qtd: number;
      valorTotal: number;
      lista: CreditHubDivida[];
    };
    ccf: {
      qtd: number;
      bancos: CreditHubCcfBanco[];
    };
    processos: {
      totalEncontrados: number;
      ocorrenciasConsideradas: number;
      arquivadosDefinitivamente: number;
      arquivadosProvisoriamente: number;
      suspensos: number;
      situacaoNaoConfirmada: number;
      lista: CreditHubProcesso[];
    };
    liminar: {
      indiciosDeLiminar: boolean;
      indicioPotencial: boolean;
      reason: string;
      evidencias: unknown[];
    };
  };
  historicoConsultasCount: number;
}

export function cleanDigits(val: string | null | undefined): string {
  if (!val) return "";
  return String(val).replace(/\D/g, "");
}

export function detectDocumentType(digits: string): "CPF" | "CNPJ" | null {
  if (digits.length === 11) return "CPF";
  if (digits.length === 14) return "CNPJ";
  return null;
}

export function formatDocument(val: string | null | undefined): string {
  const digits = cleanDigits(val);
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  return val ? String(val) : "";
}

export function isValidCPF(cpf: string): boolean {
  const digits = cleanDigits(cpf);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== Number(digits[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  return rev === Number(digits[10]);
}

export function isValidCNPJ(cnpj: string): boolean {
  const digits = cleanDigits(cnpj);
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const calc = (base: string, weights: number[]) => {
    const sum = base.split("").reduce((acc, d, idx) => acc + Number(d) * weights[idx], 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(digits[12])) return false;
  const d2 = calc(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(digits[13]);
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function formatPhone(raw: string): string {
  const d = cleanDigits(raw);
  if (d.length === 11) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
  if (d.length === 10) return d.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
  return raw;
}

function toNumberOrNull(v: unknown): number | null {
  if (typeof v === "number" && !Number.isNaN(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const cleaned = v.replace(/[R$\s]/g, "");
    const normalized = cleaned.includes(",") && cleaned.includes(".")
      ? cleaned.replace(/\./g, "").replace(",", ".")
      : cleaned.includes(",")
        ? cleaned.replace(",", ".")
        : cleaned;
    const n = Number(normalized);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

export function parseCreditHubPayload(
  rawPayload: any,
  document: string,
  documentType: "CPF" | "CNPJ"
): StructuredCreditReport {
  const digits = cleanDigits(document);
  const root = rawPayload && typeof rawPayload === "object" ? rawPayload : {};
  const d = root.data && typeof root.data === "object" ? root.data : root;
  const rfb = d.rfb && typeof d.rfb === "object" ? d.rfb : {};

  // Identificação (funciona para CNPJ e CPF)
  const nome =
    d.razaoSocial ||
    d.nome ||
    d.nomeCompleto ||
    rfb.razao_social ||
    rfb.nome ||
    "Não informado";
  const nomeFantasia = d.nomeFantasia || rfb.nome_fantasia || "";
  const situacao = d.receitaStatus || d.situacaoCadastral || rfb.situacao || "Não informada";
  const dataSituacao = d.dataReceitaStatus || rfb.data_situacao || "";
  const motivoSituacao = d.receitaMotivoStatus || rfb.motivo_situacao_cadastral || "";
  const dataAberturaOuNascimento =
    d.dataAbertura || d.dataNascimento || d.nascimento || rfb.data_abertura || rfb.data_nascimento || "";
  const idade = toNumberOrNull(d.idadeEmpresa ?? d.idade);
  const capitalSocial = toNumberOrNull(d.capitalSocial ?? rfb.capital_social);

  const cnaePrincipal =
    d.cnae || d.cnaeDescricao || rfb.atividade_economica
      ? {
          codigo: String(d.cnae || ""),
          descricao: String(d.cnaeDescricao || rfb.atividade_economica || ""),
        }
      : null;

  const rawSecCnaes = Array.isArray(d.cnaesSecundarios)
    ? d.cnaesSecundarios
    : Array.isArray(rfb.atividades_economicas_secundarias)
      ? rfb.atividades_economicas_secundarias
      : [];
  const cnaesSecundarios = rawSecCnaes
    .map((item: any) => ({
      codigo: String(item?.cnae || item?.codigo || ""),
      descricao: String(item?.descricao || ""),
    }))
    .filter((item: any) => item.codigo || item.descricao);

  // Endereços
  const rawEnderecos = Array.isArray(d.enderecos)
    ? d.enderecos
    : Array.isArray(rfb.enderecos)
      ? rfb.enderecos
      : [];
  const enderecos: CreditHubAddress[] = rawEnderecos.map((e: any) => {
    const tipo = e?.tipoLogradouro ? `${e.tipoLogradouro} ` : "";
    const logradouro = `${tipo}${e?.logradouro || ""}`.trim();
    const numero = String(e?.numero || "").trim();
    const complemento = String(e?.complemento || "").replace(/\s+/g, " ").trim();
    const bairro = String(e?.bairro || "").trim();
    const cidade = String(e?.cidade || e?.municipio || "").trim();
    const uf = String(e?.uf || "").trim();
    const cepDigits = cleanDigits(e?.cep);
    const cep = cepDigits.length === 8 ? cepDigits.replace(/^(\d{5})(\d{3})$/, "$1-$2") : String(e?.cep || "");
    const parts = [
      [logradouro, numero, complemento].filter(Boolean).join(", "),
      [bairro, cidade && uf ? `${cidade}/${uf}` : cidade || uf].filter(Boolean).join(" — "),
      cep ? `CEP ${cep}` : "",
    ].filter(Boolean);
    return {
      logradouro,
      numero,
      complemento,
      bairro,
      cidade,
      uf,
      cep,
      formatado: parts.join(" • "),
    };
  });

  // Telefones & E-mails
  const rawPhones: string[] = [];
  if (Array.isArray(d.telefones)) {
    for (const t of d.telefones) {
      if (typeof t === "string" && t.trim()) rawPhones.push(formatPhone(t));
      else if (t && typeof t === "object") {
        const composed = `${t.ddd || ""}${t.numero || t.telefone || ""}`;
        if (composed.trim()) rawPhones.push(formatPhone(composed));
      }
    }
  } else if (typeof rfb.telefones === "string" && rfb.telefones.trim()) {
    rawPhones.push(rfb.telefones.trim());
  }
  const telefones = Array.from(new Set(rawPhones));

  const rawEmails: string[] = [];
  if (Array.isArray(d.emails)) {
    for (const em of d.emails) {
      if (typeof em === "string" && em.trim()) rawEmails.push(em.trim().toLowerCase());
      else if (em?.email) rawEmails.push(String(em.email).trim().toLowerCase());
    }
  } else if (typeof rfb.email === "string" && rfb.email.trim()) {
    rawEmails.push(rfb.email.trim().toLowerCase());
  }
  const emails = Array.from(new Set(rawEmails));

  // Sócios (QSA)
  const rawSocios = Array.isArray(d.quadroSocietario)
    ? d.quadroSocietario
    : Array.isArray(rfb.socios)
      ? rfb.socios
      : [];
  const socios: CreditHubSocio[] = rawSocios.map((s: any) => {
    const doc = cleanDigits(s?.documento || s?.cpf || s?.cnpj);
    return {
      nome: String(s?.nome || "Não informado"),
      documento: doc,
      documentoFormatado: doc ? formatDocument(doc) : "",
      qualificacao: String(s?.qualificacaoSocio || s?.qualificacao || "Sócio"),
      dataEntrada: String(s?.dataEntrada || ""),
      dataSaida: String(s?.dataSaida || ""),
      participacao: String(s?.participacao || s?.valorParticipacao || ""),
    };
  });

  // Participações em Empresas (muito útil para CPF e holdings!)
  const rawParticipacoes = Array.isArray(d.participacoesEmpresas)
    ? d.participacoesEmpresas
    : Array.isArray(d.empresas)
      ? d.empresas
      : [];
  const participacoes: CreditHubParticipacao[] = rawParticipacoes.map((p: any) => {
    const cnpj = cleanDigits(p?.cnpj || p?.documento);
    return {
      cnpj,
      cnpjFormatado: cnpj ? formatDocument(cnpj) : "",
      razaoSocial: String(p?.razaoSocial || p?.nome || "Empresa"),
      qualificacao: String(p?.qualificacao || p?.qualificacaoSocio || ""),
      participacao: String(p?.participacao || ""),
      situacao: String(p?.situacao || p?.receitaStatus || ""),
      dataEntrada: String(p?.dataEntrada || ""),
    };
  });

  // Protestos (com detalhamento individual por cartório e soma total)
  const protestosObj = d.protestos && typeof d.protestos === "object" ? d.protestos : {};
  const rawCartorios = Array.isArray(protestosObj.cartorios) ? protestosObj.cartorios : [];
  const cartorios: CreditHubCartorio[] = rawCartorios.map((c: any) => {
    const rawItens = Array.isArray(c?.protestos)
      ? c.protestos
      : Array.isArray(c?.titulos)
        ? c.titulos
        : [];
    const itens: CreditHubProtestoItem[] = rawItens
      .map((it: any) => ({
        valor: toNumberOrNull(it?.valorProtestado ?? it?.valor),
        custas: toNumberOrNull(it?.vl_custas ?? it?.custas),
        data: String(it?.dataProtesto || it?.data || it?.dataVencimento || "").trim(),
        cedente: String(it?.nomeCedente || it?.cedente || "").trim(),
        apresentante: String(it?.nomeApresentante || it?.apresentante || "").trim(),
        temAnuencia: Boolean(it?.temAnuencia ?? false),
        chave: String(it?.nm_chave || it?.chave || "").trim(),
      }))
      .filter((it: CreditHubProtestoItem) => Boolean((it.valor && it.valor > 0) || it.data || it.cedente || it.apresentante || it.chave));

    const itensSum = itens.reduce((acc, it) => acc + (it.valor ?? 0), 0);
    const directVal = toNumberOrNull(c?.valorTotal ?? c?.valor) ?? 0;
    const valorTotal = itens.length > 0 ? Number(itensSum.toFixed(2)) : directVal;
    const quantidade = Number(c?.qtdProtestos ?? c?.quantidade ?? c?.qtd ?? (itens.length || 1)) || 0;

    return {
      cartorio: String(c?.nome || c?.cartorio || "Cartório não informado").trim(),
      cidade: String(c?.cidade || c?.municipio || "").trim(),
      uf: String(c?.uf || c?.estado || "").trim(),
      endereco: String(c?.endereco || "").trim(),
      bairro: String(c?.bairro || "").trim(),
      telefone: c?.telefone ? formatPhone(String(c.telefone)) : "",
      quantidade,
      valorTotal,
      data: String(c?.data || c?.dataProtesto || "").trim(),
      itens,
    };
  });
  const totalCartorioQtd = cartorios.reduce((acc, c) => acc + c.quantidade, 0);
  const qtdProtestos = Number(protestosObj.qtdProtestos ?? totalCartorioQtd) || 0;
  const valorTotalProtestos = Number(
    cartorios.reduce((acc, c) => acc + (c.valorTotal || 0), 0).toFixed(2)
  );

  // Dívidas / Pendências
  const rawDividas = Array.isArray(d.dividas) ? d.dividas : [];
  const dividasLista: CreditHubDivida[] = rawDividas.map((div: any) => ({
    credor: String(div?.credor || div?.informante || div?.nomeCredor || div?.origem || "Credor não informado"),
    valor: toNumberOrNull(div?.valor ?? div?.valorDivida ?? div?.valorTotal),
    data: String(div?.data || div?.dataOcorrencia || div?.dataVencimento || div?.vencimento || ""),
    origem: String(div?.origem || div?.tipo || div?.modalidade || ""),
    detalhe: String(div?.contrato || div?.numeroContrato || div?.observacao || div?.motivo || ""),
  }));
  const qtdDividas = Number(d.quantidade_dividas ?? dividasLista.length) || 0;
  const somaDividas = Number(dividasLista.reduce((acc, dv) => acc + (dv.valor ?? 0), 0).toFixed(2));
  const valorTotalDividas = toNumberOrNull(d.valor_total_dividas) ?? somaDividas;

  // CCF (Cheques sem fundo)
  const ccfObj = d.ccf && typeof d.ccf === "object" ? d.ccf : {};
  const ccfBancos: CreditHubCcfBanco[] = Array.isArray(ccfObj.bancos)
    ? ccfObj.bancos.map((b: any) => {
        if (typeof b === "string") {
          return { banco: b, agencia: "", quantidade: 1, dataUltimaOcorrencia: "", detalhe: "" };
        }
        return {
          banco: String(b?.banco || b?.nome || b?.nomeBanco || b?.codigoBanco || "Banco não informado"),
          agencia: String(b?.agencia || b?.codigoAgencia || ""),
          quantidade: Number(b?.qteOcorrencias ?? b?.quantidade ?? b?.qtd ?? b?.qtdCheques ?? 1) || 1,
          dataUltimaOcorrencia: String(b?.ultimo || b?.dataUltimaOcorrencia || b?.data || b?.ultimaOcorrencia || ""),
          detalhe: String(b?.motivo || b?.alinea || b?.cidade || ""),
        };
      })
    : [];
  const ccfQtd = Number(ccfObj.qtdRegistros ?? ccfBancos.reduce((a, b) => a + b.quantidade, 0)) || 0;

  // Processos Judiciais
  const rawProcessos = Array.isArray(d.processos) ? d.processos : [];
  const processosLista: CreditHubProcesso[] = rawProcessos.map((proc: any) => {
    const tram = Array.isArray(proc?.tramitacoes) && proc.tramitacoes.length > 0 ? proc.tramitacoes[0] : {};
    const partesRaw = Array.isArray(tram?.partes) ? tram.partes : [];
    const partes = partesRaw.map((pt: any) => {
      const docNum = pt?.documentosPrincipais?.[0]?.numero || "";
      return {
        polo: String(pt?.polo || ""),
        tipo: String(pt?.tipoParte || ""),
        nome: String(pt?.nome || ""),
        documento: cleanDigits(docNum),
      };
    });
    const parteConsultada = partes.find((pt: any) => pt.documento === digits);
    const classe = Array.isArray(tram?.classe) ? tram.classe.map((c: any) => c?.descricao).filter(Boolean).join(" / ") : "";
    const assunto = Array.isArray(tram?.assunto) ? tram.assunto.map((a: any) => a?.descricao).filter(Boolean).join(" / ") : "";

    return {
      numero: String(proc?.numeroProcesso || "Não informado"),
      tribunal: String(proc?.siglaTribunal || tram?.tribunal?.sigla || ""),
      tribunalNome: String(tram?.tribunal?.nome || ""),
      grau: String(tram?.grau?.nome || tram?.grau?.sigla || ""),
      classe,
      assunto,
      valorAcao: toNumberOrNull(tram?.valorAcao),
      dataAjuizamento: String(tram?.dataHoraAjuizamento || tram?.dataHoraUltimaDistribuicao || ""),
      ultimoMovimentoData: String(tram?.ultimoMovimento?.dataHora || ""),
      ultimoMovimentoDescricao: stripHtml(String(tram?.ultimoMovimento?.descricao || "")),
      poloConsultado: parteConsultada ? `${parteConsultada.polo} (${parteConsultada.tipo})` : "Não identificado",
      situacao: String(proc?.situacaoProcessual?.rotulo || proc?.situacaoProcessual?.estado || ""),
      partes,
    };
  });

  const resumoProc = d.processosResumo && typeof d.processosResumo === "object" ? d.processosResumo : {};
  const processos = {
    totalEncontrados: Number(resumoProc.totalEncontrados ?? processosLista.length) || 0,
    ocorrenciasConsideradas: Number(resumoProc.ocorrenciasConsideradas ?? 0) || 0,
    arquivadosDefinitivamente: Number(resumoProc.arquivadosDefinitivamente ?? 0) || 0,
    arquivadosProvisoriamente: Number(resumoProc.arquivadosProvisoriamente ?? 0) || 0,
    suspensos: Number(resumoProc.suspensos ?? 0) || 0,
    situacaoNaoConfirmada: Number(resumoProc.situacaoNaoConfirmada ?? 0) || 0,
    lista: processosLista,
  };

  // Indícios de liminar
  const liminar = {
    indiciosDeLiminar: Boolean(root.indiciosDeLiminar ?? d.indiciosDeLiminar ?? false),
    indicioPotencial: Boolean(root.indicioPotencial ?? d.indicioPotencial ?? false),
    reason: String(root.reason || d.reason || ""),
    evidencias: Array.isArray(root.evidencias) ? root.evidencias : [],
  };

  const histList = Array.isArray(d.historico_consultas)
    ? d.historico_consultas.filter((h: any) => h?.ultimaConsulta)
    : [];

  return {
    document: digits,
    documentFormatted: formatDocument(digits),
    documentType,
    completed: Boolean(root.completed ?? true),
    identificacao: {
      nome,
      nomeFantasia,
      situacao,
      dataSituacao,
      motivoSituacao,
      dataAberturaOuNascimento,
      idade,
      porte: String(d.porteEmpresa || ""),
      tipoEmpresa: String(d.tipoEmpresa || ""),
      naturezaJuridica: String(d.naturezaJuridica || rfb.natureza_juridica || ""),
      capitalSocial,
      regimeTributario: String(d.regimeTributario || ""),
      site: String(d.site || ""),
      nomeMae: String(d.nomeMae || d.mae || rfb.nome_mae || ""),
      sexo: String(d.sexo || rfb.sexo || ""),
      cnaePrincipal,
      cnaesSecundarios,
    },
    contato: {
      enderecos,
      telefones,
      emails,
    },
    socios,
    participacoes,
    indicadores: {
      protestos: { qtd: qtdProtestos, valorTotal: valorTotalProtestos, cartorios },
      dividas: { qtd: qtdDividas, valorTotal: valorTotalDividas || somaDividas, lista: dividasLista },
      ccf: { qtd: ccfQtd, bancos: ccfBancos },
      processos,
      liminar,
    },
    historicoConsultasCount: histList.length,
  };
}
