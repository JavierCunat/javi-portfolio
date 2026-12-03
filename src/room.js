import * as THREE from 'three';

/**
 * buildRoom(opts) — a diorama-style room: floor + (optionally) back wall + two side walls,
 * open toward the viewer (+z) and open at the top. Returns a THREE.Group.
 *
 * The room is built from plain geometry (no external assets needed). Detailed
 * props — desk, chair, lamp, posters — are better brought in as GLB models and
 * added on top of this shell.
 */
export function buildRoom({
  width = 14,
  depth = 11,
  height = 11,
  floorY = -3.1,
  walls = true,
} = {}) {
  const room = new THREE.Group();
  room.name = 'room';

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x5b46d8, roughness: 0.95, metalness: 0,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xb89b73, roughness: 0.85, metalness: 0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xefeaff, roughness: 0.6, metalness: 0,
  });

  const hw = width / 2;
  const hd = depth / 2;

  // ---- Floor ----
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  room.add(floor);

  if (!walls) return room;   // just the floor

  // ---- Walls (PlaneGeometry's normal faces +z by default) ----
  function wall(w, h, x, z, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, floorY + h / 2, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    room.add(m);
  }
  wall(width, height, 0, -hd, 0);              // back  — faces +z
  wall(depth, height, -hw, 0, Math.PI / 2);    // left  — faces +x
  wall(depth, height, hw, 0, -Math.PI / 2);    // right — faces -x

  // ---- Baseboards (thin trim where wall meets floor) ----
  const bbH = 0.18;
  const bbT = 0.04;
  function baseboard(len, x, z, rotY) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, bbH, bbT), trimMat);
    m.position.set(x, floorY + bbH / 2, z);
    m.rotation.y = rotY;
    room.add(m);
  }
  baseboard(width, 0, -hd + bbT / 2, 0);
  baseboard(depth, -hw + bbT / 2, 0, Math.PI / 2);
  baseboard(depth, hw - bbT / 2, 0, -Math.PI / 2);

  return room;
}

/**
 * buildDesk(opts) — a plain wooden desk whose top surface sits at `topY`,
 * which is where the Mac model's feet are placed. Returns a THREE.Group.
 */
export function buildDesk({
  width = 6.4,
  depth = 3.4,
  topY = -0.5,
  floorY = -3.1,
  z = 0.35,
} = {}) {
  const desk = new THREE.Group();
  desk.name = 'desk';

  const wood = new THREE.MeshStandardMaterial({
    color: 0xd9b98a, roughness: 0.7, metalness: 0,
  });
  const thick = 0.14;

  const top = new THREE.Mesh(new THREE.BoxGeometry(width, thick, depth), wood);
  top.position.set(0, topY - thick / 2, z);
  top.castShadow = true;
  top.receiveShadow = true;
  desk.add(top);

  const legH = topY - thick - floorY;
  const legT = 0.16;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(legT, legH, legT), wood);
      leg.position.set(
        sx * (width / 2 - 0.3),
        floorY + legH / 2,
        z + sz * (depth / 2 - 0.3)
      );
      leg.castShadow = true;
      desk.add(leg);
    }
  }
  return desk;
}
