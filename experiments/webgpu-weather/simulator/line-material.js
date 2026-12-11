import {Line2NodeMaterial,Vector2} from 'three/webgpu';
// Native wide lines derive resolution from the active viewport. Keep the
// original replay UI's resize handle while letting that native path size them.
export class NativeLineMaterial extends Line2NodeMaterial{
 constructor(parameters){super(parameters);this.resolution=new Vector2();}
}
