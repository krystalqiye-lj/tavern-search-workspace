import { separateCoverPaper } from './cover-paper.js';
import { getBackgrounds } from '/scripts/backgrounds.js';
import { getCurrentUserHandle } from '/scripts/user.js';

const context = () => SillyTavern.getContext();
const key = 'lanjiuChatBackgrounds';
const portrait = avatar => avatar && avatar !== 'none' ? '/characters/' + encodeURIComponent(avatar) : '';
const clamp = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(value, max)) : fallback;

function subject() {
    const { characterId, groupId, characters, groups } = context();
    const group = groups.find(item => String(item.id) === String(groupId));
    if (group) {
        const member = group.members?.find(avatar => characters.some(card => card.avatar === avatar));
        const own = group.avatar_url || '';
        const image = /^(?:data:image\/|\/?thumbnail\?|\/?user\/images\/)/i.test(own) ? own : portrait(member);
        return { id: 'group:' + group.id, name: group.name, image, label: '群聊封面' };
    }
    const card = characters[characterId];
    return card ? { id: 'card:' + card.avatar, name: card.name, image: portrait(card.avatar), label: '角色立绘' }
        : { id: 'lobby', name: '当前页面', image: '', label: '角色立绘' };
}

// Generate the server filename from the file contents. The original name is only a UI label.
async function imageExtension(file) {
    const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    const header = String.fromCharCode(...bytes);
    if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
    if (header.startsWith('\xff\xd8\xff')) return 'jpg';
    if (/^GIF8[79]a/.test(header)) return 'gif';
    if (header.startsWith('RIFF') && header.slice(8,12) === 'WEBP') return 'webp';
    if (header.slice(4,8) === 'ftyp' && /avif|avis/.test(header.slice(8))) return 'avif';
    throw new Error('请选择 JPG、PNG、WebP、GIF 或 AVIF 图片。');
}

export function createChatBackdrop({element, action}) {
    const body = document.body;
    const bg = document.getElementById('bg1');
    const imageLayer = element('div','','ts-wall-photo');
    imageLayer.setAttribute('aria-hidden','true');
    bg.append(imageLayer);
    const localKey = id => key + ':' + encodeURIComponent(getCurrentUserHandle()) + ':' + id;
    function saved(id) {
        const settings=context().extensionSettings;
        const remote=settings[key]?.[id] || {};
        // A mobile browser may be closed before the host's debounced save reaches disk.
        try {
            const local=JSON.parse(localStorage.getItem(localKey(id)));
            if (local?.updated > (remote.updated || 0)) {
                (settings[key] ??= {})[id]=local;
                context().saveSettingsDebounced();
                return local;
            }
        } catch { /* Account settings still work if browser storage is unavailable. */ }
        return remote;
    }
    function save(id, patch) {
        const previous=saved(id);
        const all = context().extensionSettings[key] ??= {};
        all[id] = { ...previous, ...patch, updated:Math.max(Date.now(),(previous.updated||0)+1) };
        try { localStorage.setItem(localKey(id),JSON.stringify(all[id])); } catch { /* Use the server copy. */ }
        context().saveSettingsDebounced();
    }

    const panel = element('dialog');
    panel.id = 'ts-wall-settings';
    panel.setAttribute('aria-labelledby','ts-wall-title');
    const header = element('div','','ts-wall-heading');
    const heading = element('h2','聊天背景'); heading.id = 'ts-wall-title';
    const close = action('完成', () => panel.close());
    const launcher = action('聊天背景', () => { if(panel.open)panel.close();else open(); },'ts-wall-launch');
    launcher.title='聊天背景';launcher.setAttribute('aria-label',launcher.title);
    launcher.id = 'ts-wall-launch'; launcher.setAttribute('aria-haspopup','dialog');
    launcher.setAttribute('aria-controls',panel.id); launcher.setAttribute('aria-expanded','false');
    function open() { sync();if(!panel.open)panel.show();launcher.setAttribute('aria-expanded','true'); }
    panel.addEventListener('close', () => launcher.setAttribute('aria-expanded',String(panel.open)));
    document.addEventListener('pointerdown',event=>{
        if(panel.open&&!panel.contains(event.target)&&!launcher.contains(event.target))panel.close();
    },true);
    document.addEventListener('keydown',event=>{
        if(panel.open&&event.key==='Escape'){panel.close();launcher.focus();event.stopPropagation();}
    },true);
    header.append(heading,close);
    const scope = element('p','','ts-wall-scope');
    const controls = element('div','','ts-wall-source');
    const sources = element('select'); sources.setAttribute('aria-label','图片来源');
    const file = element('input'); file.type='file'; file.hidden=true; file.accept='image/jpeg,image/png,image/webp,image/gif,image/avif';
    const upload = action('上传图片', () => file.click());
    controls.append(sources,upload,file);
    const notice = element('p','','ts-wall-notice'); notice.setAttribute('role','status');

    let currentId, desiredUrl, failedImage = false, galleryImage = bg.style.backgroundImage;
    const uploading = new Set();
    function lightKey() { return body.dataset.tsTone === 'night' ? 'nightLight' : 'dayLight'; }
    function slider(label, unit, min, max, prefKey) {
        const row = element('label','','ts-wall-slider');
        const text = element('span',label); const value = element('output'); const input = element('input');
        input.type='range';input.min=min;input.max=max;input.step=1;input.setAttribute('aria-label',label);
        function paint(amount) {
            input.value=amount; value.value=amount+unit;
            input.setAttribute('aria-valuetext',amount+unit);
        }
        input.oninput = () => {
            const amount=input.valueAsNumber;
            paint(amount);
            applyFilters();
            // The host debounces disk writes, including a drag interrupted by navigation.
            save(currentId,{[prefKey()]:amount});
        };
        row.append(text,value,input);panel.append(row);
        return {input,paint};
    }
    panel.append(header,scope,controls);
    const light = slider('背景亮度','%',20,150,lightKey);
    const blur = slider('模糊度','px',0,24,()=>'blur');
    function applyFilters() {
        const filters=[];
        if(light.input.valueAsNumber!==100)filters.push('brightness('+light.input.value+'%)');
        if(blur.input.valueAsNumber!==0)filters.push('blur('+blur.input.value+'px)');
        imageLayer.style.filter=filters.join(' ') || 'none';
        bg.toggleAttribute('data-ts-adjusted',filters.length>0);
    }
    const original=action('还原原图',()=>{
        save(currentId,{[lightKey()]:100,blur:0,...(sources.value==='portrait'?{originalPaper:true}:{})});
        notice.textContent='';
        sync();
    },'ts-wall-original');
    const paperRow=element('label','','ts-wall-paper-choice');
    const paper=element('input');paper.type='checkbox';
    paperRow.hidden=true;paperRow.append(paper,document.createTextNode('保留封面原底色'));
    paper.onchange=()=>{save(currentId,{originalPaper:paper.checked});paintPaper();};
    panel.append(paperRow,original);
    const ink=element('select');
    if(body.dataset.tsLayout){
        const label=element('label','聊天正文字色','ed-ink');
        for(const [value,name] of [['auto','按原图选色'],['light','白字'],['dark','黑字']]){
            const option=element('option',name);option.value=value;ink.append(option);
        }
        ink.onchange=()=>{body.dataset.tsInk=ink.value;save(currentId,{ink:ink.value});};
        label.append(ink);panel.append(label);
    }
    panel.append(notice);body.append(panel);

    // Sample the unfiltered source once. The brightness and blur sliders never recompute text colour.
    function pickInk(image) {
        const sample=document.createElement('canvas');
        sample.width=24;sample.height=24;
        const ctx=sample.getContext('2d',{willReadFrequently:true});
        if(!ctx)return;
        try{
            ctx.drawImage(image,image.naturalWidth*.14,image.naturalHeight*.22,
                image.naturalWidth*.72,image.naturalHeight*.7,0,0,24,24);
            const pixels=ctx.getImageData(0,0,24,24).data,lights=[];
            const linear=v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4;
            for(let i=0;i<pixels.length;i+=4){
                if(pixels[i+3]<128)continue;
                lights.push(.2126*linear(pixels[i])+.7152*linear(pixels[i+1])+.0722*linear(pixels[i+2]));
            }
            if(lights.length){
                lights.sort((a,b)=>a-b);
                body.style.setProperty('--ed-auto-ink',lights[Math.floor(lights.length/2)]<.18?'#fff':'#171717');
            }
        }catch{ /* External gallery sources can still use the manual colour choice. */ }
    }

    let sampledGallery='';
    function sampleGallery(){
        if(!body.dataset.tsLayout || body.dataset.tsView!=='chat' || desiredUrl)return;
        const css=bg.style.backgroundImage;
        if(css===sampledGallery)return;
        sampledGallery=css;body.style.removeProperty('--ed-auto-ink');
        const raw=css.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
        if(!raw)return;
        const url=new URL(raw,location.href);
        if(url.origin!==location.origin)return;
        const image=new Image();
        image.onload=()=>{if(!desiredUrl && bg.style.backgroundImage===css)pickInk(image);};
        image.src=url.href;
    }

    let originalUrl='',cutoutUrl='',loadSequence=0;
    function paintPaper() {
        const adapted=Boolean(cutoutUrl && sources.value==='portrait');
        paperRow.hidden=!adapted;
        paper.checked=adapted && !!saved(currentId).originalPaper;
        const useCutout=adapted && !paper.checked;
        bg.toggleAttribute('data-ts-paper',useCutout);
        const src=useCutout?cutoutUrl:originalUrl;
        if(src)bg.style.setProperty('--ts-wall-image','url('+JSON.stringify(src)+')');
    }
    function releaseImage() {
        if(cutoutUrl)URL.revokeObjectURL(cutoutUrl);
        cutoutUrl='';originalUrl='';paperRow.hidden=true;
        bg.removeAttribute('data-ts-paper');delete bg.dataset.tsWall;bg.style.removeProperty('--ts-wall-image');
    }
    function backgroundImage(url) {
        if (url === desiredUrl){paintPaper();return;}
        desiredUrl=url;failedImage=false;
        const sequence=++loadSequence;
        body.style.removeProperty('--ed-auto-ink');
        releaseImage();sampledGallery='';
        if(!url){sampleGallery();return;}
        const image=new Image();
        image.onload=async()=>{
            if(sequence!==loadSequence)return;
            originalUrl=image.src;
            if(body.dataset.tsLayout)pickInk(image);
            bg.dataset.tsWall=image.naturalHeight>image.naturalWidth?'portrait':'landscape';
            paintPaper();
            if(!body.dataset.tsLayout || sources.value!=='portrait')return;
            try{
                const cutout=await separateCoverPaper(image);
                if(cutout && sequence===loadSequence){
                    cutoutUrl=URL.createObjectURL(cutout);paintPaper();
                }
            }catch{ /* The unmodified portrait stays available. */ }
        };
        image.onerror=()=>{
            if(sequence!==loadSequence)return;
            failedImage=true;
            if (!uploading.has(currentId)) notice.textContent='这张图片读不到，暂时显示酒馆壁纸。可以重新上传。';
        };
        image.src=url;
    }

    function sync() {
        if (body.dataset.tsView !== 'chat') return;
        const owner=subject();
        if (currentId!==owner.id) { if(panel.open)panel.close();notice.textContent='';currentId=owner.id; }
        const prefs=saved(currentId);
        if(body.dataset.tsLayout){
            ink.value=['dark','light'].includes(prefs.ink)?prefs.ink:'auto';
            body.dataset.tsInk=ink.value;
        }
        const mode=prefs.mode || (owner.image?'portrait':'gallery');
        const choices=[[owner.label,'portrait',!owner.image],['酒馆图库','gallery',false]];
        if (prefs.file) choices.push([prefs.name || '已上传的图片','upload',false]);
        sources.replaceChildren(...choices.map(([label,value,disabled])=>{
            const option=element('option',label);option.value=value;option.disabled=disabled;return option;
        }));
        sources.value=mode==='upload'&&prefs.file?'upload':mode==='portrait'&&owner.image?'portrait':'gallery';
        scope.textContent='应用到'+(currentId==='lobby'?'当前页面':'「'+owner.name+'」的聊天');
        const pending=uploading.has(currentId);
        upload.disabled=pending;sources.disabled=pending;
        if (pending) notice.textContent='正在上传图片…';
        backgroundImage(sources.value==='upload'?'/backgrounds/'+encodeURIComponent(prefs.file):sources.value==='portrait'?owner.image:'');
        if (failedImage && !pending) notice.textContent='这张图片读不到，暂时显示酒馆壁纸。可以重新上传。';
        light.paint(clamp(prefs[lightKey()],20,150,100));
        blur.paint(clamp(prefs.blur,0,24,0));
        applyFilters();
    }

    sources.onchange=()=>{save(currentId,{mode:sources.value});notice.textContent='';sync();};
    file.onchange=async()=>{
        const chosen=file.files[0], id=currentId;file.value='';
        if (!chosen || uploading.has(id)) return;
        uploading.add(id);sync();
        let status;
        try {
            const ext=await imageExtension(chosen);
            const preview=new Image(), url=URL.createObjectURL(chosen);
            try { preview.src=url;await preview.decode(); }
            catch { throw new Error('浏览器读不出这张图片，请换一张。'); }
            finally { URL.revokeObjectURL(url); }
            const suffix=crypto.getRandomValues(new Uint32Array(2)).join('-');
            const filename='tavern-'+Date.now()+'-'+suffix+'.'+ext;
            const form=new FormData();form.append('avatar',chosen,filename);
            const response=await fetch('/api/backgrounds/upload',{method:'POST',headers:context().getRequestHeaders({omitContentType:true}),body:form});
            if (!response.ok) throw new Error('图片未上传成功（HTTP '+response.status+'），请重试。');
            if ((await response.text()).trim()!==filename) throw new Error('酒馆没有返回图片文件名，请到图库检查。');
            save(id,{mode:'upload',file:filename,name:chosen.name});
            status='已使用「'+chosen.name+'」。';
            getBackgrounds().catch(()=>{});
        } catch (error) { status=error.message || '图片未上传成功，请重试。'; }
        finally {
            uploading.delete(id);
            if (currentId===id) {notice.textContent=status;sync();}
        }
    };

    // Keep the existing native gallery and its per-chat lock working when used from search.
    new MutationObserver(()=>{
        const next=bg.style.backgroundImage;
        if (next!==galleryImage && body.dataset.tsView==='background') save(subject().id,{mode:'gallery'});
        galleryImage=next;sampleGallery();
    }).observe(bg,{attributes:true,attributeFilter:['style']});
    window.jQuery(document).on('click.lanjiuChatBackdrop','#Backgrounds .bg_example',event=>{
        if(body.dataset.tsView==='background'&&!event.currentTarget.closest('.bg-selection-mode')&&saved(subject().id).mode!=='gallery')
            save(subject().id,{mode:'gallery'});
    });
    const {eventSource,eventTypes}=context();
    eventSource.on(eventTypes.CHARACTER_RENAMED,(oldAvatar,newAvatar)=>{
        const old='card:'+oldAvatar, prefs=saved(old);
        if(Object.keys(prefs).length) {
            save('card:'+newAvatar,prefs);delete context().extensionSettings[key][old];
            try { localStorage.removeItem(localKey(old)); } catch { /* Storage may be disabled. */ }
        }
    });
    eventSource.on(eventTypes.CHARACTER_EDITED,sync);
    eventSource.on(eventTypes.GROUP_UPDATED,sync);
    return {
        mount(intro) { intro.append(launcher);sync(); },
        open,
        leave() { if(panel.open)panel.close();desiredUrl=undefined;++loadSequence;releaseImage(); },
        sync,
    };
}
