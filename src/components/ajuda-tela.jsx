// Botão "Como usar esta tela" no topo: abre o guia da tela atual.
import { useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { CircleHelp, Lightbulb } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { guiaDaRota } from "@/lib/ajuda"

export function GuiaConteudo({ guia }) {
  return (
    <div className="space-y-4">
      <ol className="space-y-2.5">
        {guia.passos.map((p, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
            <span className="pt-0.5">{p}</span>
          </li>
        ))}
      </ol>
      {guia.dicas?.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/50 p-3">
          {guia.dicas.map((d, i) => (
            <p key={i} className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              {d}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

export function AjudaTela() {
  const { pathname } = useLocation()
  const [aberto, setAberto] = useState(false)
  const guia = guiaDaRota(pathname)
  if (pathname === "/ajuda") return null

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setAberto(true)}
        title="Como usar esta tela"
        className="shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
      >
        <CircleHelp className="h-4 w-4" />
        <span className="hidden lg:inline">Como usar</span>
      </Button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{guia ? `Como usar: ${guia.titulo}` : "Ajuda"}</SheetTitle>
            <SheetDescription>{guia ? guia.resumo : "Ainda não tem guia pra esta tela."}</SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4 pb-6">
            {guia && <GuiaConteudo guia={guia} />}
            <Link
              to="/ajuda"
              onClick={() => setAberto(false)}
              className="block rounded-md border border-border p-3 text-sm font-medium hover:bg-muted"
            >
              Ver a Central de ajuda e os primeiros passos →
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
