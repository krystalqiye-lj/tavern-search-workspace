// Only clear a nearly uniform, pale margin connected to the outside of an illustrated cover.
export async function separateCoverPaper(image) {
    const w=image.naturalWidth, h=image.naturalHeight;
    if (!w || !h || w*h>8000000) return null;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=40;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return null;
    ctx.drawImage(image,0,0,40,40);
    const sample=ctx.getImageData(0,0,40,40).data;
    const edges=[];
    for(let x=0;x<40;x++)edges.push(x,39*40+x);
    for(let y=1;y<39;y++)edges.push(y*40,y*40+39);
    const paper=[0,1,2].map(c=>edges.map(p=>sample[p*4+c]).sort((a,b)=>a-b)[edges.length>>1]);
    if(Math.min(...paper)<218 || Math.max(...paper)-Math.min(...paper)>36)return null;
    const near=(pixels,i,delta)=>pixels[i+3]>240 && Math.abs(pixels[i]-paper[0])<=delta && Math.abs(pixels[i+1]-paper[1])<=delta && Math.abs(pixels[i+2]-paper[2])<=delta;
    if(edges.filter(p=>near(sample,p*4,9)).length<edges.length*.94)return null;
    let matching=0;
    for(let p=0;p<sample.length;p+=4)if(near(sample,p,9))matching++;
    if(matching<1600*.64 || matching===1600)return null;
    canvas.width=w;canvas.height=h;ctx.drawImage(image,0,0);
    const frame=ctx.getImageData(0,0,w,h),pixels=frame.data,queue=new Uint32Array(w*h);
    let head=0,tail=0;
    function visit(p){
        if(near(pixels,p*4,13)){pixels[p*4+3]=0;queue[tail++]=p;}
    }
    for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
    for(let y=1;y<h-1;y++){visit(y*w);visit(y*w+w-1);}
    while(head<tail){
        const p=queue[head++],x=p%w;
        if(x)visit(p-1);if(x<w-1)visit(p+1);
        if(p>=w)visit(p-w);if(p+w<w*h)visit(p+w);
    }
    if(tail<w*h*.60)return null;
    ctx.putImageData(frame,0,0);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}
