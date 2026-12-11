import {Box3,Vector3,Frustum,Matrix4} from 'three/webgpu';
// Conservative plane bounds: skip captures only when the water rectangle is
// wholly outside the view, retaining coast/edge pixels and the current budget.
export function createWaterCaptureVisibility(bounds,level){
 const box=new Box3(new Vector3(bounds.minX,level-.12,bounds.minZ),new Vector3(bounds.maxX,level+.12,bounds.maxZ)),frustum=new Frustum(),projection=new Matrix4();
 return camera=>{camera.updateMatrixWorld();projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection,camera.coordinateSystem);return frustum.intersectsBox(box);};
}
