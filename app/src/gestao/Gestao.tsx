// Gestão (só admin, com segundo fator): pessoas, convites e revistas (decisão D do plano).
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { GestaoRevistas } from '@/revistas/GestaoRevistas'
import { Convites } from './Convites'
import { Pessoas } from './Pessoas'

export function Gestao() {
  return (
    <section aria-labelledby="titulo-gestao" className="space-y-4">
      <h1 id="titulo-gestao" className="text-xl font-semibold">Gestão</h1>
      <Tabs defaultValue="pessoas">
        <TabsList>
          <TabsTrigger value="pessoas">Pessoas</TabsTrigger>
          <TabsTrigger value="convites">Convites</TabsTrigger>
          <TabsTrigger value="revistas">Revistas</TabsTrigger>
        </TabsList>
        <TabsContent value="pessoas">
          <Pessoas />
        </TabsContent>
        <TabsContent value="convites">
          <Convites />
        </TabsContent>
        <TabsContent value="revistas">
          <GestaoRevistas />
        </TabsContent>
      </Tabs>
    </section>
  )
}
