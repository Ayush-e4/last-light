-- The forecast sky at each cam's next sunset, refreshed hourly from Open-Meteo, and the cam's
-- IANA time zone (which comes with the forecast).
ALTER TABLE cams ADD COLUMN timezone TEXT;
ALTER TABLE cams ADD COLUMN sky_at INTEGER;
ALTER TABLE cams ADD COLUMN sky_low REAL;
ALTER TABLE cams ADD COLUMN sky_mid REAL;
ALTER TABLE cams ADD COLUMN sky_high REAL;
ALTER TABLE cams ADD COLUMN sky_rain REAL;
ALTER TABLE cams ADD COLUMN sky_score REAL;
