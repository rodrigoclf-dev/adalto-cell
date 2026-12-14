import { useEffect, useMemo, useState } from "react"
import { Users2, Plus, Loader2, MoreVertical, Crown, ShieldCheck } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/contexts/auth-context"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { registrarAuditoria } from "@/lib/auditoria"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// Papéis disponíveis para atribuir a um membro. As mesmas regras de quem
// pode escolher qual papel são reforçadas de novo no banco (RPCs
// convidar_membro_empresa / gerenciar_usuario_empresa) — o frontend só
// evita mostrar opções que o backend recusaria de qualquer forma.
const PAPEIS = ["Dono", "Gerente", "Funcionário", "Caixa", "Estoquista"]

function papeisPermitidosPara(meuPapel) {
  if (meuPapel === "Dono") return PAPEIS
  if (meuPapel === "Gerente") return PAPEIS.filter((p) => p !== "Dono" && p !== "Gerente")
  return []
}

function IconePapel({ papel }) {
  if (papel === "Dono") return <Crown className="h-4 w-4 text-violet-500" />
  if (papel === "Gerente") return <ShieldCheck className="h-4 w-4 text-blue-500" />
  return <Users2 className="h-4 w-4 text-muted-foreground" />
}

export function Equipe() {
  const { usuario } = useAuth()
  const { empresaId } = useEmpresa()
  const { equipe, carregandoEquipe, recarregarEquipe } = useOperador()

  const [dialogAberto, setDialogAberto] = useState(false)
  const [membroEditando, setMembroEditando] = useState(null)

  // MEU papel na empresa atual: a fonte principal é a lista `equipe`, que o
  // OperadorProvider já carrega via listar_equipe_empresa() — uma função
  // SECURITY DEFINER, ou seja, independe de RLS e é a MESMA fonte de dados
  // já usada para desenhar a tabela abaixo. Isso elimina qualquer corrida
  // de timing entre EmpresaProvider/OperadorProvider/Equipe: quando a tabela
  // está pronta (carregandoEquipe = false), meu próprio papel também está.
  const meuVinculo = useMemo(
    () => equipe.find((m) => m.usuario_id === usuario?.id) ?? null,
    [equipe, usuario?.id]
  )

  // Rede de segurança: só entra em ação se, mesmo com a equipe já carregada,
  // minha própria linha não aparecer nela (ex: alguma corrida bem rara no
  // primeiro carregamento). Consulta direta a usuarios_empresas — permitida
  // pela policy de "própria linha", que já existe desde
  // migration_isolamento_equipe_por_empresa.sql.
  const [meuPapelFallback, setMeuPapelFallback] = useState(null)
  const [carregandoFallback, setCarregandoFallback] = useState(false)

  useEffect(() => {
    let cancelado = false

    async function buscarFallback() {
      if (carregandoEquipe || meuVinculo || !usuario?.id || !empresaId) {
        setMeuPapelFallback(null)
        setCarregandoFallback(false)
        return
      }
      setCarregandoFallback(true)
      const { data, error } = await supabase
        .from("usuarios_empresas")
        .select("papel")
        .eq("usuario_id", usuario.id)
        .eq("empresa_id", empresaId)
        .eq("ativo", true)
        .maybeSingle()
      if (cancelado) return
      if (error) {
        console.error("Erro ao verificar seu cargo nesta empresa (fallback):", error.message)
        setMeuPapelFallback(null)
      } else {
        setMeuPapelFallback(data?.papel ?? null)
      }
      setCarregandoFallback(false)
    }

    buscarFallback()
    return () => {
      cancelado = true
    }
  }, [carregandoEquipe, meuVinculo, usuario?.id, empresaId])

  const meuPapel = meuVinculo?.papel ?? meuPapelFallback
  const souGestor = meuPapel === "Dono" || meuPapel === "Gerente"
  const carregando = carregandoEquipe || carregandoFallback

  if (carregando) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="lg-eyebrow">Gestão</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Equipe</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie quem possui acesso à empresa. Cada empresa tem sua própria equipe — ninguém aqui é
            compartilhado com outras empresas.
          </p>
        </div>
        {souGestor && (
          <Button onClick={() => setDialogAberto(true)} className="gap-2">
            <Plus className="h-4 w-4" /> Adicionar membro
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table className="mobile-table">
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Cargo</TableHead>
              <TableHead>Status</TableHead>
              {souGestor && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {equipe.length === 0 ? (
              <TableRow>
                <TableCell colSpan={souGestor ? 5 : 4} className="py-10 text-center text-sm text-muted-foreground">
                  Nenhum membro encontrado para esta empresa.
                </TableCell>
              </TableRow>
            ) : (
              equipe.map((membro) => (
                <TableRow key={membro.usuario_id}>
                  <TableCell data-label="Membro" className="flex items-center gap-2 font-medium">
                    <IconePapel papel={membro.papel} />
                    {membro.nome_exibicao?.trim() || membro.email}
                    {membro.usuario_id === usuario?.id && (
                      <span className="text-xs text-muted-foreground">(você)</span>
                    )}
                  </TableCell>
                  <TableCell data-label="E-mail" className="text-muted-foreground">{membro.email}</TableCell>
                  <TableCell data-label="Cargo">{membro.papel}</TableCell>
                  <TableCell data-label="Status">
                    <Badge variant={membro.ativo ? "default" : "secondary"}>
                      {membro.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                  </TableCell>
                  {souGestor && (
                    <TableCell data-label="Ações">
                      {podeGerenciar(meuPapel, membro.papel) && membro.usuario_id !== usuario?.id ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setMembroEditando(membro)}>
                              Editar / alterar cargo
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdicionarMembroDialog
        aberto={dialogAberto}
        onOpenChange={setDialogAberto}
        meuPapel={meuPapel}
        empresaId={empresaId}
        onSucesso={recarregarEquipe}
      />

      {membroEditando && (
        <EditarMembroDialog
          membro={membroEditando}
          meuPapel={meuPapel}
          empresaId={empresaId}
          onOpenChange={(aberto) => !aberto && setMembroEditando(null)}
          onSucesso={() => {
            setMembroEditando(null)
            recarregarEquipe()
          }}
        />
      )}
    </div>
  )
}

// Mesma regra de gerenciar_usuario_empresa(): Gerente não gerencia Dono nem
// outro Gerente. É só uma otimização visual — o banco recusa de qualquer
// forma se alguém tentar burlar isso.
function podeGerenciar(meuPapel, papelAlvo) {
  if (meuPapel === "Dono") return true
  if (meuPapel === "Gerente") return papelAlvo !== "Dono" && papelAlvo !== "Gerente"
  return false
}

function AdicionarMembroDialog({ aberto, onOpenChange, meuPapel, empresaId, onSucesso }) {
  const [nome, setNome] = useState("")
  const [email, setEmail] = useState("")
  const [papel, setPapel] = useState("Funcionário")
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [resultado, setResultado] = useState(null)

  const opcoesPapel = papeisPermitidosPara(meuPapel)

  function limparEFechar(aberto) {
    onOpenChange(aberto)
    if (!aberto) {
      setNome("")
      setEmail("")
      setPapel("Funcionário")
      setErro("")
      setResultado(null)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setErro("")
    setResultado(null)
    if (!email.trim()) {
      setErro("Informe o e-mail do membro.")
      return
    }
    setEnviando(true)
    try {
      const { data, error } = await supabase.functions.invoke("convidar-membro-equipe", {
        body: { nome: nome.trim() || null, email: email.trim(), papel },
      })
      if (error) {
        // "Failed to send a request to the Edge Function" é um erro de rede do
        // próprio supabase-js: o fetch() nem chegou a receber resposta. A causa
        // quase sempre é a função ainda não ter sido implantada (deploy) no
        // projeto Supabase — mostramos isso de forma explícita em vez de um
        // erro genérico, pra facilitar o diagnóstico.
        const semDeploy =
          error.name === "FunctionsFetchError" ||
          /Failed to send a request/i.test(error.message ?? "")
        setErro(
          semDeploy
            ? "Não foi possível contatar a função \"convidar-membro-equipe\" no Supabase. Isso costuma acontecer quando ela ainda não foi implantada (deploy) no projeto — rode \"supabase functions deploy convidar-membro-equipe\" e tente de novo."
            : data?.erro || error.message || "Não foi possível adicionar o membro."
        )
        return
      }
      if (data?.erro) {
        setErro(data.erro)
        return
      }

      // "ja_membro": nada mudou de fato (nem cargo, nem vínculo) — não faz
      // sentido registrar como "membro adicionado" na auditoria.
      if (data.status !== "ja_membro") {
        await registrarAuditoria({
          acao: data.convite_enviado ? "convite_enviado" : "membro_adicionado",
          entidade: "equipe",
          entidadeId: data.usuario_id,
          entidadeNome: nome.trim() || email.trim(),
          alteracoes: { papel },
          empresaId,
        })
      }

      setResultado(data)
      onSucesso?.()
    } catch (err) {
      setErro(err?.message ?? "Erro inesperado ao adicionar membro.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={limparEFechar}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar membro</DialogTitle>
          <DialogDescription>
            Se o e-mail já tiver conta no sistema, o vínculo é criado na hora. Caso contrário, enviamos um
            convite por e-mail.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="space-y-4 py-2">
            <p className="text-sm">
              {resultado.convite_enviado
                ? "Convite enviado por e-mail. O membro entrará na equipe assim que aceitar e definir uma senha."
                : resultado.mensagem || "Membro vinculado com sucesso."}
            </p>
            <DialogFooter>
              <Button onClick={() => limparEFechar(false)}>Fechar</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="membro-nome">Nome</Label>
              <Input id="membro-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Rodrigo" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="membro-email">E-mail</Label>
              <Input
                id="membro-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rodrigo@email.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="membro-cargo">Cargo</Label>
              <Select value={papel} onValueChange={setPapel}>
                <SelectTrigger id="membro-cargo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {opcoesPapel.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {erro && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {erro}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={enviando} className="w-full">
                {enviando ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Enviando...
                  </>
                ) : (
                  "Enviar convite"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditarMembroDialog({ membro, meuPapel, empresaId, onOpenChange, onSucesso }) {
  const [nome, setNome] = useState(membro.nome_exibicao ?? "")
  const [papel, setPapel] = useState(membro.papel)
  const [ativo, setAtivo] = useState(membro.ativo)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState("")

  const opcoesPapel = useMemo(() => {
    const permitidos = papeisPermitidosPara(meuPapel)
    // Mantém o papel atual visível na lista mesmo que quem está editando não
    // pudesse tê-lo atribuído do zero (ex: um Dono olhando outro Dono).
    return permitidos.includes(membro.papel) ? permitidos : [...permitidos, membro.papel]
  }, [meuPapel, membro.papel])

  async function handleSalvar(e) {
    e.preventDefault()
    setErro("")
    setSalvando(true)
    try {
      const { error } = await supabase.rpc("gerenciar_usuario_empresa", {
        p_target_usuario_id: membro.usuario_id,
        p_empresa_id: empresaId,
        p_papel: papel,
        p_nome_exibicao: nome.trim() || null,
        p_ativo: ativo,
      })
      if (error) {
        setErro(error.message)
        return
      }

      await registrarAuditoria({
        acao: "papel_alterado",
        entidade: "equipe",
        entidadeId: membro.usuario_id,
        entidadeNome: nome.trim() || membro.email,
        alteracoes: {
          papel: membro.papel !== papel ? { de: membro.papel, para: papel } : undefined,
          ativo: membro.ativo !== ativo ? { de: membro.ativo, para: ativo } : undefined,
        },
        empresaId,
      })

      onSucesso?.()
    } catch (err) {
      setErro(err?.message ?? "Erro inesperado ao salvar.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar membro</DialogTitle>
          <DialogDescription>{membro.email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="editar-nome">Nome</Label>
            <Input id="editar-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="editar-cargo">Cargo</Label>
            <Select value={papel} onValueChange={setPapel}>
              <SelectTrigger id="editar-cargo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {opcoesPapel.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Membro ativo</p>
              <p className="text-xs text-muted-foreground">
                Desativar remove o acesso dessa pessoa a esta empresa sem apagar o histórico.
              </p>
            </div>
            <Switch checked={ativo} onCheckedChange={setAtivo} />
          </div>
          {erro && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {erro}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={salvando} className="w-full">
              {salvando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Salvando...
                </>
              ) : (
                "Salvar alterações"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
