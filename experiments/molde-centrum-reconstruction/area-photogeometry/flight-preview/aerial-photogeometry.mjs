import * as THREE from 'three';

const assetRoot = '/molde-flight-survey/';
const activationAglM = 150;
const returnToStockAglM = 115;

async function fetchAsset(name) {
  const response = await fetch(assetRoot + name);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response;
}

export async function createAerialPhotogeometry({scene, canvas, renderer, airport}) {
  let map;
  try {
    const [manifest, heightBytes] = await Promise.all([
      fetchAsset('manifest.json').then(response => response.json()),
      fetchAsset('heights.i16').then(response => response.arrayBuffer()),
    ]);
    const {width, depth, cols, rows, origin, eastStep, southStep, launch} = manifest;
    if (cols * rows * 2 !== heightBytes.byteLength) throw new Error('Unexpected heightfield size');
    map = await new THREE.TextureLoader().loadAsync(assetRoot + 'atlas.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const world = (u, v) => new THREE.Vector3(
      origin[0] + eastStep[0] * u + southStep[0] * v, 0,
      origin[1] + eastStep[1] * u + southStep[1] * v,
    );
    const geometry = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
    const {position} = geometry.attributes;
    const heights = new DataView(heightBytes);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        const point = world(col * 3, row * 3);
        position.setXYZ(i, point.x, heights.getInt16(i * 2, true) / 100 - airport.elevationM, point.z);
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    const surface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map, alphaTest: 0.45}));
    surface.name = 'Molde waterfront aerial survey';
    surface.visible = false;
    const displaced = new THREE.Group();
    scene.add(surface, displaced);

    // Clip the intersection of the four inward half-spaces only while the survey is visible.
    const corners = [world(0, 0), world(width, 0), world(width, depth), world(0, depth)];
    const planes = corners.map((start, i) => {
      const end = corners[(i + 1) % corners.length];
      const outward = new THREE.Vector3(end.z - start.z, 0, start.x - end.x).normalize();
      return new THREE.Plane().setFromNormalAndCoplanarPoint(outward, start);
    });
    const constants = planes.map(plane => plane.constant);
    const taggedMaterials = new WeakSet();
    renderer.localClippingEnabled = true;
    const clipMaterial = material => {
      if (!material || taggedMaterials.has(material) || material.clippingPlanes?.length) return;
      material.clippingPlanes = planes;
      material.clipIntersection = true;
      material.needsUpdate = true;
      taggedMaterials.add(material);
    };
    let active = false;
    let nextScan = 0;
    function setActive(value) {
      active = value;
      surface.visible = value;
      planes.forEach((plane, i) => { plane.constant = value ? constants[i] : 1e6; });
      canvas.dataset.moldePhotogeometry = value ? 'survey' : 'stock-low-or-distant';
    }
    setActive(false);

    return {
      displaced,
      clipMaterial,
      launch: {x: launch[0], z: launch[1]},
      update(eye, groundY, now) {
        const close = Math.hypot(eye.x - origin[0], eye.z - origin[1]) < 8000;
        const above = eye.y - Math.max(groundY ?? 0, 0);
        const show = close && above >= (active ? returnToStockAglM : activationAglM);
        if (show !== active) {
          setActive(show);
          nextScan = 0;
        }
        if (now >= nextScan) {
          displaced.traverse(object => {
            if (Array.isArray(object.material)) object.material.forEach(clipMaterial);
            else clipMaterial(object.material);
          });
          nextScan = now + 500;
        }
      },
      dispose() {
        surface.removeFromParent();
        geometry.dispose();
        surface.material.dispose();
        map.dispose();
        setActive(false);
      },
    };
  } catch (error) {
    map?.dispose();
    canvas.dataset.moldePhotogeometry = 'unavailable';
    console.warn('Molde waterfront survey is unavailable. Using standard scenery.', error);
    return null;
  }
}
