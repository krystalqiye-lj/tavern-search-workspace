import {Parser,decodeHTML} from './assets/html-text.mjs';
import {themeDialog} from './theme-dialog.js';

export function editableParts(source){
    if(!/<[a-z!/][^>]*>|^`{3}|^~{3}/im.test(source))return [{start:0,end:source.length,text:source,html:false}];
    const pieces=[],stack=[];
    // Mask fenced code before tokenizing so tags inside examples cannot change the surrounding structure.
    const masked=source.replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[\t ]*(?=\n|$)|(?![\s\S]))/gm,block=>'\0'.repeat(block.length)).replace(/\{\{[\s\S]*?\}\}/g,token=>'\0'.repeat(token.length));
    const parser=new Parser({
        onopentag(name,attrs){
            const hidden=stack.at(-1)||/^(script|style|head|iframe|svg|template|pre|code|textarea|select|button|canvas|noscript|xml|json)$/.test(name)
                ||Object.hasOwn(attrs,'hidden')||attrs['aria-hidden']==='true'||/(?:^|[-_ ])status[-_](?:wrapper|box)/i.test(attrs.class||'');
            stack.push(Boolean(hidden));
        },
        onclosetag(){stack.pop();},
        ontext(){
            if(stack.at(-1))return;
            const start=parser.startIndex,fragment=masked.slice(start,parser.endIndex+1);
            // Treat masked fences, macros and standalone code as protected source ranges.
            for(const hit of fragment.matchAll(/[^\0]+/g)){
                const raw=hit[0].trim();if(!raw||!/[\p{L}\p{N}]/u.test(raw)||/^[{[]\s*["{[]/.test(raw))continue;
                const a=start+hit.index+hit[0].indexOf(raw);pieces.push({start:a,end:a+raw.length,text:decodeHTML(raw),html:true});
            }
        }
    },{decodeEntities:false});
    parser.end(masked);return pieces;
}
export function editedSource(original,parts,values){
    let end=0,output='';
    for(const [i,part] of parts.entries()){
        const value=values[i];output+=original.slice(end,part.start);
        output+=value===part.text?original.slice(part.start,part.end):part.html?value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'):value;
        end=part.end;
    }
    return output+original.slice(end);
}
export function setupEditor(chat){
    let current;
    function open(field){
        const msg=field.closest('#chat>.mes');if(!msg||document.body.dataset.tsView!=='chat')return;
        const initial=field.value,auto=!!SillyTavern.getContext().powerUserSettings.auto_save_msg_edits;
        let advanced=false,finished=false,sourceMode=false,base=initial,parts=[],fields=[];
        const v=themeDialog('编辑消息',()=>{if(!finished&&!advanced&&field.isConnected)cancel();if(current?.field===field)current=null;});
        current={field,close:v.close};
        const links=v.make('div');links.className='links';
        const tip=v.make('p'),area=v.make('div');
        const value=()=>sourceMode?fields[0].value:editedSource(base,parts,fields.map(f=>f.value));
        function sync(text){if(field.value!==text){field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));}}
        function native(selector){if(field.isConnected)msg.querySelector('.mes_edit_buttons '+selector)?.click();}
        function cancel(){finished=true;if(auto&&field.isConnected)sync(initial);native('.mes_edit_cancel');v.close();}
        function draw(){
            area.replaceChildren();fields=[];parts=editableParts(base);
            if(!parts.length)sourceMode=true;
            toggle.hidden=!parts.length||(parts.length===1&&!parts[0].html);
            toggle.textContent=sourceMode?'返回正文':'查看原文';
            tip.textContent=sourceMode?'这里包含角色卡的排版代码。':parts.some(p=>p.html)?'只改想修改的段落，角色卡的排版会一起保留。':'';
            tip.hidden=!tip.textContent;
            const entries=sourceMode?[{text:base}]:parts;
            for(const [i,p] of entries.entries()){
                const t=v.make('textarea');t.value=p.text;t.rows=sourceMode?10:Math.min(8,Math.max(entries.length===1?5:2,p.text.split('\n').length+1,Math.ceil(p.text.length/34)));
                if(!sourceMode)t.className='paragraph';
                t.setAttribute('aria-label',sourceMode?'消息原文':entries.length===1?'消息正文':'正文第 '+(i+1)+' 段');
                if(sourceMode)t.className='code';
                t.oninput=()=>{if(auto)sync(value());};area.append(t);fields.push(t);
            }
        }
        const toggle=v.button('',()=>{base=value();sourceMode=!sourceMode;draw();fields[0]?.focus();});
        const extra=v.button('原版编辑工具',()=>{advanced=true;sync(value());v.close();field.focus();});
        const bottom=v.make('div');bottom.className='links';bottom.append(extra);links.append(toggle);v.body.append(tip,links,area,bottom);
        v.footer.append(v.button('取消',cancel),v.button('保存修改',()=>{finished=true;sync(value());native('.mes_edit_done');v.close();},true));
        draw();v.show();
        // Opening the sheet should not pop up the phone keyboard before the reader chooses a paragraph.
        v.dialog.tabIndex=-1;v.dialog.focus({preventScroll:true});
    }
    const observer=new MutationObserver(records=>{
        if(current&&!current.field.isConnected)current.close();
        for(const change of records)for(const el of change.addedNodes)
            if(el.nodeType===1&&el.matches('#curEditTextarea')&&el.isConnected)open(el);
    });
    observer.observe(chat,{subtree:true,childList:true});
    return ()=>{if(document.body.dataset.tsView!=='chat')current?.close();};
}
