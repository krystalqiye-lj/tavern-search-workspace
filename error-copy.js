export function errorCodes(text){
    const found=[];
    const pattern=/\b(?:[45]\d\d|E(?:CONNRESET|CONNREFUSED|TIMEDOUT|NOTFOUND|PIPE|AI_AGAIN|HOSTUNREACH)|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|[a-z][a-z0-9]*(?:_[a-z0-9]+)+|[A-Z]{1,12}[-_]\d[\w.-]*|0x[0-9a-fA-F]{4,})\b/g;
    for(const match of text.matchAll(pattern))found.push(match[0]);
    const explicit=/(?:错误码|错误代码|\b(?:error[_ ]?)?code)["']?(?:\s*[:：=]\s*|\s+(?=-?\d))["']?([\w.-]+)/gi;
    for(const match of text.matchAll(explicit))found.push(match[1]);
    return [...new Set(found)].filter(s=>!/^(?:error_code|api_key|request_id|trace_id|status_code|http_status|error_type|error_message|status_text|null|undefined|true|false)$/i.test(s) && !/^(?:sk|sess)[-_]/i.test(s));
}

async function copyText(text,group){
    if(navigator.clipboard?.writeText){
        try{await navigator.clipboard.writeText(text);return true;}catch{ /* Try selection on local HTTP or when clipboard access is restricted. */ }
    }
    const field=document.createElement('textarea');
    field.readOnly=true;field.value=text;field.setAttribute('aria-label','要复制的文字');
    const previous=document.activeElement;
    field.className='ts-copy-buffer';group.append(field);field.focus({preventScroll:true});field.select();
    let success=false;
    try{success=document.execCommand('copy');}catch{ /* Keep the selected text for a long press. */ }
    if(success){field.remove();if(previous?.isConnected)previous.focus({preventScroll:true});}
    else{field.className='ts-copy-manual';field.focus({preventScroll:true});field.setSelectionRange(0,text.length);}
    return success;
}
export function copyActions(raw){
    const group=document.createElement('div');group.className='ts-error-tools';
    const status=document.createElement('span');status.setAttribute('role','status');
    for(const name of ['click','pointerdown','mousedown','touchstart'])group.addEventListener(name,e=>e.stopPropagation());
    function add(name,value){
        const b=document.createElement('button');b.type='button';b.textContent=name;
        b.onclick=async()=>{
            group.querySelector('.ts-copy-manual')?.remove();
            const ok=await copyText(value,group);
            status.textContent=ok?'已复制':'请长按选中的文字，再点「复制」。';
        };
        group.append(b);
    }
    const codes=errorCodes(raw);
    if(codes.length)add('复制错误码',codes.join('\n'));
    add('复制报错原文',raw);group.append(status);
    return group;
}
export function originalError(raw){
    const section=document.createElement('section'),name=document.createElement('strong'),text=document.createElement('pre');
    section.className='ts-error-original';name.textContent='当时显示的报错';text.textContent=raw;
    section.append(name,text,copyActions(raw));return section;
}
