// Gestão (só admin, com segundo fator): pessoas e convites (decisão D do plano). Revistas chegam com o lote 1.
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
        </TabsList>
        <TabsContent value="pessoas">
          <Pessoas />
        </TabsContent>
        <TabsContent value="convites">
          <Convites />
        </TabsContent>
      </Tabs>
    </section>
  )
}
