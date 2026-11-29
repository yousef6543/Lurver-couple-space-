import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Wind,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import {
  describeWmoWeatherCode,
  formatTimeInTimezone,
  getSkyBackdropGradient,
  type WeatherConditionKind,
  type WeatherSnapshot,
} from '../utils/creativeSpaceLogic';

const WEATHER_CITY_KEY = 'our-space-weather-city-v1';

interface RawWeatherApiResponse {
  locationName?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  temperatureC?: number;
  apparentTempC?: number;
  humidity?: number;
  windKmh?: number;
  weatherCode?: number;
  isDay?: boolean;
  highC?: number;
  lowC?: number;
  timezone?: string;
  fetchedAt?: number;
  error?: string;
}

function WeatherConditionIcon({
  kind,
  isDay,
  className = 'w-7 h-7',
}: {
  kind: WeatherConditionKind;
  isDay: boolean;
  className?: string;
}) {
  if (kind === 'storm') return <CloudLightning className={className} />;
  if (kind === 'snow') return <CloudSnow className={className} />;
  if (kind === 'rain') return <CloudRain className={className} />;
  if (kind === 'drizzle') return <CloudDrizzle className={className} />;
  if (kind === 'fog') return <CloudFog className={className} />;
  if (kind === 'cloudy') return <Cloud className={className} />;
  if (kind === 'partly-cloudy') return isDay ? <CloudSun className={className} /> : <Moon className={className} />;
  return isDay ? <Sun className={className} /> : <Moon className={className} />;
}

export function WeatherWidget() {
  const { getIdToken } = useAuth();
  const { updateMyMood, showToast } = useSpace();
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [citySearchOpen, setCitySearchOpen] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [clockTick, setClockTick] = useState(() => Date.now());
  const hasAutoLoadedRef = useRef(false);

  useEffect(() => {
    const iv = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(iv);
  }, []);

  const fetchWeatherByParams = useCallback(
    async (params: { lat?: number; lng?: number; city?: string }, persistCity = false) => {
      setLoading(true);
      setError(null);
      try {
        const token = await getIdToken().catch(() => null);
        const qs = new URLSearchParams();
        if (typeof params.lat === 'number' && typeof params.lng === 'number') {
          qs.set('lat', String(params.lat));
          qs.set('lng', String(params.lng));
        } else if (params.city) {
          qs.set('city', params.city);
        }
        const resp = await fetch(`/api/weather?${qs.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = (await resp.json().catch(() => ({}))) as RawWeatherApiResponse;
        if (!resp.ok) {
          throw new Error(data.error || 'Could not load local weather right now.');
        }

        const wmo = describeWmoWeatherCode(Number(data.weatherCode ?? 0));
        const snapshot: WeatherSnapshot = {
          city: data.locationName || params.city || 'Your Location',
          country: data.country,
          latitude: Number(data.latitude ?? 0),
          longitude: Number(data.longitude ?? 0),
          temperatureC: Number(data.temperatureC ?? 22),
          feelsLikeC: Number(data.apparentTempC ?? data.temperatureC ?? 22),
          humidity: Number(data.humidity ?? 50),
          windKmh: Number(data.windKmh ?? 6),
          weatherCode: Number(data.weatherCode ?? 0),
          conditionLabel: wmo.label,
          conditionKind: wmo.kind,
          isDay: data.isDay !== false,
          timezone: data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          highC: data.highC,
          lowC: data.lowC,
          updatedAt: Number(data.fetchedAt ?? Date.now()),
        };

        setWeather(snapshot);
        if (persistCity) {
          try {
            localStorage.setItem(WEATHER_CITY_KEY, snapshot.city);
          } catch {
            // Ignore
          }
        }
        // Sync live city/sky into your partner status so the Cozy Desk dual-sky window stays fresh
        updateMyMood({
          city: snapshot.city,
          timezone: snapshot.timezone,
          temperatureC: snapshot.temperatureC,
          weatherKind: snapshot.conditionKind,
          isDay: snapshot.isDay,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load local weather.');
      } finally {
        setLoading(false);
      }
    },
    [getIdToken, updateMyMood]
  );

  const requestGeolocationWeather = useCallback(
    (explicitUserClick = false) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        const savedCity = localStorage.getItem(WEATHER_CITY_KEY) || 'Cairo';
        void fetchWeatherByParams({ city: savedCity });
        return;
      }
      setLoading(true);
      setError(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void fetchWeatherByParams({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => {
          const savedCity = (() => {
            try {
              return localStorage.getItem(WEATHER_CITY_KEY) || '';
            } catch {
              return '';
            }
          })();
          if (savedCity) {
            void fetchWeatherByParams({ city: savedCity });
          } else {
            // Fall back cleanly to timezone city heuristic or show prompt
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
            const tzCity = tz.includes('/') ? tz.split('/').pop()?.replace(/_/g, ' ') : '';
            if (tzCity && tzCity.length >= 3) {
              void fetchWeatherByParams({ city: tzCity });
            } else {
              setLoading(false);
              if (explicitUserClick) {
                setError('Location access declined. Enter your city below instead.');
                setCitySearchOpen(true);
              } else {
                void fetchWeatherByParams({ city: 'Kuala Lumpur' });
              }
            }
          }
        },
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 600_000 }
      );
    },
    [fetchWeatherByParams]
  );

  useEffect(() => {
    if (hasAutoLoadedRef.current) return;
    hasAutoLoadedRef.current = true;
    const savedCity = (() => {
      try {
        return localStorage.getItem(WEATHER_CITY_KEY) || '';
      } catch {
        return '';
      }
    })();
    if (savedCity) {
      void fetchWeatherByParams({ city: savedCity });
    } else {
      requestGeolocationWeather(false);
    }
  }, [fetchWeatherByParams, requestGeolocationWeather]);

  const handleCitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cityInput.trim();
    if (!clean) return;
    setCitySearchOpen(false);
    setCityInput('');
    void fetchWeatherByParams({ city: clean }, true);
    showToast(`Weather updated to ${clean}`);
  };

  const skyGradient = weather
    ? getSkyBackdropGradient(weather.conditionKind, weather.isDay)
    : 'linear-gradient(135deg, rgba(30,64,115,0.62) 0%, rgba(56,189,248,0.34) 100%)';

  const localClock = weather
    ? formatTimeInTimezone(weather.timezone, new Date(clockTick))
    : formatTimeInTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', new Date(clockTick));

  return (
    <article
      data-testid="home-weather-widget"
      className="surface-card relative overflow-hidden p-5 sm:p-6 flex flex-col justify-between gap-4"
    >
      {/* Subtle atmospheric sky wash inside glassmorphic card */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-22 pointer-events-none"
        style={{ background: skyGradient }}
      />

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] flex items-center gap-1.5" style={{ color: 'var(--mut)' }}>
            <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--acc)' }} />
            <span className="truncate">
              {weather ? `${weather.city}${weather.country ? `, ${weather.country}` : ''}` : 'Local Weather'}
            </span>
          </p>
          <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: 'var(--mut)' }}>
            Local time · {localClock}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => requestGeolocationWeather(true)}
            aria-label="Use my current location for weather"
            title="Use GPS location"
            className="w-8 h-8 rounded-full grid place-items-center border transition-colors hover:bg-[var(--soft)]"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Compass className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCitySearchOpen((v) => !v)}
            aria-label="Change weather city"
            title="Search city"
            className="w-8 h-8 rounded-full grid place-items-center border transition-colors hover:bg-[var(--soft)]"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              weather
                ? void fetchWeatherByParams({ lat: weather.latitude, lng: weather.longitude })
                : requestGeolocationWeather(true)
            }
            aria-label="Refresh weather"
            title="Refresh weather"
            className="w-8 h-8 rounded-full grid place-items-center border transition-colors hover:bg-[var(--soft)]"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {citySearchOpen && (
        <form onSubmit={handleCitySubmit} className="relative z-10 flex items-center gap-2">
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="Enter city (e.g. Cairo, Kuala Lumpur, Paris)…"
            aria-label="Weather city name"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs font-semibold bg-transparent"
            style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            Set
          </button>
        </form>
      )}

      {weather ? (
        <div className="relative z-10 flex items-end justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-13 h-13 rounded-2xl grid place-items-center border shrink-0"
              style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
            >
              <WeatherConditionIcon kind={weather.conditionKind} isDay={weather.isDay} className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span data-testid="weather-temp-value" className="text-4xl font-extrabold tracking-tight tabular-nums leading-none">
                  {weather.temperatureC}°
                </span>
                <span className="text-xs font-bold" style={{ color: 'var(--mut)' }}>
                  Feels {weather.feelsLikeC}°
                </span>
              </div>
              <p className="text-sm font-bold mt-1" style={{ color: 'var(--ink)' }}>
                {weather.conditionLabel}
              </p>
            </div>
          </div>

          <div className="text-right space-y-1 text-xs font-semibold tabular-nums shrink-0" style={{ color: 'var(--mut)' }}>
            {typeof weather.highC === 'number' && typeof weather.lowC === 'number' && (
              <p style={{ color: 'var(--ink)' }}>
                H {weather.highC}° · L {weather.lowC}°
              </p>
            )}
            <p className="inline-flex items-center gap-1 justify-end">
              <Droplets className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
              <span>{weather.humidity}%</span>
              <span className="mx-1 opacity-40">·</span>
              <Wind className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
              <span>{weather.windKmh} km/h</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="relative z-10 py-3">
          {error ? (
            <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          ) : (
            <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
              Fetching your local sky and temperature…
            </p>
          )}
        </div>
      )}
    </article>
  );
}
