'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { describeStatus, localTime, sunStatus } from '@/cams/status';
import {
  forecastSunset,
  locate,
  searchPlaces,
  type Place,
  type SunsetForecast,
} from '@/mine/place';
import { skyLabel } from '@/sky/score';
import { nextSunset } from '@/sun';
import styles from './YourSunset.module.css';

const REFRESH = 30_000;
const RECENT = 45 * 60_000;

type Sky = SunsetForecast | null | 'loading' | 'failed';

/**
 * "When's my sunset?": a countdown to golden hour and sunset where you are, with the sky
 * forecast. Asks for your location only when you tap for it, and lets you search instead.
 */
export function YourSunset() {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [sky, setSky] = useState<Sky>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Place[]>([]);

  useEffect(() => {
    if (!place) return;
    let cancelled = false;
    forecastSunset(place, Date.now()).then(
      (score) => !cancelled && setSky(score),
      () => !cancelled && setSky('failed'),
    );
    const timer = window.setInterval(() => setNow(Date.now()), REFRESH);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [place]);

  const choose = (next: Place) => {
    setPlace(next);
    setSky('loading');
    setNow(Date.now());
    setResults([]);
    setError(null);
  };

  const useLocation = async () => {
    setBusy(true);
    setError(null);
    try {
      choose(await locate());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('place') ?? '').trim();
    if (query.length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const found = await searchPlaces(query);
      setResults(found);
      if (found.length === 0) setError(`Couldn’t find “${query}”.`);
    } catch {
      setError('Place search isn’t answering. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.corner}>
      <button
        className={styles.toggle}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Your sunset
      </button>
      {open && (
        <section className={styles.panel} aria-label="Your sunset">
          {place ? (
            <Summary place={place} now={now} sky={sky} onChange={() => setPlace(null)} />
          ) : (
            <>
              <button className={styles.action} type="button" disabled={busy} onClick={useLocation}>
                Use my location
              </button>
              <form className={styles.search} onSubmit={search}>
                <label htmlFor="your-sunset-place">Or find a place</label>
                <input
                  id="your-sunset-place"
                  name="place"
                  autoComplete="off"
                  placeholder="Lisbon"
                />
                <button type="submit" disabled={busy}>
                  Search
                </button>
              </form>
              {results.length > 0 && (
                <ul className={styles.results}>
                  {results.map((result) => (
                    <li key={`${result.lat},${result.lon}`}>
                      <button type="button" onClick={() => choose(result)}>
                        {result.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}
            </>
          )}
          <p className={styles.fine}>
            Forecast by Open-Meteo. Your location stays in this browser; only a position rounded to
            about 10 km is sent for the forecast.
          </p>
        </section>
      )}
    </div>
  );
}

function Summary({
  place,
  now,
  sky,
  onChange,
}: {
  place: Place;
  now: number;
  sky: Sky;
  onChange(): void;
}) {
  const sunset = nextSunset(now - RECENT, place.lat, place.lon);
  const timezone = sky && typeof sky === 'object' ? sky.timezone : place.timezone;
  const at = sunset === null ? null : localTime(sunset, timezone);
  return (
    <div className={styles.summary}>
      <h2 className={styles.place}>{place.name}</h2>
      <p className={styles.status}>{describeStatus(sunStatus(now, place.lat, place.lon), now)}</p>
      {at && <p>{sunset !== null && sunset < now ? `Sun set at ${at}` : `Sunset at ${at}`}</p>}
      <p>
        {sky === 'loading' && 'Checking the sky…'}
        {sky === 'failed' && 'No sky forecast just now.'}
        {sky && typeof sky === 'object' && `Sky forecast: ${skyLabel(sky.score)}`}
      </p>
      <button className={styles.link} type="button" onClick={onChange}>
        Change place
      </button>
    </div>
  );
}
