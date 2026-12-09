import * as React from "react"
import { Dialog as DialogPrimitive, DropdownMenu as DropdownPrimitive, Select as SelectPrimitive, Tabs as TabsPrimitive, Tooltip as TooltipPrimitive } from "radix-ui"
import { Check, ChevronDown, X, Loader2, Info, AlertTriangle, CheckCircle2, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"

/* ---------------------------------------------------------------
   Primitivos visuais do /design-preview.
   Deliberadamente separados de src/components/ui: aqueles pertencem
   ao produto real e não devem herdar a nova linguagem visual antes
   da aprovação. Estes usam os mesmos pacotes (radix-ui, lucide-react,
   cn) só que com o novo sistema de tokens em design-preview.css.
--------------------------------------------------------------- */

export function Button({ className, variant = "primary", size = "md", asChild, children, ...props }) {
  const variants = {
    primary: "dp-btn-primary",
    secondary: "dp-btn-secondary",
    ghost: "dp-btn-ghost",
    danger: "dp-btn-danger",
  }
  const sizes = {
    sm: "h-8 px-3 text-[13px]",
    md: "h-10 px-4 text-sm",
    lg: "h-12 px-6 text-[15px]",
  }
  return (
    <button
      className={cn("dp-btn dp-focus-ring", variants[variant], sizes[size], className)}
      {...props}
    >
      {children}
    </button>
  )
}

export function IconButton({ className, variant = "ghost", ...props }) {
  const variants = {
    primary: "dp-btn-primary",
    secondary: "dp-btn-secondary",
    ghost: "dp-btn-ghost",
  }
  return (
    <button
      className={cn("dp-btn dp-focus-ring h-10 w-10 p-0", variants[variant], className)}
      {...props}
    />
  )
}

export function Card({ className, hover = true, accent, children, ...props }) {
  return (
    <div
      className={cn("dp-card", hover && "dp-card-hover", className)}
      style={accent ? { "--dp-accent": accent } : undefined}
      {...props}
    >
      {children}
    </div>
  )
}

export function Badge({ className, tone = "neutral", children, ...props }) {
  const tones = {
    neutral: "bg-[var(--dp-surface-3)] text-[var(--dp-text-muted)]",
    signal: "bg-[color-mix(in_srgb,var(--dp-signal)_10%,transparent)] text-[var(--dp-signal)]",
    money: "bg-[color-mix(in_srgb,var(--dp-money)_10%,transparent)] text-[var(--dp-money)]",
    stock: "bg-[color-mix(in_srgb,var(--dp-stock)_11%,transparent)] text-[var(--dp-stock)]",
    people: "bg-[color-mix(in_srgb,var(--dp-people)_11%,transparent)] text-[var(--dp-people)]",
    alert: "bg-[color-mix(in_srgb,var(--dp-alert)_11%,transparent)] text-[var(--dp-alert)]",
  }
  return (
    <span className={cn("dp-badge px-2.5 py-1", tones[tone], className)} {...props}>
      {children}
    </span>
  )
}

export function Input({ className, ...props }) {
  return <input className={cn("dp-input dp-focus-ring h-10 px-3 text-sm w-full", className)} {...props} />
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn("dp-input dp-focus-ring px-3 py-2 text-sm w-full min-h-24", className)} {...props} />
}

export function Label({ className, children, ...props }) {
  return (
    <label className={cn("text-[13px] font-medium text-[var(--dp-text-muted)]", className)} {...props}>
      {children}
    </label>
  )
}

/* ---------------- Select (Radix) ---------------- */
export function Select({ children, ...props }) {
  return <SelectPrimitive.Root {...props}>{children}</SelectPrimitive.Root>
}
export function SelectTrigger({ className, children, ...props }) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "dp-input dp-focus-ring h-10 px-3 text-sm w-full flex items-center justify-between gap-2",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon>
        <ChevronDown className="h-4 w-4 text-[var(--dp-text-faint)]" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}
export function SelectValue(props) {
  return <SelectPrimitive.Value {...props} />
}
export function SelectContent({ className, children, ...props }) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        className={cn(
          "dp-lab overflow-hidden rounded-[var(--dp-radius-md)] border border-[var(--dp-border-soft)] bg-[var(--dp-surface)] shadow-[var(--dp-shadow-lg)] z-50",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        )}
        position="popper"
        sideOffset={8}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}
export function SelectItem({ className, children, ...props }) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex items-center gap-2 rounded-[var(--dp-radius-sm)] px-3 py-2 text-sm text-[var(--dp-text)] cursor-pointer select-none outline-none",
        "data-[highlighted]:bg-[var(--dp-surface-3)] transition-colors",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="ml-auto">
        <Check className="h-3.5 w-3.5 text-[var(--dp-signal)]" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

/* ---------------- Tabs (Radix) ---------------- */
export function Tabs({ className, ...props }) {
  return <TabsPrimitive.Root className={className} {...props} />
}
export function TabsList({ className, children, ...props }) {
  return (
    <TabsPrimitive.List className={cn("inline-flex items-center gap-1 rounded-[var(--dp-radius-pill)] bg-[var(--dp-surface-2)] p-1", className)} {...props}>
      {children}
    </TabsPrimitive.List>
  )
}
export function TabsTrigger({ className, children, ...props }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "dp-focus-ring rounded-[var(--dp-radius-pill)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--dp-text-muted)] transition-all",
        "data-[state=active]:bg-[var(--dp-surface)] data-[state=active]:text-[var(--dp-text)] data-[state=active]:shadow-[var(--dp-shadow-xs)]",
        className
      )}
      style={{ transitionDuration: "var(--dp-dur)", transitionTimingFunction: "var(--dp-ease)" }}
      {...props}
    >
      {children}
    </TabsPrimitive.Trigger>
  )
}
export function TabsContent(props) {
  return <TabsPrimitive.Content {...props} />
}

/* ---------------- Dialog / Modal (Radix) ---------------- */
export function Dialog(props) {
  return <DialogPrimitive.Root {...props} />
}
export function DialogTrigger(props) {
  return <DialogPrimitive.Trigger {...props} />
}
export function DialogContent({ className, children, title, description, ...props }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className="fixed inset-0 z-50 bg-[hsl(240_20%_12%_/_0.28)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
      />
      <DialogPrimitive.Content
        className={cn(
          "dp-lab fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--dp-radius-lg)] border border-[var(--dp-border-soft)] bg-[var(--dp-surface)] p-6 shadow-[var(--dp-shadow-lg)]",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-bottom-2",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          className
        )}
        {...props}
      >
        {title && (
          <DialogPrimitive.Title className="dp-display text-lg font-semibold text-[var(--dp-text)]">
            {title}
          </DialogPrimitive.Title>
        )}
        {description && (
          <DialogPrimitive.Description className="mt-1 text-sm text-[var(--dp-text-muted)]">
            {description}
          </DialogPrimitive.Description>
        )}
        <div className="mt-4">{children}</div>
        <DialogPrimitive.Close className="dp-focus-ring absolute right-4 top-4 rounded-full p-1.5 text-[var(--dp-text-faint)] transition-colors hover:bg-[var(--dp-surface-2)] hover:text-[var(--dp-text)]">
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/* ---------------- Dropdown (Radix) ---------------- */
export function DropdownMenu(props) {
  return <DropdownPrimitive.Root {...props} />
}
export function DropdownMenuTrigger(props) {
  return <DropdownPrimitive.Trigger {...props} />
}
export function DropdownMenuContent({ className, children, ...props }) {
  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content
        className={cn(
          "dp-lab z-50 min-w-[200px] rounded-[var(--dp-radius-md)] border border-[var(--dp-border-soft)] bg-[var(--dp-surface)] p-1 shadow-[var(--dp-shadow-lg)]",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          className
        )}
        sideOffset={8}
        {...props}
      >
        {children}
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  )
}
export function DropdownMenuItem({ className, children, ...props }) {
  return (
    <DropdownPrimitive.Item
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-[var(--dp-radius-sm)] px-3 py-2 text-sm text-[var(--dp-text)] outline-none transition-colors data-[highlighted]:bg-[var(--dp-surface-3)]",
        className
      )}
      {...props}
    >
      {children}
    </DropdownPrimitive.Item>
  )
}
export function DropdownMenuSeparator() {
  return <DropdownPrimitive.Separator className="my-1 h-px bg-[var(--dp-border-soft)]" />
}

/* ---------------- Tooltip (Radix) ---------------- */
export function TooltipProvider(props) {
  return <TooltipPrimitive.Provider delayDuration={250} {...props} />
}
export function Tooltip(props) {
  return <TooltipPrimitive.Root {...props} />
}
export function TooltipTrigger(props) {
  return <TooltipPrimitive.Trigger {...props} />
}
export function TooltipContent({ className, children, ...props }) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        className={cn(
          "dp-lab z-50 rounded-[var(--dp-radius-sm)] border border-[var(--dp-border-soft)] bg-[var(--dp-text)] px-2.5 py-1.5 text-xs text-[var(--dp-surface)] shadow-[var(--dp-shadow-md)]",
          "data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95"
        )}
        sideOffset={6}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

/* ---------------- Alert ---------------- */
export function Alert({ tone = "info", title, children, className }) {
  const map = {
    info: { icon: Info, color: "var(--dp-signal)", bg: "color-mix(in srgb, var(--dp-signal) 7%, transparent)", border: "color-mix(in srgb, var(--dp-signal) 18%, transparent)" },
    success: { icon: CheckCircle2, color: "var(--dp-money)", bg: "color-mix(in srgb, var(--dp-money) 7%, transparent)", border: "color-mix(in srgb, var(--dp-money) 18%, transparent)" },
    warning: { icon: AlertTriangle, color: "var(--dp-stock)", bg: "color-mix(in srgb, var(--dp-stock) 8%, transparent)", border: "color-mix(in srgb, var(--dp-stock) 20%, transparent)" },
    danger: { icon: XCircle, color: "var(--dp-alert)", bg: "color-mix(in srgb, var(--dp-alert) 7%, transparent)", border: "color-mix(in srgb, var(--dp-alert) 18%, transparent)" },
  }
  const cfg = map[tone]
  const Icon = cfg.icon
  return (
    <div
      className={cn("flex items-start gap-3 rounded-[var(--dp-radius-md)] border p-4", className)}
      style={{ background: cfg.bg, borderColor: cfg.border }}
    >
      <Icon className="h-[18px] w-[18px] shrink-0 mt-0.5" style={{ color: cfg.color }} />
      <div>
        {title && <p className="text-sm font-medium text-[var(--dp-text)]">{title}</p>}
        {children && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dp-text-muted)]">{children}</p>}
      </div>
    </div>
  )
}

/* ---------------- Skeleton / Loading ---------------- */
export function Skeleton({ className }) {
  return <div className={cn("dp-skeleton", className)} />
}
export function Spinner({ className }) {
  return <Loader2 className={cn("dp-spinner h-4 w-4", className)} />
}

/* ---------------- Empty state ---------------- */
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--dp-radius-lg)] border border-dashed border-[var(--dp-border)] px-6 py-14 text-center">
      {Icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--dp-surface-2)]">
          <Icon className="h-5 w-5 text-[var(--dp-text-faint)]" />
        </div>
      )}
      <div>
        <p className="dp-display text-[15px] font-medium text-[var(--dp-text)]">{title}</p>
        {description && <p className="mt-1 max-w-xs text-[13px] text-[var(--dp-text-muted)]">{description}</p>}
      </div>
      {action}
    </div>
  )
}
