'use client';

import type { SharedTrip } from '@perisai/shared';
import { useEffect, useState } from 'react';
import { LeafletMap } from '@/components/LeafletMap';
import { Logo } from '@/components/Logo';

const time = (iso: string) =>
  new Intl.DateTimeFormat('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));

function headline(trip: SharedTrip): string {
  const crew = trip.crewFirstName || 'Your crew';
  switch (trip.status) {
    case 'en_route':
      return `${crew} is on the way to the pickup`;
    case 'handover':
      return `${crew} is collecting the car`;
    case 'in_progress':
      return `On the trip with ${crew}`;
    case 'completed':
      return 'Trip completed';
    case 'cancelled':
      return 'This trip was cancelled';
    default:
      return `The trip starts at ${time(trip.startsAt)}`;
  }
}

/** Polls the public share endpoint every 5 s and shows the trip. */
export function ShareView({ token }: { token: string }) {
  const [trip, setTrip] = useState<SharedTrip | null>(null);
  const [problem, setProblem] = useState<'ended' | 'invalid' | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let stop = false;
    async function load() {
      const res = await fetch(`/api/v1/share/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      }).catch(() => null);
      if (stop || !res) return;
      if (res.status === 410) setProblem('ended');
      else if (!res.ok) setProblem('invalid');
      else setTrip(((await res.json()) as { trip: SharedTrip }).trip);
    }
    void load();
    const poll = setInterval(load, 5000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [token]);

  const age = trip?.position
    ? Math.max(0, Math.round((now - new Date(trip.position.at).getTime()) / 1000))
    : null;

  return (
    <main className="share-page">
      <div className="share-card">
        <Logo />
        {problem ? (
          <p className="share-headline">
            {problem === 'ended' ? 'This trip has ended.' : 'This link does not work.'}
          </p>
        ) : !trip ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            <h1 className="share-headline">{headline(trip)}</h1>
            {trip.next ? (
              <p className="share-next">
                Heading to {trip.next.area}
                {trip.next.etaMinutes ? `, ETA ${trip.next.etaMinutes} min` : ''}
              </p>
            ) : null}
            {trip.position ? (
              <>
                <LeafletMap
                  follow
                  height={360}
                  zoom={14}
                  markers={[
                    {
                      id: 'crew',
                      lat: trip.position.lat,
                      lng: trip.position.lng,
                      label: (trip.crewFirstName[0] ?? 'P').toUpperCase(),
                      title: trip.crewFirstName,
                      tone: 'brass',
                    },
                  ]}
                />
                <p className="muted small">
                  {age !== null && age < 120
                    ? `Live, updated ${age} s ago`
                    : `Last seen ${time(trip.position.at)}`}
                </p>
              </>
            ) : null}
          </>
        )}
        <p className="fine">
          Shared by a Perisai client. Addresses and phone numbers stay private. This link stops
          working an hour after the trip.
        </p>
      </div>
    </main>
  );
}
