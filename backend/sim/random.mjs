export function createRandom(seed = 1) {
  let a = seed >>> 0 || 1;
  let b = 0x9e3779b9;
  let c = 0x243f6a88;
  let d = 0xb7e15162;
  const next = () => {
    const t = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 24; i += 1) next();

  let spare = null;
  const normal = (mean = 0, sigma = 1) => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return mean + sigma * value;
    }
    let u = 0;
    let v = 0;
    let s = 0;
    do {
      u = next() * 2 - 1;
      v = next() * 2 - 1;
      s = u * u + v * v;
    } while (s === 0 || s >= 1);
    const factor = Math.sqrt((-2 * Math.log(s)) / s);
    spare = v * factor;
    return mean + sigma * u * factor;
  };

  const random = {
    next,
    normal,
    chance: (p) => next() < p,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    between: (min, max) => min + next() * (max - min),
    pick: (items) => items[Math.floor(next() * items.length)],
    exp: (mean) => -Math.log(1 - next()) * mean,
    lognormal: (median, sigma) => median * Math.exp(normal(0, sigma)),
    poisson(mean) {
      if (mean <= 0) return 0;
      if (mean > 30)
        return Math.max(0, Math.round(normal(mean, Math.sqrt(mean))));
      const limit = Math.exp(-mean);
      let k = 0;
      let p = next();
      while (p > limit) {
        k += 1;
        p *= next();
      }
      return k;
    },
    shuffle(items) {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    sample(items, count) {
      return random.shuffle(items).slice(0, Math.max(0, count));
    },
    weighted(items, weightOf, count, exclude) {
      const keyed = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (exclude && exclude.has(item.id ?? item)) continue;
        const weight = weightOf(item, i);
        if (!(weight > 0)) continue;
        keyed.push([Math.log(1 - next()) / weight, item]);
      }
      if (count >= keyed.length) {
        keyed.sort((x, y) => y[0] - x[0]);
        return keyed.map((entry) => entry[1]);
      }
      return topK(keyed, count).map((entry) => entry[1]);
    },
    weightedOne(items, weightOf) {
      let total = 0;
      for (let i = 0; i < items.length; i += 1) {
        const weight = weightOf(items[i], i);
        if (weight > 0) total += weight;
      }
      if (total <= 0) return null;
      let target = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        const weight = weightOf(items[i], i);
        if (!(weight > 0)) continue;
        target -= weight;
        if (target <= 0) return items[i];
      }
      return items[items.length - 1];
    },
  };
  return random;
}

function topK(keyed, count) {
  const heap = [];
  const up = (index) => {
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][0] <= heap[index][0]) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const down = (index) => {
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let smallest = index;
      if (left < heap.length && heap[left][0] < heap[smallest][0])
        smallest = left;
      if (right < heap.length && heap[right][0] < heap[smallest][0])
        smallest = right;
      if (smallest === index) break;
      [heap[smallest], heap[index]] = [heap[index], heap[smallest]];
      index = smallest;
    }
  };
  for (const entry of keyed) {
    if (heap.length < count) {
      heap.push(entry);
      up(heap.length - 1);
    } else if (entry[0] > heap[0][0]) {
      heap[0] = entry;
      down(0);
    }
  }
  return heap.sort((x, y) => y[0] - x[0]);
}

export function cumulative(weights) {
  const total = new Float64Array(weights.length);
  let sum = 0;
  for (let i = 0; i < weights.length; i += 1) {
    sum += Math.max(0, weights[i]);
    total[i] = sum;
  }
  return {
    sum,
    draw(random) {
      const target = random.next() * sum;
      let low = 0;
      let high = total.length - 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (total[mid] < target) low = mid + 1;
        else high = mid;
      }
      return low;
    },
  };
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
