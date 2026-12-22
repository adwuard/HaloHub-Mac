export function createPauseGuard({ startAt = Date.now(), pauseMs = 1_500, recoveryMs = 60_000 } = {}) {
  let previousTickAt = startAt;
  let recoveryUntil = 0;

  return (now = Date.now()) => {
    const elapsed = now - previousTickAt;
    previousTickAt = now;
    if (elapsed > pauseMs || elapsed < 0) recoveryUntil = now + recoveryMs;
    return now < recoveryUntil;
  };
}
