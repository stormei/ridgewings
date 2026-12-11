import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function shelterGeometry(building, site, ground) {
  const eastScale = 111320 * Math.cos(site.lat * Math.PI / 180);
  const ring = building.p.map(([lon, lat]) =>
    new THREE.Vector2((lon - site.lon) * eastScale, (site.lat - lat) * 111320));
  const center = ring.reduce((sum, point) => sum.add(point), new THREE.Vector2()).divideScalar(ring.length);
  const canopyHeight = ground + building.h - .12;
  const shape = new THREE.Shape(ring.map(({x, y}) => new THREE.Vector2(x, -y)));
  const canopy = new THREE.ExtrudeGeometry(shape, {depth:.12, bevelEnabled:false});
  canopy.rotateX(-Math.PI/2).translate(0, canopyHeight, 0);
  canopy.clearGroups();
  const pieces = [canopy];
  for (const point of ring) {
    const offset = center.clone().sub(point).setLength(.13);
    const post = new THREE.BoxGeometry(.10, building.h + .10, .10);
    post.translate(point.x + offset.x, ground + (building.h - .34)/2, point.y + offset.y);
    pieces.push(post.toNonIndexed());
    post.dispose();
  }
  for (const [index, mesh] of pieces.entries()) {
    for (const name of Object.keys(mesh.attributes)) {
      if (!['position','normal','uv'].includes(name)) mesh.deleteAttribute(name);
    }
    const n = mesh.attributes.position.count;
    const color = new THREE.Color(index === 0 ? 0x707a80 : 0x5c6265);
    const rgb = new Float32Array(n*3);
    for (let i=0;i<n;i++) color.toArray(rgb,i*3);
    mesh.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    mesh.setAttribute('roofDetail',new THREE.BufferAttribute(new Float32Array(n*3),3));
    mesh.setAttribute('facadeDetail',new THREE.BufferAttribute(new Float32Array(n*4),4));
  }
  const merged=mergeGeometries(pieces);
  for (const mesh of pieces) mesh.dispose();
  return merged;
}
