import { useState } from 'react'
import { Sparkles, PanelRightClose } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { BrandAgentPanel } from '@/components/brandkit/BrandAgentPanel'
import type { BrandAgentArea } from '@/services/brand-agent'

/**
 * Encaixe do Agente de Marca: coluna fixa à direita no desktop, Sheet de
 * sobreposição no mobile — mesmo padrão do StudioAgentChatColumn no /app/studio.
 */
export interface BrandAgentDockProps {
  area: BrandAgentArea
  seedPrompt?: string | null
  onSeedConsumed?: () => void
}

export function BrandAgentDock({ area, seedPrompt, onSeedConsumed }: BrandAgentDockProps) {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = useState(false)

  const handleSeedConsumed = () => onSeedConsumed?.()

  if (isMobile) {
    return (
      <>
        <Button
          onClick={() => setOpenMobile(true)}
          className="fixed bottom-20 right-4 z-40 rounded-full h-12 px-4 gap-2 shadow-lg"
          aria-label="Abrir Agente de Marca"
        >
          <Sparkles className="h-4 w-4" />
          <span className="text-xs font-bold">Agente</span>
        </Button>

        <Sheet open={openMobile} onOpenChange={setOpenMobile}>
          <SheetContent side="bottom" className="h-[85dvh] p-0 flex flex-col">
            <SheetHeader className="sr-only">
              <SheetTitle>Agente de Marca</SheetTitle>
            </SheetHeader>
            <BrandAgentPanel
              className="border-0 rounded-none flex-1"
              area={area}
              seedPrompt={seedPrompt}
              onSeedConsumed={handleSeedConsumed}
              onClose={() => setOpenMobile(false)}
            />
          </SheetContent>
        </Sheet>
      </>
    )
  }

  return (
    <BrandAgentPanel
      className="w-80 xl:w-96 shrink-0 sticky top-4 max-h-[calc(100dvh-2rem)]"
      area={area}
      seedPrompt={seedPrompt}
      onSeedConsumed={handleSeedConsumed}
    />
  )
}

/** Botão compacto para reabrir o dock quando ele foi ocultado no desktop. */
export function BrandAgentToggle({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onClick}
      className="gap-1.5 rounded-full"
      aria-label="Reabrir painel do Agente de Marca"
    >
      <Sparkles className="h-3.5 w-3.5 text-primary" />
      Agente de Marca
      <PanelRightClose className="h-3.5 w-3.5 rotate-180 text-muted-foreground" />
    </Button>
  )
}
