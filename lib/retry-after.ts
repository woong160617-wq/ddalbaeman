// Accept delay-seconds and the standard IMF-fixdate form of HTTP-date.
function httpDate(value: string | null): number | null {
  if (!value) return null;
  const text = value.trim();
  if (
    !/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(
      text,
    )
  )
    return null;
  const stamp = Date.parse(text);
  return Number.isFinite(stamp) && new Date(stamp).toUTCString() === text
    ? stamp
    : null;
}

export function retryAfterTime(
  value: string | null,
  receivedAt: number,
  serverDate: string | null = null,
): number | null {
  if (!value || !Number.isSafeInteger(receivedAt)) return null;
  const text = value.trim();
  let at: number;
  if (/^\d+$/.test(text)) {
    at = receivedAt + Number(text) * 1000;
  } else {
    const target = httpDate(text);
    if (target === null) return null;
    const originTime = httpDate(serverDate);
    // Compare dates on the server clock when available, so a mis-set phone
    // clock does not bypass the server's waiting period.
    at =
      originTime === null
        ? target
        : receivedAt + Math.max(0, target - originTime);
  }
  return Number.isSafeInteger(at) && at >= receivedAt && at <= 8.64e15
    ? at
    : null;
}
