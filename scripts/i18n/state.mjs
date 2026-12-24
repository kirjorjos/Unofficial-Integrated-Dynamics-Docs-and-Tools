import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

export const loadState = async (file) => {
  const today = utcDay();
  const data = { version: 1, updated: null, skipped: {} };

  if (existsSync(file)) {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    data.version = parsed.version ?? data.version;
    data.updated = parsed.updated ?? null;
    data.skipped = { ...parsed.skipped };
  }

  let dirty = false;

  for (const [key, day] of Object.entries(data.skipped)) {
    if (day !== today) {
      delete data.skipped[key];
      dirty = true;
    }
  }

  return {
    scope(engine) {
      const prefix = `${engine}/`;

      return {
        skipped: (unit) => data.skipped[`${prefix}${unit}`] === today,
        skip: (unit) => {
          if (data.skipped[`${prefix}${unit}`] === today) return;
          data.skipped[`${prefix}${unit}`] = today;
          dirty = true;
        },
      };
    },

    async save() {
      if (!dirty) return false;

      data.updated = new Date().toISOString();
      const skipped = Object.fromEntries(
        Object.entries(data.skipped).sort(([left], [right]) =>
          left.localeCompare(right)
        )
      );

      await writeFile(
        file,
        `${JSON.stringify({ ...data, skipped }, null, 2)}\n`,
        "utf8"
      );
      dirty = false;
      return true;
    },
  };
};
