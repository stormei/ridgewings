// Loaded only in the isolated performance fixture. Flightline's native
// benchmark owns timing, focus checks, flight controls, and capture.
const url=new URL(location.href);
const step=Number(url.searchParams.get('benchstep'));
const urlNext=i=>{
  const mode=i<10?'off':'on';
  const pair=Math.floor(i/2);
  const candidate=(pair+i%2)%2===1;
  const port=candidate?4317:4316;
  return 'http://127.0.0.1:'+port+'/?location=starmoen&aircraft=as33&flighttest=1&autotest=1&test1080=1&benchdiag='+mode+'&benchstep='+i;
};
if(url.searchParams.has('benchstep')&&Number.isInteger(step)&&step>=0&&step<20){
  const observer=new MutationObserver(()=>{
    const state=document.querySelector('#full-flight-benchmark output')?.textContent;
    if(!state?.includes('Saved locally:'))return;
    observer.disconnect();
    if(step<19&&url.searchParams.get('benchphase')==='matched')location.replace(urlNext(step+1)+'&benchphase=matched');
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true});
}
