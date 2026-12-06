import type { SymbolCode } from '../types/trading';
import { getPipSize } from './indicators';

export type ExnessAccountType = 'Standard' | 'Raw Spread' | 'Pro';

export interface PositionRiskInput {
  symbol: SymbolCode;
  accountBalanceUsd: number;
  riskPercent: number;
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  tp2Price: number;
  leverage: number;
  accountType: ExnessAccountType;
}

export interface PositionRiskOutput {
  slPips: number;
  pipValuePerStandardLot: number;
  targetRiskUsd: number;
  recommendedLot: number;
  actualRiskUsd: number;
  potentialTp1Usd: number;
  potentialTp2Usd: number;
  estimatedMarginUsd: number;
  estimatedCommissionUsd: number;
  rr1: number;
  rr2: number;
}

export function calculateExnessPositionRisk(input: PositionRiskInput): PositionRiskOutput {
  const {
    symbol,
    accountBalanceUsd,
    riskPercent,
    entryPrice,
    stopLossPrice,
    tp1Price,
    tp2Price,
    leverage,
    accountType,
  } = input;

  const pipSize = getPipSize(symbol);
  const slDiff = Math.abs(entryPrice - stopLossPrice);
  const slPips = Math.max(0.1, slDiff / pipSize);

  // Contract specifications for 1.00 Standard Lot on Exness MT5
  // XAU/USD: 100 oz, 1 pip = $0.10 => $10.00 per pip
  // EUR/USD, GBP/USD: 100,000 units, 1 pip = 0.0001 => $10.00 per pip
  // USD/JPY: 100,000 USD, 1 pip = 0.01 JPY => (1000 / price) USD per pip
  const pipValuePerStandardLot =
    symbol === 'USD/JPY' && entryPrice > 0 ? 1000 / entryPrice : 10;

  const targetRiskUsd = Math.max(0, accountBalanceUsd * (riskPercent / 100));
  const rawLot = slPips > 0 ? targetRiskUsd / (slPips * pipValuePerStandardLot) : 0.01;
  const recommendedLot = Math.max(0.01, Math.floor(rawLot * 100) / 100);
  const actualRiskUsd = recommendedLot * slPips * pipValuePerStandardLot;

  const tp1Pips = Math.abs(tp1Price - entryPrice) / pipSize;
  const tp2Pips = Math.abs(tp2Price - entryPrice) / pipSize;
  const potentialTp1Usd = recommendedLot * tp1Pips * pipValuePerStandardLot;
  const potentialTp2Usd = recommendedLot * tp2Pips * pipValuePerStandardLot;

  // Notional USD value for 1.00 standard lot
  let notionalPerLotUsd = 100000;
  if (symbol === 'XAU/USD') {
    notionalPerLotUsd = entryPrice * 100;
  } else if (symbol === 'EUR/USD' || symbol === 'GBP/USD') {
    notionalPerLotUsd = entryPrice * 100000;
  } else if (symbol === 'USD/JPY') {
    notionalPerLotUsd = 100000;
  }

  const estimatedMarginUsd = (notionalPerLotUsd * recommendedLot) / Math.max(1, leverage);
  const commissionPerLot = accountType === 'Raw Spread' ? 7 : 0; // $3.5 per side = $7 round turn
  const estimatedCommissionUsd = recommendedLot * commissionPerLot;

  const rr1 = slPips > 0 ? tp1Pips / slPips : 0;
  const rr2 = slPips > 0 ? tp2Pips / slPips : 0;

  return {
    slPips: Number(slPips.toFixed(1)),
    pipValuePerStandardLot: Number(pipValuePerStandardLot.toFixed(2)),
    targetRiskUsd: Number(targetRiskUsd.toFixed(2)),
    recommendedLot: Number(recommendedLot.toFixed(2)),
    actualRiskUsd: Number(actualRiskUsd.toFixed(2)),
    potentialTp1Usd: Number(potentialTp1Usd.toFixed(2)),
    potentialTp2Usd: Number(potentialTp2Usd.toFixed(2)),
    estimatedMarginUsd: Number(estimatedMarginUsd.toFixed(2)),
    estimatedCommissionUsd: Number(estimatedCommissionUsd.toFixed(2)),
    rr1: Number(rr1.toFixed(2)),
    rr2: Number(rr2.toFixed(2)),
  };
}
