import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UFO_BUMP_PROBABILITY,
  UFO_DEPART_DURATION_S,
  UFO_DESCEND_DURATION_S,
  UFO_LIFT_DURATION_S,
  UFO_MUTATED_ORANGE_HEX,
  UFO_MUTATION_COLORS,
  UFO_PROXIMITY_INITIAL_COOLDOWN_S,
  UFO_PROXIMITY_RANGE_M,
  UFO_RETURNED_COW_SCALE,
  UFO_RETURN_WAIT_MAX_S,
  UFO_RETURN_WAIT_MIN_S,
  canTriggerUfoEvent,
  computeHeavyAbductionLift,
  computeUfoPanoramicCameraTarget,
  computeUfoReturnWaitSeconds,
  createUfoAbductionController,
  rollUfoBumpChance,
  selectUfoMutationColor,
} from './ufoAbductionEvent';

test('UFO eligibility allows triggering ONLY while playing on island road and once per session', () => {
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'playing',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: false,
    }),
    true
  );

  // Blocked in Title screen, Museum/modal, paused, helicopter airlift, ferris cabin, or 2nd session attempt
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'title',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: false,
    }),
    false
  );
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'modal',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: false,
    }),
    false
  );
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'playing',
      paused: true,
      heliPhase: 'idle',
      ridingFerris: false,
    }),
    false
  );
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'playing',
      paused: false,
      heliPhase: 'carry',
      ridingFerris: false,
    }),
    false
  );
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: false,
      mode: 'playing',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: true,
    }),
    false
  );
  assert.equal(
    canTriggerUfoEvent({
      phase: 'idle',
      triggeredThisSession: true,
      mode: 'playing',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: false,
    }),
    false
  );
});

test('UFO bump probability, return delay window, mutation palette, and heavy struggling lift math', () => {
  assert.equal(UFO_BUMP_PROBABILITY, 0.4);
  assert.equal(rollUfoBumpChance(() => 0.39), true);
  assert.equal(rollUfoBumpChance(() => 0.41), false);

  assert.equal(computeUfoReturnWaitSeconds(() => 0), UFO_RETURN_WAIT_MIN_S);
  assert.equal(computeUfoReturnWaitSeconds(() => 1), UFO_RETURN_WAIT_MAX_S);
  assert.equal(selectUfoMutationColor(() => 0.2), UFO_MUTATION_COLORS.purple);
  assert.equal(selectUfoMutationColor(() => 0.8), UFO_MUTATION_COLORS.orange);

  // Heavy struggling lift climbs to target height while showing genuine slip/jerk oscillations
  const samples = Array.from({ length: 41 }, (_, i) => computeHeavyAbductionLift(i / 40, 12.5));
  assert.ok(samples[0].height < 0.3);
  assert.ok(samples[samples.length - 1].height > 12.0);
  let sawDownwardSlip = false;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].height < samples[i - 1].height - 0.02) {
      sawDownwardSlip = true;
      break;
    }
  }
  assert.equal(sawDownwardSlip, true, 'Heavy lift should exhibit downward struggling slips');

  // Panoramic camera remains well above ground height
  const cam = computeUfoPanoramicCameraTarget(
    { x: -30, y: 1, z: 58 },
    { x: -46, y: 1, z: 48 },
    { x: -46, y: 14.5, z: 48 },
    () => 1.0
  );
  assert.ok(cam.camY >= 3.4);
  assert.ok(Math.hypot(cam.camX - -46, cam.camZ - 48) >= 18);
});

test('UfoAbductionController runs full ~6s abduction lock, 20-30s free-driving return, permanent neon mutation, and session-once guard', () => {
  let cowVisible = true;
  let cowAbducted = false;
  let cowMaxY = 0;
  let cowScale = 1;
  let mutatedHex: string | null = null;
  let thereminStarts = 0;
  let thereminStops = 0;
  let mooCount = 0;

  // Deterministic rng returning 0.25 (< 0.4 bump chance, 22.5s return wait; returned cow is always fluorescent orange 3x)
  const controller = createUfoAbductionController(
    {
      getCowPositions: () => [{ x: -40, z: 45 }],
      getGroundY: () => 1.5,
      setCowAbductionState: (_idx, pose) => {
        cowAbducted = pose.abducted;
        if (pose.visible !== undefined) cowVisible = pose.visible;
        if (pose.y !== undefined && pose.y > cowMaxY) cowMaxY = pose.y;
        if (pose.scale !== undefined) cowScale = pose.scale;
      },
      mutateCowPermanently: (_idx, hex) => {
        mutatedHex = hex;
      },
      startTheremin: () => {
        thereminStarts++;
      },
      stopTheremin: () => {
        thereminStops++;
      },
      playCowMoo: () => {
        mooCount++;
      },
    },
    () => 0.25
  );

  const playCtx = {
    mode: 'playing' as const,
    paused: false,
    heliPhase: 'idle',
    ridingFerris: false,
    carX: -39,
    carY: 1.5,
    carZ: 45,
  };

  // Trigger on cow bump (rng = 0.25 < 0.40)
  assert.equal(controller.tryTriggerOnCowBump(0, playCtx), true);
  assert.equal(controller.getPhase(), 'abduct_descend');
  assert.equal(controller.areControlsLocked(), true);
  assert.equal(controller.hasCameraOverride(), true);
  assert.equal(controller.hasTriggeredThisSession(), true);
  assert.equal(thereminStarts, 1);

  // Step through ~6.2s abduction lock
  const stepAll = (seconds: number, stepDt = 0.1) => {
    const count = Math.round(seconds / stepDt);
    for (let i = 0; i < count; i++) {
      controller.update(stepDt, playCtx);
    }
  };

  stepAll(UFO_DESCEND_DURATION_S + 0.1);
  assert.equal(controller.getPhase(), 'abduct_lift');
  assert.equal(controller.areControlsLocked(), true);

  stepAll(UFO_LIFT_DURATION_S + 0.1);
  assert.equal(controller.getPhase(), 'abduct_depart');
  assert.equal(cowVisible, false, 'Cow should be pulled inside saucer before depart');
  assert.ok(cowMaxY > 10.0, `Expected cow to lift high toward saucer, got maxY=${cowMaxY}`);
  assert.ok(mooCount >= 2, `Expected cow moos during abduction, got ${mooCount}`);

  stepAll(UFO_DEPART_DURATION_S + 0.2);
  assert.equal(controller.getPhase(), 'wait_return');
  assert.equal(controller.areControlsLocked(), false, 'Player regains full control after ~6s abduction');
  assert.equal(controller.hasCameraOverride(), false);
  assert.equal(thereminStops, 1);

  // Drive far away during the 22.5s wait (controls MUST stay unlocked during wait!)
  const returnCtx = {
    ...playCtx,
    carX: 82,
    carZ: -12,
  };
  stepAll(23.0, 0.5);
  assert.equal(controller.getPhase(), 'return_descend');
  assert.equal(controller.areControlsLocked(), true, 'Return drop locks controls just like abduction so player watches clearly');
  assert.equal(controller.hasCameraOverride(), true, 'Return drop uses exact abduction-style camera framing');
  const camTarget = controller.getCameraTarget({ x: returnCtx.carX, y: returnCtx.carY, z: returnCtx.carZ });
  assert.ok(camTarget.camY >= 3.0);
  assert.equal(mutatedHex, UFO_MUTATED_ORANGE_HEX);
  assert.equal(thereminStarts, 2);

  // Finish return drop & departure near returnCtx? Check anchor moved near car on transition!
  stepAll(4.2, 0.2);
  assert.equal(controller.getPhase(), 'completed');
  assert.equal(cowVisible, true);
  assert.equal(cowAbducted, false, 'Mutated cow resumes grazing peacefully');
  assert.equal(cowScale, UFO_RETURNED_COW_SCALE, 'Returned cow stays 3x larger than normal cows');
  assert.equal(controller.areControlsLocked(), false);
  assert.equal(controller.hasCameraOverride(), false);
  assert.equal(thereminStops, 2);

  // Must NEVER trigger a second time in the same session (neither bump nor proximity)
  assert.equal(controller.tryTriggerOnCowBump(0, playCtx), false);
  stepAll(UFO_PROXIMITY_INITIAL_COOLDOWN_S + 5, 0.5);
  assert.equal(controller.getPhase(), 'completed');
});

test('UfoAbductionController triggers via proximity within 28m after initial cooldown', () => {
  const controller = createUfoAbductionController(
    {
      getCowPositions: () => [{ x: 100, z: 100 }],
      getGroundY: () => 0.5,
      setCowAbductionState: () => {},
      mutateCowPermanently: () => {},
      startTheremin: () => {},
      stopTheremin: () => {},
      playCowMoo: () => {},
    },
    () => 0.75
  );

  // Outside range -> stays idle
  for (let i = 0; i < 45; i++) {
    controller.update(0.5, {
      mode: 'playing',
      paused: false,
      heliPhase: 'idle',
      ridingFerris: false,
      carX: 0,
      carY: 0.5,
      carZ: 0,
    });
  }
  assert.equal(controller.getPhase(), 'idle');

  // Drive within 28m -> triggers!
  controller.update(5.0, {
    mode: 'playing',
    paused: false,
    heliPhase: 'idle',
    ridingFerris: false,
    carX: 100 + UFO_PROXIMITY_RANGE_M - 4,
    carY: 0.5,
    carZ: 100,
  });
  assert.equal(controller.getPhase(), 'abduct_descend');
  assert.equal(controller.areControlsLocked(), true);
});
