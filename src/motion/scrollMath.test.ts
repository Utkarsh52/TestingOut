import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  damp,
  computeScrollVelocityPitch,
  computeRoadDriveFrame,
  projectImagePointToViewport,
  computeDividerCarOffset,
  formatCountdownParts,
  buildEventIcs,
} from './scrollMath';

test('clamp constrains values and guards NaN', () => {
  assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.equal(clamp(-2, 0, 1), 0);
  assert.equal(clamp(5, 0, 1), 1);
  assert.equal(clamp(Number.NaN, 0.2, 1), 0.2);
});

test('damp smoothly converges in both forward and reverse directions', () => {
  let current = 0;
  for (let i = 0; i < 60; i++) {
    current = damp(current, 1, 12, 1 / 60);
  }
  assert.equal(current, 1);

  for (let i = 0; i < 60; i++) {
    current = damp(current, 0, 12, 1 / 60);
  }
  assert.equal(current, 0);
});

test('computeScrollVelocityPitch mirrors forward vs reverse scroll direction and settles at 0', () => {
  const forward = computeScrollVelocityPitch(0.15, 1.05, -1);
  const reverse = computeScrollVelocityPitch(-0.15, 1.05, -1);
  const rest = computeScrollVelocityPitch(0, 1.05, -1);

  assert.ok(forward < 0);
  assert.ok(reverse > 0);
  assert.equal(Math.abs(forward), Math.abs(reverse));
  assert.equal(rest, 0);
});

test('computeRoadDriveFrame follows cobblestone S-curve, steers into bends, and shrinks in true perspective', () => {
  const start = computeRoadDriveFrame(0, 0, false);
  const midCurve = computeRoadDriveFrame(0.5, 0.08, false);
  const archway = computeRoadDriveFrame(1, 0, false);

  // Foreground start on cobblestone road
  assert.equal(start.scale, 1);
  assert.ok(start.imgX > 0.45 && start.imgX < 0.55);
  assert.ok(start.imgY > 0.9);

  // Mid-road rightward sweep shrinks monotonically and visibly turns into the bend
  assert.ok(midCurve.imgX > start.imgX);
  assert.ok(midCurve.imgY < start.imgY);
  assert.ok(midCurve.scale < start.scale && midCurve.scale > archway.scale);
  assert.ok(midCurve.turnRollDeg > start.turnRollDeg, 'car banks right into mid-road curve');
  assert.ok(midCurve.turnYawDeg < start.turnYawDeg, 'car yaws right into mid-road curve');

  // Archway arrival: shrinks realistically to ~15% of foreground size and aligns dead-center to arch mouth
  assert.ok(Math.abs(archway.imgX - 0.708) < 0.005);
  assert.ok(Math.abs(archway.imgY - 0.586) < 0.005);
  assert.ok(archway.scale <= 0.18 && archway.scale >= 0.14);
  assert.ok(archway.turnRollDeg < midCurve.turnRollDeg, 'car counter-steers straight into archway');
  assert.ok(archway.archGlowOpacity > start.archGlowOpacity);
  assert.ok(archway.opacity >= 0.8, 'car stays warmly visible inside archway');
});

test('projectImagePointToViewport keeps full mobile road curve & archway inside 390x844 phone viewport', () => {
  const startMobile = computeRoadDriveFrame(0, 0, true);
  const midMobile = computeRoadDriveFrame(0.5, 0, true);
  const endMobile = computeRoadDriveFrame(1, 0, true);

  const pStart = projectImagePointToViewport(startMobile.imgX, startMobile.imgY, 390, 844, 16 / 9, 0.66, 1.0);
  const pMid = projectImagePointToViewport(midMobile.imgX, midMobile.imgY, 390, 844, 16 / 9, 0.66, 1.0);
  const pEnd = projectImagePointToViewport(endMobile.imgX, endMobile.imgY, 390, 844, 16 / 9, 0.66, 1.0);

  // Every point along the road stays cleanly within the 390x844 mobile viewport
  assert.ok(pStart.xPx > 80 && pStart.xPx < 310);
  assert.ok(pMid.xPx > pStart.xPx && pMid.xPx < 360);
  assert.ok(pEnd.xPx > pMid.xPx && pEnd.xPx < 375);
  assert.ok(pStart.yPx > pMid.yPx && pMid.yPx > pEnd.yPx);
  assert.ok(pEnd.yPx > 420 && pEnd.yPx < 600);
});

test('computeDividerCarOffset glides symmetrically across center', () => {
  assert.equal(computeDividerCarOffset(0, 1, 160), -160);
  assert.ok(Math.abs(computeDividerCarOffset(0.5, 1, 160)) < 1e-12);
  assert.equal(computeDividerCarOffset(1, 1, 160), 160);
  assert.equal(computeDividerCarOffset(0, -1, 160), 160);
  assert.equal(computeDividerCarOffset(1, -1, 160), -160);
});

test('formatCountdownParts formats days/hours/mins/secs accurately and clamps at zero', () => {
  const target = Date.parse('2027-02-11T11:00:00+05:30');
  const before = target - (2 * 86_400_000 + 3 * 3_600_000 + 4 * 60_000 + 5 * 1_000);
  assert.deepEqual(formatCountdownParts(target, before), {
    days: '02',
    hours: '03',
    mins: '04',
    secs: '05',
  });
  assert.deepEqual(formatCountdownParts(target, target + 10_000), {
    days: '00',
    hours: '00',
    mins: '00',
    secs: '00',
  });
});

test('buildEventIcs emits valid VCALENDAR payload with exact Delhi venue and 11 AM time', () => {
  const ics = buildEventIcs({
    id: 'day-wedding',
    name: 'Day Wedding',
    venueName: "Annexe Lawn: AAI Officer's Institute, Safdarjung, New Delhi",
    venueNote: 'Daytime ceremonial wedding, Baraat welcome, and sacred Pheras.',
    attire: 'Sunlit Pastel & Ivory Heritage',
    mapUrl: 'https://goo.gl/maps/sHvCMHGKZrzvmror8?g_st=aw',
    startIso: '2027-02-11T11:00:00+05:30',
    endIso: '2027-02-11T15:30:00+05:30',
  });

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('UID:day-wedding-2027@niuturn.in'));
  assert.ok(ics.includes('DTSTART:20270211T053000Z'));
  assert.ok(ics.includes("Annexe Lawn: AAI Officer's Institute\\, Safdarjung\\, New Delhi"));
  assert.ok(ics.includes('#NiUturn'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
