import { parseScale } from './validation';
import type { HardwareConfig } from './types';
// Continuous streaming only. Require an unloaded pan, then three identical stable readings.
export function freshWeight(config: Pick<HardwareConfig, 'protocol' | 'unit'>) {
  let armed = false,
    last = '',
    count = 0,
    done = false;
  return (line: string) => {
    if (done) return false;
    const raw = line.trim();
    const unit = config.unit.toLowerCase();
    const csv = config.protocol === 'stable_csv';
    const zero = (
      csv
        ? /^ST,\s*GS,\s*\+?0+(?:\.0+)?\s*(kg|g)$/i
        : /^\+?0+(?:\.0+)?\s*(kg|g)$/i
    ).exec(raw);
    if (zero && zero[1].toLowerCase() === unit) {
      armed = true;
      last = '';
      count = 0;
      return false;
    }
    if (!armed) return false;
    try {
      const sample = parseScale(raw, config);
      if (
        !sample.stable ||
        sample.unit !== unit ||
        (csv && !/^ST,\s*GS,/i.test(raw))
      ) {
        count = 0;
        return false;
      }
      count = raw === last ? count + 1 : 1;
      last = raw;
      done = count >= 3;
      return done;
    } catch {
      count = 0;
      return false;
    }
  };
}
