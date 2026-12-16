import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { ArcRotateCameraPointersInput } from '@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

export type OfficeProjection = 'perspective' | 'isometric';

function corners(min: Vector3, max: Vector3): Vector3[] {
  const points: Vector3[] = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) points.push(new Vector3(x, y, z));
    }
  }
  return points;
}

export function createOfficeCamera(scene: Scene) {
  const engine = scene.getEngine();
  const homeAlpha = -Math.PI / 4;
  const homeBeta = Math.acos(1 / Math.sqrt(3));
  const homeTarget = new Vector3(0, 1.775, 0);
  const anchor = homeTarget.clone();
  const camera = new ArcRotateCamera('overview', homeAlpha, homeBeta, 80, anchor.clone(), scene);
  camera.mode = Camera.PERSPECTIVE_CAMERA;
  camera.lowerAlphaLimit = null;
  camera.upperAlphaLimit = null;
  camera.lowerBetaLimit = 48 * Math.PI / 180;
  camera.upperBetaLimit = 62 * Math.PI / 180;
  camera.allowUpsideDown = false;
  camera.panningSensibility = 0;
  camera.angularSensibilityX = 1600;
  camera.angularSensibilityY = 1800;
  camera.inertia = 0.65;
  camera.wheelDeltaPercentage = 0.015;
  camera.minZ = 0.1;
  const pointers = camera.inputs.attached.pointers;
  if (pointers instanceof ArcRotateCameraPointersInput) pointers.buttons = [0];

  let roomBounds = corners(new Vector3(-14.3, -0.6, -11.8), new Vector3(14.3, 4.15, 11.8));
  let frameBounds = roomBounds;
  let distance = 80;
  let zoom = 1.05;

  function cancelMotion() {
    camera.inertialAlphaOffset = 0;
    camera.inertialBetaOffset = 0;
    camera.inertialRadiusOffset = 0;
    camera.inertialPanningX = 0;
    camera.inertialPanningY = 0;
    camera.targetScreenOffset.setAll(0);
  }

  function reframe() {
    camera.radius = distance;
    camera.target.copyFrom(anchor);
    const view = camera.getViewMatrix(true);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let minSlopeX = Infinity, maxSlopeX = -Infinity, minSlopeY = Infinity, maxSlopeY = -Infinity;
    const aspect = Math.max(1, engine.getRenderWidth()) / Math.max(1, engine.getRenderHeight());
    for (const point of frameBounds) {
      const projected = Vector3.TransformCoordinates(point, view);
      minX = Math.min(minX, projected.x); maxX = Math.max(maxX, projected.x);
      minY = Math.min(minY, projected.y); maxY = Math.max(maxY, projected.y);
      const slopeX = projected.x / projected.z, slopeY = projected.y / projected.z;
      minSlopeX = Math.min(minSlopeX, slopeX); maxSlopeX = Math.max(maxSlopeX, slopeX);
      minSlopeY = Math.min(minSlopeY, slopeY); maxSlopeY = Math.max(maxSlopeY, slopeY);
    }
    const perspectiveHalfHeight = Math.max(maxSlopeY - minSlopeY, (maxSlopeX - minSlopeX) / aspect) * 1.12 * zoom / 2;
    camera.fov = 2 * Math.atan(perspectiveHalfHeight);
    const halfHeight = Math.max(maxY - minY, (maxX - minX) / aspect) * 1.12 * zoom / 2;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    camera.orthoLeft = centerX - halfHeight * aspect;
    camera.orthoRight = centerX + halfHeight * aspect;
    camera.orthoBottom = centerY - halfHeight;
    camera.orthoTop = centerY + halfHeight;
    camera.unfreezeProjectionMatrix();
    if (camera.mode === Camera.PERSPECTIVE_CAMERA) {
      // Lens shift centers the projected bounds without moving the orbit anchor.
      const projection = camera.getProjectionMatrix(true);
      projection.addAtIndex(8, -(minSlopeX + maxSlopeX) / (2 * perspectiveHalfHeight * aspect));
      projection.addAtIndex(9, -(minSlopeY + maxSlopeY) / (2 * perspectiveHalfHeight));
      camera.freezeProjectionMatrix(projection);
    }
  }

  camera.onAfterCheckInputsObservable.add(() => {
    // Native wheel/pinch inputs change radius; use that delta for projection zoom,
    // keeping the actual eye outside the room even during a close-up.
    const requestedZoom = zoom * camera.radius / distance;
    zoom = Math.min(2.4, Math.max(1, requestedZoom));
    if (zoom !== requestedZoom) camera.inertialRadiusOffset = 0;
    camera.inertialPanningX = 0;
    camera.inertialPanningY = 0;
    reframe();
  });

  function reset() {
    cancelMotion();
    frameBounds = roomBounds;
    anchor.copyFrom(homeTarget);
    camera.alpha = homeAlpha;
    camera.beta = homeBeta;
    zoom = 1.05;
    reframe();
  }

  reset();
  return {
    camera,
    setRoom(width: number, depth: number) {
      roomBounds = corners(
        new Vector3(-width / 2 - 0.3, -0.6, -depth / 2 - 0.3),
        new Vector3(width / 2 + 0.3, 4.15, depth / 2 + 0.3),
      );
      distance = Math.hypot(width, depth, 5) * 1.2;
      camera.lowerRadiusLimit = distance * 0.25;
      camera.upperRadiusLimit = distance * 4;
      camera.maxZ = distance * 4;
      reset();
    },
    focus(position: Vector3) {
      cancelMotion();
      anchor.copyFrom(position);
      frameBounds = corners(
        position.add(new Vector3(-1.8, -1.2, -1.8)),
        position.add(new Vector3(1.8, 2, 1.8)),
      );
      zoom = 1.15;
      reframe();
    },
    reset,
    setProjection(projection: OfficeProjection) {
      camera.mode = projection === 'perspective' ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
      reframe();
    },
    resize: reframe,
  };
}
