import { useState, useRef, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Sparkles, Send, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"

const SUGESTOES = [
  "Quanto vendi hoje?",
  "Qual cliente mais comprou este mês?",
  "Quais produtos estão com estoque baixo?",
]

// Chat com o assistente de IA da loja. Manda a pergunta pra Edge Function
// "perguntar-ia" na Supabase (que busca os dados reais e consulta o Gemini)
// e mostra a conversa aqui dentro do próprio site — o usuário nunca precisa
// abrir o painel da Supabase pra usar isso.
export function AssistenteIADialog({ open, onOpenChange }) {
  const [openInterno, setOpenInterno] = useState(false)
  const isControlled = open !== undefined
  const dialogAberto = isControlled ? open : openInterno
  const setDialogAberto = isControlled ? onOpenChange : (v) => setOpenInterno(v)
  const [pergunta, setPergunta] = useState("")
  const [mensagens, setMensagens] = useState([])
  const [carregando, setCarregando] = useState(false)
  const fimDaListaRef = useRef(null)

  useEffect(() => {
    fimDaListaRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [mensagens, carregando])

  async function enviarPergunta(texto) {
    const perguntaFinal = texto.trim()
    if (!perguntaFinal || carregando) return

    setMensagens((prev) => [...prev, { autor: "usuario", texto: perguntaFinal }])
    setPergunta("")
    setCarregando(true)

    const { data, error } = await supabase.functions.invoke("perguntar-ia", {
      body: {
        pergunta: perguntaFinal,
        historico: mensagens.slice(-10), // últimas mensagens, pra IA lembrar do contexto sem pesar
      },
    })

    if (error || data?.erro) {
      setMensagens((prev) => [
        ...prev,
        {
          autor: "ia",
          texto:
            "Não consegui responder agora. Tenta de novo em instantes — " +
            (data?.erro ?? error?.message ?? "erro desconhecido") + ".",
          erro: true,
        },
      ])
    } else {
      setMensagens((prev) => [...prev, { autor: "ia", texto: data.resposta }])
    }

    setCarregando(false)
  }

  function handleSubmit(e) {
    e.preventDefault()
    enviarPergunta(pergunta)
  }

  return (
    <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
      {!isControlled && (
        <button
          onClick={() => setDialogAberto(true)}
          aria-label="Converse com o Ibys"
          className="group relative flex h-11 w-11 items-center justify-center rounded-full text-sky-400 transition-colors hover:bg-sky-500/15 hover:text-sky-300"
        >
          <Sparkles className="h-5 w-5" />
          <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
            Converse com o Ibys
          </span>
        </button>
      )}

      <DialogContent className="flex h-[600px] max-h-[85vh] flex-col gap-0 p-0 sm:max-w-md">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" />
            Ibys · assistente da Adalto Cell
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {mensagens.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <p className="text-sm text-muted-foreground">
                Pergunte qualquer coisa sobre a loja — vendas, clientes, estoque, ordens de
                serviço ou despesas.
              </p>
              <div className="flex flex-col gap-2 w-full">
                {SUGESTOES.map((sugestao) => (
                  <button
                    key={sugestao}
                    onClick={() => enviarPergunta(sugestao)}
                    className="rounded-lg border border-border px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {sugestao}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {mensagens.map((msg, i) => (
                <div
                  key={i}
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.autor === "usuario"
                      ? "ml-auto bg-gradient-to-br from-sky-500 to-cyan-400 text-white"
                      : msg.erro
                        ? "mr-auto border border-destructive/40 bg-destructive/10 text-destructive"
                        : "mr-auto bg-accent text-foreground"
                  }`}
                >
                  {msg.texto}
                </div>
              ))}
              {carregando && (
                <div className="mr-auto flex items-center gap-2 rounded-2xl bg-accent px-4 py-2.5 text-sm text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Consultando os dados da loja...
                </div>
              )}
              <div ref={fimDaListaRef} />
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-border p-3">
          <input
            value={pergunta}
            onChange={(e) => setPergunta(e.target.value)}
            placeholder="Ex: quanto vendi hoje?"
            className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-sky-400"
          />
          <Button
            type="submit"
            size="icon"
            disabled={carregando || !pergunta.trim()}
            className="h-10 w-10 shrink-0 bg-gradient-to-br from-sky-500 to-cyan-400 hover:opacity-90"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
