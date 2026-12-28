'use client';

import { useEffect } from 'react';

const SEEN_KEY = 'perisai.sos.seen';

/**
 * Sounds a short alarm once for each new SOS. Browsers allow sound only after
 * the page has been clicked once; if blocked, the red banner still shows.
 */
export function SosAlarm({ ids }: { ids: string[] }) {
  useEffect(() => {
    let seen: string[] = [];
    try {
      seen = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]') as string[];
    } catch {
      seen = [];
    }
    const fresh = ids.filter((id) => !seen.includes(id));
    if (fresh.length === 0) return;
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh]));
    } catch {
      // Storage blocked: the alarm may sound again on the next refresh.
    }
    try {
      const ctx = new AudioContext();
      [0, 0.35, 0.7].forEach((at) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + at);
        gain.gain.setValueAtTime(0, ctx.currentTime + at + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + at);
        osc.stop(ctx.currentTime + at + 0.22);
      });
    } catch {
      // No audio available.
    }
  }, [ids]);
  return null;
}
