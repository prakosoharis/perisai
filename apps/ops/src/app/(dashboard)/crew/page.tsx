import { t } from '@perisai/shared';
import { requireOps } from '@/server/dashboard-session';
import { getDb } from '@/server/db';
import { crewRoster } from '@/server/directory';

export const dynamic = 'force-dynamic';

export default async function CrewPage() {
  await requireOps();
  const crew = await crewRoster(getDb());
  const onDuty = crew.filter((c) => c.onDuty).length;

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Crew</h1>
          <p className="page-sub">
            {onDuty} of {crew.length} on duty. Profiles show experience and checks only; trip ratings stay internal and
            are never shown on a profile.
          </p>
        </div>
      </header>

      <section className="card" aria-labelledby="crew-title">
        <h2 id="crew-title" className="card-title">
          Roster
        </h2>
        <div className="table-wrap">
          <table className="jobs">
            <thead>
              <tr>
                <th scope="col">Crew</th>
                <th scope="col">Duty</th>
                <th scope="col">Services</th>
                <th scope="col">Experience</th>
                <th scope="col">Checks and languages</th>
                <th scope="col">Jobs today</th>
                <th scope="col">Done, 30 days</th>
              </tr>
            </thead>
            <tbody>
              {crew.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="job-title">{c.name}</div>
                    <div className="job-sub">
                      {c.roleTitle} · {c.code} · {c.homeArea}
                    </div>
                  </td>
                  <td>
                    <span className={`chip ${c.onDuty ? 'chip-green' : 'chip-grey'}`}>{c.onDuty ? 'On duty' : 'Off duty'}</span>
                  </td>
                  <td>{c.services.map((s) => t(`services.${s}`)).join(', ')}</td>
                  <td className="nowrap">
                    {c.yearsSecurity} years
                    <div className="job-sub">{c.yearsCompany} with us</div>
                  </td>
                  <td>
                    {[...c.certifications, c.childrenCleared ? 'Cleared for children' : null].filter(Boolean).join(', ')}
                    <div className="job-sub">{c.languages.join(', ')}</div>
                  </td>
                  <td>{c.jobsToday}</td>
                  <td>
                    {c.completed30}
                    {c.preferredBy ? (
                      <div className="job-sub">
                        Preferred by {c.preferredBy} {c.preferredBy === 1 ? 'client' : 'clients'}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
