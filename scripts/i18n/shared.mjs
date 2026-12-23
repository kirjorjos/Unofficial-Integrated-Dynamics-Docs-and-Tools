export const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const retryableError = (message, retryable) => {
  const error = new Error(message);
  error.retryable = retryable;
  return error;
};

export const retry = async (operation, attempts = 3) => {
  let last;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      last = error;
      if (error.retryable !== true || attempt === attempts - 1) throw error;
      await sleep(500 * 2 ** attempt);
    }
  }

  throw last;
};

export const mapLimit = async (items, concurrency, operation) => {
  const results = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await operation(items[index], index);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker)
  );
  return results;
};
