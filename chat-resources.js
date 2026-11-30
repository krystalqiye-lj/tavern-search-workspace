import {allowScopedScripts,isScopedScriptsAllowed,saveScriptsByType,SCRIPT_TYPES,RegexProvider} from '/scripts/extensions/regex/engine.js';
import {world_names,world_info,selected_world_info,charUpdateAddAuxWorld,convertCharacterBook,updateWorldInfoList} from '/scripts/world-info.js';
import {el,btn,jsonFile,requestFile} from './importer.js';

export function checkChatResources(main,go,manual=false) {
    const ctx=()=>SillyTavern.getContext(), c=ctx(),card=c.characters[c.characterId];
    if(!card || c.groupId)return;
    const same=()=>!ctx().groupId && ctx().characters[ctx().characterId]?.avatar===card.avatar && document.body.dataset.tsView==='chat';
    const rules=card.data?.extensions?.regex_scripts || [], denied=rules.length && !isScopedScriptsAllowed(card);
    const disabled=rules.filter(rule=>rule.disabled), allOff=rules.length>0 && disabled.length===rules.length;
    const book=card.data?.character_book, primary=card.data?.extensions?.world, name=primary||book?.name;
    const related=world_info.charLore?.find(r=>r.name===card.avatar.replace(/\.png$/i,''))?.extraBooks || [];
    const active=[primary,...related,...selected_world_info,c.chatMetadata?.world_info,c.powerUserSettings.persona_description_lorebook].filter(n=>world_names?.includes(n));
    const remembered=c.extensionSettings.tsResourceBindings?.[card.avatar];
    const hasBook=active.some(n=>[primary,book?.name,remembered].includes(n)||[primary,book?.name].some(base=>base&&n.startsWith(base+'（副本 ')));
    const needWorld=Array.isArray(world_names) && !hasBook && Boolean(primary || book?.entries?.length);
    const key=JSON.stringify([card.avatar,!!denied,allOff,needWorld,name,rules.map(r=>r.id||r.scriptName)]);
    const storageKey='ts-resource-later:'+card.avatar;
    if(!manual && ((!denied&&!allOff&&!needWorld)||sessionStorage.getItem(storageKey)===key))return;
    main.querySelector('.ri-chat')?.remove();
    const details=el('details','','ri-chat'), title=el('summary','检查角色配套'),panel=el('div','','ri-chat-panel'),status=el('p');status.setAttribute('role','status');
    details.append(title,panel);main.append(details);details.open=manual;
    if(!manual)title.textContent=[(denied||allOff)&&'角色正则未开启',needWorld&&'世界书未绑定'].filter(Boolean).join(' · ')+' ›';
    const busy=(button,fn)=>{button.onclick=async()=>{if(!same()||button.disabled)return;button.disabled=true;
        try{await fn();if(same()){details.remove();checkChatResources(main,go);}}
        catch(e){status.textContent=e.message;button.disabled=false;}
    };};
    if(denied||allOff||manual&&disabled.length){
        panel.append(el('p',denied?'这张卡带有 '+rules.length+' 条专属正则，需要允许后才能用于聊天。':'可选择要启用的角色正则。'));
        if(c.extensionSettings.disabledExtensions?.includes('regex'))panel.append(btn('去扩展设置启用正则',()=>go('extensions')));
        else {
            const checks=[];
            if(disabled.length){const list=el('details'),label=el('summary','选择已停用的规则（'+disabled.length+'）');list.append(label);
                for(const rule of disabled){const line=el('label'),input=el('input');input.type='checkbox';line.append(input,document.createTextNode(rule.scriptName));list.append(line);checks.push({input,rule});}panel.append(list);}
            const b=btn(denied?'允许本角色使用正则':'启用所选规则',()=>{});panel.append(b);
            busy(b,async()=>{
                const chosen=new Set(checks.filter(x=>x.input.checked).map(x=>x.rule));
                if(!denied && !chosen.size)throw new Error('先勾选需要启用的规则。');
                if(chosen.size)await saveScriptsByType(rules.map(rule=>chosen.has(rule)?{...rule,disabled:false}:rule),SCRIPT_TYPES.SCOPED);
                if(!same())return;
                allowScopedScripts(card);RegexProvider.instance.clear();
                if(!document.body.matches('[data-generating="true"],[data-swiping="true"]')) await ctx().reloadCurrentChat();
            });
        }
    }
    if(needWorld){
        const title=name||card.name+' 世界书';
        panel.append(el('p','这张角色卡关联的「'+title+'」还没有用于当前对话。'));
        if(book?.entries?.length || world_names.includes(title)){
            const b=btn(book?.entries?.length?'使用配套世界书':'为本角色绑定世界书',()=>{});panel.append(b);
            busy(b,async()=>{
                let selected=title;
                if(book?.entries?.length){
                    const file=jsonFile(title,convertCharacterBook(structuredClone(book)));
                    const [info]=await requestFile('inspect',file);
                    const usable=info.targets.find(t=>t.match==='exact');
                    if(usable)selected=usable.name;
                    else {const conflict=info.targets.find(t=>t.match==='name');
                        const saved=await requestFile('commit',file,{index:0,mode:conflict?'copy':'new',target:conflict?.id,expected:conflict?.revision});selected=saved.name;}
                    await updateWorldInfoList();
                }
                if(!same())return;
                await charUpdateAddAuxWorld(card.avatar,selected);
                ctx().extensionSettings.tsResourceBindings??={};
                ctx().extensionSettings.tsResourceBindings[card.avatar]=selected;ctx().saveSettingsDebounced();
            });
        }else panel.append(btn('选择要导入的世界书',()=>go('imports')));
    }
    if(!denied&&!allOff&&!needWorld&&!(manual&&disabled.length))panel.append(el('p','当前角色没有待开启的配套资料。'));
    panel.append(status,btn('收起，本次不再提醒',()=>{sessionStorage.setItem(storageKey,key);details.remove();}));
}
