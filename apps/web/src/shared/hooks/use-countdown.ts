'use client';

import { useEffect, useState } from 'react';

const secondsLeft = (deadline: number | null): number =>
  deadline === null ? 0 : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

/** Whole seconds left until `deadline` (ms epoch), ticking once a second; 0 when past/null. */
export const useCountdown = (deadline: number | null): number => {
  const [seconds, setSeconds] = useState(() => secondsLeft(deadline));

  useEffect(() => {
    setSeconds(secondsLeft(deadline));
    if (deadline === null) return undefined;
    const id = setInterval(() => {
      setSeconds(secondsLeft(deadline));
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [deadline]);

  return seconds;
};

export const formatClock = (totalSeconds: number): string =>
  `${String(Math.floor(totalSeconds / 60))}:${String(totalSeconds % 60).padStart(2, '0')}`;
