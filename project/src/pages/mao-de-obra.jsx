import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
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
} from "@/components/ui/alert-dialog"
import { Search, Hammer, Wrench, Trash2, Pencil } from "lucide-react"
import { ServicoFormDialog } from "@/components/servico-form-dialog"
import { supabase } from "@/lib/supabase"
import { registrarAuditoria, diffCampos } from "@/lib/auditoria"

function paraFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    descricao: row.descricao ?? "",
    preco: Number(row.preco),
    data: row.criado_em,
  }
}

function paraBanco(servico) {
  return {
    nome: servico.nome,
    descricao: servico.descricao || null,
    preco: servico.preco,
  }
}

function StatCard({ icon: Icon, label, valor, colorClasses, glowShadow, gradientClasses }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorClasses} ${glowShadow}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent>
        <p className={`text-3xl font-bold ${gradientClasses}`}>{valor}</p>
      </CardContent>
    </Card>
  )
}

// Cartão de serviço, no mesmo estilo dos cartões de OS da Assistência.
function ServicoCard({ servico, onEdit, onDelete }) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <>
      <Card className="card-glow border-border shadow-md">
        <CardContent className="pt-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold truncate">{servico.nome}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {new Date(servico.data).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                })}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10"
                onClick={() => onEdit(servico)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <p className="text-sm text-muted-foreground line-clamp-2">
            {servico.descricao || "Sem descrição."}
          </p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/20 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-400">
              <Wrench className="h-3 w-3" />
              Mão de obra
            </span>
            <p className="text-right font-mono tabular-nums font-semibold text-emerald-400">
              R$ {servico.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir serviço?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir o serviço "{servico.nome}"? Essa ação não pode ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => onDelete(servico.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function MaoDeObra() {
  const [servicos, setServicos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [editando, setEditando] = useState(null)
  const [dialogAberto, setDialogAberto] = useState(false)

  useEffect(() => {
    carregarServicos()
  }, [])

  async function carregarServicos() {
    setCarregando(true)
    const { data, error } = await supabase
      .from("servicos")
      .select("*")
      .order("criado_em", { ascending: false })

    if (error) {
      setErro(error.message)
    } else {
      setServicos(data.map(paraFront))
      setErro(null)
    }
    setCarregando(false)
  }

  async function handleAddServico(novoServico) {
    const { data, error } = await supabase
      .from("servicos")
      .insert(paraBanco(novoServico))
      .select()
      .single()

    if (error) {
      alert("Erro ao salvar serviço: " + error.message)
      return
    }
    setServicos((prev) => [paraFront(data), ...prev])
    registrarAuditoria({
      acao: "criar",
      entidade: "servico",
      entidadeId: data.id,
      entidadeNome: data.nome,
    })
  }

  async function handleEditServico(servicoAtualizado) {
    const servicoAnterior = servicos.find((s) => s.id === servicoAtualizado.id)

    const { data, error } = await supabase
      .from("servicos")
      .update(paraBanco(servicoAtualizado))
      .eq("id", servicoAtualizado.id)
      .select()
      .single()

    if (error) {
      alert("Erro ao editar serviço: " + error.message)
      return
    }
    const servicoNovo = paraFront(data)
    setServicos((prev) => prev.map((s) => (s.id === data.id ? servicoNovo : s)))
    registrarAuditoria({
      acao: "editar",
      entidade: "servico",
      entidadeId: data.id,
      entidadeNome: data.nome,
      alteracoes: diffCampos(servicoAnterior, servicoNovo, ["nome", "descricao", "preco"]),
    })
    setEditando(null)
  }

  async function handleDeleteServico(id) {
    const servico = servicos.find((s) => s.id === id)
    const { error } = await supabase.from("servicos").delete().eq("id", id)

    if (error) {
      alert("Erro ao excluir serviço: " + error.message)
      return
    }
    setServicos((prev) => prev.filter((s) => s.id !== id))
    registrarAuditoria({
      acao: "excluir",
      entidade: "servico",
      entidadeId: id,
      entidadeNome: servico?.nome,
    })
  }

  const servicosFiltrados = servicos.filter((s) =>
    `${s.nome} ${s.descricao ?? ""}`.toLowerCase().includes(busca.toLowerCase())
  )

  const precoTotal = servicos.reduce((acc, s) => acc + s.preco, 0)
  const precoMedio = servicos.length > 0 ? precoTotal / servicos.length : 0

  if (carregando) {
    return <p className="text-muted-foreground">Carregando mão de obra...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar serviços: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
            <Hammer className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Mão de Obra</h1>
            <p className="text-sm text-muted-foreground">Serviços e valores de mão de obra da loja</p>
          </div>
        </div>
        <ServicoFormDialog onAddServico={handleAddServico} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={Hammer}
          label="Serviços cadastrados"
          valor={servicos.length}
          colorClasses="bg-violet-500/10 text-violet-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={Wrench}
          label="Preço médio"
          valor={`R$ ${precoMedio.toLocaleString("pt-BR")}`}
          colorClasses="bg-blue-500/10 text-blue-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(59,130,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={Search}
          label="Menor preço"
          valor={
            servicos.length > 0
              ? `R$ ${Math.min(...servicos.map((s) => s.preco)).toLocaleString("pt-BR")}`
              : "—"
          }
          colorClasses="bg-emerald-500/10 text-emerald-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(16,185,129,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent"
        />
      </div>

      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar serviço..."
          className="pl-8"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {servicosFiltrados.map((servico) => (
          <ServicoCard
            key={servico.id}
            servico={servico}
            onEdit={(s) => {
              setEditando(s)
              setDialogAberto(true)
            }}
            onDelete={handleDeleteServico}
          />
        ))}
        {servicosFiltrados.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-10">
            {busca
              ? "Nenhum serviço encontrado para essa busca."
              : "Nenhum serviço cadastrado ainda. Crie o primeiro com o botão \"Novo serviço\"."}
          </p>
        )}
      </div>

      <ServicoFormDialog
        onEditServico={handleEditServico}
        servicoEditando={editando}
        open={dialogAberto}
        onOpenChange={(v) => {
          setDialogAberto(v)
          if (!v) setEditando(null)
        }}
        trigger={<span className="hidden" />}
      />
    </div>
  )
}