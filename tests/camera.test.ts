import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, NullEngineOptions } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { createOfficeCamera } from '../src/officeCamera.js';

function fixture() {
  const options = new NullEngineOptions();
  options.renderWidth = 1200;
  options.renderHeight = 760;
  const engine = new NullEngine(options);
  const scene = new Scene(engine);
  const framing = createOfficeCamera(scene);
  framing.setRoom(27, 22);
  return { options, engine, scene, ...framing, dispose() { scene.dispose(); engine.dispose(); } };
}

function assertFramed(
  camera: ReturnType<typeof createOfficeCamera>['camera'],
  engine: NullEngine,
  min: Vector3,
  max: Vector3,
) {
  const transform = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
  const viewport = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
  const points: Vector3[] = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        const point = Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, transform, viewport);
        points.push(point);
        assert.ok(point.x > 1 && point.x < viewport.width - 1, `Horizontal clipping at ${x},${y},${z}: ${point.x}`);
        assert.ok(point.y > 1 && point.y < viewport.height - 1, `Vertical clipping at ${x},${y},${z}: ${point.y}`);
        assert.ok(point.z > 0 && point.z < 1, `Depth clipping at ${x},${y},${z}: ${point.z}`);
      }
    }
  }
  const centerX = (Math.min(...points.map(p => p.x)) + Math.max(...points.map(p => p.x))) / 2;
  const centerY = (Math.min(...points.map(p => p.y)) + Math.max(...points.map(p => p.y))) / 2;
  assert.ok(Math.abs(centerX - viewport.width / 2) < 0.001, `Frame must stay horizontally centered: ${centerX} vs ${viewport.width / 2}`);
  assert.ok(Math.abs(centerY - viewport.height / 2) < 0.001, `Frame must stay vertically centered: ${centerY} vs ${viewport.height / 2}`);
}

test('both projections fit the complete room throughout a full orbit at every tilt, room size and viewport shape', () => {
  const office = fixture();
  try {
    for (const projection of ['perspective', 'isometric'] as const) {
      office.setProjection(projection);
      for (const [width, depth] of [[27, 22], [40, 65]]) {
        office.setRoom(width, depth);
        for (const [w, h] of [[1440, 800], [320, 760], [720, 300]]) {
          office.options.renderWidth = w; office.options.renderHeight = h;
          office.resize();
          for (let step = 0; step <= 24; step++) {
            const alpha = -Math.PI / 4 + step * Math.PI / 12;
            for (const beta of [office.camera.lowerBetaLimit!, Math.acos(1 / Math.sqrt(3)), office.camera.upperBetaLimit!]) {
              office.camera.alpha = alpha; office.camera.beta = beta;
              office.camera.update();
              assert.ok(Math.abs(Math.sin(office.camera.alpha) - Math.sin(alpha)) < 1e-10);
              assert.ok(Math.abs(Math.cos(office.camera.alpha) - Math.cos(alpha)) < 1e-10);
              assertFramed(office.camera, office.engine, new Vector3(-width / 2 - 0.3, -0.6, -depth / 2 - 0.3), new Vector3(width / 2 + 0.3, 4.15, depth / 2 + 0.3));
            }
          }
        }
      }
    }
  } finally { office.dispose(); }
});

test('horizontal drags allow multiple turns in either direction without vertical tilt or frame drift', () => {
  const office = fixture();
  try {
    const target = office.camera.target.clone();
    for (const direction of [-1, 1]) {
      office.reset();
      office.camera.inertialBetaOffset = direction * 10;
      office.camera.inertialPanningX = direction * 100;
      office.camera.inertialPanningY = direction * 100;
      let rotation = 0;
      for (let frame = 0; frame < 96; frame++) {
        const previous = office.camera.alpha;
        office.camera.inertialAlphaOffset = direction * 0.15;
        office.camera.update();
        const delta = office.camera.alpha - previous;
        rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
        assert.ok(office.camera.beta >= 48 * Math.PI / 180 && office.camera.beta <= 62 * Math.PI / 180);
        assert.ok(office.camera.target.equalsWithEpsilon(target));
        assertFramed(office.camera, office.engine, new Vector3(-13.8, -0.6, -11.3), new Vector3(13.8, 4.15, 11.3));
      }
      assert.ok(rotation * direction > Math.PI * 4, `Rotation stopped after ${rotation} radians`);
    }
  } finally { office.dispose(); }
});

test('wheel and pinch zoom are bounded without moving the eye into the room', () => {
  const office = fixture();
  try {
    const distance = office.camera.radius;
    const initialHeight = office.camera.orthoTop! - office.camera.orthoBottom!;
    const initialFov = office.camera.fov;
    office.camera.inertialRadiusOffset = -distance * 0.1;
    for (let frame = 0; frame < 30; frame++) office.camera.update();
    const zoomedOut = office.camera.orthoTop! - office.camera.orthoBottom!;
    assert.ok(zoomedOut > initialHeight);
    assert.ok(office.camera.fov > initialFov);
    const zoomedOutFov = office.camera.fov;
    assert.equal(office.camera.radius, distance);
    office.camera.radius = distance * 0.01;
    office.camera.inertialRadiusOffset = distance * 10;
    office.camera.update();
    const zoomedIn = office.camera.orthoTop! - office.camera.orthoBottom!;
    assert.ok(zoomedIn < zoomedOut);
    assert.ok(office.camera.fov < zoomedOutFov);
    assert.equal(office.camera.radius, distance);
    assertFramed(office.camera, office.engine, new Vector3(-13.8, -0.6, -11.3), new Vector3(13.8, 4.15, 11.3));
  } finally { office.dispose(); }
});

test('perspective gives equal-sized objects natural depth while optional isometric preserves parallel scale', () => {
  const office = fixture();
  try {
    const camera = office.camera;
    const inverseView = Matrix.Invert(camera.getViewMatrix(true));
    const viewport = camera.viewport.toGlobal(office.engine.getRenderWidth(), office.engine.getRenderHeight());
    function projectedWidth(depth: number) {
      const transform = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
      const points = [-1, 1].map(x => Vector3.Project(
        Vector3.TransformCoordinates(new Vector3(x, 0, depth), inverseView),
        Matrix.IdentityReadOnly, transform, viewport,
      ));
      return points[1].x - points[0].x;
    }
    const near = camera.radius - 8;
    const far = camera.radius + 8;
    assert.ok(projectedWidth(near) > projectedWidth(far) * 1.3);
    const alpha = camera.alpha;
    const target = camera.target.clone();
    office.setProjection('isometric');
    assert.ok(Math.abs(projectedWidth(near) - projectedWidth(far)) < 0.001);
    assert.equal(camera.alpha, alpha);
    assert.ok(camera.target.equalsWithEpsilon(target));
    office.reset();
    assert.ok(Math.abs(projectedWidth(near) - projectedWidth(far)) < 0.001);
    office.setProjection('perspective');
    assert.ok(projectedWidth(near) > projectedWidth(far) * 1.3);
  } finally { office.dispose(); }
});

test('focus and reset clear all pending motion; resizing preserves the chosen orbit and focused bounds', () => {
  const office = fixture();
  try {
    const overviewTarget = office.camera.target.clone();
    const overviewHeight = office.camera.orthoTop! - office.camera.orthoBottom!;
    const point = new Vector3(6, 1, -3);
    office.camera.inertialAlphaOffset = 1;
    office.camera.inertialBetaOffset = 1;
    office.camera.inertialRadiusOffset = 10;
    office.camera.inertialPanningX = 20;
    office.focus(point);
    assert.ok(office.camera.orthoTop! - office.camera.orthoBottom! < overviewHeight / 2);
    const focusedAlpha = 5 * Math.PI / 4;
    office.camera.alpha = focusedAlpha;
    office.camera.update();
    for (const [w, h] of [[320, 760], [1500, 600], [640, 480]]) {
      office.options.renderWidth = w; office.options.renderHeight = h;
      office.resize(); office.camera.update();
      assert.equal(office.camera.alpha, focusedAlpha);
      assert.ok(office.camera.target.equalsWithEpsilon(point));
      assertFramed(office.camera, office.engine, point.add(new Vector3(-1.8, -1.2, -1.8)), point.add(new Vector3(1.8, 2, 1.8)));
    }
    office.camera.inertialAlphaOffset = 3;
    office.camera.inertialBetaOffset = 3;
    office.camera.inertialRadiusOffset = 25;
    office.camera.inertialPanningX = 20;
    office.camera.inertialPanningY = 20;
    office.reset();
    for (let frame = 0; frame < 30; frame++) office.camera.update();
    assert.equal(office.camera.alpha, -Math.PI / 4);
    assert.equal(office.camera.beta, Math.acos(1 / Math.sqrt(3)));
    assert.ok(office.camera.target.equalsWithEpsilon(overviewTarget));
    assertFramed(office.camera, office.engine, new Vector3(-13.8, -0.6, -11.3), new Vector3(13.8, 4.15, 11.3));
  } finally { office.dispose(); }
});
