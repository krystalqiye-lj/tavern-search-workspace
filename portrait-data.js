import {sha256} from '/lib.js';

export const pngSignature=[137,80,78,71,13,10,26,10];
function* chunks(bytes) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for(let offset=8;offset+12<=bytes.length;){
        const length=view.getUint32(offset),end=offset+12+length;
        if(end>bytes.length)throw Error('图片文件不完整。');
        const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
        yield {type,data:bytes.subarray(offset+8,end-4)};
        if(type==='IEND')return;
        offset=end;
    }
    throw Error('图片文件不完整。');
}
export function cardText(bytes){
    const utf8=new TextDecoder(),ascii=new TextDecoder('ascii');let legacy;
    for(const {type,data} of chunks(bytes)){
        if(type!=='tEXt')continue;
        const split=data.indexOf(0);
        const key=ascii.decode(data.subarray(0,split)).toLowerCase();
        if(key!=='chara'&&key!=='ccv3')continue;
        const decode=()=>JSON.parse(utf8.decode(Uint8Array.from(atob(ascii.decode(data.subarray(split+1))),c=>c.charCodeAt(0))));
        if(key==='ccv3')return decode();
        legacy=decode;
    }
    if(legacy)return legacy();
    throw Error('图片里没有角色资料。');
}
export function pictureDigest(bytes){
    const hash=sha256.create();
    for(const {type,data} of chunks(bytes)){
        if(['IHDR','PLTE','tRNS','IDAT'].includes(type))hash.update(data);
    }
    return hash.hex();
}
