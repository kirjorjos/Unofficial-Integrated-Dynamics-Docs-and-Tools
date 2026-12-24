import { formatRuntime, localizeRuntimeOptional } from "./runtime";

export const messageTemplate = (key: string): string => {
  const [namespace] = key.split(".");

  if (namespace !== "message") {
    throw new Error(`Not a message key: ${key}`);
  }

  const value = localizeRuntimeOptional(key);

  if (value === undefined) {
    throw new Error(`Missing message key: ${key}`);
  }

  return value;
};

export const localize = (key: string, ...args: unknown[]): string =>
  formatRuntime(messageTemplate(key), ...args);
