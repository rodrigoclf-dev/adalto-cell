import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Building2, Plus, Search, Pencil, Trash2, MessageCircle, Mail, Download, Clock } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { linkWhatsApp } from "@/lib/whatsapp"
import { registrarAuditoria } from "@/lib/auditoria"
import { listarFornecedores, salvarFornecedor, excluirFornecedor, acharFornecedorPorNome } from "@/lib/fornecedores"

function reais(v) {
  return `R$ ${Number(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const VAZIO = { nome: "", documento: "", telefone: "", email: "", cidade: "", contato: "", prazoEntregaDias: "", observacao: "", ativo: true }

export function Fornecedores() {
  const { empresaId } = useEmpresa()
  const { operador } = useOperador()
  // Mesmas regras da RLS de fornecedores (migration_pacote2_estoque.sql).
  const podeCriar = ["Dono", "Gerente", "Estoquista"].includes(operador?.papel)
  const podeExcluir = ["Dono", "Gerente"].includes(operador?.papel)

  const [fornecedores, setFornecedores] = useState([])
  const [compras, setCompras] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [editando, setEditando] = useState(null)
  const [excluir, setExcluir] = useState(null)
  const [importando, setImportando] = useState(false)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  async function carregar() {
    if (!empresaId) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    const [fornRes, comprasRes] = await Promise.all([
      listarFornecedores(),
      supabase.from("compras").select("fornecedor, fornecedor_id, total, criado_em"),
    ])
    if (fornRes.erro) {
      setErro(fornRes.erro)
      setCarregando(false)
      return
    }
    setFornecedores(fornRes.data)
    // Funcionário não vê compras (RLS) — só fica sem os números.
    setCompras(comprasRes.error ? [] : comprasRes.data ?? [])
    setErro(null)
    setCarregando(false)
  }

  function comprasDe(f) {
    const nome = f.nome.trim().toLowerCase()
    return compras.filter(
      (c) => c.fornecedor_id === f.id || (!c.fornecedor_id && String(c.fornecedor ?? "").trim().toLowerCase() === nome)
    )
  }

  // Nomes digitados nas compras antigas que ainda não viraram cadastro.
  const nomesSemCadastro = [
    ...new Set(
      compras
        .filter((c) => !c.fornecedor_id && c.fornecedor && c.fornecedor !== "Não informado")
        .map((c) => c.fornecedor.trim())
        .filter((n) => n && !acharFornecedorPorNome(fornecedores, n))
    ),
  ]

  async function importarDasCompras() {
    setImportando(true)
    const vistos = new Set()
    const criados = []
    for (const nome of nomesSemCadastro) {
      const chave = nome.toLowerCase()
      if (vistos.has(chave)) continue
      vistos.add(chave)
      const { data } = await salvarFornecedor({ empresaId, fornecedor: { ...VAZIO, nome } })
      if (data) criados.push(data)
    }
    setImportando(false)
    if (criados.length) {
      setFornecedores((prev) => [...prev, ...criados].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")))
    }
    alert(`${criados.length} fornecedor${criados.length === 1 ? "" : "es"} cadastrado${criados.length === 1 ? "" : "s"} a partir das compras.`)
  }

  async function handleSalvo(f, novo) {
    setFornecedores((prev) =>
      (novo ? [...prev, f] : prev.map((x) => (x.id === f.id ? f : x))).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    )
    registrarAuditoria({ acao: novo ? "criar" : "editar", entidade: "fornecedor", entidadeId: f.id, entidadeNome: f.nome, empresaId })
    setEditando(null)
  }

  async function handleExcluir(f) {
    const { erro: e } = await excluirFornecedor(f.id)
    if (e) {
      alert(e)
      return
    }
    registrarAuditoria({ acao: "excluir", entidade: "fornecedor", entidadeId: f.id, entidadeNome: f.nome, empresaId })
    setFornecedores((prev) => prev.filter((x) => x.id !== f.id))
  }

  const q = busca.trim().toLowerCase()
  const filtrados = fornecedores.filter(
    (f) => !q || [f.nome, f.cidade, f.contato, f.telefone].some((v) => String(v ?? "").toLowerCase().includes(q))
  )

  if (carregando) return <p className="text-muted-foreground">Carregando fornecedores...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar fornecedores: {erro}</p>

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Suprimentos</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Fornecedores</h1>
          <p className="mt-1 text-sm text-muted-foreground">Quem vende pra loja: contato, prazo e quanto já foi comprado de cada um.</p>
        </div>
        {podeCriar && (
          <div className="flex flex-wrap gap-2">
            {nomesSemCadastro.length > 0 && (
              <Button variant="outline" className="gap-2" disabled={importando} onClick={importarDasCompras}>
                <Download className="h-4 w-4" />
                {importando ? "Cadastrando..." : `Puxar ${nomesSemCadastro.length} das compras`}
              </Button>
            )}
            <Button variant="signal" className="gap-2" onClick={() => setEditando({ ...VAZIO })}>
              <Plus className="h-4 w-4" />
              Novo fornecedor
            </Button>
          </div>
        )}
      </div>

      <div className="lg-solid flex items-center gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, cidade ou contato..."
            className="h-10 rounded-full border-transparent bg-muted/50 pl-9 shadow-none"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <span className="ml-auto text-xs text-muted-foreground">{filtrados.length} fornecedor{filtrados.length === 1 ? "" : "es"}</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtrados.length === 0 ? (
          <div className="lg-glass col-span-full rounded-2xl px-6 py-16 text-center">
            <Building2 className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
            <p className="font-medium">Nenhum fornecedor cadastrado</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {nomesSemCadastro.length ? "Use \"Puxar das compras\" pra cadastrar os que você já usou." : "Cadastre quem vende pra loja."}
            </p>
          </div>
        ) : (
          filtrados.map((f) => {
            const cs = comprasDe(f)
            const total = cs.reduce((s, c) => s + Number(c.total ?? 0), 0)
            const ultima = cs.reduce((m, c) => (!m || c.criado_em > m ? c.criado_em : m), null)
            const zap = linkWhatsApp(f.telefone)
            return (
              <div key={f.id} className={`lg-solid flex flex-col gap-3 rounded-2xl p-4 ${f.ativo ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--stock)_14%,transparent)] text-sm font-bold text-[var(--stock)]">
                    {f.nome.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{f.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[f.contato, f.cidade].filter(Boolean).join(" · ") || "Sem contato cadastrado"}
                      {!f.ativo && " · inativo"}
                    </p>
                  </div>
                  {podeCriar && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditando(f)} aria-label={`Editar ${f.nome}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {podeExcluir && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                      onClick={() => setExcluir(f)}
                      aria-label={`Excluir ${f.nome}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-2.5 text-center">
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Comprado</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{reais(total)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Compras</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{cs.length}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Última</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{ultima ? new Date(ultima).toLocaleDateString("pt-BR") : "—"}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {zap && (
                    <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" asChild>
                      <a href={zap} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />{f.telefone}</a>
                    </Button>
                  )}
                  {f.email && (
                    <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" asChild>
                      <a href={`mailto:${f.email}`}><Mail className="h-3.5 w-3.5" />E-mail</a>
                    </Button>
                  )}
                  {f.prazoEntregaDias != null && (
                    <span className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />entrega em {f.prazoEntregaDias} dia{f.prazoEntregaDias === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      <FornecedorDialog fornecedor={editando} empresaId={empresaId} onOpenChange={(v) => !v && setEditando(null)} onSalvo={handleSalvo} />

      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {excluir?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              O cadastro some, mas as compras antigas continuam com o nome dele. Não dá pra desfazer. Se só parou de comprar, edite e marque como inativo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-500 text-white hover:bg-red-600" onClick={() => handleExcluir(excluir)}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function FornecedorDialog({ fornecedor, empresaId, onOpenChange, onSalvo }) {
  const [form, setForm] = useState(VAZIO)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (fornecedor) setForm({ ...VAZIO, ...fornecedor, prazoEntregaDias: fornecedor.prazoEntregaDias ?? "" })
  }, [fornecedor])

  if (!fornecedor) return null
  const novo = !fornecedor.id
  const campo = (k) => ({ value: form[k] ?? "", onChange: (e) => setForm((p) => ({ ...p, [k]: e.target.value })) })

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const { data, erro } = await salvarFornecedor({ empresaId, fornecedor: { ...form, id: fornecedor.id } })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    onSalvo(data, novo)
  }

  return (
    <Dialog open={!!fornecedor} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{novo ? "Novo fornecedor" : "Editar fornecedor"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="f-nome">Nome</Label>
            <Input id="f-nome" placeholder="Ex: Distribuidora XYZ" required {...campo("nome")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="f-contato">Pessoa de contato</Label>
              <Input id="f-contato" placeholder="Ex: João" {...campo("contato")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-tel">WhatsApp / telefone</Label>
              <Input id="f-tel" placeholder="(00) 00000-0000" {...campo("telefone")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-email">E-mail</Label>
              <Input id="f-email" type="email" placeholder="contato@fornecedor.com" {...campo("email")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-cidade">Cidade</Label>
              <Input id="f-cidade" {...campo("cidade")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-doc">CNPJ / CPF (opcional)</Label>
              <Input id="f-doc" {...campo("documento")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="f-prazo">Prazo de entrega (dias)</Label>
              <Input id="f-prazo" type="number" min="0" placeholder="Ex: 3" {...campo("prazoEntregaDias")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="f-obs">Observação</Label>
            <Textarea id="f-obs" rows={2} placeholder="Ex: pedido mínimo, forma de pagamento..." {...campo("observacao")} />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--signal)]" checked={form.ativo} onChange={(e) => setForm((p) => ({ ...p, ativo: e.target.checked }))} />
            Fornecedor ativo
          </label>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
            <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
