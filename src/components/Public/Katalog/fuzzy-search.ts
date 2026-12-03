export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildVocabulary(names: string[]): string[] {
  const tokens = new Set<string>();
  for (const name of names) {
    for (const token of normalizeText(name).split(" ")) {
      if (token.length >= 3) tokens.add(token);
    }
  }
  return [...tokens];
}

export function levenshtein(
  a: string,
  b: string,
  max = Number.POSITIVE_INFINITY
): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      );
      if (current[j] < rowMin) rowMin = current[j];
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }

  return previous[b.length];
}

export function correctQuery(query: string, vocabulary: string[]): string {
  const words = normalizeText(query).split(" ").filter(Boolean);
  if (words.length === 0) return query;

  const known = new Set(vocabulary);
  let changed = false;

  const corrected = words.map((word) => {
    if (word.length < 3 || known.has(word)) return word;

    const maxDistance = word.length <= 4 ? 1 : word.length <= 7 ? 2 : 3;
    let best = word;
    let bestDistance = maxDistance + 1;

    for (const token of vocabulary) {
      if (token[0] !== word[0]) continue;
      if (Math.abs(token.length - word.length) > 1) continue;
      const distance = levenshtein(word, token, maxDistance);
      if (distance > maxDistance) continue;
      if (
        distance < bestDistance ||
        (distance === bestDistance && token.length > best.length)
      ) {
        best = token;
        bestDistance = distance;
      }
    }

    if (best !== word) changed = true;
    return best;
  });

  return changed ? corrected.join(" ") : query;
}
