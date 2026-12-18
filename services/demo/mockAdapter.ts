/**
 * API simulada para a demonstração publicada (sem backend).
 *
 * Os dados iniciais (seed.json) foram gravados a partir da API Django real com o comando
 * `seed_demo`, então os formatos das respostas são os mesmos do sistema completo.
 * O estado fica na sessionStorage da aba: recarregar a página mantém as alterações e
 * fechar a aba volta ao cenário inicial.
 */
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import seedData from "./seed.json";

type Any = any;
type Db = {
  users: Record<string, Any>;
  col: Record<string, Any[]>;
  estabelecimento: Any;
  rbac: Any;
  rpa: Record<string, Any>;
  turnoTemplate: Any;
  disponibilidade: Record<string, boolean>;
};

const STORAGE_KEY = "tcc-demo-db-v1";
export const DEMO_PASSWORD = "demo1234";

class HttpError extends Error {
  constructor(public status: number, public data: Any) {
    super(typeof data === "string" ? data : JSON.stringify(data));
  }
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const money = (n: number) => n.toFixed(2);
const nowIso = () => new Date().toISOString();
const todayStr = () => new Date().toISOString().slice(0, 10);

/** Desloca todas as datas do seed para que o cenário pareça ter sido criado agora. */
function rebaseDates(value: Any, offsetMs: number): Any {
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const walk = (v: Any): Any => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Any = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x);
      return out;
    }
    if (typeof v === "string" && iso.test(v)) return new Date(new Date(v).getTime() + offsetMs).toISOString();
    if (typeof v === "string" && day.test(v)) return new Date(new Date(v + "T12:00:00").getTime() + offsetMs).toISOString().slice(0, 10);
    return v;
  };
  return walk(value);
}

/** Gera um histórico de vendas e despesas dos últimos 60 dias (determinístico). */
function buildHistory(db: Db) {
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const canais = ["balcao", "mesa", "delivery", "retirada"];
  const pagamentos = ["pix", "dinheiro", "credito", "debito"];
  const lanc = db.col["finance/lancamentos"];
  let id = Math.max(0, ...lanc.map((l) => l.id)) + 1;
  for (let d = 60; d >= 1; d--) {
    const date = new Date(Date.now() - d * 86400000);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const vendas = Math.round((weekend ? 18 : 10) + rand() * 10);
    for (let i = 0; i < vendas; i++) {
      const ts = new Date(date);
      ts.setHours(11 + Math.floor(rand() * 11), Math.floor(rand() * 60));
      lanc.push({
        id: id++, type: "receita", value: money(15 + rand() * 75), description: `Venda - Pedido #${900 + id}`,
        date: ts.toISOString().slice(0, 10), payment_method: pagamentos[Math.floor(rand() * 4)],
        category: 1, category_name: "Vendas", responsible: 1, responsible_name: "atendente", pedido: null,
        created_at: ts.toISOString(), updated_at: ts.toISOString(), _canal: canais[Math.floor(rand() * 4)],
      });
    }
    if (d % 7 === 0) {
      lanc.push({
        id: id++, type: "despesa", value: money(350 + rand() * 300), description: "Reposição de insumos",
        date: date.toISOString().slice(0, 10), payment_method: "pix", category: 3, category_name: "Compra de insumos",
        responsible: 5, responsible_name: "admin", pedido: null, created_at: date.toISOString(), updated_at: date.toISOString(),
      });
    }
    if (date.getDate() === 5) {
      lanc.push({
        id: id++, type: "despesa", value: "2800.00", description: "Aluguel do mês", date: date.toISOString().slice(0, 10),
        payment_method: "pix", category: 4, category_name: "Aluguel", responsible: 5, responsible_name: "admin", pedido: null,
        created_at: date.toISOString(), updated_at: date.toISOString(),
      });
    }
  }
}

function freshDb(): Db {
  const s: Any = seedData;
  const offset = Date.now() - new Date(s.ref).getTime();
  const base: Any = rebaseDates(clone(s), offset);
  const db: Db = {
    users: base.users,
    col: base.col,
    estabelecimento: {
      ...base.estabelecimento,
      telefone: "(19) 3333-0000",
      endereco: "Rua Exemplo, 100 - Centro, Campinas/SP",
      taxa_entrega: "6.00",
      tempo_entrega: "40-50 min",
      tempo_retirada: "15-20 min",
      pedido_minimo: "20.00",
    },
    rbac: base.rbac,
    rpa: base.rpa,
    turnoTemplate: base.turno_template,
    disponibilidade: { entregador: true },
  };
  buildHistory(db);
  return db;
}

let memoryDb: Db | null = null;
function load(): Db {
  if (memoryDb) return memoryDb;
  if (typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return (memoryDb = JSON.parse(raw));
    } catch {
      /* armazenamento indisponível: segue em memória */
    }
  }
  return (memoryDb = freshDb());
}
function save(db: Db) {
  memoryDb = db;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      /* ignora: o estado continua em memória */
    }
  }
}
export function resetDemo() {
  memoryDb = null;
  if (typeof window !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
}

// ------------------------------------------------------------------ helpers

const page = (results: Any[]) => ({ count: results.length, next: null, previous: null, results });
const nextId = (list: Any[]) => Math.max(0, ...list.map((x) => Number(x.id) || 0)) + 1;
const isEquipe = (u: Any) => u && u.role !== "cliente";

function parseBody(data: Any): Any {
  if (!data) return {};
  if (typeof FormData !== "undefined" && data instanceof FormData) {
    const out: Any = {};
    data.forEach((v, k) => (out[k] = v));
    return out;
  }
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }
  return data;
}

function currentUser(db: Db, config: InternalAxiosRequestConfig): Any {
  const header = String(config.headers?.Authorization || "");
  const username = header.startsWith("Bearer demo.") ? header.slice("Bearer demo.".length) : null;
  return username ? db.users[username] || null : null;
}

function audit(db: Db, user: Any, acao: string, entidade: string, entidadeId: number | null, detalhes: string) {
  const list = db.col["core/auditoria"];
  list.unshift({ id: nextId(list), user: user?.id ?? null, username: user?.username ?? "sistema", acao, entidade, entidade_id: entidadeId, detalhes, data: nowIso() });
}

function recalcOrder(db: Db, order: Any) {
  const subtotal = order.itens.reduce((acc: number, it: Any) => acc + Number(it.subtotal), 0);
  order.total = money(subtotal + Number(order.taxa_entrega || 0));
  order.updated_at = nowIso();
}

function buildItem(db: Db, itens: Any[], produtoId: number, quantidade: number) {
  const produto = db.col["catalog/produtos"].find((p) => p.id === Number(produtoId));
  if (!produto) throw new HttpError(400, { produto: ["Produto não encontrado."] });
  if (!produto.disponibilidade) throw new HttpError(400, { produto: [`Produto indisponível: ${produto.nome}.`] });
  const allIds = db.col["orders"].flatMap((o) => o.itens.map((i: Any) => i.id)).concat(itens.map((i) => i.id));
  return {
    id: Math.max(0, ...allIds) + 1,
    produto: produto.id,
    produto_nome: produto.nome,
    quantidade,
    preco_unitario: produto.preco,
    subtotal: money(Number(produto.preco) * quantidade),
  };
}

function registerSale(db: Db, order: Any, user: Any) {
  const lanc = db.col["finance/lancamentos"];
  if (lanc.some((l) => l.pedido === order.id)) return;
  lanc.unshift({
    id: nextId(lanc), type: "receita", value: order.total, description: `Venda - Pedido #${order.id}`, date: todayStr(),
    payment_method: order.payment_method, category: 1, category_name: "Vendas", responsible: user?.id ?? null,
    responsible_name: user?.username ?? "sistema", pedido: order.id, created_at: nowIso(), updated_at: nowIso(),
    _canal: order.tipo_atendimento,
  });
}

const TRANSICOES: Record<string, string[]> = {
  criado: ["confirmado", "cancelado"],
  confirmado: ["em_preparo", "pronto", "finalizado", "cancelado"],
  em_preparo: ["pronto", "finalizado", "cancelado"],
  pronto: ["entregue", "retornando_base", "finalizado", "cancelado"],
  entregue: ["finalizado", "cancelado"],
  retornando_base: ["pronto", "finalizado", "cancelado"],
  finalizado: ["arquivado"],
  cancelado: ["arquivado"],
  arquivado: [],
};

function transition(db: Db, order: Any, novo: string, user: Any, extra: Any = {}) {
  if (order.status === novo) return;
  if (!(TRANSICOES[order.status] || []).includes(novo)) {
    throw new HttpError(400, { detail: `Transição inválida: ${order.status} -> ${novo}.` });
  }
  const anterior = order.status;
  order.status = novo;
  order.updated_at = nowIso();
  if (novo === "confirmado") order.confirmed_at = nowIso();
  if (novo === "cancelado") {
    order.cancelled_at = nowIso();
    order.cancelled_by = user?.id ?? null;
    order.cancellation_reason = extra.cancellation_reason || order.cancellation_reason || "";
  }
  if (novo === "finalizado") registerSale(db, order, user);
  audit(db, user, "ALTEROU_STATUS_PEDIDO", "orders_pedido", order.id, `Pedido #${order.id}: ${anterior} -> ${novo}`);
}

function preparationList(db: Db) {
  return db.col["orders"]
    .filter((o) => ["confirmado", "em_preparo", "pronto"].includes(o.status))
    .map((o) => ({
      id: o.id, pedido_id: o.id, pedido_status: o.status, tipo_atendimento: o.tipo_atendimento, numero_mesa: o.numero_mesa,
      numero_comanda: o.numero_comanda, endereco: o.endereco, itens: o.itens, total: o.total,
      status: o.status === "confirmado" ? "pendente" : o.status, entered_at: o.confirmed_at || o.created_at,
      started_at: o._started_at || null, finished_at: o._finished_at || null,
    }));
}

function inRange(date: string, q: URLSearchParams) {
  const d = date.slice(0, 10);
  const ini = q.get("inicio");
  const fim = q.get("fim");
  return (!ini || d >= ini) && (!fim || d <= fim);
}

function filterLancamentos(db: Db, q: URLSearchParams) {
  return db.col["finance/lancamentos"]
    .filter((l) => inRange(l.date, q))
    .filter((l) => !q.get("tipo") || l.type === q.get("tipo"))
    .filter((l) => !q.get("categoria") || String(l.category) === q.get("categoria"))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
}

function metricas(db: Db, periodo: string) {
  const now = new Date();
  let inicio = new Date(now.getFullYear(), now.getMonth(), 1);
  let fim = now;
  if (periodo === "hoje") inicio = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (periodo === "7dias") inicio = new Date(now.getTime() - 6 * 86400000);
  if (periodo === "mes_passado") {
    inicio = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    fim = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
  }
  const vendas = db.col["finance/lancamentos"].filter((l) => {
    const t = new Date(l.created_at).getTime();
    return l.type === "receita" && l.category === 1 && t >= inicio.getTime() && t <= fim.getTime();
  });
  const total = vendas.reduce((a, l) => a + Number(l.value), 0);
  const group = (key: string, field: string) => {
    const m = new Map<string, { q: number; t: number }>();
    vendas.forEach((l) => {
      const k = l[field] || "balcao";
      const cur = m.get(k) || { q: 0, t: 0 };
      m.set(k, { q: cur.q + 1, t: cur.t + Number(l.value) });
    });
    return [...m.entries()].map(([k, v]) => ({ [key]: k, quantidade: v.q, total: Number(v.t.toFixed(2)) }));
  };
  const serie: Any[] = [];
  for (let d = new Date(inicio); d <= fim; d = new Date(d.getTime() + 86400000)) {
    const dia = d.toISOString().slice(0, 10);
    const doDia = vendas.filter((l) => l.date === dia);
    serie.push({
      data: `${dia.slice(8, 10)}/${dia.slice(5, 7)}`,
      total: Number(doDia.reduce((a, l) => a + Number(l.value), 0).toFixed(2)),
      pedidos: doDia.length,
    });
  }
  const mesInicio = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const fatMes = db.col["finance/lancamentos"]
    .filter((l) => l.type === "receita" && l.category === 1 && new Date(l.created_at).getTime() >= mesInicio)
    .reduce((a, l) => a + Number(l.value), 0);
  const meta = 30000;
  return {
    periodo, inicio: inicio.toISOString(), fim: fim.toISOString(),
    total_faturamento: Number(total.toFixed(2)), total_pedidos: vendas.length,
    ticket_medio: vendas.length ? Number((total / vendas.length).toFixed(2)) : 0,
    meta_faturamento: meta, faturamento_mes_atual: Number(fatMes.toFixed(2)),
    progresso_meta_percentual: Number(((fatMes / meta) * 100).toFixed(1)),
    vendas_por_canal: group("tipo_atendimento", "_canal"),
    vendas_por_pagamento: group("payment_method", "payment_method"),
    serie_temporal: serie,
  };
}

// ------------------------------------------------------------------ roteamento

function route(db: Db, method: string, path: string, q: URLSearchParams, body: Any, user: Any): [number, Any] {
  const seg = path.split("/").filter(Boolean);
  const requireUser = () => {
    if (!user) throw new HttpError(401, { detail: "As credenciais de autenticação não foram fornecidas." });
  };
  const requireEquipe = () => {
    requireUser();
    if (!isEquipe(user)) throw new HttpError(403, { detail: "Você não tem permissão para executar essa ação." });
  };

  // ---- autenticação e usuários
  if (path === "users/login") {
    const u = db.users[String(body.username || "").trim().toLowerCase()];
    if (!u || body.password !== DEMO_PASSWORD) {
      throw new HttpError(401, { detail: "Usuário ou senha inválidos. Na demonstração a senha é demo1234." });
    }
    return [200, { access: `demo.${u.username}`, refresh: `demo.${u.username}` }];
  }
  if (path === "users/refresh") return [200, { access: String(body.refresh || "") }];
  if (path === "users/register" && method === "post") {
    const username = String(body.username || body.email || "").trim().toLowerCase();
    if (!username) throw new HttpError(400, { username: ["Informe um usuário."] });
    if (db.users[username]) throw new HttpError(400, { username: ["Já existe um usuário com este nome."] });
    const id = Math.max(...Object.values(db.users).map((u: Any) => u.id)) + 1;
    db.users[username] = {
      ...clone(db.users.cliente), id, username, email: body.email || "", first_name: body.first_name || username,
      last_name: body.last_name || "", telefone: body.telefone || "", date_joined: nowIso(),
      endereco: { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" },
    };
    return [201, db.users[username]];
  }
  if (path === "users/me") {
    requireUser();
    if (method === "patch") {
      const { cep, logradouro, numero, complemento, bairro, cidade, uf, ...rest } = body;
      Object.assign(user, rest);
      if ([cep, logradouro, numero, complemento, bairro, cidade, uf].some((v) => v !== undefined)) {
        user.endereco = { ...user.endereco, ...Object.fromEntries(Object.entries({ cep, logradouro, numero, complemento, bairro, cidade, uf }).filter(([, v]) => v !== undefined)) };
      }
    }
    return [200, user];
  }
  if (path === "users/me/senha") return [200, { detail: "Na demonstração a senha não é alterada." }];
  if (path === "users/disponibilidade") {
    requireUser();
    if (method === "post") db.disponibilidade[user.username] = Boolean(body.is_online);
    return [200, { is_online: db.disponibilidade[user.username] ?? false, role: user.role }];
  }
  if (path === "users/rbac/matrix") return [200, db.rbac];
  if (path === "users/rbac/toggle") {
    requireEquipe();
    for (const mod of db.rbac.modulos || []) {
      for (const p of mod.permissoes || []) {
        if (p.codigo === body.permissao_codigo && p.roles && typeof p.roles === "object") {
          p.roles[body.role] = Boolean(body.conceder);
        }
      }
    }
    const verbo = body.conceder ? "concedida" : "revogada";
    return [200, { role: body.role, permissao_codigo: body.permissao_codigo, ativo: Boolean(body.conceder), message: `Permissão ${body.permissao_codigo} ${verbo} com sucesso para ${body.role}.` }];
  }

  // ---- configurações, métricas, RPA e turnos
  if (path === "core/estabelecimento") {
    if (method === "patch") Object.assign(db.estabelecimento, body);
    return [200, db.estabelecimento];
  }
  if (path === "core/estabelecimento/logo") {
    if (method === "delete") db.estabelecimento.logo = null;
    else throw new HttpError(400, { detail: "O envio de logo está desativado na demonstração." });
    return [200, db.estabelecimento];
  }
  if (path === "core/metricas") return [200, metricas(db, q.get("periodo") || "mes_atual")];
  if (path === "core/rpa/execute") {
    requireEquipe();
    const r = db.rpa[body.task_id];
    if (!r) throw new HttpError(400, { detail: "Rotina desconhecida." });
    const acoes: Record<string, string> = { "rpa-01": "RPA_SINCRONIZACAO_PEDIDOS", "rpa-02": "RPA_ALERTA_ESTOQUE", "rpa-03": "RPA_CONCILIACAO_CAIXA" };
    audit(db, user, acoes[body.task_id], "core_rpa", null, r.mensagem);
    return [200, { ...r, tempo_ms: 8 + Math.floor(Math.random() * 20) }];
  }
  if (path === "core/turnos/ativo") {
    requireUser();
    const turno = db.col["core/turnos"].find((t) => t.username === user.username && !t.fim) || null;
    return [200, { ativo: Boolean(turno), turno }];
  }
  if (path === "core/turnos/checkin") {
    requireUser();
    const turnos = db.col["core/turnos"];
    if (turnos.some((t) => t.username === user.username && !t.fim)) throw new HttpError(400, { detail: "Já existe um turno ativo." });
    const t = { ...db.turnoTemplate, id: nextId(turnos), user: user.id, username: user.username, user_nome: `${user.first_name} ${user.last_name}`.trim(), user_role: user.role, inicio: nowIso(), fim: null, saldo_dinheiro: "0.00", acerto_confirmado: false, duracao_minutos: 0 };
    turnos.unshift(t);
    db.disponibilidade[user.username] = true;
    audit(db, user, "INICIOU_TURNO", "rh_turno", t.id, "Turno iniciado.");
    return [201, t];
  }
  if (path === "core/turnos/checkout") {
    requireUser();
    const t = db.col["core/turnos"].find((x) => x.username === user.username && !x.fim);
    if (!t) throw new HttpError(400, { detail: "Nenhum turno ativo." });
    t.fim = nowIso();
    t.duracao_minutos = Math.round((Date.now() - new Date(t.inicio).getTime()) / 60000);
    db.disponibilidade[user.username] = false;
    audit(db, user, "ENCERROU_TURNO", "rh_turno", t.id, `Turno encerrado. Saldo dinheiro: R$ ${t.saldo_dinheiro}`);
    return [200, t];
  }
  if (seg[0] === "core" && seg[1] === "turnos" && seg[3] === "confirmar-acerto") {
    requireEquipe();
    const t = db.col["core/turnos"].find((x) => x.id === Number(seg[2]));
    if (!t) throw new HttpError(404, { detail: "Turno não encontrado." });
    t.acerto_confirmado = true;
    return [200, t];
  }

  // ---- financeiro
  if (path === "finance/summary") {
    const l = filterLancamentos(db, q);
    const rec = l.filter((x) => x.type === "receita").reduce((a, x) => a + Number(x.value), 0);
    const des = l.filter((x) => x.type === "despesa").reduce((a, x) => a + Number(x.value), 0);
    return [200, { total_receitas: money(rec), total_despesas: money(des), saldo: money(rec - des) }];
  }
  if (path === "finance/lancamentos" && method === "get") return [200, page(filterLancamentos(db, q))];

  // ---- pedidos
  if (path === "orders/entregadores-disponiveis") {
    return [200, Object.values(db.users).filter((u: Any) => u.role === "entregador" && db.disponibilidade[u.username]).map((u: Any) => ({ id: u.id, username: u.username, nome: `${u.first_name} ${u.last_name}`.trim(), first_name: u.first_name, last_name: u.last_name, is_online: true }))];
  }
  if (path === "orders/minhas-entregas") {
    requireUser();
    return [200, page(db.col["orders"].filter((o) => o.entregador === user.id && ["pronto", "retornando_base", "entregue"].includes(o.status)).map((o) => ({ ...o, codigo_pin_entrega: null })))];
  }
  if (path === "orders/close-shift") {
    requireEquipe();
    const alvo = db.col["orders"].filter((o) => ["finalizado", "cancelado"].includes(o.status));
    alvo.forEach((o) => (o.status = "arquivado"));
    return [200, { arquivados: alvo.length, message: `Expediente encerrado com sucesso. ${alvo.length} pedido(s) arquivado(s).` }];
  }
  if (path === "orders" && method === "get") {
    requireUser();
    const list = isEquipe(user) ? db.col["orders"] : db.col["orders"].filter((o) => o.cliente === user.id);
    return [200, page([...list].sort((a, b) => b.id - a.id))];
  }
  if (path === "orders" && method === "post") {
    requireUser();
    const orders = db.col["orders"];
    const id = nextId(orders);
    const order: Any = {
      id, status: "criado", tipo_atendimento: body.tipo_atendimento || "balcao", numero_mesa: body.numero_mesa || "Balcão",
      numero_comanda: String(1000 + id), cliente: isEquipe(user) ? body.cliente ?? null : user.id, entregador: null,
      entregador_nome: null, codigo_pin_entrega: null, comprovante_entrega_url: null, motivo_falha_entrega: null, itens: [],
      endereco: body.endereco ? { id, ...body.endereco } : null, taxa_entrega: "0.00", total: "0.00",
      payment_method: body.payment_method || "dinheiro", valor_recebido: "0.00", troco: "0.00", confirmed_at: null,
      cancelled_at: null, cancelled_by: null, cancellation_reason: "", created_at: nowIso(), updated_at: nowIso(),
    };
    if (!Array.isArray(body.itens) || body.itens.length === 0) throw new HttpError(400, { itens: ["Um pedido deve ter pelo menos um item."] });
    for (const it of body.itens) order.itens.push(buildItem(db, order.itens, it.produto, Number(it.quantidade) || 1));
    if (order.tipo_atendimento === "delivery") {
      order.taxa_entrega = db.estabelecimento.taxa_entrega || "0.00";
      order.codigo_pin_entrega = String(1000 + Math.floor(Math.random() * 9000));
    }
    recalcOrder(db, order);
    orders.unshift(order);
    if (body.status && body.status !== "criado" && isEquipe(user)) transition(db, order, body.status, user);
    audit(db, user, "CRIOU_PEDIDO", "orders_pedido", id, `Pedido #${id} criado (${order.tipo_atendimento}).`);
    return [201, order];
  }
  if (seg[0] === "orders" && /^\d+$/.test(seg[1] || "")) {
    requireUser();
    const order = db.col["orders"].find((o) => o.id === Number(seg[1]));
    if (!order || (!isEquipe(user) && order.cliente !== user.id && order.entregador !== user.id)) throw new HttpError(404, { detail: "Pedido não encontrado." });
    const action = seg[2];
    if (!action) {
      if (method === "get") return [200, order];
      if (method === "delete") {
        requireEquipe();
        db.col["orders"] = db.col["orders"].filter((o) => o.id !== order.id);
        return [204, null];
      }
      requireEquipe();
      const { status, itens, endereco, ...rest } = body;
      Object.assign(order, rest);
      if (endereco) order.endereco = { ...(order.endereco || { id: order.id }), ...endereco };
      if (Array.isArray(itens)) {
        order.itens = [];
        for (const it of itens) order.itens.push(buildItem(db, order.itens, it.produto, Number(it.quantidade) || 1));
      }
      if (status) transition(db, order, status, user, body);
      recalcOrder(db, order);
      return [200, order];
    }
    if (action === "pay") {
      requireEquipe();
      if (["finalizado", "cancelado", "arquivado"].includes(order.status)) throw new HttpError(400, ["Este pedido não pode mais ser pago."]);
      const recebido = Number(body.valor_recebido ?? order.total);
      if (recebido < Number(order.total)) throw new HttpError(400, { valor_recebido: [`Valor insuficiente. Total do pedido: R$ ${order.total}`] });
      order.payment_method = body.payment_method || order.payment_method;
      order.valor_recebido = money(recebido);
      order.troco = money(recebido - Number(order.total));
      if (order.status === "criado") transition(db, order, "confirmado", user);
      transition(db, order, "finalizado", user);
      return [200, order];
    }
    if (action === "add-item" || action === "remove-item") {
      requireEquipe();
      if (!["criado", "confirmado"].includes(order.status)) throw new HttpError(400, ["Itens não podem ser alterados após o início do preparo do pedido."]);
      const produto = Number(body.produto);
      const qtd = Number(body.quantidade || 1);
      const existente = order.itens.find((i: Any) => i.produto === produto);
      if (action === "add-item") {
        if (existente) {
          existente.quantidade += qtd;
          existente.subtotal = money(existente.quantidade * Number(existente.preco_unitario));
        } else order.itens.push(buildItem(db, order.itens, produto, qtd));
      } else if (existente) {
        existente.quantidade -= qtd;
        if (existente.quantidade <= 0) order.itens = order.itens.filter((i: Any) => i !== existente);
        else existente.subtotal = money(existente.quantidade * Number(existente.preco_unitario));
        if (order.itens.length === 0) throw new HttpError(400, ["O pedido precisa ter pelo menos um item."]);
      }
      recalcOrder(db, order);
      return [200, order];
    }
    if (action === "atribuir-entregador") {
      requireEquipe();
      const ent: Any = Object.values(db.users).find((u: Any) => u.id === Number(body.entregador ?? body.entregador_id));
      if (!ent) throw new HttpError(400, { entregador: ["Entregador não encontrado."] });
      order.entregador = ent.id;
      order.entregador_nome = `${ent.first_name} ${ent.last_name}`.trim();
      if (order.status === "retornando_base") transition(db, order, "pronto", user);
      return [200, order];
    }
    if (action === "confirmar-entrega") {
      const pin = String(body.codigo_pin ?? body.pin ?? body.codigo_pin_entrega ?? "");
      if (order.codigo_pin_entrega && pin !== order.codigo_pin_entrega) throw new HttpError(400, { detail: "PIN de entrega incorreto." });
      transition(db, order, "entregue", user);
      if (order.payment_method === "dinheiro") {
        const t = db.col["core/turnos"].find((x) => x.username === user.username && !x.fim);
        if (t) t.saldo_dinheiro = money(Number(t.saldo_dinheiro) + Number(order.total));
      }
      transition(db, order, "finalizado", user);
      return [200, order];
    }
    if (action === "falha-entrega") {
      order.motivo_falha_entrega = body.motivo || body.motivo_falha_entrega || "Não informado";
      transition(db, order, "retornando_base", user);
      return [200, order];
    }
  }

  // ---- cozinha
  if (path === "preparation") {
    requireEquipe();
    return [200, page(preparationList(db))];
  }
  if (seg[0] === "preparation" && seg[2]) {
    requireEquipe();
    const order = db.col["orders"].find((o) => o.id === Number(seg[1]));
    if (!order) throw new HttpError(404, { detail: "Item de preparo não encontrado." });
    if (seg[2] === "start") {
      if (order.status === "confirmado") transition(db, order, "em_preparo", user);
      order._started_at = nowIso();
    } else if (seg[2] === "complete") {
      transition(db, order, "pronto", user);
      order._finished_at = nowIso();
    } else if (seg[2] === "deliver") {
      transition(db, order, order.tipo_atendimento === "delivery" ? "entregue" : "finalizado", user);
    }
    return [200, preparationList(db).find((p) => p.id === order.id) || { id: order.id, status: order.status }];
  }

  // ---- CRUD genérico (catálogo, estoque, financeiro, equipe)
  const colKey = seg.length >= 2 ? `${seg[0]}/${seg[1]}` : "";
  const list = db.col[colKey];
  if (list) {
    const itemId = seg[2] && /^\d+$/.test(seg[2]) ? Number(seg[2]) : null;
    if (itemId === null) {
      if (method === "get") {
        let result = list;
        if (colKey === "inventory/receitas" && q.get("produto")) result = list.filter((r) => String(r.produto) === q.get("produto"));
        const pageSize = Number(q.get("page_size") || 0);
        return [200, page(pageSize ? result.slice(0, pageSize) : result)];
      }
      if (method === "post") {
        requireEquipe();
        const item = { id: nextId(list), ...body, created_at: nowIso(), updated_at: nowIso() };
        if (colKey === "catalog/produtos") {
          item.preco = money(Number(item.preco || 0));
          item.disponibilidade = item.disponibilidade === undefined ? true : String(item.disponibilidade) === "true";
          item.categoria = Number(item.categoria) || null;
          item.categoria_nome = db.col["catalog/categorias"].find((c) => c.id === item.categoria)?.nome || "";
          item.imagem_url = null;
          delete item.imagem;
        }
        if (colKey === "inventory/receitas") {
          item.produto_nome = db.col["catalog/produtos"].find((p) => p.id === Number(item.produto))?.nome || "";
          item.insumo_nome = db.col["inventory/insumos"].find((i) => i.id === Number(item.insumo))?.nome || "";
        }
        if (colKey === "inventory/movimentacoes") {
          const ins = db.col["inventory/insumos"].find((i) => i.id === Number(item.insumo));
          if (ins) {
            const delta = Number(item.quantidade) * (item.tipo === "SAIDA" ? -1 : 1);
            ins.quantidade_atual = (Number(ins.quantidade_atual) + delta).toFixed(3);
          }
          item.data = nowIso();
          item.responsavel = user.id;
          item.responsavel_nome = user.username;
        }
        if (colKey === "finance/lancamentos") {
          item.category = Number(item.category);
          item.category_name = db.col["finance/categories"].find((c) => c.id === item.category)?.name || "";
          item.responsible = user.id;
          item.responsible_name = user.username;
          item.date = item.date || todayStr();
        }
        if (colKey === "users/funcionarios") {
          item.is_online = false;
          item.is_active = true;
          item.date_joined = nowIso();
          delete item.password;
        }
        list.unshift(item);
        return [201, item];
      }
    } else {
      const item = list.find((x) => x.id === itemId);
      if (!item) throw new HttpError(404, { detail: "Não encontrado." });
      if (method === "get") return [200, item];
      requireEquipe();
      if (method === "delete") {
        db.col[colKey] = list.filter((x) => x.id !== itemId);
        return [204, null];
      }
      const patch = { ...body };
      delete patch.imagem;
      delete patch.password;
      Object.assign(item, patch, { updated_at: nowIso() });
      if (colKey === "catalog/produtos") {
        item.preco = money(Number(item.preco || 0));
        if (typeof item.disponibilidade === "string") item.disponibilidade = item.disponibilidade === "true";
        item.categoria = Number(item.categoria) || item.categoria;
        item.categoria_nome = db.col["catalog/categorias"].find((c) => c.id === item.categoria)?.nome || item.categoria_nome;
      }
      return [200, item];
    }
  }

  throw new HttpError(404, { detail: `Rota não disponível na demonstração: /${path}/` });
}

export const demoAdapter: AxiosAdapter = async (config) => {
  const db = load();
  const url = new URL(String(config.url || ""), "http://demo.local/api/");
  const path = url.pathname.replace(/^\/api\//, "").replace(/^\/+|\/+$/g, "");
  const method = String(config.method || "get").toLowerCase();
  const body = parseBody(config.data);
  const user = currentUser(db, config as InternalAxiosRequestConfig);

  await new Promise((r) => setTimeout(r, 120)); // simula latência de rede

  const respond = (status: number, data: Any): AxiosResponse => ({
    data, status, statusText: String(status), headers: {}, config: config as InternalAxiosRequestConfig, request: {},
  });

  try {
    const [status, data] = route(db, method, path, url.searchParams, body, user);
    save(db);
    return respond(status, clone(data));
  } catch (err) {
    if (err instanceof HttpError) {
      const res = respond(err.status, err.data);
      const error: Any = new Error(`Request failed with status code ${err.status}`);
      error.isAxiosError = true;
      error.response = res;
      error.config = config;
      throw error;
    }
    throw err;
  }
};
