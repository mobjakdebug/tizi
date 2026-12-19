import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_HOLD_MS,
  dampValue,
  getDeyIntroTimeline,
  shouldSkipIntro,
} from './tiziIntroMath';

describe('tiziIntroMath (wordless 2.5D standoff intro)', () => {
  it('stays cleanly within the 2–3 second target duration', () => {
    assert.ok(INTRO_HOLD_MS >= 2000 && INTRO_HOLD_MS <= 3000);
  });

  it('skips intro for reduced motion preference, OS reduced motion, or autostart query', () => {
    assert.equal(shouldSkipIntro({ reducedMotionPref: true }), true);
    assert.equal(shouldSkipIntro({ prefersReducedMotion: true }), true);
    assert.equal(shouldSkipIntro({ search: '?autostart=1' }), true);
    assert.equal(shouldSkipIntro({ search: '?skipIntro=1' }), true);
    assert.equal(shouldSkipIntro({}), false);
    assert.equal(shouldSkipIntro({ search: '?room=general' }), false);
  });

  it('progresses from standoff to breakthrough to emblem-only resolve', () => {
    const standoff = getDeyIntroTimeline(0.55);
    const breakthrough = getDeyIntroTimeline(1.3);
    const resolve = getDeyIntroTimeline(2.4);

    assert.equal(standoff.phase, 'standoff');
    assert.equal(breakthrough.phase, 'breakthrough');
    assert.equal(resolve.phase, 'resolve');

    // Armed forces confront crowd in standoff, then recoil and disappear
    assert.ok(standoff.armedOpacity > 0.8);
    assert.ok(standoff.sightlineOpacity > 0.4);
    assert.ok(breakthrough.armedOpacity < standoff.armedOpacity);
    assert.equal(resolve.armedOpacity, 0);
    assert.equal(resolve.sightlineOpacity, 0);

    // Unarmed crowd advances steadily forward while dawn brightens
    assert.ok(breakthrough.crowdShiftX > standoff.crowdShiftX);
    assert.ok(resolve.crowdShiftX > breakthrough.crowdShiftX);
    assert.ok(resolve.dawnIntensity > standoff.dawnIntensity);

    // Emblem emerges only in resolve phase
    assert.equal(standoff.emblemOpacity, 0);
    assert.ok(resolve.emblemOpacity > 0.9);
  });

  it('fades smoothly to zero opacity on exit', () => {
    const halfExit = getDeyIntroTimeline(2.9, true, 0.24);
    const fullExit = getDeyIntroTimeline(3.4, true, 0.6);

    assert.equal(halfExit.phase, 'exit');
    assert.ok(halfExit.overlayOpacity > 0 && halfExit.overlayOpacity < 1);
    assert.equal(fullExit.overlayOpacity, 0);
  });

  it('damps pointer parallax smoothly without overshooting', () => {
    const next = dampValue(0, 10, 6, 0.016);
    assert.ok(next > 0 && next < 10);
  });
});
