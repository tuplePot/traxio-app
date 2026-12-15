import type { OHLCV } from "@/types/trading"

export function calculateSMA(data: number[], period: number): number[] {
  const sma = []
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      sma.push(NaN)
      continue
    }
    let sum = 0
    for (let j = 0; j < period; j++) sum += data[i - j]
    sma.push(sum / period)
  }
  return sma
}

export function calculateEMA(data: number[], period: number): number[] {
  const ema: number[] = []
  const multiplier = 2 / (period + 1)

  let initialSmaSum = 0
  for (let i = 0; i < period; i++) initialSmaSum += data[i] || 0
  const initialSma = initialSmaSum / period

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      ema.push(NaN)
    } else if (i === period - 1) {
      ema.push(initialSma)
    } else {
      ema.push((data[i] - ema[i - 1]) * multiplier + ema[i - 1])
    }
  }
  return ema
}

/** RSI dengan smoothing Wilder (sama dengan TradingView). */
export function calculateRSI(data: number[], period: number = 14): number[] {
  const rsi: number[] = []
  let avgGain = 0
  let avgLoss = 0

  for (let i = 0; i < data.length; i++) {
    if (i === 0) {
      rsi.push(NaN)
      continue
    }

    const diff = data[i] - data[i - 1]
    const gain = Math.max(diff, 0)
    const loss = Math.max(-diff, 0)

    if (i <= period) {
      avgGain += gain / period
      avgLoss += loss / period
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period
      avgLoss = (avgLoss * (period - 1) + loss) / period
    }

    if (i < period) rsi.push(NaN)
    else rsi.push(rsiFromAverages(avgGain, avgLoss))
  }
  return rsi
}

/** 50 kalau harga tidak bergerak sama sekali. */
export function rsiFromAverages(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100
  return 100 - 100 / (1 + avgGain / avgLoss)
}

export function calculateMACD(
  data: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
) {
  const fastEMA = calculateEMA(data, fastPeriod)
  const slowEMA = calculateEMA(data, slowPeriod)

  const macdLine = data.map((_, i) =>
    isNaN(fastEMA[i]) || isNaN(slowEMA[i]) ? NaN : fastEMA[i] - slowEMA[i],
  )

  const validMacdLine = macdLine.filter((v) => !isNaN(v))
  const signalLineValid = calculateEMA(validMacdLine, signalPeriod)
  const signalLine = [
    ...new Array(data.length - validMacdLine.length).fill(NaN),
    ...signalLineValid,
  ]

  const histogram = data.map((_, i) =>
    isNaN(macdLine[i]) || isNaN(signalLine[i]) ? NaN : macdLine[i] - signalLine[i],
  )

  return { macdLine, signalLine, histogram }
}

export function calculateATR(candles: OHLCV[], period = 14): number[] {
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low
    return Math.max(
      c.high - c.low,
      Math.abs(c.high - candles[i - 1].close),
      Math.abs(c.low - candles[i - 1].close),
    )
  })

  const atr: number[] = []
  let sum = 0
  for (let i = 0; i < tr.length; i++) {
    if (i < period - 1) {
      sum += tr[i]
      atr.push(NaN)
    } else if (i === period - 1) {
      sum += tr[i]
      atr.push(sum / period)
    } else {
      atr.push((atr[i - 1] * (period - 1) + tr[i]) / period)
    }
  }
  return atr
}
