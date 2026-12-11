import {BasicShadowMap, Object3D} from 'three';

// Scope this to the direct fixed-camera scene pass. The main color pass still
// draws every frame. Fall back for shadow paths whose state we cannot fingerprint.
export function createFixedShadowReuse() {
  let previous = [];
  let current = [];
  let index = 0;
  let changed = true;
  let supported = true;

  function record(value) {
    if (previous[index] !== value) changed = true;
    current[index++] = value;
  }

  function recordMatrix(matrix) {
    const elements = matrix.elements;
    for (let i = 0; i < 16; i++) record(elements[i]);
  }

  return function render(renderer, scene, camera, draw) {
    const shadows = renderer.shadowMap;
    if (!shadows.enabled || !shadows.autoUpdate || shadows.type !== BasicShadowMap || renderer.clippingPlanes.length) {
      previous.length = 0;
      return draw();
    }
    index = 0;
    changed = shadows.needsUpdate;
    supported = true;
    record(camera.layers.mask);
    recordMatrix(camera.matrixWorld);
    recordMatrix(camera.projectionMatrix);
    scene.traverseVisible(object => {
      if (!supported || !object.castShadow || !object.layers.test(camera.layers)) return;
      if (object.isDirectionalLight) {
        const shadow = object.shadow;
        if (!shadow.autoUpdate) { supported = false; return; }
        if (shadow.needsUpdate) changed = true;
        record(object);
        record(shadow);
        record(shadow.map);
        record(shadow.mapSize.x);
        record(shadow.mapSize.y);
        recordMatrix(object.matrixWorld);
        recordMatrix(object.target.matrixWorld);
        recordMatrix(shadow.camera.projectionMatrix);
        return;
      }
      if (!object.isMesh || object.isBatchedMesh || object.isSkinnedMesh ||
          object.morphTargetInfluences || object.morphTexture || object.customDepthMaterial ||
          object.onBeforeShadow !== Object3D.prototype.onBeforeShadow ||
          object.onAfterShadow !== Object3D.prototype.onAfterShadow) {
        supported = false;
        return;
      }
      const {geometry, material} = object;
      if (Array.isArray(material) || material.wireframe || material.clipShadows ||
          material.alphaToCoverage || material.alphaTest > 0 || material.displacementMap) {
        supported = false;
        return;
      }
      const position = geometry.getAttribute('position');
      if (object.isInstancedMesh) {
        record(object.count);
        record(object.instanceMatrix);
        record(object.instanceMatrix.version);
      }
      record(object);
      record(object.frustumCulled);
      recordMatrix(object.matrixWorld);
      record(geometry);
      record(position);
      record(position?.version ?? position?.data?.version);
      record(geometry.index);
      record(geometry.index?.version);
      record(geometry.drawRange.start);
      record(geometry.drawRange.count);
      record(material.visible);
      record(material.side);
      record(material.shadowSide);
    });

    if (!supported) {
      previous.length = 0;
      current.length = 0;
      return draw();
    }
    current.length = index;
    const reuse = !changed && index === previous.length;
    const old = previous;
    previous = current;
    current = old;
    if (!reuse) {
      try {
        return draw();
      } catch (error) {
        previous.length = 0;
        throw error;
      }
    }

    shadows.autoUpdate = false;
    try {
      return draw();
    } finally {
      shadows.autoUpdate = true;
    }
  };
}
