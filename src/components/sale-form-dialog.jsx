import { useState, useRef, useEffect } from "react"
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
import { LeitorCodigo } from "@/components/leitor-codigo"
import { Plus, Trash2, Search, ChevronsUpDown, UserRound, Users, UserPlus, ArrowLeft, Tag, Wallet, Wrench, ShieldAlert, FileText, Truck } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { listarListasPreco, precoNaLista } from "@/lib/precos"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const FORMAS_PAGAMENTO = [
  { id: "dinheiro", label: "Dinheiro" },
  { id: "pix", label: "Pix" },
  { id: "credito", label: "Cartão de crédito" },
  { id: "debito", label: "Cartão de débito" },
  { id: "maquininha", label: "Maquininha" },
  { id: "fiado", label: "Fiado / conta" },
]

// Nome exato do cliente "coringa" usado pra vendas sem cliente identificado.
// Precisa bater com o nome cadastrado na aba Clientes.
const NOME_CLIENTE_AVULSO = "Avulsos"

// Combobox genérico com busca — usado tanto pra cliente quanto pra produto.
// Abre uma lista com campo de busca no topo, filtra digitando, fecha sozinho
// ao clicar fora ou escolher um item.
//
// onCriarCliente (opcional): quando passado, mostra um rodapé fixo
// "+ Criar novo cliente" que abre um mini-formulário (nome + telefone) sem
// precisar sair do combobox. Ao salvar, o item novo já vem selecionado.
function ComboboxComBusca({
  itens,
  value,
  onChange,
  placeholder,
  buscarPlaceholder,
  renderItem,
  renderValor,
  onCriarCliente,
}) {
  const [open, setOpen] = useState(false)
  const [busca, setBusca] = useState("")
  const [criandoNovo, setCriandoNovo] = useState(false)
  const [novoNome, setNovoNome] = useState("")
  const [novoTelefone, setNovoTelefone] = useState("")
  const [salvandoNovo, setSalvandoNovo] = useState(false)
  const containerRef = useRef(null)
  const nomeInputRef = useRef(null)

  useEffect(() => {
    function handleClickFora(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
        setBusca("")
        setCriandoNovo(false)
      }
    }
    document.addEventListener("mousedown", handleClickFora)
    return () => document.removeEventListener("mousedown", handleClickFora)
  }, [])

  useEffect(() => {
    if (criandoNovo) {
      nomeInputRef.current?.focus()
    }
  }, [criandoNovo])

  const itemSelecionado = itens.find((i) => String(i.id) === String(value))

  const itensFiltrados = itens.filter((i) =>
    i.nome.toLowerCase().includes(busca.toLowerCase())
  )

  function abrirCriacao() {
    setCriandoNovo(true)
    setNovoNome(busca)
    setNovoTelefone("")
  }

  function cancelarCriacao() {
    setCriandoNovo(false)
    setNovoNome("")
    setNovoTelefone("")
  }

  async function handleSalvarNovo(e) {
    e?.preventDefault?.()
    if (!novoNome.trim() || salvandoNovo) return

    setSalvandoNovo(true)
    const novoCliente = await onCriarCliente({
      nome: novoNome.trim(),
      telefone: novoTelefone.trim(), // string vazia se não preencher, nunca null
    })
    setSalvandoNovo(false)

    if (novoCliente) {
      onChange(String(novoCliente.id))
      setOpen(false)
      setBusca("")
      cancelarCriacao()
    }
  }

  return (
    <div className="relative flex-1" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="sales-combobox-trigger flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors hover:bg-accent/50"
      >
        <span className={`truncate text-left ${itemSelecionado ? "" : "text-muted-foreground"}`}>
          {itemSelecionado ? renderValor(itemSelecionado) : placeholder}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="sales-combobox-menu absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
          {criandoNovo ? (
            // IMPORTANTE: isso não pode ser um <form> — ele fica dentro do
            // <form> da venda, e form aninhado é HTML inválido. O navegador
            // "quebra" a estrutura e o clique acaba disparando o submit do
            // form de fora (recarregando a página) em vez de criar o cliente.
            <div className="p-3 space-y-2">
              <div className="flex items-center gap-2 pb-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 -ml-1"
                  onClick={cancelarCriacao}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Button>
                <p className="text-sm font-medium">Novo cliente</p>
              </div>

              <Input
                ref={nomeInputRef}
                placeholder="Nome do cliente"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    e.stopPropagation()
                    handleSalvarNovo(e)
                  }
                }}
                className="h-8 text-sm"
              />
              <Input
                placeholder="Telefone (opcional)"
                value={novoTelefone}
                onChange={(e) => setNovoTelefone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    e.stopPropagation()
                    handleSalvarNovo(e)
                  }
                }}
                className="h-8 text-sm"
              />

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={cancelarCriacao}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!novoNome.trim() || salvandoNovo}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleSalvarNovo(e)
                  }}
                >
                  {salvandoNovo ? "Salvando..." : "Salvar e usar"}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <input
                  autoFocus
                  placeholder={buscarPlaceholder}
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="flex h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
                {itensFiltrados.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-muted-foreground text-center">
                    Nada encontrado.
                  </p>
                ) : (
                  itensFiltrados.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => {
                        onChange(String(i.id))
                        setOpen(false)
                        setBusca("")
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground ${
                        String(i.id) === String(value) ? "bg-accent/60" : ""
                      }`}
                    >
                      {renderItem(i)}
                    </button>
                  ))
                )}
              </div>

              {onCriarCliente && (
                <button
                  type="button"
                  onClick={abrirCriacao}
                  className="flex w-full items-center gap-2 border-t border-border px-3 py-2.5 text-left text-sm font-medium text-violet-400 transition-colors hover:bg-violet-500/10"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {busca.trim() ? `Criar cliente "${busca.trim()}"` : "Criar novo cliente"}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

// limiteDesconto: % máximo de desconto de quem está logado (null = sem limite, Dono/Gerente).
// modoOrcamento: mesmo formulário, mas salva um orçamento em vez de registrar a venda.
// onPedirLiberacao: chamado quando o desconto passa do limite (vira orçamento pro gerente liberar).
export function SaleFormDialog({ clientes, produtos, servicos = [], onAddSale, onClienteCriado, trigger, formaPagamentoPadrao = "dinheiro", limiteDesconto = null, modoOrcamento = false, onPedirLiberacao }) {
  const { empresaId } = useEmpresa()
  const [open, setOpen] = useState(false)
  const [modo, setModo] = useState("cliente") // "cliente" | "avulso"
  const [clienteId, setClienteId] = useState("")
  // formaPagamento começa com o padrão da loja (config) ou dinheiro.
  const [formaPagamento, setFormaPagamento] = useState(formaPagamentoPadrao)
  // precoUnitario começa vazio: vazio = usa o preço de tabela do produto/serviço.
  // Preenchido = sobrescreve o preço só nessa venda, sem mexer no cadastro.
  // tipo "servico" = item de Mão de Obra (tabela servicos). Vai pra venda_itens
  // com produto_id null, exatamente como já acontece com o item descritivo do
  // conserto (assistencia.jsx) e da entrada do rolo (rolo-dialog.jsx) — não é
  // um caminho novo, é o mesmo padrão que o projeto já usa pra itens sem produto.
  const [itens, setItens] = useState([{ tipo: "produto", itemId: "", quantidade: 1, precoUnitario: "" }])
  const [desconto, setDesconto] = useState("")
  const [valorRecebido, setValorRecebido] = useState("")
  const [entregarDepois, setEntregarDepois] = useState(false)
  const [validade, setValidade] = useState("")
  const [observacao, setObservacao] = useState("")
  // Lista de preço (Pacote 4): "" = preço normal.
  const [listas, setListas] = useState([])
  const [listaId, setListaId] = useState("")
  const listaAtual = listas.find((l) => String(l.id) === String(listaId)) ?? null

  useEffect(() => {
    if (!open) return
    listarListasPreco({ soAtivas: true }).then(({ data }) => setListas(data ?? []))
  }, [open])

  // Cliente com lista definida já puxa a lista dele.
  useEffect(() => {
    const c = clientes.find((x) => String(x.id) === String(clienteId))
    setListaId(c?.listaPrecoId ? String(c.listaPrecoId) : "")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId])

  const clienteAvulso = clientes.find(
    (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
  )
  // Lista de clientes pra busca não precisa mostrar o "Avulsos" — ele já tem a aba dele
  const clientesParaEscolher = clientes.filter((c) => c.id !== clienteAvulso?.id)

  function resetForm() {
    setModo("cliente")
    setClienteId("")
    setFormaPagamento(formaPagamentoPadrao)
    setItens([{ tipo: "produto", itemId: "", quantidade: 1, precoUnitario: "" }])
    setDesconto("")
    setValorRecebido("")
    setEntregarDepois(false)
    setValidade("")
    setObservacao("")
    setListaId("")
  }

  function trocarModo(novoModo) {
    setModo(novoModo)
    if (novoModo === "avulso") {
      setClienteId(clienteAvulso ? String(clienteAvulso.id) : "")
    } else {
      setClienteId("")
    }
  }

  // Cria o cliente direto no banco a partir do combobox e devolve o objeto
  // já no formato usado no front, pra poder ser selecionado na hora.
  async function handleCriarCliente({ nome, telefone }) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return null
    }
    const { data, error } = await supabase
      .from("clientes")
      .insert({ nome, telefone, total_compras: 0, empresa_id: empresaId })
      .select()
      .single()

    if (error) {
      alert("Erro ao criar cliente: " + error.message)
      return null
    }

    const novoCliente = {
      id: data.id,
      nome: data.nome,
      telefone: data.telefone,
      email: data.email,
      cidade: data.cidade,
      totalCompras: Number(data.total_compras ?? 0),
    }

    onClienteCriado?.(novoCliente)
    return novoCliente
  }

  function addItem(tipo = "produto") {
    setItens((prev) => [...prev, { tipo, itemId: "", quantidade: 1, precoUnitario: "" }])
  }

  function removeItem(index) {
    setItens((prev) => prev.filter((_, i) => i !== index))
  }

  // Bipou um código: se o produto já está na venda, soma 1; se tem uma linha
  // de produto vazia, usa ela; senão cria uma linha nova.
  function adicionarPorCodigo(produto) {
    const id = String(produto.id)
    setItens((prev) => {
      const ja = prev.findIndex((i) => i.tipo !== "servico" && String(i.itemId) === id)
      if (ja >= 0) {
        return prev.map((i, idx) => (idx === ja ? { ...i, quantidade: (Number(i.quantidade) || 0) + 1 } : i))
      }
      const vazia = prev.findIndex((i) => i.tipo !== "servico" && !i.itemId)
      if (vazia >= 0) {
        return prev.map((i, idx) => (idx === vazia ? { ...i, itemId: id } : i))
      }
      return [...prev, { tipo: "produto", itemId: id, quantidade: 1, precoUnitario: "" }]
    })
  }

  function updateItem(index, field, value) {
    setItens((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    )
  }

  // Origem de um item: produto de estoque ou serviço de mão de obra,
  // conforme o tipo escolhido na linha.
  function origemDoItem(item) {
    const lista = item.tipo === "servico" ? servicos : produtos
    return lista.find((o) => String(o.id) === String(item.itemId))
  }

  // Preço efetivo de um item: usa o que foi digitado manualmente, ou cai
  // pro preço de tabela do produto/serviço se o campo tiver em branco.
  function precoEfetivo(item, origem) {
    if (item.precoUnitario !== "" && item.precoUnitario != null && !Number.isNaN(Number(item.precoUnitario))) {
      return Number(item.precoUnitario)
    }
    return precoBase(item, origem)
  }

  // Preço "de tabela" do item: o da lista escolhida (só produtos) ou o normal.
  function precoBase(item, origem) {
    if (!origem) return 0
    if (item.tipo === "servico" || !listaAtual) return origem.preco ?? 0
    return precoNaLista(origem, listaAtual)
  }

  const itensValidos = itens.filter((i) => i.itemId && i.quantidade > 0)

  const subtotal = itensValidos.reduce((acc, item) => {
    const origem = origemDoItem(item)
    return acc + precoEfetivo(item, origem) * Number(item.quantidade)
  }, 0)

  // Desconto nunca deixa o total ficar negativo, mesmo que digitem um valor
  // maior que o subtotal por engano.
  const descontoNum = Math.min(Number(desconto) || 0, subtotal)
  const total = subtotal - descontoNum

  // Desconto "de verdade" = preço de tabela - total final (pega também quem
  // baixou o preço do item na mão). É ele que é comparado com o limite.
  const subtotalTabela = itensValidos.reduce((acc, item) => {
    const origem = origemDoItem(item)
    return acc + Math.max(precoBase(item, origem), precoEfetivo(item, origem)) * Number(item.quantidade)
  }, 0)
  const descontoTotal = Math.max(0, Math.round((subtotalTabela - total) * 100) / 100)
  const descontoPct = subtotalTabela > 0 ? (descontoTotal / subtotalTabela) * 100 : 0
  const passouDoLimite = limiteDesconto != null && descontoTotal > 0 && descontoPct > limiteDesconto + 0.01

  function handleSubmit(e) {
    e.preventDefault()
    if (!clienteId || itensValidos.length === 0) return

    const cliente = clientes.find((c) => String(c.id) === String(clienteId))

    // Quando tem desconto, ele é distribuído proporcionalmente entre os
    // produtos/serviços da venda (em vez de só abater do total). Assim o
    // preço salvo de cada item já reflete o desconto (em cima do preço já
    // editado manualmente, se houver), e o lucro calculado a partir dos
    // itens (preço - custo) fica correto.
    const fatorDesconto = subtotal > 0 ? total / subtotal : 1

    const itensCompletos = itensValidos.map((item) => {
      const origem = origemDoItem(item)
      const ehServico = item.tipo === "servico"
      return {
        // Serviço (mão de obra) não tem produto de estoque associado —
        // vai como produtoId null, igual ao item descritivo de troca/rolo
        // que já existe nesse mesmo fluxo (vendas.jsx já ignora estoque
        // quando o item não tem produtoId).
        produtoId: ehServico ? null : origem.id,
        // Prefixo "Mão de obra" pra Agenda/Relatórios saberem que é serviço.
        nome: ehServico && !origem.nome.startsWith("Mão de obra") ? `Mão de obra - ${origem.nome}` : origem.nome,
        preco: precoEfetivo(item, origem) * fatorDesconto,
        precoTabela: precoBase(item, origem),
        custoUnitario: ehServico ? 0 : origem.precoCusto,
        quantidade: Number(item.quantidade),
      }
    })

    const dados = {
      id: Date.now(),
      clienteId: cliente.id,
      clienteNome: cliente.nome,
      formaPagamento,
      itens: itensCompletos,
      subtotal: subtotalTabela,
      desconto: descontoTotal,
      total,
      situacao: entregarDepois ? "aguardando_entrega" : "concluida",
      validade,
      observacao,
      precisaLiberacao: passouDoLimite,
      data: new Date().toISOString(),
    }

    if (!modoOrcamento && passouDoLimite) {
      onPedirLiberacao?.(dados)
    } else {
      onAddSale(dados)
    }

    resetForm()
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) resetForm()
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Nova venda
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sales-dialog max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="sales-dialog-header">
          <DialogTitle className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">{modoOrcamento ? <FileText className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</span>{modoOrcamento ? "Novo orçamento" : "Nova venda"}</DialogTitle>
          <p className="text-sm text-muted-foreground">{modoOrcamento ? "Monte a proposta pro cliente. Quando ele aprovar, vira venda com um clique." : "Cliente, itens e pagamento em um único fluxo."}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="sales-form space-y-5">
          <div className="sales-form-section space-y-2">
            <Label>Cliente</Label>

            {/* Abas Cliente / Venda avulsa */}
            <div className="inline-flex rounded-md border border-border bg-muted/30 p-0.5">
              <button
                type="button"
                onClick={() => trocarModo("cliente")}
                className={`flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-sm font-medium transition-all ${
                  modo === "cliente"
                    ? "bg-violet-500/15 text-violet-400 shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserRound className="h-3.5 w-3.5" />
                Cliente
              </button>
              <button
                type="button"
                onClick={() => trocarModo("avulso")}
                className={`flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-sm font-medium transition-all ${
                  modo === "avulso"
                    ? "bg-violet-500/15 text-violet-400 shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Venda avulsa
              </button>
            </div>

            {modo === "cliente" ? (
              <ComboboxComBusca
                itens={clientesParaEscolher}
                value={clienteId}
                onChange={setClienteId}
                placeholder="Selecione o cliente"
                buscarPlaceholder="Buscar cliente..."
                renderValor={(c) => c.nome}
                renderItem={(c) => <span className="truncate">{c.nome}</span>}
                onCriarCliente={handleCriarCliente}
              />
            ) : clienteAvulso ? (
              <p className="text-sm text-muted-foreground pt-1">
                Essa venda vai ser registrada em <span className="text-foreground font-medium">Avulsos</span>,
                sem vincular a um cliente específico.
              </p>
            ) : (
              <p className="text-sm text-amber-500 pt-1">
                Não encontrei um cliente chamado "Avulsos" cadastrado. Crie um na aba Clientes
                pra poder usar a venda avulsa.
              </p>
            )}
          </div>

          {listas.length > 0 && (
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <Label className="flex items-center gap-1.5"><Tag className="h-3.5 w-3.5" />Lista de preço</Label>
              <Select value={listaId || "__normal__"} onValueChange={(v) => setListaId(v === "__normal__" ? "" : v)}>
                <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__normal__">Preço normal</SelectItem>
                  {listas.map((l) => (
                    <SelectItem key={l.id} value={String(l.id)}>
                      {l.nome}{l.ajustePercentual ? ` (${l.ajustePercentual > 0 ? "+" : ""}${l.ajustePercentual}%)` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="sales-form-products space-y-2 rounded-xl border border-border/75 bg-muted/20 p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <Label>Produtos e serviços</Label>
              <span className="text-[11px] text-muted-foreground">
                Preço em branco = usa o {listaAtual ? `da lista ${listaAtual.nome}` : "de tabela"}
              </span>
            </div>
            <LeitorCodigo produtos={produtos} onProduto={adicionarPorCodigo} />
            <div className="space-y-2">
              {itens.map((item, index) => {
                const ehServico = item.tipo === "servico"
                const origemSelecionada = origemDoItem(item)
                return (
                  <div key={index} className="sales-product-line flex items-center gap-2">
                    {ehServico ? (
                      <ComboboxComBusca
                        itens={servicos}
                        value={item.itemId}
                        onChange={(v) => updateItem(index, "itemId", v)}
                        placeholder="Selecione o serviço"
                        buscarPlaceholder="Buscar serviço..."
                        renderValor={(s) => `${s.nome} — R$ ${s.preco.toLocaleString("pt-BR")}`}
                        renderItem={(s) => (
                          <>
                            <span className="truncate">{s.nome}</span>
                            <span className="shrink-0 text-muted-foreground">
                              R$ {s.preco.toLocaleString("pt-BR")}
                            </span>
                          </>
                        )}
                      />
                    ) : (
                      <ComboboxComBusca
                        itens={produtos}
                        value={item.itemId}
                        onChange={(v) => updateItem(index, "itemId", v)}
                        placeholder="Selecione o produto"
                        buscarPlaceholder="Buscar produto..."
                        renderValor={(p) => `${p.nome} — R$ ${precoBase({ tipo: "produto" }, p).toLocaleString("pt-BR")}`}
                        renderItem={(p) => (
                          <>
                            <span className="truncate">
                              {p.nome}
                              {p.modelo && <span className="text-muted-foreground"> · {p.modelo}</span>}
                            </span>
                            <span className="shrink-0 text-muted-foreground">
                              R$ {precoBase({ tipo: "produto" }, p).toLocaleString("pt-BR")}
                            </span>
                          </>
                        )}
                      />
                    )}

                    <div className="relative w-24 shrink-0">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        R$
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="pl-6"
                        placeholder={
                          origemSelecionada ? precoBase(item, origemSelecionada).toLocaleString("pt-BR") : "0,00"
                        }
                        value={item.precoUnitario}
                        onChange={(e) => updateItem(index, "precoUnitario", e.target.value)}
                      />
                    </div>

                    <Input
                      type="number"
                      min="1"
                      className="w-16 shrink-0"
                      value={item.quantidade}
                      onChange={(e) => updateItem(index, "quantidade", e.target.value)}
                    />

                    {itens.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10 shrink-0"
                        onClick={() => removeItem(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap gap-2 mt-1">
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => addItem("produto")}>
                <Plus className="h-3.5 w-3.5" />
                Adicionar produto
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => addItem("servico")}>
                <Wrench className="h-3.5 w-3.5" />
                Adicionar serviço
              </Button>
            </div>
          </div>

          <div className="sales-form-section space-y-2">
            <Label className="flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5" />
              Cupom / desconto (opcional)
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                R$
              </span>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0,00"
                className="pl-9"
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
              />
            </div>
          </div>

          {modoOrcamento ? (
            <div className="sales-form-section grid gap-3 sm:grid-cols-[10rem_1fr]">
              <div className="space-y-2">
                <Label htmlFor="orc-validade">Válido até</Label>
                <Input id="orc-validade" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="orc-obs">Observação (opcional)</Label>
                <Textarea id="orc-obs" rows={2} placeholder="Ex: prazo de entrega, condições..." value={observacao} onChange={(e) => setObservacao(e.target.value)} />
              </div>
            </div>
          ) : (
          <div className="sales-form-section space-y-2">
            <Label className="flex items-center gap-1.5">Forma de pagamento</Label>
            <Select value={formaPagamento} onValueChange={setFormaPagamento}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Forma de pagamento" />
              </SelectTrigger>
              <SelectContent>
                {FORMAS_PAGAMENTO.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm text-muted-foreground">
              <input type="checkbox" className="size-4 accent-[var(--signal)]" checked={entregarDepois} onChange={(e) => setEntregarDepois(e.target.checked)} />
              <Truck className="h-3.5 w-3.5" />
              Entregar depois (encomenda / cliente busca outro dia)
            </label>
          </div>
          )}

          {passouDoLimite && (
            <div className="flex items-start gap-2 rounded-xl border border-[color-mix(in_srgb,var(--destructive)_35%,transparent)] bg-[color-mix(in_srgb,var(--destructive)_8%,transparent)] p-3 text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--destructive)]" />
              <p>
                Desconto de <strong>{descontoPct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</strong> passa do seu limite de{" "}
                <strong>{limiteDesconto.toLocaleString("pt-BR")}%</strong>.{" "}
                {modoOrcamento
                  ? "O orçamento vai ficar aguardando o gerente liberar."
                  : "A venda vira um orçamento e o gerente precisa liberar antes de concluir."}
              </p>
            </div>
          )}

          <div className="sales-checkout-summary space-y-1 border-t border-border pt-4">
            {descontoNum > 0 && (
              <>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Subtotal</span>
                  <span>R$ {subtotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-red-400">
                  <span>Desconto aplicado</span>
                  <span>- R$ {descontoNum.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between py-1">
              <span className="text-sm font-medium text-muted-foreground">Total da venda</span>
              <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                R$ {total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>

            {/* Calculadora de Troco - Ideia pika #3 */}
            {!modoOrcamento && (
            <div className="grid grid-cols-2 gap-4 mt-2 pt-2 border-t border-dashed border-border/50">
              <div className="space-y-1">
                <Label htmlFor="recebido" className="text-[10px] uppercase font-bold text-muted-foreground">Valor recebido (dinheiro)</Label>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>
                  <Input
                    id="recebido"
                    type="number"
                    placeholder="0,00"
                    className="h-8 pl-7 text-sm font-medium"
                    value={valorRecebido}
                    onChange={(e) => setValorRecebido(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col justify-end items-end pb-1">
                <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5 text-right w-full">Troco a devolver</p>
                <p className={`text-xl font-bold font-mono tabular-nums ${Number(valorRecebido) > total ? "text-amber-400" : "text-muted-foreground/30"}`}>
                  R$ {Number(valorRecebido) > total ? (Number(valorRecebido) - total).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "0,00"}
                </p>
              </div>
            </div>
            )}
          </div>

          <DialogFooter className="sales-dialog-footer gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="flex-1 sm:flex-none">
              Cancelar
            </Button>
            <Button 
              type="submit" 
              disabled={itensValidos.length === 0}
              className="flex-1 sm:flex-none bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 font-bold"
              onClick={() => {
                // Se estiver na correria e não escolheu cliente, assume Avulsos sozinho
                if (!clienteId && clienteAvulso) {
                  setClienteId(String(clienteAvulso.id))
                }
              }}
            >
              {modoOrcamento
                ? "Salvar orçamento"
                : passouDoLimite
                  ? "Pedir liberação ao gerente"
                  : !clienteId ? "Registrar agora (Avulso)" : "Registrar venda"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
