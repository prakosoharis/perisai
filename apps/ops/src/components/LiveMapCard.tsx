import { simulateAction, stopSimulationAction } from '@/app/(dashboard)/actions';
import type { MapCrew } from '@/server/live';
import { LeafletMap } from './LeafletMap';

/** The Today page's live map: crew on duty, and the demo route simulator for live jobs. */
export function LiveMapCard({
  crew,
  simulating,
  liveJobs,
  sos = [],
  focusId,
}: {
  sos?: { id: string; lat: number | null; lng: number | null }[];
  /** Fit the map to this person (from "Open live location" on the SOS banner). */
  focusId?: string;
  crew: MapCrew[];
  simulating: string[];
  liveJobs: { code: string; crew: string }[];
}) {
  return (
    <section className="card" id="map" aria-labelledby="map-title">
      <div className="card-head">
        <h2 id="map-title" className="card-title">
          Live map
        </h2>
        <span className="muted small">Updated every 5 s</span>
      </div>
      <LeafletMap
        key={focusId ?? 'all'}
        fitIds={focusId ? [focusId] : crew.filter((c) => c.state === 'on_job').map((c) => c.id)}
        markers={crew.map((c) => {
          const alert = sos.find((s) => s.id === c.id);
          return {
            id: c.id,
            lat: alert?.lat ?? c.lat,
            lng: alert?.lng ?? c.lng,
            label: c.initials,
            title: c.job
              ? `${c.name}, ${c.job}${c.simulated ? ' (demo route)' : ''}`
              : `${c.name}, available`,
            tone: alert ? 'red' : c.state === 'on_job' ? 'green' : 'grey',
          };
        })}
      />
      <div className="map-foot">
        <span className="legend">
          <i style={{ background: '#1d7a4b' }} /> On a job
        </span>
        <span className="legend">
          <i style={{ background: '#c62f25' }} /> SOS
        </span>
        <span className="legend">
          <i style={{ background: '#5b6672' }} /> Available
        </span>
      </div>
      {liveJobs.length ? (
        <div className="sim">
          <span className="muted small">Demo route simulator:</span>
          {liveJobs.map((j) => {
            const on = simulating.includes(j.code);
            return (
              <form key={j.code} action={on ? stopSimulationAction : simulateAction}>
                <input type="hidden" name="job" value={j.code} />
                <button type="submit" className={on ? 'btn-outline sim-btn' : 'btn-dark sim-btn'}>
                  {on ? `Stop ${j.code}` : `Simulate ${j.code}`}
                </button>
              </form>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
