export type RentalTenantProfile = {
  id: string;
  name: string;
  rentMultiplierBps: number;
  missedRentChanceBps: number;
  claimRecoveryBps: number;
  description: string;
};

export const RENTAL_TENANT_PROFILES: readonly RentalTenantProfile[] = [
  {
    id: "tenant.steady",
    name: "Marta Reyes",
    rentMultiplierBps: 10_000,
    missedRentChanceBps: 0,
    claimRecoveryBps: 9_000,
    description: "Reliable payments at the standard daily rent.",
  },
  {
    id: "tenant.riskier",
    name: "Dale Mercer",
    rentMultiplierBps: 12_500,
    missedRentChanceBps: 2_000,
    claimRecoveryBps: 5_000,
    description:
      "Higher rent, with a 20% daily chance of a missed payment and a harder claim.",
  },
];

export const PROPERTY_CONDITION_MIN = 0;
export const PROPERTY_CONDITION_MAX = 100;
export const PROPERTY_WEAR_INTERVAL_DAYS = 7;
export const PROPERTY_WEAR_PER_INTERVAL = 1;
export const PROPERTY_REPAIR_COST_PER_POINT_CENTS = 1_500;
export const PROPERTY_RENT_CLAIM_FEE_CENTS = 2_500;
export const PROPERTY_RENT_CLAIM_DELAY_DAYS = 2;
export const PROPERTY_MARKET_DAILY_DRIFT_BPS = 100;

export function validatePropertyPortfolioContent(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const profile of RENTAL_TENANT_PROFILES) {
    if (
      !profile.id.trim() ||
      ids.has(profile.id) ||
      !profile.name.trim() ||
      !profile.description.trim() ||
      !Number.isSafeInteger(profile.rentMultiplierBps) ||
      profile.rentMultiplierBps <= 0 ||
      !Number.isSafeInteger(profile.missedRentChanceBps) ||
      profile.missedRentChanceBps < 0 ||
      profile.missedRentChanceBps > 10_000 ||
      !Number.isSafeInteger(profile.claimRecoveryBps) ||
      profile.claimRecoveryBps < 0 ||
      profile.claimRecoveryBps > 10_000
    )
      errors.push(`Rental tenant profile ${profile.id} is invalid.`);
    ids.add(profile.id);
  }
  if (
    !Number.isSafeInteger(PROPERTY_WEAR_INTERVAL_DAYS) ||
    PROPERTY_WEAR_INTERVAL_DAYS <= 0 ||
    !Number.isSafeInteger(PROPERTY_WEAR_PER_INTERVAL) ||
    PROPERTY_WEAR_PER_INTERVAL <= 0 ||
    !Number.isSafeInteger(PROPERTY_REPAIR_COST_PER_POINT_CENTS) ||
    PROPERTY_REPAIR_COST_PER_POINT_CENTS <= 0 ||
    !Number.isSafeInteger(PROPERTY_RENT_CLAIM_FEE_CENTS) ||
    PROPERTY_RENT_CLAIM_FEE_CENTS <= 0 ||
    !Number.isSafeInteger(PROPERTY_RENT_CLAIM_DELAY_DAYS) ||
    PROPERTY_RENT_CLAIM_DELAY_DAYS <= 0 ||
    !Number.isSafeInteger(PROPERTY_MARKET_DAILY_DRIFT_BPS) ||
    PROPERTY_MARKET_DAILY_DRIFT_BPS <= 0
  )
    errors.push("Property portfolio tuning is invalid.");
  return errors;
}
