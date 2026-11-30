import {requestFile} from './resource-store.js';
export {requestFile};
import {convertCharacterBook,updateWorldInfoList,worldInfoCache} from '/scripts/world-info.js';

const names={card:'角色卡',patch:'角色修复包',world:'世界书',book:'世界书',regex:'正则规则',openai:'聊天补全预设',textgen:'文本生成预设',novel:'NovelAI 预设',kobold:'Kobold 预设',instruct:'指令模板',context:'上下文模板',sysprompt:'系统提示词',reasoning:'推理模板',theme:'外观主题',quick:'快捷回复集',unknown:'无法识别'};
export const el=(tag,text='',className='')=>Object.assign(document.createElement(tag),{textContent:text,className});
export const btn=(text,fn,className='')=>{const b=el('button',text,className);b.type='button';b.addEventListener('click',fn);return b;};
const ctx=()=>SillyTavern.getContext();
export const jsonFile=(name,data)=>new File([JSON.stringify(data)],name+'.json',{type:'application/json'});
function summary(item) {
    const s=item.summary;
    if(item.companion)return '随「'+item.companion+'」提供，可单独导入或跳过。';
    if(s?.replies!=null)return s.replies+' 条快捷回复';
    if(s)return [s.version && '版本 '+s.version,s.entries && s.entries+' 条世界书条目',s.rules && s.rules+' 条角色正则',s.greetings && s.greetings+' 个备用开场'].filter(Boolean).join(' · ');
    if(item.fields)return '涉及字段：'+[...new Set(item.fields)].slice(0,16).join('、');
    return '';
}
export function mountImporter(main) {
    const area=el('section','','ri-page'), head=el('div','','ri-heading');
    head.append(el('h1','导入资料'),el('p','选择文件，先看识别结果，再决定如何保存。'));
    const choose=el('input');choose.type='file';choose.multiple=true;choose.hidden=true;choose.id='ri-files';
    const pick=btn('选择文件',()=>choose.click(),'ri-primary'),drop=el('div','','ri-drop');
    drop.append(pick,el('span','支持多选，也可以把文件拖到这里。'));
    const list=el('div','','ri-list'),live=el('div','','ri-live');live.setAttribute('role','status');
    const foot=el('div','','ri-footer');area.append(head,choose,drop,live,list,foot);main.append(area);
    let pending=0, saved=0;
    function footer(){
        foot.replaceChildren();
        if(saved)foot.append(el('span','已保存 '+saved+' 项'),btn('刷新酒馆资料',()=>{
            const field=document.getElementById('send_textarea');
            if(field?.value)sessionStorage.setItem('ts-import-draft',JSON.stringify({value:field.value,chat:ctx().getCurrentChatId()}));
            location.reload();
        }));
    }
    function finish(row,message,ok) {
        row.replaceChildren(el('p',message));row.classList.add('ri-finished');
        live.textContent=message;if(ok)saved++;footer();
    }
    function errorRow(file,message){const r=el('article','','ri-card');r.append(el('h2',file.name),el('p',message));list.append(r);}
    async function addFiles(files) {
        pending++;live.textContent='正在识别…';
        for(const file of files) {
            try{
                if(file.size>32*1024*1024)throw new Error('文件超过 32 MB。');
                const items=await requestFile('inspect',file);
                for(const [index,info] of items.entries()){
                    if(info.kind==='book'){
                        const converted=jsonFile(info.name,convertCharacterBook(info.book));
                        const [world]=await requestFile('inspect',converted);review(converted,0,world,file.name);
                    }else review(file,index,info,file.name);
                }
            }catch(e){errorRow(file,e.message);}
        }
        if(--pending===0)live.textContent='识别完成，请逐项选择。';
    }
    choose.onchange=()=>{const files=[...choose.files];choose.value='';addFiles(files);};
    drop.ondragover=e=>{e.preventDefault();drop.dataset.over='';};drop.ondragleave=()=>delete drop.dataset.over;
    drop.ondrop=e=>{e.preventDefault();delete drop.dataset.over;addFiles([...e.dataTransfer.files]);};
    function review(file,index,info,filename) {
        const row=el('article','','ri-card');list.append(row);
        let item=info, scope='', locked=false, version=0;
        row.append(el('small',names[item.kind]||'资料'),el('h2',item.name),el('p',filename,'ri-file'));
        const detail=summary(item);if(detail)row.append(el('p',detail));
        if(item.kind==='unknown'){row.append(el('p','没有找到可识别的酒馆资料结构。此项已跳过。'));return;}
        const form=el('fieldset'),match=el('p','','ri-match'),actions=el('div','','ri-actions');
        form.setAttribute('aria-label','选择导入方式');match.setAttribute('role','status');
        const select=el('select');select.setAttribute('aria-label','选择已有资料');
        const card=ctx().characters[ctx().characterId];
        if(item.kind==='regex' && card && !ctx().groupId){
            const label=el('label','保存位置'),where=el('select');where.add(new Option('全局正则',''));where.add(new Option('角色 · '+card.name,card.avatar));label.append(where);form.append(label);
            where.onchange=async()=>{
                const before=scope;scope=where.value;form.disabled=true;
                try{item=(await requestFile('inspect',file,{scope}))[index];populate();}
                catch(e){scope=before;where.value=before;match.textContent=e.message;}
                finally{form.disabled=false;}
            };
        }else if(item.kind==='regex')form.append(el('p','保存位置 · 全局正则'));
        const label=el('label',item.kind==='patch'?'要修复的角色':'与已有资料对比');label.append(select);form.append(label,match,actions);row.append(form);
        const skip=()=>finish(row,'已跳过「'+item.name+'」',false);
        async function save(mode,target) {
            if(locked)return;locked=true;form.disabled=true;match.textContent='正在保存…';
            try{
                const out=await requestFile('commit',file,{index,mode,target:target?.id,expected:target?.revision,scope});
                if(out.kind==='regex'){
                    if(out.avatar){const c=ctx().characters.find(c=>c.avatar===out.avatar);if(c?.data){c.data.extensions??={};c.data.extensions.regex_scripts=out.scripts;}}
                    else ctx().extensionSettings.regex=out.scripts;
                }
                finish(row,(mode==='update'?'已更新':mode==='copy'?'已另存':'已导入')+'「'+out.name+'」',true);
                if(out.kind==='world'){worldInfoCache.delete(out.name);await updateWorldInfoList().catch(()=>{});}
            }catch(e){
                match.textContent=e.message;
                actions.replaceChildren(btn('重新对比',async()=>{
                    try{item=(await requestFile('inspect',file,{scope}))[index];populate();}catch(err){match.textContent=err.message;}
                }),btn('跳过',skip));
            }finally{locked=false;form.disabled=false;}
        }
        async function draw() {
            const serial=++version,target=item.targets.find(t=>t.id===select.value),patch=item.kind==='patch';
            actions.replaceChildren();let exact=target?.match==='exact';
            if(patch && !target){match.textContent='先选要修复的角色，再检查版本。';actions.append(btn('跳过',skip));return;}
            if(patch){
                match.textContent='正在检查修复字段…';
                try{const check=await requestFile('preview',file,{index,target:target.id});if(serial!==version)return;exact=check.exact;target.revision=check.revision;}
                catch(e){if(serial===version){match.textContent=e.message;actions.append(btn('跳过',skip));}return;}
            }
            match.textContent=exact?'内容完全相同，已导入过。':target?('将与「'+target.name+'」对比。'+(patch?'修复仅修改列出的字段。':'内容有差异，请选择怎样保存。')):'未发现相同或同名资料。';
            if(exact)actions.append(btn('跳过重复项',skip,'ri-primary'),btn('仍然保留两份',()=>save('copy',target)));
            else if(target)actions.append(btn(patch?'修复原角色':'更新原资料',()=>save('update',target),'ri-primary'),btn('保留两份',()=>save('copy',target)),btn('跳过',skip));
            else actions.append(btn('确认导入',()=>save('new'),'ri-primary'),btn('跳过',skip));
        }
        function populate(){
            const ranked=[...item.targets].sort((a,b)=>Number(b.match==='exact')-Number(a.match==='exact')||Number(!!b.match)-Number(!!a.match));
            select.replaceChildren();
            const matches=ranked.filter(t=>t.match);
            if(!matches.length)select.add(new Option(item.kind==='patch'?'请选择角色':'作为新资料',''));
            for(const t of ranked)select.add(new Option(t.name+(t.match==='exact'?' · 内容相同':t.match?(t.name===item.name?' · 同名':' · 名称相近'):''),t.id));
            label.hidden=ranked.length===0 && item.kind!=='patch';
            draw();
        }
        select.onchange=draw;populate();
    }
}
