import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Culling/ray';
import type { Agent } from '../shared/protocol';
import { statusColors } from '../shared/protocol';
import { createOfficeCamera } from './officeCamera';

interface Avatar {
  agent: Agent;
  body: TransformNode;
  light: StandardMaterial;
  halo: Mesh;
  label: DynamicTexture;
  position: Vector3;
  arms: Mesh[];
}

export function createOffice(canvas: HTMLCanvasElement, pick: (id: string) => void) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#151c1cff');
  scene.ambientColor = Color3.FromHexString('#e5dbc6');
  const framing = createOfficeCamera(scene);
  framing.camera.attachControl(canvas, false);
  const ambient = new HemisphericLight('soft-light', new Vector3(0, 1, 0), scene);
  ambient.intensity = 0.65;
  ambient.groundColor = Color3.FromHexString('#8b8270');
  const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, 0.65), scene);
  sun.position = new Vector3(12, 24, -16);
  sun.intensity = 0.9;
  sun.diffuse = Color3.FromHexString('#fff1cf');
  sun.autoCalcShadowZBounds = true;
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.003;
  shadows.normalBias = 0.03;
  shadows.setDarkness(0.25);
  function material(name: string, color: string, glow = false) {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.specularColor = new Color3(0.08, 0.08, 0.08);
    if (glow) mat.emissiveColor = Color3.FromHexString(color).scale(0.65);
    return mat;
  }
  const wood = material('honey oak', '#c69a62');
  const desktop = material('birch desktops', '#e6c797');
  const legs = material('charcoal metal', '#3b4945');
  const floorMat = material('foundation', '#6b5140');
  const wall = material('ivory plaster', '#e7e2ce');
  const sage = material('sage plaster', '#bdcab0');
  const trim = material('cream trim', '#f4ecd8');
  const white = material('ceramic', '#eeeada');
  const green = material('leaves', '#739c62');
  const leafLight = material('leaf tips', '#9cba7a');
  const terra = material('terracotta', '#bf7f59');
  const dark = material('monitor casing', '#27332f');
  const rugMat = material('sage rug', '#729e91');
  const couchMat = material('seafoam upholstery', '#83b7a2');
  const mustard = material('ochre cushions', '#e5be5d');
  const coral = material('clay cushions', '#d38c68');
  const seatMat = material('desk upholstery', '#6b9381');
  const skin = ['#e7bd94', '#ba8761', '#f0d7b4', '#95694f'].map((color, i) => material(`skin ${i}`, color));
  const hair = ['#443a32', '#b49060', '#302e2e', '#744d37'].map((color, i) => material(`hair ${i}`, color));
  const bookColors = ['#be8063', '#e0c77c', '#76938b', '#a8bbce', '#dbbca1', '#9c8bab']
    .map((color, i) => material(`book ${i}`, color));
  const glass = material('meeting glass', '#c4e1d3');
  glass.alpha = 0.14;
  glass.backFaceCulling = false;
  const glow = material('warm cove lighting', '#f7e6a3', true);
  const parquet = new DynamicTexture('original parquet', { width: 1024, height: 1024 }, scene, true);
  const parquetContext = parquet.getContext();
  parquetContext.fillStyle = '#c9a771';
  parquetContext.fillRect(0, 0, 1024, 1024);
  const tones = ['#d7b47e', '#dfbf8c', '#e5c694', '#dabc87', '#e8ca9b', '#dbba86'];
  for (let row = 0; row < 32; row++) {
    for (let column = -1; column < 8; column++) {
      const x = column * 128 + (row % 2) * 64;
      parquetContext.fillStyle = tones[(row * 7 + (column + 1) * 11) % tones.length];
      parquetContext.fillRect(x, row * 32, 127, 31);
      parquetContext.fillStyle = '#b28d571a';
      parquetContext.fillRect(x + 8, row * 32 + 10, 102, 1);
      parquetContext.fillRect(x + 20, row * 32 + 24, 78, 1);
    }
  }
  parquet.update();
  // DynamicTexture clamps by default; scaled UVs need repeat to avoid stretched edge texels.
  parquet.wrapU = Texture.WRAP_ADDRESSMODE;
  parquet.wrapV = Texture.WRAP_ADDRESSMODE;
  const parquetMat = material('wood floor', '#ffffff');
  parquetMat.diffuseTexture = parquet;
  const kitchenTile = material('kitchen tile', '#eae6d9');
  const screenMat = material('screen background', '#203e37', true);
  const codeMat = material('screen code', '#9bceaf', true);
  let layout = new TransformNode('layout', scene);
  let signature = '';
  let avatars = new Map<string, Avatar>();
  let disposable: { dispose(): void }[] = [];
  let animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let selected: string | undefined;
  function box(name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: StandardMaterial, parent = layout) {
    const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z); mesh.material = mat; mesh.parent = parent;
    mesh.receiveShadows = true;
    if (h > 0.07) shadows.addShadowCaster(mesh);
    return mesh;
  }
  function cylinder(name: string, x: number, y: number, z: number, diameter: number, height: number, mat: StandardMaterial, parent = layout) {
    const mesh = MeshBuilder.CreateCylinder(name, { diameter, height, tessellation: 12 }, scene);
    mesh.position.set(x, y, z); mesh.material = mat; mesh.parent = parent;
    if (height > 0.07) shadows.addShadowCaster(mesh);
    return mesh;
  }
  function sphere(name: string, x: number, y: number, z: number, diameter: number, mat: StandardMaterial, parent = layout) {
    const mesh = MeshBuilder.CreateSphere(name, { diameter, segments: 6 }, scene);
    mesh.position.set(x, y, z); mesh.material = mat; mesh.parent = parent;
    shadows.addShadowCaster(mesh);
    return mesh;
  }
  function plant(x: number, z: number, tall = false, base = 0) {
    cylinder('terracotta planter', x, base + 0.26, z, tall ? 0.65 : 0.4, 0.52, terra);
    if (tall) cylinder('tree trunk', x, base + 0.92, z, 0.11, 1.45, wood);
    for (let i = 0; i < 3; i++) {
      const leaf = sphere('plant foliage', x + Math.cos(i * 2.4) * 0.2,
        base + (tall ? 1.65 : 0.68) + i * 0.1, z + Math.sin(i * 2.4) * 0.18,
        tall ? 0.95 : 0.5, i % 2 ? leafLight : green);
      leaf.scaling.set(0.85, tall ? 1 : 1.4, 0.85);
    }
  }
  function rug(name: string, x: number, z: number, width: number, depth: number, mat = rugMat) {
    box(name, x, 0.038, z, width, 0.04, depth, mat);
    box(`${name} border`, x, 0.064, z, width - 0.2, 0.008, depth - 0.2, trim);
    box(`${name} inset`, x, 0.072, z, width - 0.3, 0.008, depth - 0.3, mat);
  }
  function chair(x: number, z: number, rotation = 0, parent = layout) {
    const chairNode = new TransformNode('swivel chair', scene);
    chairNode.parent = parent; chairNode.position.set(x, 0, z); chairNode.rotation.y = rotation;
    box('chair cushion', 0, 0.62, 0, 0.68, 0.18, 0.65, seatMat, chairNode);
    box('chair back', 0, 1.03, 0.28, 0.65, 0.68, 0.13, seatMat, chairNode);
    cylinder('chair spindle', 0, 0.32, 0, 0.09, 0.56, legs, chairNode);
    box('chair feet', 0, 0.13, 0, 0.77, 0.07, 0.09, legs, chairNode);
    box('chair feet', 0, 0.13, 0, 0.09, 0.07, 0.77, legs, chairNode);
    for (const side of [-1, 1]) {
      cylinder('caster', side * 0.32, 0.08, 0, 0.12, 0.09, dark, chairNode).rotation.z = Math.PI / 2;
    }
  }
  function sign(name: string, title: string, subtitle: string, x: number, y: number, z: number, width: number, height: number, rotation = 0) {
    const texture = new DynamicTexture(name, { width: 1024, height: 256 }, scene, false);
    const context = texture.getContext();
    context.fillStyle = '#23392f'; context.fillRect(0, 0, 1024, 256);
    context.fillStyle = '#a9d2a0'; context.font = 'bold 62px sans-serif';
    context.fillText(title, 55, 115);
    context.fillStyle = '#d1d8ba'; context.font = '29px sans-serif';
    context.fillText(subtitle, 58, 181);
    texture.update();
    const mat = material(`${name} material`, '#ffffff', true);
    mat.diffuseTexture = texture; mat.emissiveColor.set(0.35, 0.35, 0.35);
    disposable.push(texture, mat);
    const panel = MeshBuilder.CreatePlane(name, { width, height }, scene);
    panel.parent = layout; panel.position.set(x, y, z); panel.rotation.y = rotation; panel.material = mat;
  }
  function windowAt(x: number, z: number, rotation = 0) {
    const node = new TransformNode('window', scene);
    node.parent = layout; node.position.set(x, 0, z); node.rotation.y = rotation;
    box('window frame', 0, 2.35, 0, 3, 1.65, 0.13, legs, node);
    box('daylight glass', 0, 2.35, -0.08, 2.85, 1.5, 0.03, white, node);
    box('window mullion', 0, 2.35, -0.12, 0.06, 1.52, 0.05, legs, node);
    box('window mullion', 0, 2.57, -0.12, 2.87, 0.06, 0.05, legs, node);
    box('window sill', 0, 1.5, -0.16, 3.22, 0.12, 0.4, wood, node);
  }
  function rebuild(agents: Agent[]) {
    layout.dispose(false, false);
    for (const resource of disposable) resource.dispose();
    disposable = []; avatars.clear(); shadows.getShadowMap()?.renderList?.splice(0);
    layout = new TransformNode('layout', scene);
    const slots = Math.max(8, agents.length);
    const podCount = Math.ceil(slots / 4);
    const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(podCount))));
    const rows = Math.ceil(podCount / columns);
    const width = 14 + columns * 6.5;
    const depth = Math.max(22, 13 + rows * 6.5);
    const back = depth / 2;
    const left = -width / 2;
    parquet.uScale = width / 12.8;
    parquet.vScale = depth / 11.2;
    framing.setRoom(width, depth);
    box('office foundation', 0, -0.28, 0, width + 0.15, 0.55, depth + 0.15, floorMat);
    box('parquet floor', 0, 0, 0, width, 0.045, depth, parquetMat);
    box('back ivory wall', 0, 1.9, back, width, 3.8, 0.18, wall);
    box('left sage wall', left, 1.9, 0, 0.18, 3.8, depth, sage);
    box('back skirting', 0, 0.18, back - 0.12, width, 0.26, 0.08, trim);
    box('left skirting', left + 0.12, 0.18, 0, 0.08, 0.26, depth, trim);
    box('back cove light', 0, 3.65, back - 0.13, width, 0.055, 0.08, glow);
    box('left cove light', left + 0.13, 3.65, 0, 0.08, 0.055, depth, glow);
    windowAt(left + 3.1, back - 0.15);
    windowAt(width / 2 - 3.1, back - 0.15);
    windowAt(left + 0.15, -3.4, -Math.PI / 2);
    windowAt(left + 0.15, 3.1, -Math.PI / 2);
    sign('office wall sign', 'AGENT OFFICE', 'BUILD TOGETHER. STAY CURIOUS.', 2.0, 2.55, back - 0.16, 5.2, 1.3);

    // The enclosed meeting room and the open lounge leave a clear central aisle.
    const meetingX = left + 4.4;
    const meetingZ = back - 3.3;
    rug('meeting carpet', meetingX, meetingZ, 7.8, 5.5);
    box('conference tabletop', meetingX, 1.03, meetingZ, 4.3, 0.16, 1.8, wood);
    for (const side of [-1, 1]) {
      box('conference leg', meetingX + side * 1.5, 0.5, meetingZ, 0.12, 1, 1.35, legs);
      for (let i = 0; i < 3; i++) {
        chair(meetingX + (i - 1) * 1.35, meetingZ + side * 1.55, side < 0 ? Math.PI : 0);
      }
    }
    for (let i = 0; i < 3; i++) {
      box('meeting notepad', meetingX - 1.25 + i * 1.2, 1.13, meetingZ + 0.4, 0.42, 0.025, 0.3, white);
      cylinder('meeting cup', meetingX - 1.05 + i * 1.2, 1.2, meetingZ - 0.35, 0.12, 0.18, white);
    }
    plant(meetingX, meetingZ, false, 1.12);
    const front = meetingZ - 2.8;
    for (let i = 0; i < 5; i++) {
      const x = left + 0.55 + i * 1.9;
      box('meeting glass post', x, 1.45, front, 0.065, 2.9, 0.065, legs);
      if (i < 4) box('meeting glass panel', x + 0.95, 1.45, front, 1.82, 2.75, 0.035, glass);
    }
    box('meeting top rail', left + 4.35, 2.9, front, 7.7, 0.065, 0.065, legs);
    box('meeting lower rail', left + 4.35, 0.13, front, 7.7, 0.065, 0.065, legs);
    box('meeting side glass', left + 8.15, 1.45, meetingZ, 0.035, 2.75, 5.5, glass);
    box('meeting side rail', left + 8.15, 2.9, meetingZ, 0.065, 0.065, 5.5, legs);
    box('meeting corner post', left + 8.15, 1.45, back - 0.4, 0.065, 2.9, 0.065, legs);
    sign('meeting room sign', 'THE THINKING ROOM', 'SPACE FOR THE NEXT GOOD IDEA', left + 0.17, 2.7, meetingZ, 3.25, 0.82, -Math.PI / 2);

    const loungeX = left + 4.8;
    const loungeZ = -1.7;
    rug('woven lounge rug', loungeX, loungeZ, 7.5, 5.3, trim);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        box('rug woven motif', loungeX + (i - 1.5) * 1.5, 0.085, loungeZ + side * 1.6, 0.4, 0.012, 0.28, i % 2 ? sage : coral);
      }
    }
    box('sofa seat', loungeX, 0.55, loungeZ + 1.8, 3.8, 0.55, 1.05, couchMat);
    box('sofa back', loungeX, 1.02, loungeZ + 2.22, 3.8, 0.95, 0.24, couchMat);
    for (const side of [-1, 1]) {
      box('sofa arm', loungeX + side * 1.85, 0.88, loungeZ + 1.8, 0.25, 0.6, 1.1, couchMat);
      box('sofa cushion', loungeX + side * 0.88, 0.89, loungeZ + 1.73, 1.6, 0.16, 0.82, couchMat);
      box('throw pillow', loungeX + side * 1.35, 1.17, loungeZ + 1.97, 0.48, 0.5, 0.2, side < 0 ? mustard : coral).rotation.z = side * 0.2;
    }
    box('reading armchair seat', loungeX - 2.7, 0.6, loungeZ - 0.2, 1.25, 0.48, 1.15, mustard);
    box('reading armchair back', loungeX - 3.15, 1.04, loungeZ - 0.2, 0.24, 0.86, 1.2, mustard);
    for (const side of [-1, 1]) box('reading armchair arm', loungeX - 2.7, 0.95, loungeZ - 0.2 + side * 0.52, 1.25, 0.42, 0.2, mustard);
    box('low coffee table', loungeX, 0.6, loungeZ - 0.2, 2, 0.12, 1.15, wood);
    for (const side of [-1, 1]) box('coffee table leg', loungeX + side * 0.72, 0.3, loungeZ - 0.2, 0.1, 0.6, 0.7, wood);
    box('coffee table magazine', loungeX - 0.38, 0.68, loungeZ - 0.2, 0.55, 0.035, 0.4, white).rotation.y = 0.25;
    plant(loungeX + 0.4, loungeZ - 0.25, false, 0.68);
    cylinder('floor lamp foot', left + 1.1, 0.1, 0, 0.65, 0.09, legs);
    cylinder('floor lamp stem', left + 1.1, 1.2, 0, 0.06, 2.3, legs);
    const shade = MeshBuilder.CreateCylinder('linen lampshade', { diameterTop: 0.5, diameterBottom: 0.85, height: 0.55, tessellation: 12 }, scene);
    shade.parent = layout; shade.position.set(left + 1.1, 2.42, 0); shade.material = trim;

    const kitchenX = width / 2 - 3.6;
    rug('kitchen tiled zone', kitchenX, back - 2.35, 6.4, 4.5, kitchenTile);
    for (let i = 0; i < 5; i++) {
      const x = kitchenX - 2.4 + i * 1.2;
      box('sage kitchen cabinet', x, 0.58, back - 0.78, 1.15, 1.1, 1, sage);
      box('cabinet handle', x + 0.3, 0.84, back - 1.3, 0.24, 0.045, 0.06, legs);
    }
    box('stone kitchen worktop', kitchenX, 1.2, back - 0.82, 6.2, 0.16, 1.15, trim);
    box('espresso machine', kitchenX - 1.9, 1.63, back - 0.8, 0.65, 0.72, 0.6, dark);
    box('espresso metal face', kitchenX - 1.9, 1.65, back - 1.12, 0.5, 0.42, 0.05, legs);
    cylinder('espresso cup', kitchenX - 1.9, 1.4, back - 1.17, 0.16, 0.18, white);
    box('sink basin', kitchenX + 0.6, 1.29, back - 0.82, 0.95, 0.025, 0.63, legs);
    cylinder('tap', kitchenX + 0.6, 1.53, back - 0.5, 0.06, 0.45, legs);
    box('kitchen island', kitchenX, 0.6, back - 3.2, 3.5, 1.2, 1.25, wood);
    box('island worktop', kitchenX, 1.27, back - 3.2, 3.85, 0.16, 1.5, trim);
    for (const side of [-1, 1]) {
      cylinder('breakfast stool seat', kitchenX + side, 0.78, back - 4.3, 0.58, 0.12, seatMat);
      cylinder('breakfast stool leg', kitchenX + side, 0.4, back - 4.3, 0.07, 0.74, legs);
      cylinder('breakfast stool base', kitchenX + side, 0.07, back - 4.3, 0.5, 0.05, legs);
    }
    const shelfX = left + 10.1;
    box('oak bookcase back', shelfX, 1.45, back - 0.3, 2.5, 2.9, 0.15, wood);
    for (const side of [-1, 1]) box('oak bookcase side', shelfX + side * 1.2, 1.45, back - 0.6, 0.13, 2.9, 0.65, wood);
    for (let row = 0; row < 4; row++) {
      box('bookshelf', shelfX, 0.15 + row * 0.7, back - 0.6, 2.45, 0.11, 0.65, wood);
      for (let i = 0; i < 10; i++) {
        box('book', shelfX - 1.05 + i * 0.23, 0.42 + row * 0.7, back - 0.68, 0.16, 0.38 + (i % 3) * 0.07, 0.34, bookColors[(i + row) % bookColors.length]);
      }
    }
    plant(left + 0.8, -back + 0.9, true);
    plant(width / 2 - 0.8, -back + 0.9, true);
    plant(left + 8.8, front - 0.3);
    plant(left + 0.8, back - 0.8, true);
    plant(kitchenX + 2.5, back - 0.7, false, 1.3);

    const tableX = left + 6;
    const tableZ = -back + 3;
    box('ping pong tabletop', tableX, 1.0, tableZ, 3.8, 0.14, 2.1, rugMat);
    box('ping pong center line', tableX, 1.075, tableZ, 3.72, 0.012, 0.035, white);
    for (const side of [-1, 1]) {
      box('ping pong end stripe', tableX + side * 1.84, 1.075, tableZ, 0.035, 0.012, 2.05, white);
      box('ping pong side stripe', tableX, 1.075, tableZ + side * 1.01, 3.7, 0.012, 0.035, white);
      box('ping pong legs', tableX + side * 1.35, 0.48, tableZ, 0.1, 0.95, 1.6, legs);
    }
    box('ping pong net', tableX, 1.22, tableZ, 0.04, 0.3, 2.2, trim);
    sphere('ping pong ball', tableX - 0.65, 1.15, tableZ + 0.4, 0.11, white);
    cylinder('paddle', tableX + 1.15, 1.09, tableZ - 0.5, 0.32, 0.035, coral);
    sphere('ochre pouf', left + 2, 0.35, tableZ - 0.7, 1, mustard).scaling.y = 0.65;
    sphere('clay pouf', left + 3.2, 0.35, tableZ - 1.2, 1, coral).scaling.y = 0.65;
    const arcadeX = left + 2.1;
    const arcadeZ = -back + 4.5;
    box('arcade cabinet', arcadeX, 0.72, arcadeZ, 1.05, 1.4, 0.8, dark);
    box('arcade screen housing', arcadeX, 1.67, arcadeZ + 0.14, 1.05, 0.85, 0.5, dark);
    box('arcade screen', arcadeX, 1.68, arcadeZ - 0.13, 0.85, 0.58, 0.035, screenMat);
    box('arcade control deck', arcadeX, 1.18, arcadeZ - 0.35, 1.12, 0.14, 0.55, wood);
    cylinder('arcade joystick', arcadeX - 0.28, 1.38, arcadeZ - 0.45, 0.06, 0.28, legs);
    sphere('arcade joystick ball', arcadeX - 0.28, 1.54, arcadeZ - 0.45, 0.14, coral);
    for (let i = 0; i < 3; i++) {
      cylinder('arcade button', arcadeX + i * 0.17, 1.27, arcadeZ - 0.45, 0.1, 0.035, bookColors[i]);
      box('arcade pixel art', arcadeX - 0.25 + i * 0.25, 1.65 + (i % 2) * 0.12, arcadeZ - 0.155, 0.13, 0.14, 0.01, bookColors[i + 2]);
    }
    cylinder('cafe table', width / 2 - 3.5, 0.94, -back + 3, 1.5, 0.12, desktop);
    cylinder('cafe table pedestal', width / 2 - 3.5, 0.47, -back + 3, 0.1, 0.94, legs);
    cylinder('cafe table base', width / 2 - 3.5, 0.08, -back + 3, 0.75, 0.08, legs);
    chair(width / 2 - 3.5, -back + 4.3);
    chair(width / 2 - 3.5, -back + 1.7, Math.PI);
    plant(width / 2 - 3.5, -back + 3, false, 1);
    const art = new TransformNode('abstract wall art', scene);
    art.parent = layout; art.position.set(left + 0.13, 2.25, -6.9); art.rotation.y = -Math.PI / 2;
    box('picture oak frame', 0, 0, 0, 1.15, 1.45, 0.07, wood, art);
    box('picture canvas', 0, 0, -0.05, 1.01, 1.31, 0.02, trim, art);
    const artCircle = cylinder('art sun', -0.15, 0.26, -0.075, 0.38, 0.025, mustard, art);
    artCircle.rotation.x = Math.PI / 2;
    box('art landscape', 0.15, -0.23, -0.08, 0.58, 0.48, 0.02, rugMat, art).rotation.z = 0.3;
    const board = new TransformNode('mobile whiteboard', scene);
    board.parent = layout; board.position.set(left + 7.7, 0, loungeZ - 2.4); board.rotation.y = -0.2;
    box('whiteboard frame', 0, 1.6, 0, 2.0, 1.35, 0.09, wood, board);
    box('whiteboard surface', 0, 1.6, -0.055, 1.86, 1.22, 0.015, white, board);
    for (const side of [-1, 1]) {
      box('whiteboard leg', side * 0.85, 0.57, 0, 0.055, 1.2, 0.055, legs, board);
      box('whiteboard foot', side * 0.85, 0.07, 0, 0.09, 0.1, 0.65, legs, board);
    }
    for (let i = 0; i < 6; i++) box('whiteboard sticky note', (i % 3 - 1) * 0.5, 1.9 - Math.floor(i / 3) * 0.48, -0.07, 0.27, 0.25, 0.01, bookColors[i], board);

    for (let slot = 0; slot < slots; slot++) {
      const pod = Math.floor(slot / 4);
      const side = slot % 4 < 2 ? -1 : 1;
      const centerX = left + 13.1 + (pod % columns) * 6.5;
      const centerZ = back - 9.2 - Math.floor(pod / columns) * 6.5;
      const x = centerX + (slot % 2 ? 1.25 : -1.25);
      const z = centerZ + side * 0.64;
      if (slot % 4 === 0) {
        rug('work pod rug', centerX, centerZ, 5.7, 5.6);
        plant(centerX + 2.7, centerZ + 2.6, true);
      }
      const desk = box('desk', x, 1.04, z, 2.4, 0.12, 1.2, desktop);
      for (const side of [-1, 1]) {
        box('desk support', x + side, 0.5, z, 0.065, 1, 1, legs);
      }
      box('desk divider', x, 1.3, centerZ, 2.4, 0.62, 0.06, sage);
      const workstation = new TransformNode('workstation', scene);
      workstation.parent = layout; workstation.position.set(x, 0, z);
      workstation.rotation.y = side < 0 ? Math.PI : 0;
      box('monitor', 0, 1.58, -0.28, 1.02, 0.64, 0.08, dark, workstation);
      box('monitor stem', 0, 1.19, -0.28, 0.07, 0.3, 0.08, legs, workstation);
      box('monitor foot', 0, 1.12, -0.28, 0.45, 0.035, 0.22, legs, workstation);
      box('keyboard', 0, 1.13, 0.27, 0.64, 0.045, 0.22, white, workstation);
      box('mouse mat', 0.56, 1.12, 0.27, 0.35, 0.012, 0.32, sage, workstation);
      sphere('mouse', 0.56, 1.16, 0.28, 0.13, white, workstation).scaling.z = 1.4;
      cylinder('mug', -0.87, 1.25, 0.15, 0.17, 0.24, white, workstation);
      cylinder('coffee', -0.87, 1.373, 0.15, 0.13, 0.01, hair[0], workstation);
      box('notebook', 0.85, 1.14, -0.2, 0.35, 0.04, 0.44, mustard, workstation);
      chair(0, 1.2, 0, workstation);
      box('monitor screen', 0, 1.59, -0.23, 0.9, 0.52, 0.015, screenMat, workstation);
      const agent = agents[slot];
      if (!agent) continue;
      desk.metadata = { agentId: agent.id };
      const body = new TransformNode('agent', scene);
      body.parent = workstation; body.position.set(0, 0, 1.07); body.metadata = { agentId: agent.id };
      const shirt = material(`shirt ${agent.id}`, ['#89ad72', '#c492ba', '#e5b968', '#79a8b8'][slot % 4]);
      const light = material(`status ${agent.id}`, statusColors[agent.status], true);
      disposable.push(shirt, light);
      cylinder('person torso', 0, 1.03, 0, 0.56, 0.65, shirt, body);
      cylinder('neck', 0, 1.4, 0, 0.17, 0.18, skin[slot % 4], body);
      const head = sphere('person head', 0, 1.76, 0, 0.66, skin[slot % 4], body);
      head.scaling.set(0.92, 1.07, 0.95);
      sphere('hairstyle', 0, 1.98, 0.04, 0.67, hair[slot % 4], body).scaling.set(1, 0.65, 0.98);
      if (slot % 3 === 1) sphere('hair bun', 0, 2.2, 0.12, 0.28, hair[slot % 4], body);
      const arms: Mesh[] = [];
      for (const side of [-1, 1]) {
        box('eye', side * 0.12, 1.78, -0.3, 0.055, 0.07, 0.035, dark, body);
        sphere('ear', side * 0.31, 1.76, 0, 0.13, skin[slot % 4], body);
        arms.push(box('typing sleeve', side * 0.34, 1.12, -0.17, 0.18, 0.4, 0.18, shirt, body));
        box('forearm', side * 0.32, 1.01, -0.37, 0.14, 0.14, 0.35, skin[slot % 4], body);
        box('trouser leg', side * 0.15, 0.64, -0.2, 0.2, 0.22, 0.5, legs, body);
        box('shoe', side * 0.15, 0.37, -0.43, 0.22, 0.18, 0.38, dark, body);
      }
      cylinder('status desk light', 0.9, 1.23, 0.39, 0.12, 0.21, light, workstation);
      const halo = MeshBuilder.CreateTorus('status halo', { diameter: 1.15, thickness: 0.055, tessellation: 32 }, scene);
      halo.position.set(0, 0.1, 1.07); halo.material = light; halo.parent = workstation;
      halo.metadata = { agentId: agent.id };
      for (let line = 0; line < 5; line++) {
        box('code line', -0.15 + (line % 2) * 0.07, 1.76 - line * 0.08, -0.215, 0.42 + (line % 3) * 0.1, 0.018, 0.008, line === 1 ? light : codeMat, workstation);
      }
      for (const mesh of workstation.getChildMeshes()) mesh.metadata = { agentId: agent.id };
      const labelTexture = new DynamicTexture(`label ${agent.id}`, { width: 512, height: 128 }, scene, false);
      const labelMat = material(`label material ${agent.id}`, '#ffffff', true);
      labelMat.diffuseTexture = labelTexture; labelMat.opacityTexture = labelTexture;
      labelMat.disableLighting = true; labelMat.backFaceCulling = false;
      disposable.push(labelTexture, labelMat);
      const labelMesh = MeshBuilder.CreatePlane('agent label', { width: 2.5, height: 0.625 }, scene);
      labelMesh.position.set(x, 2.7, z + side * 1.07); labelMesh.parent = layout;
      labelMesh.billboardMode = 7; labelMesh.material = labelMat;
      labelMesh.metadata = { agentId: agent.id };
      avatars.set(agent.id, { agent, body, light, halo, label: labelTexture, position: new Vector3(x, 1, z + side * 1.07), arms });
    }
  }
  function update(agents: Agent[]) {
    const next = agents.map(agent => agent.id).join('|');
    if (next !== signature || layout.getChildMeshes().length === 0) {
      signature = next; rebuild(agents);
    }
    for (const agent of agents) {
      const avatar = avatars.get(agent.id);
      if (!avatar) continue;
      avatar.agent = agent;
      avatar.light.diffuseColor = Color3.FromHexString(statusColors[agent.status]);
      avatar.light.emissiveColor = avatar.light.diffuseColor.scale(0.6);
      const context = avatar.label.getContext();
      context.clearRect(0, 0, 512, 128);
      context.fillStyle = '#24382fec'; context.fillRect(0, 0, 512, 128);
      context.fillStyle = '#eff8f9'; context.font = 'bold 32px sans-serif';
      const title = `${agent.name.slice(0, 23)}  ${agent.sessionId.slice(0, 6)}`;
      context.fillText(title, (512 - context.measureText(title).width) / 2, 48);
      context.fillStyle = statusColors[agent.status]; context.font = '27px sans-serif';
      const status = agent.status.toUpperCase();
      context.fillText(status, (512 - context.measureText(status).width) / 2, 94);
      avatar.label.update();
    }
  }
  scene.onPointerObservable.add(info => {
    if (info.type !== PointerEventTypes.POINTERPICK) return;
    let mesh: TransformNode | null | undefined = info.pickInfo?.pickedMesh;
    while (mesh) {
      if (mesh.metadata?.agentId) { pick(String(mesh.metadata.agentId)); break; }
      mesh = mesh.parent instanceof TransformNode ? mesh.parent : null;
    }
  });
  scene.onBeforeRenderObservable.add(() => {
    const time = performance.now() / 1000;
    for (const avatar of avatars.values()) {
      const active = avatar.agent.status === 'working' || avatar.agent.status === 'attention';
      avatar.body.rotation.y = animate && active ? Math.sin(time * 1.8) * 0.04 : 0;
      for (const [i, arm] of avatar.arms.entries()) {
        arm.rotation.x = -0.5 + (animate && avatar.agent.status === 'working' ? Math.sin(time * 7 + i * 2) * 0.12 : 0);
      }
      const scale = (selected === avatar.agent.id ? 1.3 : 1) * (animate && active ? 1 + Math.sin(time * 3) * 0.08 : 1);
      avatar.halo.scaling.setAll(scale);
    }
  });
  engine.runRenderLoop(() => { if (document.visibilityState === 'visible') scene.render(); });
  const resize = () => { engine.resize(); framing.resize(); };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {
    update,
    select(id: string | undefined) { selected = id; },
    focus(id: string) {
      const avatar = avatars.get(id);
      if (avatar) framing.focus(avatar.position);
    },
    reset: framing.reset,
    setProjection: framing.setProjection,
    setAnimations(value: boolean) { animate = value; },
    dispose() { observer.disconnect(); scene.dispose(); engine.dispose(); },
  };
}
