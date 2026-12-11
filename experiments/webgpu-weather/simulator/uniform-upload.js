// Queue.writeBuffer has per-call overhead. Upload one bounding range for a
// uniform group rather than issuing a write for every changed scalar/matrix.
// The CPU buffer already holds the current values of intervening uniforms.
export function coalesceUniformRanges(ranges){
 if(ranges.length<2)return 0;
 let start=Infinity,end=0;const removed=ranges.length-1;
 for(const range of ranges){start=Math.min(start,range.start);end=Math.max(end,range.start+range.count);}
 ranges[0].start=start;ranges[0].count=end-start;ranges.length=1;return removed;
}
export function installUniformUploads(renderer){
 const backend=renderer.backend,original=backend.updateBinding,upload=original.bind(backend),stats={groups:0,writesRemoved:0};
 backend.updateBinding=binding=>{if(binding.isUniformsGroup){stats.groups++;stats.writesRemoved+=coalesceUniformRanges(binding.updateRanges);}return upload(binding);};
 stats.dispose=()=>{backend.updateBinding=original;};return stats;
}
