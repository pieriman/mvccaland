import { ThemeStyle } from '../types/config';
import { WeatherCondition } from '../services/weatherService';

/** Exact geographic coordinates of Chiusi (Siena, Tuscany, Italy). */
export const CHIUSI_LAT_DEG = 43.0156;
export const CHIUSI_LON_DEG = 11.9486;

export interface RgbColor {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

export interface ChiusiSolarAngles {
  /** Sun altitude above horizon in degrees (-90..+90). Negative = below horizon. */
  altitudeDeg: number;
  /** Sun azimuth clockwise from North in degrees (0=N, 90=E, 180=S, 270=W). */
  azimuthDeg: number;
  /** Approximate local sunrise minutes from midnight (Europe/Rome). */
  sunriseMin: number;
  /** Approximate local sunset minutes from midnight (Europe/Rome). */
  sunsetMin: number;
  /** Local solar decimal hour (0..24) in Europe/Rome. */
  localHour: number;
}

export interface ChiusiSkyLightingState {
  altitudeDeg: number;
  azimuthDeg: number;
  zenithColor: RgbColor;
  midColor: RgbColor;
  horizonColor: RgbColor;
  fogColor: RgbColor;
  fogDensity: number;
  sunColor: RgbColor;
  sunIntensity: number;
  sunDirection: { x: number; y: number; z: number };
  sunDiscColor: RgbColor;
  sunDiscOpacity: number;
  sunHaloStrength: number;
  hemiSkyColor: RgbColor;
  hemiGroundColor: RgbColor;
  hemiIntensity: number;
  oceanColor: RgbColor;
  starOpacity: number;
  moonOpacity: number;
  moonDirection: { x: number; y: number; z: number };
  isNight: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hexToRgb(hex: number): RgbColor {
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255,
  };
}

export function lerpRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = clamp(t, 0, 1);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

export function rgbToHex(c: RgbColor): number {
  const r = Math.round(clamp(c.r, 0, 1) * 255);
  const g = Math.round(clamp(c.g, 0, 1) * 255);
  const b = Math.round(clamp(c.b, 0, 1) * 255);
  return (r << 16) | (g << 8) | b;
}

function getEuropeRomeParts(date: Date): {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
  tzOffsetHours: number;
} {
  try {
    const dtf = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = dtf.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const hour = get('hour');
    const minute = get('minute');
    const second = get('second');
    const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    const tzOffsetHours = Math.round((asUtc - date.getTime()) / 3_600_000);
    return { year, month, day, hour, minute, second, tzOffsetHours };
  } catch {
    const offsetH = -date.getTimezoneOffset() / 60;
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      tzOffsetHours: offsetH,
    };
  }
}

function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 0);
  const current = Date.UTC(year, month - 1, day);
  return Math.floor((current - start) / 86_400_000);
}

/**
 * Computes real astronomical solar elevation, azimuth, sunrise, and sunset
 * for Chiusi, Italy (43.0156° N, 11.9486° E) using NOAA solar position equations.
 */
export function computeChiusiSolarAngles(
  date: Date,
  overrideLocalHour?: number
): ChiusiSolarAngles {
  const parts = getEuropeRomeParts(date);
  const n = dayOfYear(parts.year, parts.month, parts.day);
  const localHour =
    overrideLocalHour !== undefined
      ? ((overrideLocalHour % 24) + 24) % 24
      : parts.hour + parts.minute / 60 + parts.second / 3600;

  // Fractional year (radians)
  const gamma = ((2 * Math.PI) / 365) * (n - 1 + (localHour - 12) / 24);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination (radians)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = (CHIUSI_LAT_DEG * Math.PI) / 180;
  const tzOffsetMin = parts.tzOffsetHours * 60;
  const timeOffset = eqTime + 4 * CHIUSI_LON_DEG - tzOffsetMin;

  // Solar sunrise / sunset hour angle (zenith = 90.833° accounts for atmospheric refraction)
  const cosHaSunrise = clamp(
    Math.cos((90.833 * Math.PI) / 180) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl),
    -1,
    1
  );
  const haSunriseDeg = (Math.acos(cosHaSunrise) * 180) / Math.PI;
  const solarNoonMin = 720 - 4 * CHIUSI_LON_DEG - eqTime + tzOffsetMin;
  const sunriseMin = solarNoonMin - haSunriseDeg * 4;
  const sunsetMin = solarNoonMin + haSunriseDeg * 4;

  // Current true solar time & hour angle
  const tst = localHour * 60 + timeOffset;
  const haDeg = tst / 4 - 180;
  const haRad = (haDeg * Math.PI) / 180;

  const sinAlt = clamp(
    Math.sin(latRad) * Math.sin(decl) + Math.cos(latRad) * Math.cos(decl) * Math.cos(haRad),
    -1,
    1
  );
  const altitudeDeg = (Math.asin(sinAlt) * 180) / Math.PI;

  const cosAlt = Math.max(1e-5, Math.cos((altitudeDeg * Math.PI) / 180));
  const cosAz = clamp(
    (Math.sin(decl) - Math.sin(latRad) * sinAlt) / (Math.cos(latRad) * cosAlt),
    -1,
    1
  );
  let azimuthDeg = (Math.acos(cosAz) * 180) / Math.PI;
  if (Math.sin(haRad) > 0) {
    azimuthDeg = 360 - azimuthDeg;
  }

  return {
    altitudeDeg,
    azimuthDeg,
    sunriseMin,
    sunsetMin,
    localHour,
  };
}

/**
 * Evaluates a continuous, zero-step astronomical sky & lighting palette
 * for Chiusi based on real sun elevation/azimuth, weather, and theme style.
 */
export function computeChiusiSkyLighting(
  solar: ChiusiSolarAngles,
  weather: WeatherCondition = 'clear',
  theme: ThemeStyle = 'rally'
): ChiusiSkyLightingState {
  const isRiso = theme === 'riso';
  const alt = solar.altitudeDeg;

  // Convert azimuth/altitude to Three.js world unit vector (+X = East, +Y = Up, -Z = North, +Z = South)
  const altRad = (alt * Math.PI) / 180;
  const azRad = (solar.azimuthDeg * Math.PI) / 180;
  const sunX = Math.cos(altRad) * Math.sin(azRad);
  const sunY = Math.sin(altRad);
  const sunZ = -Math.cos(altRad) * Math.cos(azRad);

  // Opposite lunar arc keeps gentle night moonlight when sun dips deep below horizon
  const moonAltRad = Math.max(0.28, (-alt * Math.PI) / 180 * 0.75 + 0.35);
  const moonAzRad = azRad + Math.PI;
  const moonX = Math.cos(moonAltRad) * Math.sin(moonAzRad);
  const moonY = Math.sin(moonAltRad);
  const moonZ = -Math.cos(moonAltRad) * Math.cos(moonAzRad);

  // Smooth continuous phase blend weights derived purely from solar altitude (zero snapping!)
  // night -> twilight (-14..-4) -> golden horizon (-4..+8) -> crisp day (+8..+45)
  const tTwilight = smoothstep(-14, -4, alt);
  const tHorizon = smoothstep(-4, 6, alt);
  const tDay = smoothstep(4, 24, alt);
  const tGoldenPeak = Math.exp(-Math.pow((alt - 1.5) / 8.5, 2)); // smooth bell right around sunrise/sunset!

  // Subtle distinction between warm rose dawn (East, az < 180) and richer amber sunset (West, az >= 180)
  const tSunsetTint = smoothstep(140, 220, solar.azimuthDeg);

  // Palette anchors
  const nightZenith = hexToRgb(0x070b18);
  const nightMid = hexToRgb(0x101a33);
  const nightHorizon = hexToRgb(0x1e2c4a);

  const twilightZenith = hexToRgb(0x1f2a52);
  const twilightMid = hexToRgb(0x52456e);
  const twilightHorizon = lerpRgb(hexToRgb(0xd9807c), hexToRgb(0xd96e52), tSunsetTint);

  const goldenZenith = isRiso ? hexToRgb(0x88b4d8) : hexToRgb(0x4b7cb0);
  const goldenMid = isRiso
    ? lerpRgb(hexToRgb(0xf7d8cf), hexToRgb(0xf5c8b4), tSunsetTint)
    : lerpRgb(hexToRgb(0xe8a48f), hexToRgb(0xeb8d65), tSunsetTint);
  const goldenHorizon = isRiso
    ? lerpRgb(hexToRgb(0xfff0dc), hexToRgb(0xffe1c2), tSunsetTint)
    : lerpRgb(hexToRgb(0xffcf9e), hexToRgb(0xff9f59), tSunsetTint);

  const dayZenith = isRiso ? hexToRgb(0xc6e2f2) : hexToRgb(0x4294d9);
  const dayMid = isRiso ? hexToRgb(0xeef5f8) : hexToRgb(0x8dc9ec);
  const dayHorizon = isRiso ? hexToRgb(0xfaf7f0) : hexToRgb(0xd9eef7);

  // Layer the smooth atmospheric blend
  let zenith = lerpRgb(nightZenith, twilightZenith, tTwilight);
  zenith = lerpRgb(zenith, goldenZenith, tHorizon);
  zenith = lerpRgb(zenith, dayZenith, tDay);

  let mid = lerpRgb(nightMid, twilightMid, tTwilight);
  mid = lerpRgb(mid, goldenMid, tHorizon);
  mid = lerpRgb(mid, dayMid, tDay);

  let horizon = lerpRgb(nightHorizon, twilightHorizon, tTwilight);
  horizon = lerpRgb(horizon, goldenHorizon, tHorizon);
  horizon = lerpRgb(horizon, dayHorizon, tDay);

  // Slight extra warm glow near the horizon around true sunrise/sunset
  horizon = lerpRgb(
    horizon,
    lerpRgb(hexToRgb(0xffb88c), hexToRgb(0xff8e47), tSunsetTint),
    tGoldenPeak * 0.48
  );

  // Weather modulation weights
  const isCloudy = weather === 'cloudy';
  const isFog = weather === 'fog';
  const isRain = weather === 'rain';
  const isStorm = weather === 'storm';
  const isSnow = weather === 'snow';

  const cloudDesat = isStorm ? 0.85 : isRain ? 0.72 : isFog ? 0.78 : isSnow ? 0.65 : isCloudy ? 0.46 : 0;
  const overcastDay = isStorm
    ? hexToRgb(0x525d6b)
    : isRain
      ? hexToRgb(0x7e8fa3)
      : isFog
        ? hexToRgb(0xdce2e6)
        : isSnow
          ? hexToRgb(0xd8e0e8)
          : hexToRgb(0xbbc8d4);
  const overcastNight = isStorm
    ? hexToRgb(0x0b0e14)
    : isFog
      ? hexToRgb(0x28313d)
      : hexToRgb(0x161d29);
  const overcastTarget = lerpRgb(overcastNight, overcastDay, smoothstep(-10, 8, alt));

  if (cloudDesat > 0) {
    zenith = lerpRgb(zenith, overcastTarget, cloudDesat * 0.9);
    mid = lerpRgb(mid, overcastTarget, cloudDesat * 0.82);
    horizon = lerpRgb(horizon, lerpRgb(overcastTarget, hexToRgb(0xe8e4dc), isFog ? 0.3 : 0.12), cloudDesat * 0.78);
  }

  // Fog smoothly tracks horizon tint and weather density
  const fogColor = lerpRgb(mid, horizon, 0.78);
  let baseFogDensity = lerp(0.004, isRiso ? 0.0014 : 0.0022, tDay);
  baseFogDensity = lerp(baseFogDensity, 0.0027, tGoldenPeak * 0.5);
  const fogDensity = isFog
    ? 0.0112
    : isStorm
      ? 0.0068
      : isRain
        ? 0.0054
        : isSnow
          ? 0.0048
          : isCloudy
            ? Math.max(baseFogDensity, 0.0032)
            : baseFogDensity;

  // Directional Sun / Moon light smoothly cross-fading near -3°..+4°
  const sunStrengthBase = lerp(0.2, isRiso ? 1.05 : 1.38, smoothstep(-3, 18, alt));
  const weatherSunMult = isStorm ? 0.38 : isRain ? 0.56 : isFog ? 0.66 : isSnow ? 0.72 : isCloudy ? 0.82 : 1.0;
  const sunIntensity = sunStrengthBase * (smoothstep(-6, 4, alt) * weatherSunMult + (1 - smoothstep(-6, 4, alt)) * (isStorm ? 0.65 : 1.0));

  let sunColor = lerpRgb(
    hexToRgb(0x88a8ff),
    lerpRgb(hexToRgb(0xffb878), hexToRgb(0xff8c3b), tSunsetTint),
    smoothstep(-8, 0, alt)
  );
  sunColor = lerpRgb(sunColor, isRiso ? hexToRgb(0xffffff) : hexToRgb(0xfff4de), smoothstep(4, 24, alt));
  if (cloudDesat > 0) {
    sunColor = lerpRgb(sunColor, hexToRgb(0xd9e0ea), cloudDesat * 0.45);
  }

  // Smooth directional vector: keep light above horizon by smoothly transitioning to moon vector at night
  const useSunVec = smoothstep(-6, 2, alt);
  const rawDx = lerp(moonX, sunX, useSunVec);
  const rawDy = Math.max(0.22, lerp(moonY, Math.max(0.2, sunY), useSunVec));
  const rawDz = lerp(moonZ, sunZ, useSunVec);
  const dLen = Math.hypot(rawDx, rawDy, rawDz) || 1;

  // Hemisphere bounce lighting
  const hemiSkyColor = lerpRgb(
    lerpRgb(hexToRgb(0x283862), hexToRgb(0xffc9a8), tGoldenPeak),
    isRiso ? hexToRgb(0xffffff) : hexToRgb(0xdcf0ff),
    tDay
  );
  const hemiGroundColor = lerpRgb(
    lerpRgb(hexToRgb(0x141824), hexToRgb(0x9a6b54), tGoldenPeak),
    isRiso ? hexToRgb(0xfaf7f0) : hexToRgb(0xd6c498),
    tDay
  );
  const hemiIntensity =
    lerp(0.28, isRiso ? 1.12 : 0.82, smoothstep(-10, 12, alt)) *
    (isStorm ? 0.72 : isRain ? 0.85 : 1.0);

  // Ocean color smoothly responds to solar altitude + weather
  let oceanColor = lerpRgb(hexToRgb(0x11253c), hexToRgb(0x2c6e8a), tHorizon);
  oceanColor = lerpRgb(
    oceanColor,
    isRiso ? hexToRgb(0xfaf7f0) : hexToRgb(0x2d8bb8),
    tDay
  );
  if (cloudDesat > 0) {
    oceanColor = lerpRgb(oceanColor, overcastTarget, cloudDesat * 0.45);
  }

  // Celestial visibility
  const skyClearFactor = isStorm ? 0.05 : isRain ? 0.12 : isFog ? 0.08 : isSnow ? 0.25 : isCloudy ? 0.48 : 1.0;
  const starOpacity = (1 - smoothstep(-10, 0, alt)) * skyClearFactor;
  const moonOpacity = (1 - smoothstep(-6, 3, alt)) * skyClearFactor;
  const sunDiscOpacity = smoothstep(-3.5, 4, alt) * skyClearFactor;
  const sunHaloStrength = smoothstep(-5, 6, alt) * (0.45 + tGoldenPeak * 0.55) * skyClearFactor;

  const sunDiscColor = lerpRgb(
    lerpRgb(hexToRgb(0xffaa64), hexToRgb(0xff7838), tSunsetTint),
    isRiso ? hexToRgb(0xffe800) : hexToRgb(0xfff0b0),
    smoothstep(3, 22, alt)
  );

  return {
    altitudeDeg: alt,
    azimuthDeg: solar.azimuthDeg,
    zenithColor: zenith,
    midColor: mid,
    horizonColor: horizon,
    fogColor,
    fogDensity,
    sunColor,
    sunIntensity,
    sunDirection: { x: rawDx / dLen, y: rawDy / dLen, z: rawDz / dLen },
    sunDiscColor,
    sunDiscOpacity,
    sunHaloStrength,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    oceanColor,
    starOpacity,
    moonOpacity,
    moonDirection: { x: moonX, y: moonY, z: moonZ },
    isNight: alt < -3.0,
  };
}
