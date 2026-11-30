// Some character scripts mount controls directly on <html> or <body>, outside the native chat.
const context=()=>SillyTavern.getContext();
function scriptWidgets(card){
    const roots=new Set(),ids=new Set();
    function visit(items){
        if(!Array.isArray(items))return;
        for(const item of items){
            if(!item || typeof item!=='object')continue;
            if(item.id)ids.add(item.id);
            if(item.scripts)visit(item.scripts);
            if(typeof item.content!=='string')continue;
            // Identify names the script assigns to its own elements, including named root constants.
            const definitions=/\b(?:className|id|[\w$]*(?:ROOT|HOST|ORB|MODAL|WIDGET|BUTTON|PANEL|OVERLAY|CONTAINER)[\w$]*_ID)\s*=\s*["'`]([\w:-][\w: -]{2,140})["'`]|\b(?:id|class)\s*=\s*["']([\w:-][\w: -]{2,140})["']/gi;
            for(const m of item.content.matchAll(definitions))for(const n of (m[1]||m[2]).split(/\s+/))if(n.length>=4)roots.add(n);
        }
    }
    const scripts=card.data?.extensions?.tavern_helper?.scripts;visit(scripts);
    return {scripts,roots,ids};
}
export function trackCharacterWidgets(){
    const known=new Map(),owned=new Map(),watching=new Map(),native=new WeakSet();
    const direct=el=>el.parentElement===document.body||el.parentElement===document.documentElement;
    const eligible=el=>el instanceof Element && !['HEAD','BODY','STYLE','SCRIPT','LINK','META','BASE','NOSCRIPT','TEMPLATE'].includes(el.tagName);
    // Native roots already present on startup are outside character ownership unless strongly identified.
    for(const el of document.body.children)if(el.id)native.add(el);
    const sharedClasses=new Set([...document.querySelectorAll('#top-settings-holder [class], #message_template [class], #send_form [class]')].flatMap(el=>[...el.classList]));
    let active=null;
    function match(el,index){
        const marker=el.getAttribute('script_id')||el.getAttribute('data-script-id');
        if(marker && index.ids.has(marker))return true;
        if(el.id && index.roots.has(el.id))return true;
        return [...el.classList].some(cls=>cls.includes('-') && !sharedClasses.has(cls) && index.roots.has(cls));
    }
    function apply(el,info){
        const hide=document.body.dataset.tsView!=='chat'||info.owner!==active;
        if(hide===el.hasAttribute('data-ts-card-hidden'))return;
        if(hide){
            info.wasInert=el.inert;el.inert=true;el.setAttribute('data-ts-card-hidden','');
            if(el.style.getPropertyPriority('display')==='important' && el.style.display!=='none'){
                info.inlineDisplay=el.style.display;el.style.setProperty('display','none','important');
            }
            if(el.matches('dialog[open]'))el.close();
        }else{
            el.removeAttribute('data-ts-card-hidden');if(!info.wasInert)el.inert=false;
            if(info.inlineDisplay && el.style.display==='none')el.style.setProperty('display',info.inlineDisplay,'important');
            delete info.inlineDisplay;
        }
    }
    function classify(el){
        if(!eligible(el)||!direct(el)||owned.has(el)||el.id==='ts-app')return;
        const candidates=active && known.has(active)?[active,...[...known.keys()].filter(k=>k!==active)]:[...known.keys()];
        for(const avatar of candidates){
            const idx=known.get(avatar);
            if(!match(el,idx))continue;
            if(native.has(el) && !el.hasAttribute('script_id') && !el.hasAttribute('data-script-id') &&
                !(el.id && /[-_]/.test(el.id) && idx.roots.has(el.id)))continue;
            const info={owner:avatar};owned.set(el,info);apply(el,info);
            watching.get(el)?.disconnect();watching.delete(el);break;
        }
    }
    function observe(el){
        if(!eligible(el)||!direct(el))return;
        classify(el);
        if(owned.has(el)||watching.has(el)||native.has(el))return;
        const obs=new MutationObserver(()=>classify(el));
        obs.observe(el,{attributes:true,attributeFilter:['class','id','script_id','data-script-id']});watching.set(el,obs);
    }
    const observer=new MutationObserver(records=>{
        for(const record of records){
            for(const el of record.removedNodes){
                if(direct(el))continue;
                watching.get(el)?.disconnect();watching.delete(el);
                const info=owned.get(el);if(info){
                    if(el.hasAttribute('data-ts-card-hidden')){
                        el.removeAttribute('data-ts-card-hidden');if(!info.wasInert)el.inert=false;
                        if(info.inlineDisplay && el.style.display==='none')el.style.setProperty('display',info.inlineDisplay,'important');
                    }
                    owned.delete(el);
                }
            }
            record.addedNodes.forEach(observe);
        }
    });
    observer.observe(document.documentElement,{childList:true});observer.observe(document.body,{childList:true});
    function sync(){
        const c=context(),card=!c.groupId && c.characters[c.characterId];active=card?.avatar||null;
        if(active && (!known.has(active)||known.get(active).scripts!==card.data?.extensions?.tavern_helper?.scripts))known.set(active,scriptWidgets(card));
        for(const el of [...document.documentElement.children,...document.body.children])observe(el);
        for(const [el,info] of owned)apply(el,info);
    }
    const c=context();
    c.eventSource.on(c.eventTypes.CHAT_CHANGED,sync);c.eventSource.on(c.eventTypes.CHARACTER_EDITED,sync);
    return sync;
}
