import {BasicShadowMap, Object3D} from 'three';

// Scope this to the direct fixed-camera scene pass. The main color pass still
// draws every frame. Fall back for shadow paths whose state we cannot fingerprint.
export function createFixedShadowReuse() {
  let previous = [];
  let current = [];
  let index = 0;
  let changed = true;
  let supported = true;

  function record(...values) {
    for (const value of values) {
      if (previous[index] !== value) changed = true;
      current[index++] = value;
    }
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
    record(camera.layers.mask, ...camera.matrixWorld.elements, ...camera.projectionMatrix.elements);
    scene.traverseVisible(object => {
      if (!supported || !object.castShadow || !object.layers.test(camera.layers)) return;
      if (object.isDirectionalLight) {
        const shadow = object.shadow;
        if (!shadow.autoUpdate) { supported = false; return; }
        if (shadow.needsUpdate) changed = true;
        record(object, shadow, shadow.map, shadow.mapSize.x, shadow.mapSize.y,
          ...object.matrixWorld.elements, ...object.target.matrixWorld.elements,
          ...shadow.camera.projectionMatrix.elements);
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
        record(object.count, object.instanceMatrix, object.instanceMatrix.version);
      }
      record(object, object.frustumCulled, ...object.matrixWorld.elements, geometry, position,
        position?.version ?? position?.data?.version, geometry.index, geometry.index?.version,
        geometry.drawRange.start, geometry.drawRange.count, material.visible, material.side, material.shadowSide);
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
