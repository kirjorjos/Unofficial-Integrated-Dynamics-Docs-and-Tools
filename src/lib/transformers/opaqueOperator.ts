import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import {
  operatorAliasForms,
  operatorRegistry,
} from "lib/IntegratedDynamicsClasses/registries/operatorRegistry";

type OperatorClassLike = typeof BaseOperator;

interface OperatorRegistryEntry {
  key: TypeOperatorKey;
  operatorClass: OperatorClassLike;
}

let cachedEntries: OperatorRegistryEntry[] | undefined;

const getOperatorEntries = (): OperatorRegistryEntry[] => {
  if (cachedEntries) return cachedEntries;

  cachedEntries = Object.entries(operatorRegistry)
    .filter(
      ([, value]) =>
        typeof value === "function" && value.prototype instanceof BaseOperator
    )
    .map(([key, value]) => ({
      key: key as TypeOperatorKey,
      operatorClass: value as OperatorClassLike,
    }));
  return cachedEntries;
};

const getOperatorClass = (
  key: TypeOperatorKey
): OperatorClassLike | undefined =>
  getOperatorEntries().find((entry) => entry.key === key)?.operatorClass;

export const resolveOpaqueOperatorKey = (
  label: string
): TypeOperatorKey | undefined => {
  const trimmed = label.trim();
  if (!trimmed) return undefined;

  const direct = operatorRegistry.operatorByNickname(trimmed);
  if (direct) return direct;

  const owners = operatorRegistry.operatorNameOwners(trimmed);
  if (owners.length > 0) {
    const symbolMatches = owners.filter(
      (key) => getOperatorClass(key)?.symbol === trimmed
    );
    return (symbolMatches.length > 0 ? symbolMatches : owners)[0];
  }

  const lower = trimmed.toLowerCase();
  if (lower.length < 2) return undefined;

  const prefixMatches = getOperatorEntries()
    .filter(({ key, operatorClass }) =>
      operatorAliasForms(key, operatorClass).some((form) =>
        form.toLowerCase().startsWith(lower)
      )
    )
    .map(({ key }) => key);

  return prefixMatches.length === 1 ? prefixMatches[0] : undefined;
};
