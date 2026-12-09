import { Eye, EyeOff } from "lucide-react"
import { useCustoVisibility } from "@/contexts/custo-visibility"

// Botão flutuante fixo no canto da tela, presente em qualquer página
// (renderizado uma vez no App.jsx, fora do <Routes>).
export function CustoVisibilityToggle() {
  const { custoVisivel, setCustoVisivel } = useCustoVisibility()

  return (
    <button
      type="button"
      onClick={() => setCustoVisivel((v) => !v)}
      aria-label={custoVisivel ? "Ocultar preço de custo" : "Mostrar preço de custo"}
      className={`group relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
        custoVisivel
          ? "text-slate-300 hover:bg-accent hover:text-foreground"
          : "text-violet-400 hover:bg-violet-500/15 hover:text-violet-300"
      }`}
    >
      {custoVisivel ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
      <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
        {custoVisivel ? "Ocultar preço de custo" : "Mostrar preço de custo"}
      </span>
    </button>
  )
}