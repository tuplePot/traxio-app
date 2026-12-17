// DIBUAT OTOMATIS oleh scripts/signals/backtest.ts — jangan diedit tangan.
import type { ValidationRecord } from "./types"

export const VALIDATION_TABLE: {
  generatedAt: string | null
  engineVersion: string | null
  testPeriod: string | null
  records: Record<string, ValidationRecord>
} = {
  "generatedAt": "2026-12-17T03:09:48.061Z",
  "engineVersion": "2.0.0",
  "testPeriod": "crypto 2025-01–2026-12 · saham 1D 2022–2026 · saham 1H/4H 2026-03–12",
  "records": {
    "CRYPTO:1m:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 18,
      "expectancyR": -0.552,
      "ciLowR": -0.795,
      "ciHighR": -0.357,
      "winRate": 0.222,
      "profitFactor": 0.23,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 157,
      "expectancyR": -0.162,
      "ciLowR": -0.195,
      "ciHighR": -0.128,
      "winRate": 0.306,
      "profitFactor": 0.766,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -0.605,
      "ciLowR": -0.605,
      "ciHighR": -0.605,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 36,
      "expectancyR": -0.135,
      "ciLowR": -0.165,
      "ciHighR": -0.101,
      "winRate": 0.278,
      "profitFactor": 0.764,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.937,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.13,
      "ciLowR": -0.625,
      "ciHighR": 0.861,
      "winRate": 0.333,
      "profitFactor": 0.689,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.273,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.345,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.092,
      "ciLowR": -0.622,
      "ciHighR": 0.173,
      "winRate": 0.667,
      "profitFactor": 0.557,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": -0.162,
      "ciLowR": -0.462,
      "ciHighR": 2.24,
      "winRate": 0.333,
      "profitFactor": 0.703,
      "period": "2026-11–12"
    },
    "CRYPTO:1m:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 18,
      "expectancyR": -0.039,
      "ciLowR": -0.065,
      "ciHighR": 0.002,
      "winRate": 0.444,
      "profitFactor": 0.906,
      "period": "2026-11–12"
    },
    "CRYPTO:5m:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 385,
      "expectancyR": -0.322,
      "ciLowR": -0.45,
      "ciHighR": -0.167,
      "winRate": 0.273,
      "profitFactor": 0.535,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 915,
      "expectancyR": -0.217,
      "ciLowR": -0.333,
      "ciHighR": -0.115,
      "winRate": 0.28,
      "profitFactor": 0.679,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:TREND_PULLBACK:long": {
      "status": "NOT_VALIDATED",
      "trades": 62,
      "expectancyR": -0.322,
      "ciLowR": -0.688,
      "ciHighR": 0.047,
      "winRate": 0.258,
      "profitFactor": 0.539,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:TREND_PULLBACK:short": {
      "status": "NOT_VALIDATED",
      "trades": 264,
      "expectancyR": -0.136,
      "ciLowR": -0.318,
      "ciHighR": 0.056,
      "winRate": 0.292,
      "profitFactor": 0.778,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.278,
      "ciLowR": -1.34,
      "ciHighR": 1.842,
      "winRate": 0.333,
      "profitFactor": 0.688,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 19,
      "expectancyR": -0.2,
      "ciLowR": -0.819,
      "ciHighR": 0.529,
      "winRate": 0.421,
      "profitFactor": 0.699,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": 0.448,
      "ciLowR": -1.056,
      "ciHighR": 3.194,
      "winRate": 0.333,
      "profitFactor": 1.726,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 14,
      "expectancyR": -0.36,
      "ciLowR": -0.923,
      "ciHighR": 0.361,
      "winRate": 0.286,
      "profitFactor": 0.467,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": 0.327,
      "ciLowR": -0.648,
      "ciHighR": 1.059,
      "winRate": 0.5,
      "profitFactor": 2.135,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": -0.171,
      "ciLowR": -1.296,
      "ciHighR": 0.723,
      "winRate": 0.5,
      "profitFactor": 0.732,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:SR_RETEST:short": {
      "status": "NOT_VALIDATED",
      "trades": 44,
      "expectancyR": -0.499,
      "ciLowR": -0.832,
      "ciHighR": -0.073,
      "winRate": 0.182,
      "profitFactor": 0.37,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:REVERSAL:long": {
      "status": "NOT_VALIDATED",
      "trades": 104,
      "expectancyR": -0.227,
      "ciLowR": -0.428,
      "ciHighR": 0.021,
      "winRate": 0.404,
      "profitFactor": 0.613,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:5m:REVERSAL:short": {
      "status": "NOT_VALIDATED",
      "trades": 203,
      "expectancyR": -0.092,
      "ciLowR": -0.245,
      "ciHighR": 0.059,
      "winRate": 0.424,
      "profitFactor": 0.837,
      "period": "2025-07–2026-12"
    },
    "CRYPTO:15m:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 1477,
      "expectancyR": -0.117,
      "ciLowR": -0.248,
      "ciHighR": 0.012,
      "winRate": 0.29,
      "profitFactor": 0.825,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 1999,
      "expectancyR": -0.045,
      "ciLowR": -0.185,
      "ciHighR": 0.109,
      "winRate": 0.294,
      "profitFactor": 0.925,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:TREND_PULLBACK:long": {
      "status": "NOT_VALIDATED",
      "trades": 289,
      "expectancyR": -0.175,
      "ciLowR": -0.405,
      "ciHighR": 0.075,
      "winRate": 0.256,
      "profitFactor": 0.741,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:TREND_PULLBACK:short": {
      "status": "NOT_VALIDATED",
      "trades": 604,
      "expectancyR": -0.112,
      "ciLowR": -0.316,
      "ciHighR": 0.118,
      "winRate": 0.268,
      "profitFactor": 0.831,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:SQUEEZE_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 59,
      "expectancyR": -0.313,
      "ciLowR": -0.575,
      "ciHighR": -0.024,
      "winRate": 0.322,
      "profitFactor": 0.515,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:SQUEEZE_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 101,
      "expectancyR": -0.051,
      "ciLowR": -0.447,
      "ciHighR": 0.458,
      "winRate": 0.287,
      "profitFactor": 0.925,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:MOMENTUM:long": {
      "status": "NOT_VALIDATED",
      "trades": 20,
      "expectancyR": -0.434,
      "ciLowR": -0.985,
      "ciHighR": 0.521,
      "winRate": 0.15,
      "profitFactor": 0.498,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:MOMENTUM:short": {
      "status": "PROMISING",
      "trades": 29,
      "expectancyR": 0.128,
      "ciLowR": -0.389,
      "ciHighR": 0.714,
      "winRate": 0.345,
      "profitFactor": 1.276,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": -0.267,
      "ciLowR": -0.923,
      "ciHighR": 0.122,
      "winRate": 0.4,
      "profitFactor": 0.584,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:RANGE_REVERSION:short": {
      "status": "NOT_VALIDATED",
      "trades": 64,
      "expectancyR": -0.357,
      "ciLowR": -0.549,
      "ciHighR": -0.145,
      "winRate": 0.313,
      "profitFactor": 0.472,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:SR_RETEST:long": {
      "status": "NOT_VALIDATED",
      "trades": 84,
      "expectancyR": -0.468,
      "ciLowR": -0.718,
      "ciHighR": -0.161,
      "winRate": 0.226,
      "profitFactor": 0.454,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:SR_RETEST:short": {
      "status": "NOT_VALIDATED",
      "trades": 290,
      "expectancyR": 0.112,
      "ciLowR": -0.261,
      "ciHighR": 0.547,
      "winRate": 0.276,
      "profitFactor": 1.153,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:REVERSAL:long": {
      "status": "NOT_VALIDATED",
      "trades": 706,
      "expectancyR": -0.236,
      "ciLowR": -0.317,
      "ciHighR": -0.153,
      "winRate": 0.377,
      "profitFactor": 0.606,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:15m:REVERSAL:short": {
      "status": "NOT_VALIDATED",
      "trades": 779,
      "expectancyR": -0.139,
      "ciLowR": -0.25,
      "ciHighR": -0.027,
      "winRate": 0.394,
      "profitFactor": 0.768,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 922,
      "expectancyR": -0.019,
      "ciLowR": -0.232,
      "ciHighR": 0.194,
      "winRate": 0.305,
      "profitFactor": 0.97,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 1041,
      "expectancyR": 0.07,
      "ciLowR": -0.105,
      "ciHighR": 0.269,
      "winRate": 0.329,
      "profitFactor": 1.123,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:TREND_PULLBACK:long": {
      "status": "NOT_VALIDATED",
      "trades": 207,
      "expectancyR": -0.255,
      "ciLowR": -0.49,
      "ciHighR": -0.019,
      "winRate": 0.261,
      "profitFactor": 0.627,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:TREND_PULLBACK:short": {
      "status": "NOT_VALIDATED",
      "trades": 387,
      "expectancyR": -0.018,
      "ciLowR": -0.298,
      "ciHighR": 0.258,
      "winRate": 0.284,
      "profitFactor": 0.973,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:SQUEEZE_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 51,
      "expectancyR": 0.329,
      "ciLowR": -0.483,
      "ciHighR": 1.139,
      "winRate": 0.333,
      "profitFactor": 1.536,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:SQUEEZE_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 66,
      "expectancyR": 0.24,
      "ciLowR": -0.291,
      "ciHighR": 0.848,
      "winRate": 0.379,
      "profitFactor": 1.427,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 14,
      "expectancyR": -0.204,
      "ciLowR": -0.943,
      "ciHighR": 0.93,
      "winRate": 0.214,
      "profitFactor": 0.731,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:MOMENTUM:short": {
      "status": "NOT_VALIDATED",
      "trades": 21,
      "expectancyR": -0.251,
      "ciLowR": -0.565,
      "ciHighR": 0.238,
      "winRate": 0.381,
      "profitFactor": 0.527,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.935,
      "ciLowR": -1.211,
      "ciHighR": -0.591,
      "winRate": 0.083,
      "profitFactor": 0.078,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:RANGE_REVERSION:short": {
      "status": "NOT_VALIDATED",
      "trades": 34,
      "expectancyR": 0.342,
      "ciLowR": 0.047,
      "ciHighR": 0.691,
      "winRate": 0.588,
      "profitFactor": 1.953,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:SR_RETEST:long": {
      "status": "NOT_VALIDATED",
      "trades": 94,
      "expectancyR": -0.196,
      "ciLowR": -0.635,
      "ciHighR": 0.326,
      "winRate": 0.266,
      "profitFactor": 0.761,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:SR_RETEST:short": {
      "status": "NOT_VALIDATED",
      "trades": 190,
      "expectancyR": -0.025,
      "ciLowR": -0.282,
      "ciHighR": 0.238,
      "winRate": 0.295,
      "profitFactor": 0.964,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:REVERSAL:long": {
      "status": "NOT_VALIDATED",
      "trades": 417,
      "expectancyR": -0.243,
      "ciLowR": -0.329,
      "ciHighR": -0.146,
      "winRate": 0.353,
      "profitFactor": 0.615,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:30m:REVERSAL:short": {
      "status": "NOT_VALIDATED",
      "trades": 417,
      "expectancyR": -0.006,
      "ciLowR": -0.12,
      "ciHighR": 0.111,
      "winRate": 0.424,
      "profitFactor": 0.989,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:TREND_BREAKOUT:long": {
      "status": "PROMISING",
      "trades": 428,
      "expectancyR": 0.113,
      "ciLowR": -0.247,
      "ciHighR": 0.517,
      "winRate": 0.313,
      "profitFactor": 1.185,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 521,
      "expectancyR": 0.017,
      "ciLowR": -0.245,
      "ciHighR": 0.271,
      "winRate": 0.334,
      "profitFactor": 1.031,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:TREND_PULLBACK:long": {
      "status": "NOT_VALIDATED",
      "trades": 73,
      "expectancyR": 0.007,
      "ciLowR": -0.487,
      "ciHighR": 0.479,
      "winRate": 0.288,
      "profitFactor": 1.01,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:TREND_PULLBACK:short": {
      "status": "NOT_VALIDATED",
      "trades": 206,
      "expectancyR": 0.051,
      "ciLowR": -0.352,
      "ciHighR": 0.542,
      "winRate": 0.277,
      "profitFactor": 1.082,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:SQUEEZE_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 31,
      "expectancyR": -0.57,
      "ciLowR": -0.816,
      "ciHighR": -0.197,
      "winRate": 0.161,
      "profitFactor": 0.192,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:SQUEEZE_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 34,
      "expectancyR": -0.163,
      "ciLowR": -0.59,
      "ciHighR": 0.353,
      "winRate": 0.353,
      "profitFactor": 0.686,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": -0.12,
      "ciLowR": -0.948,
      "ciHighR": 0.891,
      "winRate": 0.5,
      "profitFactor": 0.794,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 18,
      "expectancyR": -0.5,
      "ciLowR": -0.765,
      "ciHighR": -0.186,
      "winRate": 0.111,
      "profitFactor": 0.227,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 11,
      "expectancyR": -0.446,
      "ciLowR": -1.017,
      "ciHighR": 0.262,
      "winRate": 0.273,
      "profitFactor": 0.387,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:RANGE_REVERSION:short": {
      "status": "NOT_VALIDATED",
      "trades": 23,
      "expectancyR": -0.362,
      "ciLowR": -0.898,
      "ciHighR": 0.134,
      "winRate": 0.304,
      "profitFactor": 0.492,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:SR_RETEST:long": {
      "status": "NOT_VALIDATED",
      "trades": 50,
      "expectancyR": -0.53,
      "ciLowR": -0.772,
      "ciHighR": -0.272,
      "winRate": 0.26,
      "profitFactor": 0.321,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:SR_RETEST:short": {
      "status": "NOT_VALIDATED",
      "trades": 105,
      "expectancyR": 0.128,
      "ciLowR": -0.509,
      "ciHighR": 0.963,
      "winRate": 0.219,
      "profitFactor": 1.174,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:REVERSAL:long": {
      "status": "NOT_VALIDATED",
      "trades": 227,
      "expectancyR": -0.123,
      "ciLowR": -0.292,
      "ciHighR": 0.027,
      "winRate": 0.37,
      "profitFactor": 0.798,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1h:REVERSAL:short": {
      "status": "NOT_VALIDATED",
      "trades": 219,
      "expectancyR": -0.096,
      "ciLowR": -0.301,
      "ciHighR": 0.117,
      "winRate": 0.37,
      "profitFactor": 0.827,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:TREND_BREAKOUT:long": {
      "status": "PROMISING",
      "trades": 89,
      "expectancyR": 0.332,
      "ciLowR": -0.283,
      "ciHighR": 1.051,
      "winRate": 0.348,
      "profitFactor": 1.627,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 138,
      "expectancyR": 0.071,
      "ciLowR": -0.366,
      "ciHighR": 0.504,
      "winRate": 0.384,
      "profitFactor": 1.149,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 19,
      "expectancyR": 0.429,
      "ciLowR": -0.491,
      "ciHighR": 2.067,
      "winRate": 0.316,
      "profitFactor": 1.826,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:TREND_PULLBACK:short": {
      "status": "NOT_VALIDATED",
      "trades": 53,
      "expectancyR": 0.335,
      "ciLowR": -0.219,
      "ciHighR": 1.066,
      "winRate": 0.453,
      "profitFactor": 1.761,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 7,
      "expectancyR": 0.498,
      "ciLowR": -0.723,
      "ciHighR": 2.046,
      "winRate": 0.429,
      "profitFactor": 1.895,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": 0.06,
      "ciLowR": -0.793,
      "ciHighR": 1.375,
      "winRate": 0.2,
      "profitFactor": 1.128,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": 1.542,
      "ciLowR": -0.982,
      "ciHighR": 4.066,
      "winRate": 0.5,
      "profitFactor": 4.14,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": -0.387,
      "ciLowR": -1.103,
      "ciHighR": 0.341,
      "winRate": 0.333,
      "profitFactor": 0.48,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": 0.614,
      "ciLowR": -0.07,
      "ciHighR": 1.299,
      "winRate": 0.5,
      "profitFactor": 18.557,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 17,
      "expectancyR": -0.247,
      "ciLowR": -1.033,
      "ciHighR": 1.371,
      "winRate": 0.118,
      "profitFactor": 0.721,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:SR_RETEST:short": {
      "status": "NOT_VALIDATED",
      "trades": 29,
      "expectancyR": -0.533,
      "ciLowR": -0.802,
      "ciHighR": -0.31,
      "winRate": 0.241,
      "profitFactor": 0.23,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:REVERSAL:long": {
      "status": "NOT_VALIDATED",
      "trades": 57,
      "expectancyR": -0.203,
      "ciLowR": -0.514,
      "ciHighR": 0.158,
      "winRate": 0.368,
      "profitFactor": 0.668,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:4h:REVERSAL:short": {
      "status": "NOT_VALIDATED",
      "trades": 48,
      "expectancyR": -0.2,
      "ciLowR": -0.482,
      "ciHighR": 0.11,
      "winRate": 0.375,
      "profitFactor": 0.614,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 17,
      "expectancyR": 0.27,
      "ciLowR": -0.655,
      "ciHighR": 1.46,
      "winRate": 0.294,
      "profitFactor": 1.485,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:TREND_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 15,
      "expectancyR": 0.091,
      "ciLowR": -0.411,
      "ciHighR": 0.525,
      "winRate": 0.533,
      "profitFactor": 1.439,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -0.58,
      "ciLowR": -1.036,
      "ciHighR": -0.123,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 4,
      "expectancyR": -0.127,
      "ciLowR": -0.719,
      "ciHighR": 0.685,
      "winRate": 0.25,
      "profitFactor": 0.69,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": 0.535,
      "ciLowR": -1.021,
      "ciHighR": 2.047,
      "winRate": 0.4,
      "profitFactor": 1.905,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 1.429,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -1.059,
      "ciLowR": -1.071,
      "ciHighR": -1.048,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": 2.115,
      "ciLowR": 0.538,
      "ciHighR": 3.351,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": 0.407,
      "ciLowR": -0.671,
      "ciHighR": 1.87,
      "winRate": 0.5,
      "profitFactor": 1.953,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1d:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": 0.011,
      "ciLowR": -1.025,
      "ciHighR": 1.044,
      "winRate": 0.333,
      "profitFactor": 1.016,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 0.025,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:TREND_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.727,
      "ciLowR": -0.727,
      "ciHighR": -0.727,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.005,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -0.776,
      "ciLowR": -1.006,
      "ciHighR": -0.547,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "CRYPTO:1w:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2025-01–2026-12"
    },
    "IDX:1h:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 29,
      "expectancyR": -0.481,
      "ciLowR": -0.798,
      "ciHighR": -0.268,
      "winRate": 0.31,
      "profitFactor": 0.386,
      "period": "2026-03–12"
    },
    "IDX:1h:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 42,
      "expectancyR": -0.121,
      "ciLowR": -0.48,
      "ciHighR": 0.189,
      "winRate": 0.381,
      "profitFactor": 0.803,
      "period": "2026-03–12"
    },
    "IDX:1h:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 4,
      "expectancyR": -0.68,
      "ciLowR": -1.174,
      "ciHighR": -0.118,
      "winRate": 0.25,
      "profitFactor": 0.072,
      "period": "2026-03–12"
    },
    "IDX:1h:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.039,
      "ciLowR": -0.983,
      "ciHighR": 0.888,
      "winRate": 0.333,
      "profitFactor": 0.935,
      "period": "2026-03–12"
    },
    "IDX:1h:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -1.282,
      "ciLowR": -2.826,
      "ciHighR": 1.012,
      "winRate": 0.333,
      "profitFactor": 0.208,
      "period": "2026-03–12"
    },
    "IDX:1h:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.249,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:1h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:1h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:1h:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.341,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:1h:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -1.56,
      "ciLowR": -1.883,
      "ciHighR": -1.237,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:1h:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": 0.324,
      "ciLowR": -0.016,
      "ciHighR": 0.57,
      "winRate": 0.6,
      "profitFactor": 1.841,
      "period": "2026-03–12"
    },
    "IDX:1h:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": 0.163,
      "ciLowR": -0.448,
      "ciHighR": 1.089,
      "winRate": 0.6,
      "profitFactor": 1.338,
      "period": "2026-03–12"
    },
    "IDX:4h:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 7,
      "expectancyR": -1.153,
      "ciLowR": -1.333,
      "ciHighR": -0.707,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:4h:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 21,
      "expectancyR": -0.145,
      "ciLowR": -1.005,
      "ciHighR": 0.519,
      "winRate": 0.238,
      "profitFactor": 0.798,
      "period": "2026-03–12"
    },
    "IDX:4h:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": 0.179,
      "ciLowR": 0.179,
      "ciHighR": 0.179,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:4h:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -1.216,
      "ciLowR": -1.258,
      "ciHighR": -1.173,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:4h:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:4h:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.361,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:4h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:4h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": 0.168,
      "ciLowR": -0.43,
      "ciHighR": 0.767,
      "winRate": 0.5,
      "profitFactor": 1.782,
      "period": "2026-03–12"
    },
    "IDX:4h:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "IDX:4h:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -1.269,
      "ciLowR": -1.335,
      "ciHighR": -1.188,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:4h:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": -0.5,
      "ciLowR": -1.482,
      "ciHighR": 1.181,
      "winRate": 0.2,
      "profitFactor": 0.416,
      "period": "2026-03–12"
    },
    "IDX:4h:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.186,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "IDX:4h:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": 1.001,
      "ciLowR": -0.068,
      "ciHighR": 2.491,
      "winRate": 0.667,
      "profitFactor": 5.201,
      "period": "2026-03–12"
    },
    "IDX:1d:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 35,
      "expectancyR": -0.447,
      "ciLowR": -0.746,
      "ciHighR": -0.102,
      "winRate": 0.229,
      "profitFactor": 0.321,
      "period": "2022–2026"
    },
    "IDX:1d:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 43,
      "expectancyR": -0.196,
      "ciLowR": -0.513,
      "ciHighR": 0.166,
      "winRate": 0.326,
      "profitFactor": 0.662,
      "period": "2022–2026"
    },
    "IDX:1d:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": -0.326,
      "ciLowR": -0.979,
      "ciHighR": 0.41,
      "winRate": 0.2,
      "profitFactor": 0.475,
      "period": "2022–2026"
    },
    "IDX:1d:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.526,
      "ciLowR": -0.939,
      "ciHighR": 0.18,
      "winRate": 0.167,
      "profitFactor": 0.277,
      "period": "2022–2026"
    },
    "IDX:1d:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": 0.701,
      "ciLowR": -0.714,
      "ciHighR": 2.116,
      "winRate": 0.5,
      "profitFactor": 2.965,
      "period": "2022–2026"
    },
    "IDX:1d:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 0.682,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1d:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1d:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1d:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.072,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "IDX:1d:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1d:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1d:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": 0.776,
      "ciLowR": -0.982,
      "ciHighR": 2.627,
      "winRate": 0.444,
      "profitFactor": 2.214,
      "period": "2022–2026"
    },
    "IDX:1d:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.061,
      "ciLowR": -0.667,
      "ciHighR": 0.556,
      "winRate": 0.333,
      "profitFactor": 0.881,
      "period": "2022–2026"
    },
    "IDX:1d:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 16,
      "expectancyR": -0.015,
      "ciLowR": -0.562,
      "ciHighR": 0.697,
      "winRate": 0.438,
      "profitFactor": 0.971,
      "period": "2022–2026"
    },
    "IDX:1w:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.244,
      "ciLowR": -0.953,
      "ciHighR": 0.483,
      "winRate": 0.25,
      "profitFactor": 0.672,
      "period": "2022–2026"
    },
    "IDX:1w:TREND_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 12,
      "expectancyR": -0.862,
      "ciLowR": -1.041,
      "ciHighR": -0.673,
      "winRate": 0.083,
      "profitFactor": 0.024,
      "period": "2022–2026"
    },
    "IDX:1w:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.837,
      "ciLowR": -1.081,
      "ciHighR": -0.715,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "IDX:1w:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.458,
      "ciLowR": -1.065,
      "ciHighR": 0.728,
      "winRate": 0.333,
      "profitFactor": 0.346,
      "period": "2022–2026"
    },
    "IDX:1w:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 0.079,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1w:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1w:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.128,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "IDX:1w:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "IDX:1w:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": -0.507,
      "ciLowR": -1.102,
      "ciHighR": 0.663,
      "winRate": 0.2,
      "profitFactor": 0.419,
      "period": "2022–2026"
    },
    "IDX:1w:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": 0.25,
      "ciLowR": -0.663,
      "ciHighR": 1.234,
      "winRate": 0.5,
      "profitFactor": 1.512,
      "period": "2022–2026"
    },
    "IDX:1w:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": -0.097,
      "ciLowR": -0.759,
      "ciHighR": 0.698,
      "winRate": 0.5,
      "profitFactor": 0.816,
      "period": "2022–2026"
    },
    "US:1h:TREND_BREAKOUT:long": {
      "status": "NOT_VALIDATED",
      "trades": 44,
      "expectancyR": -0.108,
      "ciLowR": -0.627,
      "ciHighR": 0.372,
      "winRate": 0.409,
      "profitFactor": 0.819,
      "period": "2026-03–12"
    },
    "US:1h:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 32,
      "expectancyR": -0.398,
      "ciLowR": -0.882,
      "ciHighR": 0.037,
      "winRate": 0.25,
      "profitFactor": 0.46,
      "period": "2026-03–12"
    },
    "US:1h:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": 0.144,
      "ciLowR": -0.887,
      "ciHighR": 1.084,
      "winRate": 0.4,
      "profitFactor": 1.286,
      "period": "2026-03–12"
    },
    "US:1h:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 8,
      "expectancyR": -0.636,
      "ciLowR": -1.146,
      "ciHighR": 0.001,
      "winRate": 0.125,
      "profitFactor": 0.28,
      "period": "2026-03–12"
    },
    "US:1h:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:1h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": 0.679,
      "ciLowR": -0.055,
      "ciHighR": 1.254,
      "winRate": 0.667,
      "profitFactor": 38.366,
      "period": "2026-03–12"
    },
    "US:1h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:1h:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -1.111,
      "ciLowR": -1.115,
      "ciHighR": -1.107,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "US:1h:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 4,
      "expectancyR": -0.29,
      "ciLowR": -1.266,
      "ciHighR": 1.486,
      "winRate": 0.25,
      "profitFactor": 0.562,
      "period": "2026-03–12"
    },
    "US:1h:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 19,
      "expectancyR": -0.253,
      "ciLowR": -0.976,
      "ciHighR": 0.615,
      "winRate": 0.211,
      "profitFactor": 0.694,
      "period": "2026-03–12"
    },
    "US:1h:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 15,
      "expectancyR": -0.788,
      "ciLowR": -1.216,
      "ciHighR": -0.359,
      "winRate": 0.133,
      "profitFactor": 0.179,
      "period": "2026-03–12"
    },
    "US:1h:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 11,
      "expectancyR": -0.091,
      "ciLowR": -0.71,
      "ciHighR": 0.48,
      "winRate": 0.364,
      "profitFactor": 0.857,
      "period": "2026-03–12"
    },
    "US:1h:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 4,
      "expectancyR": 0.437,
      "ciLowR": -0.711,
      "ciHighR": 1.586,
      "winRate": 0.5,
      "profitFactor": 2.23,
      "period": "2026-03–12"
    },
    "US:4h:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": 0.598,
      "ciLowR": -1.714,
      "ciHighR": 8.06,
      "winRate": 0.2,
      "profitFactor": 1.59,
      "period": "2026-03–12"
    },
    "US:4h:TREND_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": -0.769,
      "ciLowR": -0.969,
      "ciHighR": -0.541,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "US:4h:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": -0.625,
      "ciLowR": -0.971,
      "ciHighR": 0.184,
      "winRate": 0.167,
      "profitFactor": 0.2,
      "period": "2026-03–12"
    },
    "US:4h:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 0.229,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:4h:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:4h:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:4h:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2026-03–12"
    },
    "US:4h:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.098,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "US:4h:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.304,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2026-03–12"
    },
    "US:4h:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 7,
      "expectancyR": -0.175,
      "ciLowR": -1.329,
      "ciHighR": 1.225,
      "winRate": 0.143,
      "profitFactor": 0.812,
      "period": "2026-03–12"
    },
    "US:4h:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": -0.828,
      "ciLowR": -1.05,
      "ciHighR": -0.579,
      "winRate": 0.2,
      "profitFactor": 0.023,
      "period": "2026-03–12"
    },
    "US:4h:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": 0.755,
      "ciLowR": 0.117,
      "ciHighR": 1.867,
      "winRate": 0.667,
      "profitFactor": 47.727,
      "period": "2026-03–12"
    },
    "US:4h:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -0.136,
      "ciLowR": -0.511,
      "ciHighR": 0.239,
      "winRate": 0.5,
      "profitFactor": 0.467,
      "period": "2026-03–12"
    },
    "US:1d:TREND_BREAKOUT:long": {
      "status": "PROMISING",
      "trades": 56,
      "expectancyR": 0.263,
      "ciLowR": -0.307,
      "ciHighR": 0.931,
      "winRate": 0.393,
      "profitFactor": 1.549,
      "period": "2022–2026"
    },
    "US:1d:TREND_BREAKOUT:short": {
      "status": "NOT_VALIDATED",
      "trades": 21,
      "expectancyR": -0.329,
      "ciLowR": -0.718,
      "ciHighR": 0.214,
      "winRate": 0.286,
      "profitFactor": 0.468,
      "period": "2022–2026"
    },
    "US:1d:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 11,
      "expectancyR": 0.518,
      "ciLowR": -0.163,
      "ciHighR": 1.387,
      "winRate": 0.636,
      "profitFactor": 3.217,
      "period": "2022–2026"
    },
    "US:1d:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 11,
      "expectancyR": 0.096,
      "ciLowR": -0.739,
      "ciHighR": 1.65,
      "winRate": 0.273,
      "profitFactor": 1.175,
      "period": "2022–2026"
    },
    "US:1d:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "US:1d:SQUEEZE_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "US:1d:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 0.224,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "US:1d:MOMENTUM:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -0.635,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "US:1d:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -1.062,
      "ciLowR": -1.086,
      "ciHighR": -1.016,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "US:1d:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 7,
      "expectancyR": 0.403,
      "ciLowR": -0.5,
      "ciHighR": 1.445,
      "winRate": 0.571,
      "profitFactor": 2.118,
      "period": "2022–2026"
    },
    "US:1d:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 13,
      "expectancyR": 1.611,
      "ciLowR": -0.932,
      "ciHighR": 4.937,
      "winRate": 0.385,
      "profitFactor": 3.095,
      "period": "2022–2026"
    },
    "US:1d:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": -0.695,
      "ciLowR": -1.045,
      "ciHighR": -0.182,
      "winRate": 0.2,
      "profitFactor": 0.064,
      "period": "2022–2026"
    },
    "US:1d:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 5,
      "expectancyR": 0.704,
      "ciLowR": -0.376,
      "ciHighR": 1.784,
      "winRate": 0.6,
      "profitFactor": 4.076,
      "period": "2022–2026"
    },
    "US:1d:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 7,
      "expectancyR": -0.765,
      "ciLowR": -1.043,
      "ciHighR": -0.23,
      "winRate": 0.143,
      "profitFactor": 0.134,
      "period": "2022–2026"
    },
    "US:1w:TREND_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": 1.07,
      "ciLowR": -0.205,
      "ciHighR": 3.017,
      "winRate": 0.444,
      "profitFactor": 3.572,
      "period": "2022–2026"
    },
    "US:1w:TREND_BREAKOUT:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 3,
      "expectancyR": -0.566,
      "ciLowR": -0.995,
      "ciHighR": -0.351,
      "winRate": 0.333,
      "profitFactor": 0.013,
      "period": "2022–2026"
    },
    "US:1w:TREND_PULLBACK:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": -0.091,
      "ciLowR": -0.619,
      "ciHighR": 0.538,
      "winRate": 0.444,
      "profitFactor": 0.797,
      "period": "2022–2026"
    },
    "US:1w:TREND_PULLBACK:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.005,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "US:1w:SQUEEZE_BREAKOUT:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": 8.651,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 1,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "US:1w:MOMENTUM:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 0,
      "expectancyR": 0,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 99,
      "period": "2022–2026"
    },
    "US:1w:RANGE_REVERSION:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 1,
      "expectancyR": -1.018,
      "ciLowR": 0,
      "ciHighR": 0,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "US:1w:RANGE_REVERSION:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 2,
      "expectancyR": -1.026,
      "ciLowR": -1.028,
      "ciHighR": -1.023,
      "winRate": 0,
      "profitFactor": 0,
      "period": "2022–2026"
    },
    "US:1w:SR_RETEST:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 9,
      "expectancyR": -0.823,
      "ciLowR": -1.018,
      "ciHighR": -0.559,
      "winRate": 0.111,
      "profitFactor": 0.012,
      "period": "2022–2026"
    },
    "US:1w:SR_RETEST:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 4,
      "expectancyR": 0.153,
      "ciLowR": -1.012,
      "ciHighR": 1.983,
      "winRate": 0.25,
      "profitFactor": 1.259,
      "period": "2022–2026"
    },
    "US:1w:REVERSAL:long": {
      "status": "INSUFFICIENT_DATA",
      "trades": 6,
      "expectancyR": 0.171,
      "ciLowR": -0.909,
      "ciHighR": 1.334,
      "winRate": 0.333,
      "profitFactor": 1.3,
      "period": "2022–2026"
    },
    "US:1w:REVERSAL:short": {
      "status": "INSUFFICIENT_DATA",
      "trades": 10,
      "expectancyR": -0.529,
      "ciLowR": -0.943,
      "ciHighR": 0.108,
      "winRate": 0.2,
      "profitFactor": 0.285,
      "period": "2022–2026"
    }
  }
}
