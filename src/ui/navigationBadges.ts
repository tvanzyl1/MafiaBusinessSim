import { JOB_DEFINITIONS, VEHICLE_DEFINITIONS } from "../content/personal";
import { FALLBACK_OFFER_ID } from "../engine/personal";
import type { GameState } from "../engine/types";

export type NavigationBadgeId =
  "classifieds" | "messages" | "garage" | "management" | "legal";

export type NavigationBadges = Record<NavigationBadgeId, number>;

const jobById = new Map(JOB_DEFINITIONS.map((job) => [job.id, job]));

export function getNavigationBadges(gameState: GameState): NavigationBadges {
  const ownedVehicleDefinitions = new Set(
    gameState.personal.vehicles.map((vehicle) => vehicle.definitionId),
  );

  return {
    classifieds: gameState.personal.offers.filter((offer) => {
      const definition = jobById.get(offer.definitionId);
      return (
        offer.offerId !== FALLBACK_OFFER_ID &&
        offer.expiresAtMinute > gameState.clockMinute &&
        definition !== undefined &&
        !definition.guaranteedFallback
      );
    }).length,
    messages: gameState.eventSystem.events.filter(
      (event) => event.status === "pending",
    ).length,
    garage: VEHICLE_DEFINITIONS.filter(
      (vehicle) => !ownedVehicleDefinitions.has(vehicle.id),
    ).length,
    management: gameState.managementState.exceptions.filter(
      (exception) => exception.status === "open",
    ).length,
    legal: gameState.eventSystem.investigations.filter(
      (investigation) => investigation.status === "active",
    ).length,
  };
}

const badgeMeaning: Record<NavigationBadgeId, [string, string]> = {
  classifieds: ["offer", "offers"],
  messages: ["decision waiting", "decisions waiting"],
  garage: ["vehicle available", "vehicles available"],
  management: ["exception to review", "exceptions to review"],
  legal: ["active case", "active cases"],
};

export function formatNavigationBadge(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export function navigationAccessibleName(
  id: NavigationBadgeId,
  label: string,
  count: number,
): string | undefined {
  if (count === 0) return undefined;
  const [singular, plural] = badgeMeaning[id];
  return `${label}, ${count} ${count === 1 ? singular : plural}`;
}
