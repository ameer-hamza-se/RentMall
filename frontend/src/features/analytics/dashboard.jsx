import { useEffect, useState } from 'react';
import { requestJson } from '../../api/api-client.js';
import { categories } from '../../../../shared/catalog.js';
import './dashboard.css';

const number = new Intl.NumberFormat('en-PK');
const labels = Object.fromEntries(categories.map(({ id, label }) => [id, label]));
const dateLabel = day => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Trend({ series }) {
  const [metric, setMetric] = useState('impressions');
  const max = Math.max(2, Math.ceil(Math.max(...series.map(day => day[metric])) / 2) * 2);
  const points = series.map((day, i) => `${i * 900 / (series.length - 1)},${170 - day[metric] * 160 / max}`).join(' ');
  return <section className="dashboard-panel" aria-labelledby="activity-title">
    <div className="dashboard-section-heading">
      <div><h2 id="activity-title">Daily activity</h2><p className="muted">See how often renters discover your ads.</p></div>
      <div className="dashboard-segments" aria-label="Chart metric">
        {['impressions', 'clicks'].map(value => <button key={value} type="button" aria-pressed={metric === value} onClick={() => setMetric(value)}>{value === 'clicks' ? 'Clicks' : 'Impressions'}</button>)}
      </div>
    </div>
    <div className="dashboard-chart-layout">
      <div className="chart-scale" aria-hidden="true"><span>{number.format(max)}</span><span>{number.format(Math.ceil(max / 2))}</span><span>0</span></div>
      <svg className="dashboard-chart" viewBox="0 0 900 180" preserveAspectRatio="none" role="img" aria-label={`${metric === 'clicks' ? 'Clicks' : 'Impressions'} by day. Daily values are available below.`}>
        {[10, 90, 170].map(y => <line key={y} x1="0" x2="900" y1={y} y2={y} className="chart-grid" />)}
        <polyline points={points} fill="none" className="chart-line" />
      </svg>
    </div>
    <div className="chart-dates" aria-hidden="true"><span>{dateLabel(series[0].day)}</span><span>{dateLabel(series.at(-1).day)}</span></div>
    <details className="dashboard-daily"><summary>View daily numbers</summary>
      <div className="dashboard-daily-scroll"><table><caption className="sr-only">Daily impressions and clicks</caption><thead><tr><th>Date</th><th>Impressions</th><th>Clicks</th></tr></thead>
        <tbody>{series.map(day => <tr key={day.day}><th scope="row">{dateLabel(day.day)}</th><td>{number.format(day.impressions)}</td><td>{number.format(day.clicks)}</td></tr>)}</tbody></table></div>
    </details>
  </section>;
}

export default function Dashboard({ user, navigate, onPost }) {
  const [days, setDays] = useState(30);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [sort, setSort] = useState('clicks');
  const data = result?.uid === user.uid && result?.days === days && result?.attempt === attempt ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const token = await user.getIdToken();
        const body = await requestJson('/account/me/analytics?days=' + days, {
          signal: controller.signal, headers: { Authorization: 'Bearer ' + token },
        });
        if (!controller.signal.aborted) setResult({ uid: user.uid, days, attempt, body });
      } catch {
        if (!controller.signal.aborted) setResult({ uid: user.uid, days, attempt, error: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [user, days, attempt]);
  const body = data?.body;
  const items = body ? [...body.items].sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : b[sort] - a[sort] || a.title.localeCompare(b.title)) : [];
  return <main id="main-content" className="site-width dashboard-page">
    <a className="back-link" href="/?profile=1" onClick={event => { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate('/?profile=1'); }}>Back to my profile</a>
    <header className="dashboard-heading">
      <div><h1>Ad performance</h1><p className="muted">A closer look at the interest in your rentals.</p></div>
      <div className="dashboard-controls"><label>Period<select aria-label="Period" value={days} onChange={event => setDays(Number(event.target.value))}>
        {[7, 30, 90].map(value => <option key={value} value={value}>Last {value} days</option>)}
      </select></label><button type="button" className="secondary-button" disabled={!data} onClick={() => setAttempt(value => value + 1)}>Refresh</button></div>
    </header>
    {!data ? <div aria-busy="true" role="status"><span className="sr-only">Loading ad performance…</span><div className="dashboard-metrics" aria-hidden="true"><div className="skeleton dashboard-metric" /><div className="skeleton dashboard-metric" /></div><div className="skeleton dashboard-chart-placeholder" /></div>
      : data.error ? <div className="state-box" role="alert"><h2>Performance could not load</h2><p>Your ads are still available. Please try again.</p><button type="button" className="secondary-button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div>
      : <>
        <div className="dashboard-period muted">{dateLabel(body.start)} – {dateLabel(body.end)} · Pakistan time</div>
        <section className="dashboard-metrics" aria-label="Performance totals">
          <article className="dashboard-metric"><h2>Total impressions</h2><strong>{number.format(body.totals.impressions)}</strong><p>Times your ad cards were seen</p></article>
          <article className="dashboard-metric"><h2>Total clicks</h2><strong>{number.format(body.totals.clicks)}</strong><p>Counted visits to your ad pages</p></article>
        </section>
        <Trend series={body.series} />
        <section className="dashboard-panel" aria-labelledby="ad-performance-title">
          <div className="dashboard-section-heading"><div><h2 id="ad-performance-title">Your ads</h2><p className="muted">Performance for each ad in the selected period.</p></div>
            <label className="dashboard-sort">Sort by<select aria-label="Sort by" value={sort} onChange={event => setSort(event.target.value)}><option value="clicks">Most clicks</option><option value="impressions">Most impressions</option><option value="title">Ad title</option></select></label>
          </div>
          {!items.length ? <div className="dashboard-empty"><h3>Your next rental starts here</h3><p>Post an ad to start measuring interest. New ads begin at zero.</p><button type="button" className="primary-button" onClick={onPost}>Post an ad</button></div> : <table className="dashboard-table">
            <caption className="sr-only">Individual ad performance</caption><thead><tr><th>Ad</th><th>Status</th><th>Impressions</th><th>Clicks</th></tr></thead>
            <tbody>{items.map(item => <tr key={item.slug}>
              <th scope="row">{item.status === 'deleted' ? item.title : <a href={'/?listing=' + encodeURIComponent(item.slug)} onClick={event => { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate('/?listing=' + encodeURIComponent(item.slug)); }}>{item.title}</a>}
                <small>{item.adId ? 'Ad ' + item.adId : ''}{labels[item.category] ? ' · ' + labels[item.category] : ''}</small></th>
              <td data-label="Status"><span className={'dashboard-status' + (item.status === 'published' && item.available ? ' is-available' : '')}>{item.status === 'deleted' ? 'Deleted' : item.status !== 'published' ? 'Not published' : item.available ? 'Available' : 'Unavailable'}</span></td>
              <td data-label="Impressions">{number.format(item.impressions)}</td><td data-label="Clicks">{number.format(item.clicks)}</td>
            </tr>)}</tbody>
          </table>}
        </section>
        <aside className="dashboard-notes"><h2>How counting works</h2><p>An impression counts when at least half an ad card is visible for one second, once per page visit. A click counts when a signed-in visitor opens the ad, including a direct link. Repeat visits by the same account within five minutes of its last counted click are excluded, as is your own signed-in activity.</p><p>Tracking starts with this release. Earlier visits are not included. Deleted ads retain their recorded performance for this period.</p></aside>
      </>}
  </main>;
}
