import * as THREE from 'three';
import { MaterialPalette } from './materials';

export interface SchoolInteriorCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  maxY: number;
}

export interface DesaSchoolInteriorRig {
  group: THREE.Group;
  cameraOccluders: THREE.Object3D[];
  clickables: THREE.Object3D[];
  animatables: THREE.Object3D[];
  deskPos: THREE.Vector3;
  bookshelfPos: THREE.Vector3;
  teacherPos: THREE.Vector3;
  teacherUnderDeskPos: THREE.Vector3;
  exitPadPos: THREE.Vector3;
  colliders: SchoolInteriorCollider[];
  disposables: Array<{ dispose: () => void }>;
}

function createChalkboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Deep slate-emerald blackboard
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#0a3a2a');
  grad.addColorStop(1, '#072b1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle chalk dust smudge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 97) % 480;
    const y = (i * 53) % 230;
    ctx.fillRect(x, y, 28, 12);
  }

  // Chalk header & vocabulary notes
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SEKOLAH DESA SAPAAN', 256, 44);

  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.lineTo(448, 58);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('1. Polite Greetings: Good morning! · Hello', 44, 98);
  ctx.fillText('2. Manners: Excuse me · Please · Thank you', 44, 134);
  ctx.fillText('3. Study at Desk: Baca · Ketik · Tulis Tangan', 44, 170);

  ctx.fillStyle = '#86efac';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText('— Ibu Guru Ratna (Adab & Bahasa Inggris A1)', 44, 218);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOpenBookTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fefcf3';
  ctx.fillRect(0, 0, 256, 128);
  // Center spine shadow
  ctx.fillStyle = 'rgba(120, 80, 40, 0.22)';
  ctx.fillRect(125, 0, 6, 128);

  // Ruled lines & small illustration block
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  for (let y = 26; y <= 110; y += 14) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(116, y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(140, y);
    ctx.lineTo(242, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Hello', 18, 22);
  ctx.fillText('Thank you', 144, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositeDesk(
  oakMat: THREE.Material,
  darkWoodMat: THREE.Material,
  benchMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const desk = new THREE.Group();

  // Desktop slab + beveled front rim
  const topGeo = new THREE.BoxGeometry(1.72, 0.1, 1.02);
  const rimGeo = new THREE.BoxGeometry(1.76, 0.06, 0.08);
  const apronGeo = new THREE.BoxGeometry(1.5, 0.22, 0.84);
  const legGeo = new THREE.BoxGeometry(0.11, 0.84, 0.11);
  // Attached student bench chair behind desk (+Z local)
  const seatGeo = new THREE.BoxGeometry(1.26, 0.08, 0.48);
  const chairLegGeo = new THREE.BoxGeometry(0.09, 0.48, 0.09);
  const backPostGeo = new THREE.BoxGeometry(0.08, 0.56, 0.08);
  const backRestGeo = new THREE.BoxGeometry(1.24, 0.2, 0.07);
  disposables.push(
    topGeo,
    rimGeo,
    apronGeo,
    legGeo,
    seatGeo,
    chairLegGeo,
    backPostGeo,
    backRestGeo,
  );

  const top = new THREE.Mesh(topGeo, oakMat);
  top.position.set(0, 0.86, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  desk.add(top);

  const rim = new THREE.Mesh(rimGeo, darkWoodMat);
  rim.position.set(0, 0.88, -0.49);
  desk.add(rim);

  const apron = new THREE.Mesh(apronGeo, darkWoodMat);
  apron.position.set(0, 0.72, 0);
  desk.add(apron);

  const legOffsets: Array<[number, number]> = [
    [-0.72, -0.38],
    [0.72, -0.38],
    [-0.72, 0.38],
    [0.72, 0.38],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, darkWoodMat);
    leg.position.set(lx, 0.42, lz);
    leg.castShadow = true;
    desk.add(leg);
  }

  const chairZ = 0.86;
  const seat = new THREE.Mesh(seatGeo, benchMat);
  seat.position.set(0, 0.5, chairZ);
  seat.castShadow = true;
  desk.add(seat);

  const chairLegs: Array<[number, number]> = [
    [-0.52, chairZ - 0.16],
    [0.52, chairZ - 0.16],
    [-0.52, chairZ + 0.16],
    [0.52, chairZ + 0.16],
  ];
  for (const [cx, cz] of chairLegs) {
    const cl = new THREE.Mesh(chairLegGeo, darkWoodMat);
    cl.position.set(cx, 0.24, cz);
    desk.add(cl);
  }
  [-0.52, 0.52].forEach((bx) => {
    const post = new THREE.Mesh(backPostGeo, darkWoodMat);
    post.position.set(bx, 0.78, chairZ + 0.19);
    desk.add(post);
  });
  const backRest = new THREE.Mesh(backRestGeo, benchMat);
  backRest.position.set(0, 0.96, chairZ + 0.19);
  desk.add(backRest);

  return desk;
}

function buildCompositeBookshelf(
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  bookMats: THREE.Material[],
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const shelf = new THREE.Group();
  const sideGeo = new THREE.BoxGeometry(0.14, 2.55, 0.56);
  const backGeo = new THREE.BoxGeometry(2.1, 2.55, 0.08);
  const plankGeo = new THREE.BoxGeometry(1.96, 0.09, 0.52);
  const bookGeo = new THREE.BoxGeometry(0.13, 0.4, 0.34);
  disposables.push(sideGeo, backGeo, plankGeo, bookGeo);

  const leftSide = new THREE.Mesh(sideGeo, darkWoodMat);
  leftSide.position.set(-0.98, 1.275, 0);
  const rightSide = new THREE.Mesh(sideGeo, darkWoodMat);
  rightSide.position.set(0.98, 1.275, 0);
  const back = new THREE.Mesh(backGeo, darkWoodMat);
  back.position.set(0, 1.275, -0.25);
  shelf.add(leftSide, rightSide, back);

  const shelfLevels = [0.22, 0.88, 1.54, 2.2, 2.5];
  for (const sy of shelfLevels) {
    const plank = new THREE.Mesh(plankGeo, woodMat);
    plank.position.set(0, sy, 0);
    plank.castShadow = true;
    shelf.add(plank);
  }

  for (let row = 0; row < 3; row++) {
    const baseY = shelfLevels[row] + 0.25;
    for (let col = 0; col < 9; col++) {
      const bm = bookMats[(row * 5 + col) % bookMats.length];
      const b = new THREE.Mesh(bookGeo, bm);
      b.position.set(-0.74 + col * 0.18, baseY, 0.02);
      b.rotation.z = col === 8 ? 0.18 : 0;
      shelf.add(b);
    }
  }
  return shelf;
}

export function createDesaSchoolInteriorEnvironment(
  palette: MaterialPalette,
): DesaSchoolInteriorRig {
  const group = new THREE.Group();
  const cameraOccluders: THREE.Object3D[] = [];
  const clickables: THREE.Object3D[] = [];
  const animatables: THREE.Object3D[] = [];
  const colliders: SchoolInteriorCollider[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const floorMat = palette.getPixelMat('oak_plank');
  const spruceMat = palette.getPixelMat('spruce_plank');
  const oakMat = palette.getMat(0xb88046, 'matte');
  const darkWoodMat = palette.getMat(0x5c3a1e, 'matte');
  const wallCreamMat = palette.getMat(0xfef3c7, 'matte');
  const wainscotMat = palette.getMat(0x8c5930, 'matte');
  const rugMat = palette.getMat(0x0f766e, 'matte');
  const rugBorderMat = palette.getMat(0xf59e0b, 'matte');
  const paperMat = palette.getMat(0xfefcf3, 'matte');
  const blotterMat = palette.getMat(0x065f46, 'matte');
  const goldMat = palette.getMat(0xfacc15, 'metal');
  const brassMat = palette.getMat(0xd97706, 'metal');
  const windowGlowMat = palette.createSurfaceMat({
    color: 0xe0f2fe,
    emissive: 0xfde68a,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const lanternGlowMat = palette.createSurfaceMat({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.05,
    roughness: 0.25,
  });
  const chalkboardTex = createChalkboardTexture();
  const openBookTex = createOpenBookTexture();
  const chalkboardMat = palette.createSurfaceMat({
    map: chalkboardTex,
    roughness: 0.85,
  });
  const openBookPageMat = palette.createSurfaceMat({
    map: openBookTex,
    roughness: 0.8,
  });
  const bookMats = [
    palette.getMat(0x2563eb, 'matte'),
    palette.getMat(0x059669, 'matte'),
    palette.getMat(0xd97706, 'matte'),
    palette.getMat(0xdc2626, 'matte'),
    palette.getMat(0x7c3aed, 'matte'),
  ];
  disposables.push(chalkboardTex, openBookTex, chalkboardMat, openBookPageMat);

  // 1. Floor & Woven Study Rug
  const floorGeo = new THREE.BoxGeometry(15.2, 0.3, 16.0);
  const rugOuterGeo = new THREE.BoxGeometry(6.8, 0.04, 6.2);
  const rugInnerGeo = new THREE.BoxGeometry(6.2, 0.05, 5.6);
  disposables.push(floorGeo, rugOuterGeo, rugInnerGeo);

  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(0, -0.15, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const rugOuter = new THREE.Mesh(rugOuterGeo, rugBorderMat);
  rugOuter.position.set(0, 0.02, -1.6);
  const rugInner = new THREE.Mesh(rugInnerGeo, rugMat);
  rugInner.position.set(0, 0.028, -1.6);
  rugInner.receiveShadow = true;
  group.add(rugOuter, rugInner);

  // 2. Perimeter Classroom Walls (leaving open top above y=4.6 for unobstructed third-person camera)
  const addWall = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    isOccluder = false,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (isOccluder) cameraOccluders.push(mesh);
    return mesh;
  };

  // North front wall behind chalkboard
  addWall(14.8, 4.6, 0.4, 0, 2.3, -7.2, wallCreamMat, true);
  addWall(14.8, 1.15, 0.44, 0, 0.575, -7.18, wainscotMat, false);
  // West & East walls
  addWall(0.4, 4.6, 14.8, -7.2, 2.3, 0, wallCreamMat, true);
  addWall(0.44, 1.15, 14.8, -7.18, 0.575, 0, wainscotMat, false);
  addWall(0.4, 4.6, 14.8, 7.2, 2.3, 0, wallCreamMat, true);
  addWall(0.44, 1.15, 14.8, 7.18, 0.575, 0, wainscotMat, false);
  // South back wall flanking the doorway (leaving 2.6m central door open)
  addWall(5.9, 4.6, 0.4, -4.45, 2.3, 7.2, wallCreamMat, true);
  addWall(5.9, 4.6, 0.4, 4.45, 2.3, 7.2, wallCreamMat, true);
  addWall(3.2, 1.4, 0.42, 0, 3.9, 7.2, wallCreamMat, true);

  // Corner & mid timber beams
  [
    [-7.0, -7.0],
    [7.0, -7.0],
    [-7.0, 7.0],
    [7.0, 7.0],
    [-7.0, 0],
    [7.0, 0],
  ].forEach(([bx, bz]) => {
    addWall(0.36, 4.75, 0.36, bx, 2.375, bz, darkWoodMat, false);
  });

  // 3. Sunlit Windows & Warm Brass Ceiling Lanterns
  [-3.8, 3.2].forEach((wz) => {
    [-6.98, 6.98].forEach((wx) => {
      addWall(0.12, 1.85, 2.0, wx, 2.55, wz, darkWoodMat, false);
      addWall(0.16, 1.55, 1.72, wx, 2.55, wz, windowGlowMat, false);
    });
  });

  [
    [-2.8, -2.5],
    [2.8, -2.5],
    [0, 2.6],
  ].forEach(([lx, lz]) => {
    addWall(0.12, 0.65, 0.12, lx, 4.35, lz, darkWoodMat, false);
    const lamp = addWall(0.48, 0.48, 0.48, lx, 3.9, lz, lanternGlowMat, false);
    lamp.userData.animKind = 'bob';
    lamp.userData.baseY = 3.9;
    lamp.userData.phase = lx + lz;
    animatables.push(lamp);
  });

  // 4. Front Emerald Chalkboard + Chalk Tray
  addWall(6.8, 2.35, 0.16, 0, 2.6, -6.95, darkWoodMat, false);
  addWall(6.45, 2.05, 0.18, 0, 2.6, -6.92, chalkboardMat, false);
  addWall(6.6, 0.14, 0.32, 0, 1.48, -6.82, oakMat, false);
  // Chalk sticks on tray
  addWall(0.28, 0.08, 0.08, -1.2, 1.59, -6.78, paperMat, false);
  addWall(0.28, 0.08, 0.08, -0.75, 1.59, -6.78, goldMat, false);
  addWall(0.42, 0.1, 0.16, 1.1, 1.6, -6.78, darkWoodMat, false);

  // 5. Ibu Guru Ratna's Teacher Desk (front-left, open underneath so teacher can hide under desk)
  const teacherPos = new THREE.Vector3(-2.0, 0, -4.4);
  const teacherUnderDeskPos = new THREE.Vector3(-2.45, 0, -5.06);
  const teacherDesk = new THREE.Group();
  teacherDesk.position.set(-2.45, 0, -5.2);
  const tdTopGeo = new THREE.BoxGeometry(2.15, 0.12, 1.08);
  const tdApronGeo = new THREE.BoxGeometry(1.94, 0.2, 0.9);
  const tdBackPanelGeo = new THREE.BoxGeometry(1.76, 0.56, 0.06);
  const tdLegGeo = new THREE.BoxGeometry(0.12, 0.88, 0.12);
  const tdBook1Geo = new THREE.BoxGeometry(0.44, 0.1, 0.56);
  const tdBellGeo = new THREE.CylinderGeometry(0.08, 0.13, 0.16, 10);
  disposables.push(tdTopGeo, tdApronGeo, tdBackPanelGeo, tdLegGeo, tdBook1Geo, tdBellGeo);

  const tdTop = new THREE.Mesh(tdTopGeo, oakMat);
  tdTop.position.set(0, 0.92, 0);
  tdTop.castShadow = true;
  tdTop.receiveShadow = true;
  const tdApron = new THREE.Mesh(tdApronGeo, darkWoodMat);
  tdApron.position.set(0, 0.78, 0);
  tdApron.castShadow = true;
  const tdBackPanel = new THREE.Mesh(tdBackPanelGeo, darkWoodMat);
  tdBackPanel.position.set(0, 0.46, -0.42);
  tdBackPanel.castShadow = true;
  teacherDesk.add(tdTop, tdApron, tdBackPanel);

  const tdLegCoords: Array<[number, number]> = [
    [-0.92, -0.4],
    [0.92, -0.4],
    [-0.92, 0.4],
    [0.92, 0.4],
  ];
  for (const [lx, lz] of tdLegCoords) {
    const leg = new THREE.Mesh(tdLegGeo, darkWoodMat);
    leg.position.set(lx, 0.44, lz);
    leg.castShadow = true;
    teacherDesk.add(leg);
  }

  const tdBook1 = new THREE.Mesh(tdBook1Geo, bookMats[1]);
  tdBook1.position.set(0.55, 1.03, 0.1);
  const tdBell = new THREE.Mesh(tdBellGeo, goldMat);
  tdBell.position.set(-0.62, 1.05, 0.15);
  teacherDesk.add(tdBook1, tdBell);
  teacherDesk.traverse((child) => {
    child.userData.schoolTeacherInside = true;
  });
  group.add(teacherDesk);
  clickables.push(teacherDesk);
  colliders.push({ x: -2.45, z: -5.2, halfW: 1.12, halfD: 0.6, maxY: 1.3 });

  // 6. Hero's Active Study Desk (center, facing chalkboard!) with 3D Books, Sheets, Notebook & Pencil
  const deskPos = new THREE.Vector3(0, 0, -0.6);
  const heroDesk = buildCompositeDesk(oakMat, darkWoodMat, spruceMat, disposables);
  heroDesk.position.copy(deskPos);
  heroDesk.userData.schoolDesk = true;

  // Emerald felt writing mat
  const blotterGeo = new THREE.BoxGeometry(1.22, 0.02, 0.68);
  disposables.push(blotterGeo);
  const blotter = new THREE.Mesh(blotterGeo, blotterMat);
  blotter.position.set(0, 0.92, 0.02);
  blotter.userData.schoolDesk = true;
  heroDesk.add(blotter);

  // Open 3D Textbook on left-center of desk
  const openCoverGeo = new THREE.BoxGeometry(0.54, 0.03, 0.38);
  const leftPageGeo = new THREE.BoxGeometry(0.24, 0.04, 0.34);
  const rightPageGeo = new THREE.BoxGeometry(0.24, 0.04, 0.34);
  disposables.push(openCoverGeo, leftPageGeo, rightPageGeo);
  const openCover = new THREE.Mesh(openCoverGeo, bookMats[0]);
  openCover.position.set(-0.34, 0.945, -0.02);
  openCover.rotation.y = 0.08;
  const leftPage = new THREE.Mesh(leftPageGeo, openBookPageMat);
  leftPage.position.set(-0.46, 0.965, -0.02);
  leftPage.rotation.y = 0.08;
  leftPage.rotation.z = -0.08;
  const rightPage = new THREE.Mesh(rightPageGeo, openBookPageMat);
  rightPage.position.set(-0.22, 0.965, -0.02);
  rightPage.rotation.y = 0.08;
  rightPage.rotation.z = 0.08;
  openCover.userData.schoolDesk = true;
  leftPage.userData.schoolDesk = true;
  rightPage.userData.schoolDesk = true;
  heroDesk.add(openCover, leftPage, rightPage);

  // Loose Reading Sheets stacked slightly fanned on center-right
  const sheetGeo = new THREE.BoxGeometry(0.32, 0.015, 0.42);
  disposables.push(sheetGeo);
  for (let s = 0; s < 3; s++) {
    const sheet = new THREE.Mesh(sheetGeo, paperMat);
    sheet.position.set(0.22 + s * 0.03, 0.935 + s * 0.016, 0.02);
    sheet.rotation.y = -0.18 + s * 0.14;
    sheet.userData.schoolDesk = true;
    heroDesk.add(sheet);
  }

  // Yellow pencil & inkwell beside papers
  const pencilGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6);
  const inkwellGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.09, 8);
  disposables.push(pencilGeo, inkwellGeo);
  const pencil = new THREE.Mesh(pencilGeo, goldMat);
  pencil.rotation.z = Math.PI / 2;
  pencil.rotation.y = 0.42;
  pencil.position.set(0.5, 0.95, 0.22);
  const inkwell = new THREE.Mesh(inkwellGeo, bookMats[4]);
  inkwell.position.set(0.56, 0.975, -0.18);
  heroDesk.add(pencil, inkwell);

  // Floating golden study beacon above Hero's desk
  const deskBeaconGeo = new THREE.OctahedronGeometry(0.24, 0);
  disposables.push(deskBeaconGeo);
  const deskBeacon = new THREE.Mesh(deskBeaconGeo, goldMat);
  deskBeacon.position.set(0, 1.85, 0);
  deskBeacon.userData.animKind = 'bob';
  deskBeacon.userData.baseY = 1.85;
  deskBeacon.userData.phase = 0;
  deskBeacon.userData.schoolDesk = true;
  animatables.push(deskBeacon);
  heroDesk.add(deskBeacon);

  group.add(heroDesk);
  clickables.push(heroDesk);
  colliders.push({ x: deskPos.x, z: deskPos.z + 0.32, halfW: 0.9, halfD: 0.92, maxY: 1.2 });

  // Secondary classmate desks
  const extraDeskCoords: Array<[number, number]> = [
    [-3.4, -0.4],
    [3.4, -0.4],
    [3.4, -3.1],
  ];
  extraDeskCoords.forEach(([dx, dz], idx) => {
    const d = buildCompositeDesk(oakMat, darkWoodMat, spruceMat, disposables);
    d.position.set(dx, 0, dz);
    const closedBook = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.07, 0.44),
      bookMats[(idx + 2) % bookMats.length],
    );
    closedBook.position.set(-0.2, 0.945, 0);
    closedBook.rotation.y = 0.2;
    const spareSheet = new THREE.Mesh(sheetGeo, paperMat);
    spareSheet.position.set(0.25, 0.925, 0.04);
    disposables.push(closedBook.geometry);
    d.add(closedBook, spareSheet);
    group.add(d);
    colliders.push({ x: dx, z: dz + 0.32, halfW: 0.9, halfD: 0.92, maxY: 1.2 });
  });

  // 7. Two Wooden Bookshelves along side walls
  const bookshelfPos = new THREE.Vector3(-6.1, 0, -2.5);
  const leftShelf = buildCompositeBookshelf(oakMat, darkWoodMat, bookMats, disposables);
  leftShelf.position.copy(bookshelfPos);
  leftShelf.rotation.y = Math.PI / 2;
  leftShelf.userData.schoolBookshelf = true;
  leftShelf.traverse((child) => {
    child.userData.schoolBookshelf = true;
  });
  group.add(leftShelf);
  clickables.push(leftShelf);
  colliders.push({ x: bookshelfPos.x, z: bookshelfPos.z, halfW: 0.42, halfD: 1.15, maxY: 2.6 });

  const rightShelf = buildCompositeBookshelf(oakMat, darkWoodMat, bookMats, disposables);
  rightShelf.position.set(6.1, 0, -2.5);
  rightShelf.rotation.y = -Math.PI / 2;
  rightShelf.userData.schoolBookshelf = true;
  rightShelf.traverse((child) => {
    child.userData.schoolBookshelf = true;
  });
  group.add(rightShelf);
  clickables.push(rightShelf);
  colliders.push({ x: 6.1, z: -2.5, halfW: 0.42, halfD: 1.15, maxY: 2.6 });

  // 8. Back Exit Doorway & Glowing Threshold Mat
  const exitPadPos = new THREE.Vector3(0, 0, 6.2);
  const exitGroup = new THREE.Group();
  exitGroup.position.set(0, 0, 7.05);
  exitGroup.userData.schoolExit = true;

  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.36), darkWoodMat);
  frameLeft.position.set(-1.35, 1.6, 0);
  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.36), darkWoodMat);
  frameRight.position.set(1.35, 1.6, 0);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.28, 0.38), darkWoodMat);
  frameTop.position.set(0, 3.15, 0);
  // Partially swung-open oak door leaf inviting exit back to Desa Sapaan
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.95, 0.16), spruceMat);
  doorLeaf.position.set(-1.25, 1.48, -0.82);
  doorLeaf.rotation.y = 1.28;
  const doorKnob = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.24), brassMat);
  doorKnob.position.set(-0.92, 1.38, -1.68);

  const exitMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.04, 1.3),
    palette.createSurfaceMat({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    }),
  );
  exitMat.position.set(0, 0.02, -0.85);
  disposables.push(
    frameLeft.geometry,
    frameRight.geometry,
    frameTop.geometry,
    doorLeaf.geometry,
    doorKnob.geometry,
    exitMat.geometry,
    exitMat.material as THREE.Material,
  );

  exitGroup.add(frameLeft, frameRight, frameTop, doorLeaf, doorKnob, exitMat);
  exitGroup.traverse((child) => {
    child.userData.schoolExit = true;
  });
  group.add(exitGroup);
  clickables.push(exitGroup);

  // Room boundary walls colliders
  colliders.push(
    { x: 0, z: -7.2, halfW: 7.4, halfD: 0.3, maxY: 4.8 },
    { x: -7.2, z: 0, halfW: 0.3, halfD: 7.4, maxY: 4.8 },
    { x: 7.2, z: 0, halfW: 0.3, halfD: 7.4, maxY: 4.8 },
    { x: -4.45, z: 7.2, halfW: 2.95, halfD: 0.3, maxY: 4.8 },
    { x: 4.45, z: 7.2, halfW: 2.95, halfD: 0.3, maxY: 4.8 },
  );

  return {
    group,
    cameraOccluders,
    clickables,
    animatables,
    deskPos,
    bookshelfPos,
    teacherPos,
    teacherUnderDeskPos,
    exitPadPos,
    colliders,
    disposables,
  };
}
