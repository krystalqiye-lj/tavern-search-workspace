import {saveSettings} from '/script.js';
import {chineseAnswer} from './answer-language.js';
import {CONNECT_API_MAP} from '/scripts/slash-commands.js';
const connectionFields=['api','api-url','proxy','secret-id','model'];
import {SlashCommandScope} from '/scripts/slash-commands/SlashCommandScope.js';
import {themeDialog} from './theme-dialog.js';

export function createChatSelection(context,go){
    const key='tavernChatSelection',settings=context().extensionSettings;
    const prefs=settings[key]??={enabled:false};
    let tail=Promise.resolve(),applying=false,panel,activeChat='';
    const chatId=()=>{
        const c=context(),id=c.getCurrentChatId(),owner=c.groupId||c.characters[c.characterId]?.avatar;
        return owner&&id?JSON.stringify([c.groupId?'group':'character',owner,id]):'';
    };
    const profiles=()=>settings.connectionManager?.profiles||[];
    const command=(name,value='')=>context().SlashCommandParser.commands[name].callback({_scope:new SlashCommandScope(),quiet:'true'},value);
    const presetName=()=>context().getPresetManager()?.getSelectedPresetName()||'';
    const problem=e=>chineseAnswer(e?.message)||'没有应用成功，请检查连接和预设，再试一次。';
    let independent=false;
    function setMode(value){independent=!!value;document.body.toggleAttribute('data-ts-free-selection',independent);}
    setMode(prefs.enabled);
    function enqueue(task){
        const work=tail.then(async()=>{applying=true;try{return await task();}finally{applying=false;}});
        tail=work.catch(()=>{});return work;
    }
    async function capture(){
        const fields={};
        for(const name of connectionFields){const value=await command(name);if(typeof value==='string'&&value)fields[name]=value;}
        if(!fields.api)throw Error('当前连接还没有设置好，请先到连接设置选一家服务。');
        return {fields,preset:presetName(),profileId:settings.connectionManager?.selectedProfile||''};
    }
    function connection(choice){
        if(!choice||choice==='base')return prefs.base?.fields;
        if(choice.startsWith('api:'))return {api:choice.slice(4)};
        const p=profiles().find(p=>choice==='profile:'+p.id);
        if(!p)throw Error('这份连接配置已经找不到了，请重新选择。');
        return p;
    }
    function manager(choice){
        const config=connection(choice),api=config?.api||prefs.base?.fields.api;
        return context().getPresetManager(CONNECT_API_MAP[api]?.selected||context().mainApi);
    }
    async function selectProfile(id){
        const select=document.getElementById('connection_profiles');
        if(!select||select.value===id)return;
        if(id&&!Array.from(select.options).some(o=>o.value===id))throw Error('这份连接配置已经找不到了，请重新选择。');
        const c=context(),type=c.eventTypes.CONNECTION_PROFILE_LOADED;
        const expected=id?profiles().find(p=>p.id===id)?.name:'<None>';
        await new Promise((resolve,reject)=>{
            const finish=name=>{if(name===expected){clearTimeout(timer);c.eventSource.removeListener(type,finish);resolve();}};
            const timer=setTimeout(()=>{c.eventSource.removeListener(type,finish);reject(Error('连接配置没有加载完成，请重试。'));},20000);
            c.eventSource.on(type,finish);select.value=id;select.dispatchEvent(new Event('change',{bubbles:true}));
        });
    }
    async function applyFields(fields,preset){
        if(!fields||fields.api&&!CONNECT_API_MAP[fields.api])throw Error('这家服务已不可用，请重新选择。');
        for(const name of connectionFields){
            const value=fields[name];if(!value||fields.exclude?.includes(name))continue;
            if(await command(name)!==value)await command(name,value);
        }
        if(fields.api&&!fields.exclude?.includes('api')){
            const actual=CONNECT_API_MAP[await command('api')],expected=CONNECT_API_MAP[fields.api];
            if(!actual||actual.selected!==expected.selected||actual.source!==expected.source||actual.type!==expected.type)
                throw Error('服务没有切换成功，请到连接设置检查。');
        }
        if(preset){
            const m=context().getPresetManager(),value=m?.findPreset(preset);
            if(value==null)throw Error('这套预设在当前接口下找不到，请重新选择。');
            if(m.getSelectedPresetName()!==preset)await m.selectPreset(value);
        }
    }
    async function use(choice){
        const fields=connection(choice?.connection);
        const selected=choice?choice.preset:prefs.base?.preset;
        if(selected && manager(choice?.connection)?.findPreset(selected)==null)throw Error('这套预设已移除或不适用，请重新选择。');
        const id=choice?.connection?.startsWith('profile:')?choice.connection.slice(8):(!choice||choice.connection==='base')?prefs.base?.profileId||'':'';
        await selectProfile(profiles().some(p=>p.id===id)?id:'');
        await applyFields(fields,selected);
    }
    async function restore(){
        const id=chatId();
        if(!prefs.enabled)return;
        return enqueue(async()=>{
            if(!prefs.enabled||id!==chatId())return;
            await use(context().chatMetadata?.[key]);activeChat=id;
        }).catch(e=>toastr.warning(problem(e),'对话设置'));
    }
    const events=context().eventSource,types=context().eventTypes;
    events.on(types.OAI_PRESET_CHANGED_BEFORE,({preset,settingsToUpdate})=>{
        if(!independent)return;
        for(const [key,definition] of Object.entries(settingsToUpdate)){
            if(definition[3])delete preset[key];
        }
    });
    // In independent mode a profile applies only the native connection commands.
    // Keep the stored profile intact so switching back restores normal behavior.
    document.addEventListener('change',event=>{
        const select=event.target;
        if(!independent||select?.id!=='connection_profiles')return;
        event.stopImmediatePropagation();
        const id=select.value,profile=profiles().find(p=>p.id===id);
        const run=async()=>{
            if(profile)await applyFields(profile);
            settings.connectionManager.selectedProfile=id;
            await context().eventSource.emit(types.CONNECTION_PROFILE_LOADED,profile?.name||'<None>');
            context().saveSettingsDebounced();
        };
        if(applying){void run().catch(e=>toastr.warning(problem(e),'连接设置'));return;}
        void enqueue(run).then(()=>nativeChoice({connection:id?'profile:'+id:'base',preset:presetName()}))
            .catch(e=>toastr.warning(problem(e),'连接设置'));
    },true);
    events.on(types.CHAT_CHANGED,()=>{if(panel&&panel.chat!==chatId())panel.close();return restore();});
    events.on(types.GENERATION_STARTED,()=>tail);
    function nativeChoice(change){
        const c=context();
        if(applying||!prefs.enabled||!chatId()||chatId()!==activeChat)return;
        const previous=c.chatMetadata[key]||{connection:'base',preset:presetName()};
        c.chatMetadata[key]={...previous,...change};c.saveMetadataDebounced();
    }
    events.on(types.PRESET_CHANGED,({apiId,name})=>{if(context().getPresetManager()?.apiId===apiId)nativeChoice({preset:name});});
    events.on(types.CONNECTION_PROFILE_LOADED,()=>{
        const id=settings.connectionManager?.selectedProfile;
        if(id)nativeChoice({connection:'profile:'+id,preset:presetName()});
    });
    document.addEventListener('change',async event=>{
        if(!event.isTrusted||applying||!prefs.enabled||!event.target.matches?.('#main_api,#chat_completion_source,#textgenerationwebui_type'))return;
        const id=chatId(),api=await command('api');
        if(id&&id===chatId()&&CONNECT_API_MAP[api])nativeChoice({connection:'api:'+api,preset:presetName()});
    });
    if(prefs.enabled&&chatId())void restore();
    function open(){
        if(panel?.dialog.open)return;
        const id=chatId(),original=context().chatMetadata?.[key];
        const v=themeDialog('连接与预设',()=>{if(panel===v)panel=null;});panel=v;v.chat=id;
        const on=v.make('input');on.type='checkbox';on.id='free';on.checked=!!prefs.enabled;
        const label=v.make('label');label.append(on,' 全解绑模式');
        const info=v.make('p','开启后，换连接和换预设可以分别操作。每段对话记住自己的选择。');
        const controls=v.make('section'),connectionLabel=v.make('label','使用的连接'),presetLabel=v.make('label','回复预设');
        const api=v.make('select'),presets=v.make('select');api.id='api';presets.id='preset';connectionLabel.htmlFor=api.id;presetLabel.htmlFor=presets.id;
        const option=(value,text)=>new Option(text,value);
        api.add(option('base','使用默认连接'));
        const group=v.make('optgroup');group.label='已保存的连接';
        for(const p of profiles())group.append(option('profile:'+p.id,p.name));
        if(group.childElementCount)api.append(group);
        const services=v.make('optgroup');services.label='按服务选择';const seen=new Set();
        for(const [name,cfg] of Object.entries(CONNECT_API_MAP)){
            const type=cfg.source||cfg.type||cfg.selected,unique=cfg.selected+':'+type;if(seen.has(unique))continue;seen.add(unique);
            const source=cfg.source?'#chat_completion_source':cfg.type?'#textgenerationwebui_type':'#main_api';
            const text=Array.from(document.querySelector(source)?.options||[]).find(o=>o.value===type)?.textContent.trim()||name;
            services.append(option('api:'+name,text));
        }
        api.append(services);api.value=original?.connection||'base';
        if(api.selectedIndex<0)api.add(Object.assign(option(original.connection,'原连接已移除，请重选'),{selected:true,disabled:true}));
        const note=v.make('p',id?'只列出这类接口能用的预设。要区分同一家服务的不同模型或账号，可以先在连接设置里分别保存配置。':'先打开一段对话，就能为它指定连接和预设。');
        function list(preferred){
            let m;try{m=manager(api.value);}catch{/* Deleted profile. */}
            const choices=Array.from(window.jQuery(m?.select).find('option')).filter(o=>!o.disabled&&o.textContent.trim());
            presets.replaceChildren(...choices.map(o=>option(o.textContent.trim(),o.textContent.trim())));
            const fallback=m?.getSelectedPresetName();if(choices.some(o=>o.textContent.trim()===preferred))presets.value=preferred;
            else if(fallback)presets.value=fallback;
            if(!choices.length)presets.add(option('','使用接口默认设置'));
        }
        const status=v.make('span');status.setAttribute('role','status');
        const link=v.button('连接设置',()=>{v.close();go('api');});
        const links=v.make('div');links.className='links';links.append(link,v.button('预设设置',()=>{v.close();go('preset');}));
        controls.append(connectionLabel,api,presetLabel,presets,note);
        const paint=()=>{controls.hidden=!on.checked;api.disabled=presets.disabled=!id;};
        on.onchange=paint;api.onchange=()=>list(presets.value);
        const save=v.button('保存',async()=>{
            if(save.disabled)return;save.disabled=on.disabled=api.disabled=presets.disabled=true;status.textContent='正在应用…';
            const enabled=on.checked,choice={connection:api.value,preset:presets.value};
            try{
                await enqueue(async()=>{
                    if(id!==chatId())throw Error('当前对话已经切换，请在新对话中重新打开设置。');
                    if(!enabled&&!prefs.enabled)return;
                    const before=await capture(),wasEnabled=prefs.enabled,oldBase=prefs.base;
                    const c=context(),oldChoice=c.chatMetadata?.[key];
                    try{
                        if(enabled&&!wasEnabled)prefs.base=before;
                        setMode(true);
                        if(enabled&&id){
                            await use(choice);
                            if(id!==chatId())throw Error('对话已切换，设置未写入。');
                            c.chatMetadata[key]=choice;await c.saveMetadata();
                        }else if(!enabled)await use(null);
                        prefs.enabled=enabled;setMode(enabled);if(!enabled)delete prefs.base;
                        activeChat=id;await saveSettings();
                    }catch(e){
                        if(id===chatId()&&c.chatMetadata){if(oldChoice)c.chatMetadata[key]=oldChoice;else delete c.chatMetadata[key];}
                        prefs.base=oldBase;prefs.enabled=wasEnabled;
                        try{await selectProfile(before.profileId);await applyFields(before.fields,before.preset);}finally{setMode(wasEnabled);}
                        throw e;
                    }
                });
                v.close();
            }catch(e){status.textContent=problem(e);save.disabled=on.disabled=false;paint();}
        },true);
        v.body.append(label,info,controls,links,status);v.footer.append(v.button('取消',v.close),save);list(original?.preset||presetName());paint();v.show();
    }
    return {open};
}
