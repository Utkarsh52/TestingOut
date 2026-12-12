export interface RoadDriveFrame {
  /** Normalized image X coordinate (0..1) of the car's rear-wheel ground contact point */
  imgX: number;
  /** Normalized image Y coordinate (0..1) of the car's rear-wheel ground contact point */
  imgY: number;
  /** True vanishing-point perspective scale (1.0 in foreground -> ~0.18 at palace archway) */
  scale: number;
  /** Subtle chassis roll/bank angle in degrees following road turns */
  turnRollDeg: number;
  /** 3D perspective yaw in degrees so the car visibly turns around the road bends */
  turnYawDeg: number;
  /** Velocity-reactive longitudinal suspension pitch in degrees */
  pitchDeg: number;
  /** Subtle cobblestone suspension bounce in px */
  suspensionY: number;
  /** Ruby tail/brake lamp glow intensity (0..1) */
  lampIntensity: number;
  /** Golden archway & headlight ambient wash opacity (0..1) */
  archGlowOpacity: number;
  /** Contact shadow scale matching car perspective */
  shadowScale: number;
  /** Contact shadow opacity softening in distant archway glow */
  shadowOpacity: number;
  /** Car opacity (remains warmly visible inside the illuminated archway) */
  opacity: number;
}

export interface ViewportPoint {
  xPx: number;
  yPx: number;
  renderedW: number;
  renderedH: number;
}

export interface CountdownParts {
  days: string;
  hours: string;
  mins: string;
  secs: string;
}

export interface CalendarEventSpec {
  id: string;
  name: string;
  venueName: string;
  venueNote: string;
  attire: string;
  mapUrl: string;
  startIso: string;
  endIso: string;
}

export function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export function easeInOutSine(t: number): number {
  const c = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Exponential frame-rate-independent damping that converges cleanly in
 * both forward (scroll down) and reverse (scroll up) directions.
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  dtSeconds: number,
  epsilon = 0.0004
): number {
  const safeDt = clamp(dtSeconds, 0, 0.1);
  const factor = 1 - Math.exp(-lambda * safeDt);
  const next = lerp(current, target, factor);
  return Math.abs(target - next) <= epsilon ? target : next;
}

/**
 * Maps scroll velocity (signed progress delta) into subtle vehicle suspension pitch.
 */
export function computeScrollVelocityPitch(
  velocity: number,
  maxDeg: number,
  direction: 1 | -1
): number {
  const pitch = clamp(velocity * 10 * direction, -maxDeg, maxDeg);
  return Object.is(pitch, -0) ? 0 : pitch;
}

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
}

function cubicBezierDeriv(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return (
    3 * mt * mt * (p1 - p0) +
    6 * mt * t * (p2 - p1) +
    3 * t * t * (p3 - p2)
  );
}

/**
 * Projects a normalized image coordinate (0..1, 0..1) into exact CSS pixels
 * inside a container using `object-fit: cover` and `object-position`.
 * Keeps the vintage car's tires pixel-locked to the cobblestone road on every screen size.
 */
export function projectImagePointToViewport(
  imgX: number,
  imgY: number,
  containerW: number,
  containerH: number,
  imgAspect = 16 / 9,
  objPosX = 0.5,
  objPosY = 1.0
): ViewportPoint {
  const safeW = Math.max(1, containerW);
  const safeH = Math.max(1, containerH);
  const containerAspect = safeW / safeH;

  let renderedW: number;
  let renderedH: number;
  if (containerAspect > imgAspect) {
    renderedW = safeW;
    renderedH = safeW / imgAspect;
  } else {
    renderedH = safeH;
    renderedW = safeH * imgAspect;
  }

  const offsetX = (safeW - renderedW) * objPosX;
  const offsetY = (safeH - renderedH) * objPosY;

  return {
    xPx: offsetX + imgX * renderedW,
    yPx: offsetY + imgY * renderedH,
    renderedW,
    renderedH,
  };
}

/**
 * Unified road-following perspective drive curve used IDENTICALLY by both
 * the Top Hero scene and Bottom Countdown Footer scene.
 *
 * Traces the exact cobblestone S-curve of `hero_palace_road_1794855675093.jpg`:
 * - Follows the road centerline cubic Bezier from foreground cobblestones to the
 *   illuminated golden palace archway (imgX ≈ 0.715, imgY ≈ 0.592).
 * - Applies true camera perspective depth foreshortening (scale 1.0 -> ~0.19)
 *   matching the brass lamp posts and archway height.
 * - Computes exact tangent heading along the S-curve so the car steers right into
 *   the mid-road bend and smoothly counter-steers left into the palace archway.
 */
export function computeRoadDriveFrame(
  progress: number,
  velocity: number,
  isMobile: boolean
): RoadDriveFrame {
  const p = clamp(progress, 0, 1);
  // Smooth road traversal parameter with slight world-depth ease so foreground feels lively
  // and distant approach slows naturally in perspective
  const u = lerp(p, easeInOutSine(p), 0.45);
  const speedMag = clamp(Math.abs(velocity) * 7, 0, 1);

  // Road centerline cubic Bezier in normalized image coordinates (16:9 palace road)
  // Desktop starts centered on wide foreground road; mobile starts slightly right so full
  // S-curve + archway stays cleanly framed inside 390px portrait viewports.
  const x0 = isMobile ? 0.578 : 0.478;
  const y0 = isMobile ? 0.945 : 0.952;
  const x1 = isMobile ? 0.608 : 0.528;
  const y1 = 0.778;
  const x2 = isMobile ? 0.688 : 0.692;
  const y2 = 0.672;
  const x3 = isMobile ? 0.696 : 0.708;
  const y3 = 0.586;

  const imgX = cubicBezier(x0, x1, x2, x3, u);
  const imgY = cubicBezier(y0, y1, y2, y3, u);

  // Tangent vector along the road curve -> heading angle relative to straight up (-Y)
  const dx = cubicBezierDeriv(x0, x1, x2, x3, u);
  const dy = cubicBezierDeriv(y0, y1, y2, y3, u);
  const headingRad = Math.atan2(dx, Math.max(0.001, -dy));
  const headingDeg = (headingRad * 180) / Math.PI;

  // Baseline car illustration naturally faces ~19° forward-right
  const baselineHeadingDeg = isMobile ? 16 : 20;
  const turnDeltaDeg = headingDeg - baselineHeadingDeg;

  // True vanishing-point perspective law: apparent size scales linearly with (imgY - horizonY)
  const horizonY = 0.542;
  const rawDepthScale = clamp((imgY - horizonY) / (y0 - horizonY), 0.11, 1);
  const minScale = isMobile ? 0.178 : 0.148;
  const scale = clamp(lerp(minScale, 1, (rawDepthScale - 0.11) / (1 - 0.11)), minScale, 1);

  // Visible steering into road bends: gentle chassis roll + 3D yaw turn
  const turnRollDeg = clamp(turnDeltaDeg * 0.14, -4.0, 4.6);
  const turnYawDeg = clamp(-turnDeltaDeg * 0.7, -21, 18);

  const maxPitch = isMobile ? 0.65 : 1.05;
  const pitchDeg = computeScrollVelocityPitch(velocity, maxPitch, -1);

  // Cobblestone road micro-suspension proportional to scroll movement and car scale
  const cobbleWave = Math.sin(u * Math.PI * 10) * speedMag * 0.9 * scale;
  const suspensionY = clamp(Math.abs(velocity) * (isMobile ? 6 : 9) * scale + cobbleWave, -1.5, 2.0);

  // Tail/brake lamps brighten when reversing (scrolling up) or resting at start/archway
  const brakeBoost = velocity < -0.004 ? 0.34 : speedMag < 0.08 && (p < 0.06 || p > 0.94) ? 0.16 : 0;
  const lampIntensity = clamp(0.45 + brakeBoost + speedMag * 0.2, 0.35, 0.95);

  // Warm golden archway rim glow intensifies as car nears the illuminated palace gate
  const archGlowOpacity = lerp(0.18, 0.72, smoothstep(0.35, 0.98, p));

  // Keep car warmly visible inside the archway at p=1 (no jarring disappearance)
  const opacity = p < 0.88 ? 1 : lerp(1, 0.84, (p - 0.88) / 0.12);

  return {
    imgX,
    imgY,
    scale,
    turnRollDeg: Object.is(turnRollDeg, -0) ? 0 : turnRollDeg,
    turnYawDeg: Object.is(turnYawDeg, -0) ? 0 : turnYawDeg,
    pitchDeg,
    suspensionY,
    lampIntensity,
    archGlowOpacity,
    shadowScale: clamp(scale, 0.18, 1),
    shadowOpacity: lerp(0.86, 0.42, u),
    opacity,
  };
}

/**
 * Symmetric bidirectional glide for the lightweight vintage divider cars.
 */
export function computeDividerCarOffset(
  progress: number,
  direction: 1 | -1,
  travelPx: number
): number {
  const p = clamp(progress, 0, 1);
  const centered = (easeInOutSine(p) - 0.5) * 2;
  return centered * travelPx * direction;
}

export function formatCountdownParts(targetMs: number, nowMs: number): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    days: pad(days),
    hours: pad(hours),
    mins: pad(mins),
    secs: pad(secs),
  };
}

export function buildEventIcs(ev: CalendarEventSpec, hashtag = '#NiUturn'): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = (iso: string) => {
    const d = new Date(iso);
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    );
  };
  const esc = (t: string) =>
    String(t)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Niraalii & Uttkarsh Wedding//NiUturn 2027//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}-2027@niuturn.in`,
    `DTSTART:${stamp(ev.startIso)}`,
    `DTEND:${stamp(ev.endIso)}`,
    `SUMMARY:${esc(`${ev.name} — Niraalii & Uttkarsh`)}`,
    `LOCATION:${esc(ev.venueName)}`,
    `DESCRIPTION:${esc(`${ev.venueNote} Attire: ${ev.attire}. Directions: ${ev.mapUrl} ${hashtag}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
