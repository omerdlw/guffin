import { DAY, HOUR } from "./world.mjs";

const WEEKDAY = [1.35, 0.85, 0.82, 0.86, 0.95, 1.22, 1.42];
const HOURS = [
  0.55, 0.32, 0.16, 0.08, 0.05, 0.05, 0.08, 0.16, 0.25, 0.3, 0.36, 0.42, 0.5,
  0.55, 0.58, 0.62, 0.7, 0.8, 0.98, 1.25, 1.55, 1.7, 1.45, 0.98,
];

export function createClock({ days = 1095, tau = 420, now = Date.now() } = {}) {
  const start = now - days * DAY;
  const mass = (from, to) => {
    const a = Math.max(0, (now - Math.min(to, now)) / DAY);
    const b = Math.min(days, (now - Math.max(from, start)) / DAY);
    if (b <= a) return 0;
    return (
      (Math.exp(-a / tau) - Math.exp(-b / tau)) / (1 - Math.exp(-days / tau))
    );
  };
  return { days, mass, now, start, tau };
}

export function drawJoin(random, clock, lean = 1.9) {
  const span = clock.now - clock.start - 3 * DAY;
  return clock.start + span * (1 - Math.pow(random.next(), lean));
}

const bisect = (array, target) => {
  let low = 0;
  let high = array.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (array[mid] < target) low = mid + 1;
    else high = mid;
  }
  return low;
};

export function createRhythm(
  random,
  clock,
  { from, until, zone, restlessness },
) {
  const first = Math.floor(Math.max(from, clock.start) / DAY) * DAY;
  const last = Math.min(until, clock.now);
  const days = Math.max(1, Math.floor((last - first) / DAY) + 1);
  const cdf = new Float64Array(days);
  const breakHazard = (1 / 240) * (0.5 + restlessness * 1.5);
  const marathonHazard = (1 / 110) * (0.4 + restlessness);
  let level = 0;
  let breakLeft = 0;
  let marathonLeft = 0;
  let total = 0;
  for (let d = 0; d < days; d += 1) {
    if (d % 30 === 0) level = level * 0.6 + random.normal(0, 0.35);
    if (breakLeft === 0 && marathonLeft === 0) {
      if (random.chance(breakHazard)) breakLeft = random.int(7, 60);
      else if (random.chance(marathonHazard)) marathonLeft = random.int(2, 5);
    }
    let weight = Math.exp(level);
    if (breakLeft > 0) {
      weight *= 0.06;
      breakLeft -= 1;
    } else if (marathonLeft > 0) {
      weight *= 2.3;
      marathonLeft -= 1;
    }
    const at = first + d * DAY;
    const date = new Date(at);
    weight *= WEEKDAY[date.getUTCDay()];
    const month = date.getUTCMonth();
    if (month === 11 || month === 0) weight *= 1.18;
    if (month === 6 || month === 7) weight *= 0.92;
    weight *= 1 + 1.6 * Math.exp(-d / 21);
    weight *= Math.exp(-(clock.now - at) / DAY / clock.tau);
    total += weight;
    cdf[d] = total;
  }

  const offset = zone + random.pick([-1, 0, 0, 0, 1]);
  const hourCdf = new Float64Array(24);
  let hourTotal = 0;
  for (let utc = 0; utc < 24; utc += 1) {
    const local = (((utc + Math.round(offset)) % 24) + 24) % 24;
    hourTotal += HOURS[local];
    hourCdf[utc] = hourTotal;
  }
  const clampDay = (index) => Math.min(days - 1, Math.max(0, index));
  const before = (index) => (index <= 0 ? 0 : cdf[index - 1]);
  const hour = () => bisect(hourCdf, random.next() * hourTotal);

  return {
    first,
    sample(after, to) {
      const ceiling = Math.min(to, last);
      if (ceiling <= after) return Math.min(after, clock.now);
      const lo = clampDay(Math.floor((after - first) / DAY));
      const hi = clampDay(Math.floor((ceiling - first) / DAY));
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const low = before(lo);
        const d = bisect(cdf, low + random.next() * (cdf[hi] - low));
        const at = first + d * DAY + hour() * HOUR + random.next() * HOUR;
        if (at >= after && at <= ceiling) return at;
      }
      return after + random.next() * (ceiling - after);
    },
    onDay(at, floor) {
      const start = Math.floor(at / DAY) * DAY;
      const when = start + hour() * HOUR + random.next() * HOUR;
      return Math.min(last, Math.max(floor, when));
    },
  };
}
