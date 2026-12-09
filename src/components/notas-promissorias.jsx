// src/components/notas-promissorias.jsx
import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { FileSignature, Printer, Trash2, CheckCircle2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { imprimirNotaPromissoria } from "@/lib/notaPromissoria"
import { NotaPromissoriaFormDialog } from "@/components/nota-promissoria-form-dialog"
import { useEmpresa } from "@/contexts/empresa-context"

function paraFront(row) {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    vendaId: row.venda_id,
    nomeDevedor: row.nome_devedor,
    cpfDevedor: row.cpf_devedor,
    itensComprados: row.itens_comprados,
    formaPagamento: row.forma_pagamento,
    valor: Number(row.valor),
    numeroParcela: row.numero_parcela,
    totalParcelas: row.total_parcelas,
    dataEmissao: row.data_emissao,
    dataVencimento: row.data_vencimento,
    status: row.status,
    observacoes: row.observacoes,
  }
}

function paraBanco(parcela) {
  return {
    cliente_id: parcela.clienteId,
    venda_id: parcela.vendaId,
    nome_devedor: parcela.nomeDevedor,
    cpf_devedor: parcela.cpfDevedor,
    itens_comprados: parcela.itensComprados,
    forma_pagamento: parcela.formaPagamento,
    valor: parcela.valor,
    numero_parcela: parcela.numeroParcela,
    total_parcelas: parcela.totalParcelas,
    data_vencimento: parcela.dataVencimento,
    observacoes: parcela.observacoes,
  }
}

function StatusBadge({ status, dataVencimento }) {
  const hoje = new Date().toISOString().slice(0, 10)
  const vencida = status === "Pendente" && dataVencimento < hoje
  const rotulo = vencida ? "Vencida" : status
  const cor =
    rotulo === "Pago"
      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
      : rotulo === "Vencida"
      ? "bg-red-500/10 text-red-400 border-red-500/20"
      : "bg-amber-500/10 text-amber-400 border-amber-500/20"

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cor}`}>
      {rotulo}
    </span>
  )
}

const FORMA_PAGAMENTO_LABEL = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao: "Cartão",
  parcelado: "Parcelado",
}

function FormaPagamentoBadge({ formaPagamento }) {
  if (!formaPagamento) return null
  return (
    <span className="inline-flex items-center rounded-full border border-sky-500/20 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-400">
      {FORMA_PAGAMENTO_LABEL[formaPagamento] ?? formaPagamento}
    </span>
  )
}

// configLoja: { nomeLoja, cidade } — mesmo objeto que Vendas.jsx já monta pro recibo
export function NotasPromissorias({ clientes, vendas, configLoja }) {
  const { empresaId } = useEmpresa()
  const [notas, setNotas] = useState([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    carregarNotas()
  }, [])

  async function carregarNotas() {
    setCarregando(true)
    const { data, error } = await supabase
      .from("notas_promissorias")
      .select("*")
      .order("data_vencimento", { ascending: true })

    if (!error) setNotas(data.map(paraFront))
    setCarregando(false)
  }

  async function handleCreate(parcelas) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    const parcelasComEmpresa = parcelas.map((p) => ({
      ...paraBanco(p),
      empresa_id: empresaId,
    }))

    const { data, error } = await supabase
      .from("notas_promissorias")
      .insert(parcelasComEmpresa)
      .select()

    if (error) {
      alert("Erro ao gerar nota promissória: " + error.message)
      return
    }

    setNotas((prev) =>
      [...prev, ...data.map(paraFront)].sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))
    )
  }

  async function handleMarcarPago(id) {
    const { error } = await supabase
      .from("notas_promissorias")
      .update({ status: "Pago" })
      .eq("id", id)

    if (error) {
      alert("Erro ao atualizar status: " + error.message)
      return
    }
    setNotas((prev) => prev.map((n) => (n.id === id ? { ...n, status: "Pago" } : n)))
  }

  async function handleDelete(id) {
    const { error } = await supabase.from("notas_promissorias").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir nota: " + error.message)
      return
    }
    setNotas((prev) => prev.filter((n) => n.id !== id))
  }

  function handlePrint(nota) {
    imprimirNotaPromissoria({
      valor: nota.valor,
      dataVencimento: nota.dataVencimento,
      dataEmissao: nota.dataEmissao,
      nomeDevedor: nota.nomeDevedor,
      cpfDevedor: nota.cpfDevedor,
      itensComprados: nota.itensComprados,
      formaPagamento: FORMA_PAGAMENTO_LABEL[nota.formaPagamento] ?? nota.formaPagamento,
      numeroParcela: nota.numeroParcela,
      totalParcelas: nota.totalParcelas,
      observacoes: nota.observacoes,
      nomeLoja: configLoja?.nomeLoja,
      cidade: configLoja?.cidade,
    })
  }

  return (
    <Card className="card-glow border-border shadow-md border-t-2 border-t-violet-500">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-violet-400" />
          <CardTitle className="text-base">Notas promissórias</CardTitle>
        </div>
        <NotaPromissoriaFormDialog clientes={clientes} vendas={vendas} onCreate={handleCreate} />
      </CardHeader>
      <CardContent>
        {carregando ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : notas.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma nota promissória cadastrada.</p>
        ) : (
          <div className="space-y-1">
            {notas.map((nota) => (
              <div
                key={nota.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5 border-t border-dashed border-border first:border-t-0"
              >
                <div className="min-w-0 flex-1 basis-44">
                  <p className="font-medium truncate">
                    {nota.nomeDevedor}
                    {nota.totalParcelas > 1 && (
                      <span className="text-xs text-muted-foreground font-normal ml-1.5">
                        ({nota.numeroParcela}/{nota.totalParcelas})
                      </span>
                    )}
                  </p>
                  {nota.itensComprados && (
                    <p className="text-xs text-muted-foreground truncate">{nota.itensComprados}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Vence em {new Date(nota.dataVencimento + "T00:00:00").toLocaleDateString("pt-BR")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 max-sm:w-full max-sm:justify-end sm:gap-3">
                  <span className="font-mono tabular-nums font-semibold max-sm:mr-auto">
                    R$ {nota.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </span>
                  <FormaPagamentoBadge formaPagamento={nota.formaPagamento} />
                  <StatusBadge status={nota.status} dataVencimento={nota.dataVencimento} />

                  {nota.status !== "Pago" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
                      title="Marcar como pago"
                      onClick={() => handleMarcarPago(nota.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10"
                    title="Imprimir"
                    onClick={() => handlePrint(nota)}
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir nota promissória?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Tem certeza que quer excluir a nota de "{nota.nomeDevedor}"? Essa ação não pode ser desfeita.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-red-500 hover:bg-red-600 text-white"
                          onClick={() => handleDelete(nota.id)}
                        >
                          Excluir
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}