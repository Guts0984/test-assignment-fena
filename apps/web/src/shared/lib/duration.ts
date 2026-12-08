const unit = (n: number, word: string): string => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

/** "10 minutes", "1 minute", "90 seconds" — whole minutes when exact, else seconds. */
export const formatDuration = (seconds: number): string =>
  seconds >= 60 && seconds % 60 === 0 ? unit(seconds / 60, 'minute') : unit(seconds, 'second');
