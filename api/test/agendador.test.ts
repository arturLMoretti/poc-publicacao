// Agendamento da rotina diária: às 3h de Brasília (RNF-013), uma vez ao subir e de novo a cada dia, mesmo se falhar.
import { describe, expect, it, vi } from 'vitest'
import { agendarRotina, proximaExecucao } from '../src/rotina/agendador.ts'

describe('próxima execução', () => {
  it('antes das 3h de Brasília, roda no mesmo dia', () => {
    // 02:00 em Brasília = 05:00 UTC
    expect(proximaExecucao(new Date('2026-12-13T05:00:00Z')).toISOString()).toBe('2026-12-13T06:00:00.000Z')
  })

  it('depois das 3h, roda no dia seguinte, inclusive na virada do dia em UTC', () => {
    expect(proximaExecucao(new Date('2026-12-13T06:00:00Z')).toISOString()).toBe('2026-12-14T06:00:00.000Z')
    // 22:30 do dia 13 em Brasília já é dia 14 em UTC
    expect(proximaExecucao(new Date('2026-12-14T01:30:00Z')).toISOString()).toBe('2026-12-14T06:00:00.000Z')
  })

  it('vira o mês e o ano', () => {
    expect(proximaExecucao(new Date('2026-12-31T12:00:00Z')).toISOString()).toBe('2027-01-01T06:00:00.000Z')
  })
})

describe('agendar a rotina', () => {
  function relogioFalso(inicio: string) {
    let agora = new Date(inicio)
    const esperas: { ms: number; tarefa: () => void; cancelada: boolean }[] = []
    return {
      esperas,
      relogio: {
        agora: () => agora,
        esperar: (ms: number, tarefa: () => void) => {
          const espera = { ms, tarefa, cancelada: false }
          esperas.push(espera)
          return () => {
            espera.cancelada = true
          }
        },
      },
      avancar: (ms: number) => {
        agora = new Date(agora.getTime() + ms)
      },
    }
  }
  const tique = () => new Promise((pronto) => setImmediate(pronto))

  it('roda ao subir, espera até as 3h e roda de novo, mesmo quando a vez anterior falhou', async () => {
    const r = relogioFalso('2026-12-13T12:00:00Z')
    const tarefa = vi.fn().mockRejectedValueOnce(new Error('banco fora')).mockResolvedValue(undefined)
    const falhas: unknown[] = []
    const parar = agendarRotina(tarefa, (e) => falhas.push(e), r.relogio)
    await tique()
    expect(tarefa).toHaveBeenCalledTimes(1)
    expect(falhas).toHaveLength(1)
    expect(r.esperas[0]?.ms).toBe(18 * 60 * 60 * 1000)
    r.avancar(18 * 60 * 60 * 1000)
    r.esperas[0]?.tarefa()
    await tique()
    expect(tarefa).toHaveBeenCalledTimes(2)
    expect(r.esperas[1]?.ms).toBe(24 * 60 * 60 * 1000)
    parar()
    expect(r.esperas[1]?.cancelada).toBe(true)
  })

  it('depois de parar, não roda nem agenda mais', async () => {
    const r = relogioFalso('2026-12-13T12:00:00Z')
    let soltar = () => {}
    const tarefa = vi.fn(() => new Promise<void>((pronto) => { soltar = pronto }))
    const parar = agendarRotina(tarefa, () => {}, r.relogio)
    parar()
    soltar()
    await tique()
    expect(r.esperas).toHaveLength(0)
  })

  it('o relógio de verdade não segura o processo aberto', () => {
    vi.useFakeTimers({ now: new Date('2026-12-13T12:00:00Z') })
    const tarefa = vi.fn().mockResolvedValue(undefined)
    const parar = agendarRotina(tarefa, () => {})
    expect(tarefa).toHaveBeenCalledTimes(1)
    parar()
    vi.useRealTimers()
  })
})
