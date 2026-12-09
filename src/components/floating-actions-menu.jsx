import { useState } from "react"
import { Menu, X, Hammer, Sparkles, Zap, Wallet } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { CustoVisibilityToggle } from "@/components/custo-visibility-toggle"
import { AssistenteIADialog } from "@/components/assistente-ia-dialog"
import { VendaRapidaDialog } from "@/components/venda-rapida-dialog"
import { GastoRapidoDialog } from "@/components/gasto-rapido-dialog"

// Painel flutuante de ações rápidas (canto inferior direito).
// Fica fechado e vira um único botão flutuante (☰) — só abre a pilha quando
// o usuário toca/clica nele, e fecha ao abrir qualquer ação ou ao tocar nele.
//
// IMPORTANTE: os três diálogos (Ibys, Venda relâmpago, Gasto rápido) ficam
// SEMPRE montados, fora do painel condicional. Se ficassem dentro, clicar num
// botão fecharia o painel e desmontaria o diálogo na mesma hora, e os atalhos
// de teclado (N/G) só funcionariam com o painel aberto. Por isso o menu só
// controla o "open" de cada um via props.
//
// As ações ficam separadas em duas seções visuais pra não misturar:
//   Ações ......... Ocultar valores · IA Ibys · Venda rápida · Gasto rápido
//   Mão de Obra ... Serviços (leva pra página /mao-de-obra)
function GrupoLabel({ children }) {
  return (
    <p className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/40 select-none">
      {children}
    </p>
  )
}

// Botão circular padrão das ações rápidas, com tooltip.
function BotaoAcao({ label, atalho, cor, onClick, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`group relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${cor}`}
    >
      {children}
      <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
        {label}
        {atalho ? <kbd className="ml-1 text-muted-foreground">{atalho}</kbd> : null}
      </span>
    </button>
  )
}

export function FloatingActionsMenu({
  clientes,
  produtos,
  setVendas,
  setProdutos,
  setCompras,
  setDespesas,
}) {
  const [aberto, setAberto] = useState(false)
  const [iaAberto, setIaAberto] = useState(false)
  const [vendaAberto, setVendaAberto] = useState(false)
  const [gastoAberto, setGastoAberto] = useState(false)
  const navigate = useNavigate()

  function abrirDialogo(handler) {
    setAberto(false)
    handler(true)
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-center gap-1.5">
      {aberto && (
        <div className="mb-1 flex flex-col gap-0.5 rounded-2xl border border-white/10 bg-zinc-900/95 p-2 shadow-2xl shadow-black/50">
          <GrupoLabel>Ações</GrupoLabel>
          <div className="flex items-center gap-1.5 px-1 py-1.5">
            <CustoVisibilityToggle />
            <div className="h-px w-px bg-white/10" />
            <BotaoAcao
              label="Converse com o Ibys"
              cor="text-sky-400 hover:bg-sky-500/15 hover:text-sky-300"
              onClick={() => abrirDialogo(setIaAberto)}
            >
              <Sparkles className="h-5 w-5" />
            </BotaoAcao>
            <div className="h-px w-px bg-white/10" />
            <BotaoAcao
              label="Venda relâmpago"
              atalho="N"
              cor="text-violet-400 hover:bg-violet-500/15 hover:text-violet-300"
              onClick={() => abrirDialogo(setVendaAberto)}
            >
              <Zap className="h-5 w-5 fill-current" />
            </BotaoAcao>
            <div className="h-px w-px bg-white/10" />
            <BotaoAcao
              label="Gasto rápido"
              atalho="G"
              cor="text-orange-400 hover:bg-orange-500/15 hover:text-orange-300"
              onClick={() => abrirDialogo(setGastoAberto)}
            >
              <Wallet className="h-5 w-5" />
            </BotaoAcao>
          </div>

          <div className="my-1 h-px w-full bg-white/10" />

          <GrupoLabel>Mão de Obra</GrupoLabel>
          <button
            type="button"
            onClick={() => { setAberto(false); navigate("/mao-de-obra") }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-white/85 transition-colors hover:bg-violet-500/15 hover:text-violet-300"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-500/15 text-violet-400">
              <Hammer className="h-4 w-4" />
            </span>
            Serviços de mão de obra
          </button>
        </div>
      )}

      {/* Diálogos SEMPRE montados (fora do painel): abrir um não os desmonta,
          e os atalhos de teclado N/G funcionam de qualquer tela. */}
      <AssistenteIADialog open={iaAberto} onOpenChange={setIaAberto} />
      <VendaRapidaDialog
        clientes={clientes}
        produtos={produtos}
        setVendas={setVendas}
        setProdutos={setProdutos}
        open={vendaAberto}
        onOpenChange={setVendaAberto}
      />
      <GastoRapidoDialog
        produtos={produtos}
        setProdutos={setProdutos}
        setCompras={setCompras}
        setDespesas={setDespesas}
        open={gastoAberto}
        onOpenChange={setGastoAberto}
      />

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label={aberto ? "Fechar menu de ações" : "Abrir menu de ações"}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-zinc-900/95 text-white shadow-2xl shadow-black/50"
      >
        {aberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
    </div>
  )
}