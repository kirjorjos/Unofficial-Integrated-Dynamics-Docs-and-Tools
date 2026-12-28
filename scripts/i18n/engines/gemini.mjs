import { LOCALES } from "../locales.mjs";
import { sleep } from "../shared.mjs";

export const name = "gemini";
export const env = ["GEMINI_API_KEY"];

export const supports = (locale) => LOCALES[locale] !== undefined;

const API = "https://generativelanguage.googleapis.com/v1beta";

const DEFAULT_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
];

const MAX_SPLIT_DEPTH = 5;

const TERMS = [
  "Integrated Dynamics",
  "Integrated Tunnels",
  "Integrated Terminals",
  "Logic Programmer",
  "Minecraft",
  "ItemStack",
  "NBT",
];

const prompt = (texts, locale) =>
  [
    `Translate the following English UI strings and documentation snippets into ${LOCALES[locale].name}.`,
    'Return JSON shaped as {"translations": string[]} with exactly one translation per input string, in the same order.',
    "Keep every placeholder exactly as written, including its name and braces: {name}, {itemStack}, {keybind_F3_I}, {color_e}, {format_s}, {format_1_s}, {0}, %s, %1$s. Never drop, rename, translate or duplicate a placeholder.",
    'An input string can be a JSON array of English operator aliases, for example ["add","addition","+"], ["addition","Addition","arithmetic addition"], or ["Augend","Addend","Sum"]. For those, return a JSON array string (not an object or sentence), with every entry non-empty, trimmed and unique. If the array is a list of signature slot labels (a short list of capitalized labels such as ["Augend","Addend","Sum"] or ["Number","Decremented"]), translate each label and return exactly the same number of entries in the same order. Otherwise (nickname/search aliases or display-name variants) you may translate, keep, drop or add aliases; at most 32 entries for nickname-style aliases. Keep every symbol, single-character alias, and code-style identifier (camelCase, snake_case, dotted, or containing digits), plus identifiers and placeholders inside display names (such as itemStack, NBT, FE, ID), exactly as written. Drop redundant capitalization/word-order variants when translating display names. Nickname aliases must not contain whitespace, parentheses, brackets, commas, backslashes, double quotes, @ or ;, nor the sequences --, ::, => or ->.',
    "Keep line breaks in the same form as the input: keep escaped \\n sequences as escaped \\n and real newlines as real newlines; never add or swap them.",
    "Keep any remaining markup such as literal § codes and surrounding whitespace unchanged.",
    "Keep identifier-like names exactly as written, including their capitalisation and suffixes: itemStack, nbtPathMatchFirst, integrateddynamics.arithmetic.addition.",
    `Never translate these product and technical terms, leave them in English: ${TERMS.join(", ")}.`,
    "Translate only the words around an identifier; never respell, reorder or inflect the identifier itself.",
    "UI labels stay short and idiomatic; documentation prose reads naturally.",
    "Use one consistent grammatical address form and one translation per recurring term throughout.",
    "Return only the JSON object: no notes, no commentary, no extra strings.",
    "",
    JSON.stringify({ strings: texts }, null, 2),
  ].join("\n");

const splitError = (message) => {
  const error = new Error(message);
  error.split = true;
  return error;
};

const spentModel = (message) => {
  const error = new Error(message);
  error.modelSpent = true;
  return error;
};

const configuredModels = (ctx) => {
  const raw =
    ctx.arg("models", "") ||
    process.env.MT_MODELS ||
    process.env.GEMINI_MODEL ||
    "";

  const models = raw
    .split(",")
    .map((model) => model.trim())
    .filter((model) => model !== "");

  return models.length > 0 ? models : DEFAULT_MODELS;
};

const ask = async (texts, locale, model, ctx) => {
  let lastMessage = "";

  for (let attempt = 0; attempt < 5; attempt += 1) {
    let response;

    try {
      response = await fetch(
        `${API}/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          signal: AbortSignal.timeout(180_000),
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: prompt(texts, locale) }],
              },
            ],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 8192,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  translations: {
                    type: "ARRAY",
                    items: { type: "STRING" },
                  },
                },
                required: ["translations"],
              },
            },
          }),
        }
      );
    } catch (error) {
      lastMessage = `${model}: ${error.message}`;
      await sleep(2000 * (attempt + 1));
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      const candidate = data.candidates?.[0];

      if (candidate === undefined) {
        lastMessage =
          `Gemini returned no candidate: ` +
          `${JSON.stringify(data).slice(0, 300)}`;
        await sleep(2000 * (attempt + 1));
        continue;
      }

      return candidate;
    }

    const body = await response.text();
    const detail = body.slice(0, 400);
    lastMessage = `Gemini ${response.status} (${model}): ${detail}`;

    if (response.status === 429) {
      let retrySeconds = 0;
      let dailyQuota = /PerDay|per day|per_day/i.test(body);

      try {
        const parsed = JSON.parse(body);
        for (const item of parsed.error?.details ?? []) {
          const delay = /^(\d+(?:\.\d+)?)s$/.exec(item.retryDelay ?? "");
          if (delay !== null) retrySeconds = Number(delay[1]);

          const quotaIds = [
            ...(typeof item.quotaId === "string" ? [item.quotaId] : []),
            ...(item.violations ?? [])
              .map((violation) => violation?.quotaId)
              .filter((id) => typeof id === "string"),
          ];

          if (quotaIds.some((id) => /PerDay/i.test(id))) dailyQuota = true;
        }
      } catch {}

      if (dailyQuota) {
        ctx.state.skip(model);
        ctx.log.warn(`  ${model}: daily quota reached, switching model`);
        throw spentModel(`${model}: daily quota reached`);
      }

      const waitSeconds = Math.min(65, Math.max(10, retrySeconds || 20));
      ctx.log.warn(`  ${model}: per-minute limit hit, waiting ${waitSeconds}s`);
      await sleep(waitSeconds * 1000);
      continue;
    }

    if (response.status >= 500) {
      await sleep(5_000 * (attempt + 1));
      continue;
    }

    throw new Error(lastMessage);
  }

  throw new Error(lastMessage);
};

const translateChunk = async (texts, locale, model, ctx, depth = 0) => {
  const candidate = await ask(texts, locale, model, ctx);
  let translations;

  try {
    translations = parse(candidate, texts);
  } catch (error) {
    if (error.split !== true) throw error;
    if (texts.length === 1 || depth >= MAX_SPLIT_DEPTH) throw error;

    const middle = Math.ceil(texts.length / 2);
    ctx.log.warn(
      `  ${model}: ${texts.length} strings split in two (${error.message})`
    );

    const head = await translateChunk(
      texts.slice(0, middle),
      locale,
      model,
      ctx,
      depth + 1
    );
    const tail = await translateChunk(
      texts.slice(middle),
      locale,
      model,
      ctx,
      depth + 1
    );

    return [...head, ...tail];
  }

  return translations;
};

const parse = (candidate, texts) => {
  if (candidate.finishReason === "MAX_TOKENS") {
    throw splitError("reply hit the output token limit");
  }

  const raw = (candidate.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("");

  if (raw.trim() === "") throw splitError("empty reply");

  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw splitError(`non-JSON reply: ${raw.slice(0, 120)}`);
  }

  if (!Array.isArray(parsed?.translations)) {
    throw splitError("reply has no translations array");
  }

  if (parsed.translations.length !== texts.length) {
    throw splitError(
      `${parsed.translations.length} translations for ${texts.length} strings`
    );
  }

  return parsed.translations.map((value) =>
    typeof value === "string" ? value : ""
  );
};

export const preflight = async () => {
  const key = process.env.GEMINI_API_KEY ?? "";

  if (key === "") {
    throw new Error(
      "gemini needs GEMINI_API_KEY (add it to .env, or to MT_CREDENTIALS in CI)"
    );
  }

  const response = await fetch(`${API}/models?pageSize=1`, {
    headers: { "x-goog-api-key": key },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(
      `gemini: key rejected (${response.status}: ` +
        `${(await response.text()).slice(0, 200)})`
    );
  }
};

export const translate = async (texts, locale, ctx) => {
  const models = configuredModels(ctx);
  const remaining = models.filter((model) => !ctx.state.skipped(model));

  if (remaining.length === 0) {
    const error = new Error(
      `Gemini daily quota is spent on every configured model ` +
        `(${models.join(", ")}); resuming tomorrow`
    );
    error.exhausted = true;
    throw error;
  }

  const results = new Array(texts.length);
  let offset = 0;
  let lastMessage = "";

  for (const model of remaining) {
    try {
      const values = await translateChunk(
        texts.slice(offset),
        locale,
        model,
        ctx
      );
      values.forEach((value, index) => {
        results[offset + index] = value;
      });
      offset = texts.length;
      return results;
    } catch (error) {
      if (error.modelSpent !== true) throw error;
      lastMessage = error.message;
      ctx.log.warn(`  ${model}: ${error.message}, trying the next model`);
    }
  }

  const error = new Error(
    `Gemini quota exhausted for every configured model ` +
      `(${lastMessage.slice(0, 200)})`
  );
  error.exhausted = true;
  throw error;
};
