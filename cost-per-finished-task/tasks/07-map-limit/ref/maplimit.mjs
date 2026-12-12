export async function mapLimit(items, limit, fn) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("limit");
  const list = [...items], out = new Array(list.length);
  let next = 0, failed = false;
  const worker = async () => {
    while (!failed && next < list.length) {
      const i = next++;
      try { out[i] = await fn(list[i], i); } catch (e) { failed = true; throw e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return out;
}
