/** 100 loyalty points = €1.00 wallet credit (matches PointConversion UI). */
export const LOYALTY_POINTS_PER_EUR = 100;

export function pointsToEuros(points: number): number {
  return points / LOYALTY_POINTS_PER_EUR;
}

export function formatLoyaltyLevel(level: string): string {
  if (!level) return "Member";
  return level.charAt(0).toUpperCase() + level.slice(1);
}

export function totalSpendableEuros(walletBalance: number, availablePoints: number): number {
  return walletBalance + pointsToEuros(availablePoints);
}
