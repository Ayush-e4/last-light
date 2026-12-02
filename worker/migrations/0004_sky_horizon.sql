-- Low cloud on each cam's sunward light path at sunset, which decides whether the clouds above
-- it light up (see src/sky/light.ts).
ALTER TABLE cams ADD COLUMN sky_horizon REAL;
