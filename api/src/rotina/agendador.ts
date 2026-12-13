// Agenda a rotina diária às 3h de Brasília, dentro do processo da API, e roda uma vez ao subir para não perder o dia
// em que a VM reiniciou. Sem biblioteca: um setTimeout por vez basta para uma tarefa por dia.
const FUSO = 'America/Sao_Paulo'
export const HORA_DA_ROTINA = 3
const HORA_MS = 60 * 60 * 1000

const partes = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
})

// Diferença entre o relógio de Brasília e o UTC naquele instante, em ms (hoje, -3 h).
function deslocamento(data: Date): number {
  const p = Object.fromEntries(partes.formatToParts(data).map((x) => [x.type, Number(x.value)]))
  const comoUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!)
  return comoUtc - Math.floor(data.getTime() / 1000) * 1000
}

// A próxima vez em que o relógio de Brasília marca HORA_DA_ROTINA:00, depois de agora.
export function proximaExecucao(agora: Date, hora = HORA_DA_ROTINA): Date {
  const local = new Date(agora.getTime() + deslocamento(agora))
  let alvo = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hora) - deslocamento(agora)
  if (alvo <= agora.getTime()) alvo += 24 * HORA_MS
  return new Date(alvo)
}

export interface Relogio {
  agora: () => Date
  esperar: (ms: number, tarefa: () => void) => () => void
}

const relogioReal: Relogio = {
  agora: () => new Date(),
  esperar: (ms, tarefa) => {
    const t = setTimeout(tarefa, ms)
    t.unref()
    return () => clearTimeout(t)
  },
}

// Devolve a função que para o agendamento (usada ao desligar a API).
export function agendarRotina(tarefa: () => Promise<unknown>, aoFalhar: (erro: unknown) => void, relogio = relogioReal): () => void {
  let parar = () => {}
  let ativo = true
  const rodar = () => {
    if (!ativo) return
    tarefa().catch(aoFalhar).finally(agendar)
  }
  const agendar = () => {
    if (!ativo) return
    const agora = relogio.agora()
    parar = relogio.esperar(proximaExecucao(agora).getTime() - agora.getTime(), rodar)
  }
  rodar()
  return () => {
    ativo = false
    parar()
  }
}
