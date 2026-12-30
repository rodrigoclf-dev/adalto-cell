import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Search, Trash2, Package, Wrench, PencilLine } from "lucide-react"

// Estado do aparelho na entrada (marca o que o cliente e a loja conferiram juntos)
export const CHECKLIST_ENTRADA = [
  "Liga",
  "Tela trincada",
  "Touch funcionando",
  "Câmeras ok",
  "Som/microfone ok",
  "Carrega",
  "Bateria estufada",
  "Molhou",
  "Botões ok",
  "Riscos na carcaça",
  "Face ID / digital ok",
  "Com senha",
]

const moedaBR = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

/** Soma das peças e serviços da OS. */
export function somaItensOS(itens) {
  return Math.round((itens ?? []).reduce((s, i) => s + (Number(i.preco) || 0) * (Number(i.quantidade) || 0), 0) * 100) / 100
}

const NOME_CLIENTE_AVULSO = "Avulsos"

export const STATUS_LISTA = [
  "Aguardando avaliação",
  "Aguardando peça",
  "Em conserto",
  "Pronto p/ retirada",
  "Entregue",
  "Cancelado",
]

export function OSFormDialog({ clientes, produtos = [], servicos = [], equipe = [], garantiaPadrao = 90, onAddOS, onEditOS, osEditando, trigger, open, onOpenChange }) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const dialogOpen = isControlled ? open : internalOpen
  const setOpen = isControlled ? onOpenChange : setInternalOpen

  const [modo, setModo] = useState("cadastrado") // "cadastrado" | "avulso"
  const [clienteId, setClienteId] = useState("")
  const [buscaCliente, setBuscaCliente] = useState("")
  const [clienteNomeAvulso, setClienteNomeAvulso] = useState("")
  const [clienteTelefoneAvulso, setClienteTelefoneAvulso] = useState("")
  const [aparelho, setAparelho] = useState("")
  const [defeito, setDefeito] = useState("")
  const [observacoes, setObservacoes] = useState("")
  const [valorOrcado, setValorOrcado] = useState("")
  const [valorFinal, setValorFinal] = useState("")
  const [status, setStatus] = useState(STATUS_LISTA[0])
  // Pacote 5
  const [tecnicoId, setTecnicoId] = useState("")
  const [previsao, setPrevisao] = useState("")
  const [imei, setImei] = useState("")
  const [senha, setSenha] = useState("")
  const [acessorios, setAcessorios] = useState("")
  const [checklist, setChecklist] = useState([])
  const [itens, setItens] = useState([])
  const [garantiaDias, setGarantiaDias] = useState(String(garantiaPadrao))
  const [buscaItem, setBuscaItem] = useState("")
  const [abaItem, setAbaItem] = useState("peca") // "peca" | "servico"

  const isEditMode = !!osEditando

  const clientesFiltrados = clientes.filter((c) =>
    c.nome.toLowerCase().includes(buscaCliente.toLowerCase())
  )

  useEffect(() => {
    if (dialogOpen && osEditando) {
      setModo(osEditando.clienteId ? "cadastrado" : "avulso")
      setClienteId(osEditando.clienteId ? String(osEditando.clienteId) : "")
      setAparelho(osEditando.aparelho)
      setDefeito(osEditando.defeito)
      setObservacoes(osEditando.observacoes ?? "")
      setValorOrcado(String(osEditando.valorOrcado ?? ""))
      setValorFinal(String(osEditando.valorFinal ?? ""))
      setStatus(osEditando.status)
      setTecnicoId(osEditando.tecnicoId ?? "")
      setPrevisao(osEditando.previsaoEntrega ?? "")
      setImei(osEditando.imei ?? "")
      setSenha(osEditando.senhaAparelho ?? "")
      setAcessorios(osEditando.acessorios ?? "")
      setChecklist(osEditando.checklist ?? [])
      setItens(osEditando.itens ?? [])
      setGarantiaDias(osEditando.garantiaDias != null ? String(osEditando.garantiaDias) : String(garantiaPadrao))
    } else if (dialogOpen && !osEditando) {
      resetForm()
    }
  }, [dialogOpen, osEditando])

  function resetForm() {
    setModo("cadastrado")
    setClienteId("")
    setBuscaCliente("")
    setClienteNomeAvulso("")
    setClienteTelefoneAvulso("")
    setAparelho("")
    setDefeito("")
    setObservacoes("")
    setValorOrcado("")
    setValorFinal("")
    setStatus(STATUS_LISTA[0])
    setTecnicoId("")
    setPrevisao("")
    setImei("")
    setSenha("")
    setAcessorios("")
    setChecklist([])
    setItens([])
    setGarantiaDias(String(garantiaPadrao))
    setBuscaItem("")
    setAbaItem("peca")
  }

  function alternarChecklist(item) {
    setChecklist((prev) => (prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]))
  }

  function adicionarItem(item) {
    setItens((prev) => [...prev, item])
    setBuscaItem("")
  }

  function mudarItem(idx, campo, valor) {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it)))
  }

  const somaItens = somaItensOS(itens)
  const qBusca = buscaItem.trim().toLowerCase()
  const sugestoes = !qBusca
    ? []
    : (abaItem === "peca" ? produtos : servicos)
        .filter((p) => `${p.nome} ${p.modelo ?? ""}`.toLowerCase().includes(qBusca))
        .slice(0, 6)

  function handleSubmit(e) {
    e.preventDefault()

    if (!aparelho.trim() || !defeito.trim()) return
    if (modo === "cadastrado" && !clienteId) return

    let clienteInfo
    if (modo === "cadastrado") {
      const cliente = clientes.find((c) => String(c.id) === clienteId)
      clienteInfo = {
        clienteId: cliente.id,
        clienteNome: cliente.nome,
        clienteTelefone: cliente.telefone,
      }
    } else {
      const clienteAvulso = clientes.find(
        (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
      )
      clienteInfo = {
        clienteId: clienteAvulso?.id ?? null,
        clienteNome: NOME_CLIENTE_AVULSO,
        clienteTelefone: null,
      }
    }

    const dadosOS = {
      ...clienteInfo,
      aparelho: aparelho.trim(),
      defeito: defeito.trim(),
      observacoes: observacoes.trim() || null,
      valorOrcado: Number(valorOrcado) || 0,
      valorFinal: Number(valorFinal) || 0,
      status,
      tecnicoId: tecnicoId || null,
      previsaoEntrega: previsao || null,
      imei: imei.trim() || null,
      senhaAparelho: senha.trim() || null,
      acessorios: acessorios.trim() || null,
      checklist,
      itens: itens
        .filter((i) => i.nome?.trim() && Number(i.quantidade) > 0)
        .map((i) => ({ ...i, quantidade: Number(i.quantidade) || 1, preco: Number(i.preco) || 0, custo: Number(i.custo) || 0 })),
      garantiaDias: garantiaDias === "" ? null : Math.max(0, Number(garantiaDias) || 0),
    }

    if (isEditMode) {
      onEditOS({ ...osEditando, ...dadosOS })
    } else {
      onAddOS(dadosOS)
    }

    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={dialogOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Nova OS
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Editar ordem de serviço" : "Nova ordem de serviço"}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setModo("cadastrado")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "cadastrado" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Cliente cadastrado
          </button>
          <button
            type="button"
            onClick={() => setModo("avulso")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "avulso" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Cliente avulso
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {modo === "cadastrado" ? (
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select
                value={clienteId}
                onValueChange={setClienteId}
                onOpenChange={(v) => {
                  if (!v) setBuscaCliente("")
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o cliente" />
                </SelectTrigger>
                <SelectContent>
                  <div
                    className="sticky -top-1 z-10 mb-1 bg-popover p-1.5"
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Buscar cliente..."
                        value={buscaCliente}
                        onChange={(e) => setBuscaCliente(e.target.value)}
                        className="h-8 pl-7 text-sm"
                        autoFocus
                      />
                    </div>
                  </div>
                  {clientesFiltrados.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome}
                    </SelectItem>
                  ))}
                  {clientesFiltrados.length === 0 && (
                    <p className="py-3 text-center text-sm text-muted-foreground">
                      Nenhum cliente encontrado.
                    </p>
                  )}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground pt-1">
              Esta OS será registrada para o cliente <span className="text-foreground font-medium">Avulsos</span>.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="aparelho">Aparelho</Label>
            <Input
              id="aparelho"
              placeholder="Ex: iPhone 13, Galaxy S23..."
              value={aparelho}
              onChange={(e) => setAparelho(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="defeito">Defeito relatado</Label>
            <Textarea
              id="defeito"
              placeholder="Ex: Tela quebrada, não liga, bateria viciada..."
              value={defeito}
              onChange={(e) => setDefeito(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="os-imei">IMEI / número de série</Label>
              <Input id="os-imei" placeholder="Opcional" value={imei} onChange={(e) => setImei(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="os-senha">Senha / padrão</Label>
              <Input id="os-senha" placeholder="Pra testar o aparelho" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="os-acess">Deixou junto</Label>
              <Input id="os-acess" placeholder="Ex: capinha, chip" value={acessorios} onChange={(e) => setAcessorios(e.target.value)} />
            </div>
          </div>
          <p className="-mt-2 text-[11px] text-muted-foreground">A senha só aparece aqui dentro do sistema. Não vai no link que o cliente recebe.</p>

          <div className="space-y-2">
            <Label>Como o aparelho chegou</Label>
            <div className="flex flex-wrap gap-1.5">
              {CHECKLIST_ENTRADA.map((c) => {
                const marcado = checklist.includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => alternarChecklist(c)}
                    aria-pressed={marcado}
                    className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${marcado ? "border-transparent bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
                  >
                    {c}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Peças e serviços</Label>
              <div className="flex gap-1">
                {[["peca", "Peça do estoque", Package], ["servico", "Serviço", Wrench]].map(([id, label, Icone]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setAbaItem(id); setBuscaItem("") }}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${abaItem === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    <Icone className="h-3.5 w-3.5" />{label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => adicionarItem({ tipo: "livre", nome: "", quantidade: 1, preco: "", custo: 0 })}
                  className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <PencilLine className="h-3.5 w-3.5" />Outro
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 pl-8"
                placeholder={abaItem === "peca" ? "Buscar peça no estoque (ex: tela, bateria)..." : "Buscar serviço..."}
                value={buscaItem}
                onChange={(e) => setBuscaItem(e.target.value)}
              />
              {sugestoes.length > 0 && (
                <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-border bg-popover shadow-md">
                  {sugestoes.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                      onClick={() =>
                        adicionarItem(
                          abaItem === "peca"
                            ? { tipo: "peca", produtoId: p.id, nome: p.modelo ? `${p.nome} · ${p.modelo}` : p.nome, quantidade: 1, preco: p.preco, custo: p.precoCusto ?? 0 }
                            : { tipo: "servico", servicoId: p.id, nome: p.nome, quantidade: 1, preco: p.preco, custo: 0 }
                        )
                      }
                    >
                      <span className="truncate">
                        {p.nome}
                        {p.modelo ? <span className="text-muted-foreground"> · {p.modelo}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {abaItem === "peca" ? `${p.estoque ?? 0} un · ` : ""}{moedaBR(p.preco)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {itens.length > 0 && (
              <div className="divide-y divide-border">
                {itens.map((it, idx) => (
                  <div key={idx} className="flex items-center gap-2 py-1.5">
                    {it.tipo === "peca" ? <Package className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : it.tipo === "servico" ? <Wrench className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <PencilLine className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    {it.tipo === "livre" ? (
                      <Input className="h-8 flex-1" placeholder="Descrição" value={it.nome} onChange={(e) => mudarItem(idx, "nome", e.target.value)} />
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm">{it.nome}</span>
                    )}
                    <Input type="number" min="1" aria-label="Quantidade" className="h-8 w-14 text-center" value={it.quantidade} onChange={(e) => mudarItem(idx, "quantidade", e.target.value)} />
                    <Input type="number" min="0" step="0.01" aria-label="Preço" className="h-8 w-24 text-right" value={it.preco} onChange={(e) => mudarItem(idx, "preco", e.target.value)} />
                    <button type="button" aria-label="Tirar" className="text-muted-foreground hover:text-red-500" onClick={() => setItens((prev) => prev.filter((_, i) => i !== idx))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm">
                  <span className="text-muted-foreground">Soma das peças e serviços</span>
                  <span className="flex items-center gap-2">
                    <strong className="tabular-nums">{moedaBR(somaItens)}</strong>
                    <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setValorFinal(String(somaItens))}>
                      usar no valor final
                    </button>
                  </span>
                </div>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">Quando a OS for entregue, as peças saem do estoque sozinhas e entram na venda.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Técnico</Label>
              <Select value={tecnicoId || "__ninguem__"} onValueChange={(v) => setTecnicoId(v === "__ninguem__" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ninguem__">Ninguém ainda</SelectItem>
                  {equipe.filter((m) => m.ativo !== false).map((m) => (
                    <SelectItem key={m.usuario_id} value={m.usuario_id}>{m.nome_exibicao || m.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="os-prev">Previsão de entrega</Label>
              <Input id="os-prev" type="date" value={previsao} onChange={(e) => setPrevisao(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="os-gar">Garantia (dias)</Label>
              <Input id="os-gar" type="number" min="0" value={garantiaDias} onChange={(e) => setGarantiaDias(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações internas (opcional)</Label>
            <Textarea
              id="observacoes"
              placeholder="Ex: peça encomendada, senha do aparelho..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="valorOrcado">Valor de custo (R$)</Label>
              <Input
                id="valorOrcado"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valorOrcado}
                onChange={(e) => setValorOrcado(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="valorFinal">Valor final (R$)</Label>
              <Input
                id="valorFinal"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valorFinal}
                onChange={(e) => setValorFinal(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_LISTA.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isEditMode ? "Salvar alterações" : "Abrir OS"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}