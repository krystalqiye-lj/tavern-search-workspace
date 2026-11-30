// Section filters change presentation only. Native forms, their listeners and extension outlets stay in place.
const pages = {
    tools: ['角色编辑', '编辑人物设定、开场白和角色卡资料。'],
    preset: ['回复预设', '选择一套写法，再调整回复长度、语气和提示词。'],
    api: ['连接模型', '选择服务和模型，管理聊天使用的连接。'],
    world: ['世界书', '整理故事设定，决定哪些条目会随对话发给 AI。'],
    persona: ['我的身份', '选择你在故事里使用的名字、头像和介绍。'],
    format: ['文本格式', '管理发给模型的上下文、指令和系统提示。'],
    background: ['背景图库', '挑选全局壁纸，或为当前对话单独设定背景。'],
    settings: ['使用偏好', '调整酒馆的外观、输入和阅读习惯。'],
    extensions: ['扩展管理', '配置已安装的工具，查看扩展详情。'],
    manage: ['角色管理', '整理角色、群聊和标签。'],
};
const sections = {
    preset: [
        ['选择预设', '#respective-presets-block'],
        ['回复参数', '#common-gen-settings-block,#respective-ranges-and-temps,#clickSlidersTips,#left-nav-panel > .topRightInset'],
        ['提示词', '#openai_settings > div:has(> #completion_prompt_manager)'],
        ['高级规则', '#advanced-ai-config-block > div:not(#openai_settings),#openai_settings > div:not(:has(> #completion_prompt_manager))'],
    ],
    tools: [
        ['人物设定', '#descriptionWrapper,#firstMessageWrapper,#creators_note_desc_hidden'],
        ['名片与标签', '#avatar-and-name-block,#spoiler_free_desc'],
        ['管理工具', '#CharListButtonAndHotSwaps,#rm_PinAndTabs'],
    ],
    settings: [['外观主题','#UI-Theme-Block,.ed-palettes,.ed-appearance-native'],['界面细节','#UI-Customization'],['操作习惯','#power-user-options-block']],
    format: [['上下文','#ContextSettings'],['指令格式','#InstructSettingsColumn'],['系统提示','#SystemPromptColumn']],
    persona: [['选择身份','.persona_management_left_column'],['编辑身份','.persona_management_right_column']],
    world: [['编辑条目','#world_popup'],['启用与触发','#wiTopBlock']],
    extensions: [
        ['扩展设置','#extensions_settings,#extensions_settings2'],
        ['安装与更新','.extensions_block > div:has(> #extensions_details)'],
        ['旧版服务连接','.extensions_block > hr,.extensions_block > div:has(#extensions_status),.extensions_block > div:has(#extensions_connect)'],
    ],
};
const selectSelector = '#respective-presets-block select[id^="settings_preset"],#openai_logit_bias_preset,#completion_prompt_manager_footer_append_prompt';
const footerActions = {
    'fa-chain':'插入提示词','fa-x':'移除提示词','fa-file-import':'导入','fa-file-export':'导出',
    'fa-undo':'重置','fa-plus-square':'新建提示词',
};
const knownLabels = {
    advanced_div:'高级定义', favorite_button:'切换收藏', world_button:'角色世界书', char_connections_button:'关联身份',
    rm_button_characters:'角色列表', hideCharPanelAvatarButton:'切换角色信息', create_button_label:'创建角色',
    rm_button_back:'返回',export_button:'导出角色',dupe_button:'复制角色',delete_button:'删除角色',
};
function polishSelect(select) {
    if (!select.parentElement.classList.contains('ft-choice')) {
        const wrapper=document.createElement('span');
        wrapper.className='ft-choice';
        const caption=document.createElement('span');
        caption.setAttribute('aria-hidden','true');
        select.before(wrapper);wrapper.append(select,caption);
    }
    const label=select.selectedOptions[0]?.textContent.trim() || '选择一项';
    const caption=select.nextElementSibling;
    if(caption.textContent!==label)caption.textContent=label;
}
function foldSection(node,title,element,extraClass=''){
    if(!node||node.closest('.ed-fold'))return;
    const fold=element('details','','ed-fold '+extraClass);
    node.before(fold);fold.append(element('summary',title),node);
}
export function createFolio({element,action,go}) {
    let panel, mast, rail, observer, modeObserver, current, groups=[], selected, mode='', frame=0;
    const choices=new Map();
    function polish() {
        frame=0;
        if (!panel) return;
        if (current==='preset') {
            const help=panel.querySelector(':scope > a.topRightInset');
            if(help&&!help.querySelector('.ft-help-label'))help.append(element('span','采样参数使用说明','ft-help-label'));
            panel.querySelectorAll(selectSelector).forEach(polishSelect);
            const commands={import:'导入',export:'导出',delete:'删除',update:'保存更改',rename:'重命名',new:'另存为',restore:'还原'};
            for(const control of panel.querySelectorAll('#respective-presets-block .menu_button')) {
                const key=Object.keys(commands).find(k=>control.hasAttribute('data-preset-manager-'+k)||control.id===k+'_oai_preset');
                const name=commands[key] || (control.htmlFor==='bind_preset_to_connection'?'绑定连接':'');
                if(name){
                    control.dataset.tsLabel=name;control.setAttribute('aria-label',name);
                    control.toggleAttribute('data-ed-secondary',!['import','update'].includes(key));
                }
            }
            for (const button of panel.querySelectorAll('.completion_prompt_manager_footer a')) {
                const icon=Object.keys(footerActions).find(name=>button.classList.contains(name));
                if(icon){button.dataset.tsLabel=footerActions[icon];button.setAttribute('aria-label',footerActions[icon]);}
            }
            for(const control of panel.querySelectorAll('.prompt_manager_prompt_controls span[class*="prompt-manager-"]')) {
                const toggle=control.classList.contains('prompt-manager-toggle-action');
                const name=toggle?(control.classList.contains('fa-toggle-on')?'已启用':'已停用'):
                    control.classList.contains('prompt-manager-edit-action')?'编辑':'移出';
                control.dataset.ftAction=name;
                control.setAttribute('role','button');
                control.tabIndex=0;
                control.setAttribute('aria-label',toggle?'启用此提示词':name+'提示词');
                if(toggle)control.setAttribute('aria-pressed',String(control.classList.contains('fa-toggle-on')));
            }
        }
        if (current==='tools') {
            for(const control of panel.querySelectorAll('[data-ts-label],#avatar_controls .menu_button')) {
                const name=knownLabels[control.id] || (control.matches('.rm_stats_button')?'角色统计':'');
                if(name){control.dataset.tsLabel=name;control.setAttribute('aria-label',name);}
            }
        }
    }
    function schedule() {if (!frame) frame=requestAnimationFrame(polish);}
    function keyAction(event) {
        if(event.target.matches('[data-ft-action]') && ['Enter',' '].includes(event.key)) {
            event.preventDefault();event.target.click();
        }
    }
    function toolMode() {
        if (panel.querySelector('#rm_ch_create_block')?.getClientRects().length)
            return panel.querySelector('#form_create')?.getAttribute('actiontype') || 'createcharacter';
        return panel.querySelector('#rm_group_chats_block')?.getClientRects().length ? 'group' : 'list';
    }
    function updateTools() {
        const next=toolMode(), c=SillyTavern.getContext();
        const card=next==='editcharacter' ? c.characters[c.characterId] : null;
        const heading=mast.querySelector('h1'),lead=mast.querySelector('p');
        const copy={
            createcharacter:['新建角色','给角色取名、选一张头像，再写下人物设定和第一句话。'],
            group:['群聊管理','选择群聊成员，调整成员发言和群聊设置。'],
            list:['整理角色','搜索、筛选和整理收藏册里的角色与群聊。'],
        };
        [heading.textContent,lead.textContent]=copy[next] || pages.tools;
        let figure=mast.querySelector('figure');
        if(card){
            if(!figure){
                figure=element('figure','','ft-portrait');
                const photo=element('img');photo.alt='';
                figure.append(photo,element('figcaption'));mast.append(figure);
            }
            figure.firstChild.src=c.getThumbnailUrl('avatar',card.avatar);
            figure.lastChild.textContent=card.name;
        }else figure?.remove();
        let create=mast.querySelector('.ft-create');
        if(next==='createcharacter'&&!create){
            create=action('创建角色',()=>{
                const name=panel.querySelector('#character_name_pole');
                if(!name.value.trim()){reveal(name);name.focus();return;}
                panel.querySelector('#create_button').click();
            },'ft-create');
            mast.querySelector('.ft-mast-actions')?.prepend(create);
        }else if(next!=='createcharacter')create?.remove();
        if(mode!==next){mode=next;buildSections();}
    }
    function choose(title, remember=true) {
        selected=title;
        if(remember)choices.set(current==='tools'?current+mode:current,title);
        for(const group of groups) {
            for(const node of group.nodes)node.toggleAttribute('data-ft-hidden',group.title!==title);
            group.button.setAttribute('aria-pressed',String(group.title===title));
        }
    }
    function buildSections() {
        for(const node of panel.querySelectorAll('[data-ft-hidden]'))node.removeAttribute('data-ft-hidden');
        groups=[];rail.replaceChildren();
        const editing=current!=='tools'||['createcharacter','editcharacter'].includes(mode);
        for(const [title,selector] of editing ? sections[current] || [] : []) {
            if(current==='preset' && title==='提示词' && SillyTavern.getContext().mainApi!=='openai')continue;
            const nodes=Array.from(panel.querySelectorAll(selector));
            if(!nodes.length)continue;
            const button=action(title,()=>{choose(title);panel.scrollTop=0;});
            rail.append(button);groups.push({title,nodes,button});
        }
        rail.hidden=!groups.length;
        const preferred=choices.get(current==='tools'?current+mode:current) || (mode==='createcharacter'?'名片与标签':'');
        if(groups.length)choose(groups.find(g=>g.title===preferred)?.title || groups[0].title,false);
    }
    function reveal(target) {
        const group=groups.find(g=>g.nodes.some(node=>node===target||node.contains(target)));
        if(group && group.title!==selected)choose(group.title);
        const bank=target.closest('#respective-presets-block');
        if(bank && target.closest('[data-ed-secondary]'))bank.querySelector('.ed-manage-presets[aria-expanded=false]')?.click();
    }
    function leave() {
        if(!panel)return;
        cancelAnimationFrame(frame);frame=0;
        observer?.disconnect();modeObserver?.disconnect();observer=modeObserver=null;
        panel.removeEventListener('change',schedule);
        panel.removeEventListener('keydown',keyAction);
        window.jQuery?.(panel).off('.lanjiuFolio');
        panel.querySelector(':scope > .ed-palettes')?.remove();
        for(const node of panel.querySelectorAll('[data-ft-hidden]'))node.removeAttribute('data-ft-hidden');
        mast.remove();rail.remove();panel=null;groups=[];mode='';
    }
    function mount(view,root,intro) {
        if(!pages[view]||!root)return;
        current=view;panel=root;
        if(document.body.dataset.tsLayout==='editorial'){
            if(view==='settings'){
                const palettes=element('section','','ed-palettes');
                palettes.append(element('h2','工作台外观'));
                for(const [tone,label] of [['day','日间'],['night','夜间']]){
                    const button=action('',()=>{
                        if(document.body.dataset.tsTone!==tone)document.querySelector('[data-ts-tone-button]')?.click();
                    });
                    button.dataset.edTone=tone;
                    button.setAttribute('aria-pressed',String(document.body.dataset.tsTone===tone));
                    const sample=element('span','','ed-sample');sample.setAttribute('aria-hidden','true');
                    sample.append(element('i','Tavern'),element('b'));
                    button.append(sample,element('span',label));palettes.append(button);
                }
                const quick=element('div','','ed-reading-links');
                for(const [label,id] of [['聊天文字大小','font'],['聊天消息排版','style']]){
                    const link=action(label,()=>go('settings','','全部',id));
                    link.setAttribute('aria-label',label);quick.append(link);
                }
                palettes.append(quick);
                panel.prepend(palettes);
                foldSection(panel.querySelector('#UI-Theme-Block'),'酒馆原生主题与外观',element,'ed-appearance-native');
                const account=panel.querySelector('[name=userSettingsRowOne]')?.parentElement;
                if(account&&account.parentElement===panel)foldSection(account,'账户、语言与设置搜索',element);
            }
            if(view==='preset'){
                const bank=panel.querySelector('#respective-presets-block');
                if(bank && !bank.querySelector('.ed-manage-presets')){
                    const toggle=action('管理预设文件',()=>{
                        const open=bank.toggleAttribute('data-ed-managing');
                        toggle.setAttribute('aria-expanded',String(open));
                        toggle.textContent=open?'收起文件管理':'管理预设文件';
                    },'ed-manage-presets');
                    toggle.setAttribute('aria-expanded','false');bank.append(toggle);
                }
            }
            if(view==='api'){
                const service=panel.querySelector('#main_api');
                if(service&&!service.labels.length){
                    const label=element('label','服务类型','ed-field-label');label.htmlFor=service.id;service.before(label);
                }
                const profiles=panel.querySelector('#connection_profiles')?.closest('.wide100p:has(#view_connection_profile)');
                for(const [node,title] of [[panel.querySelector('.ts-api-guide'),'连接步骤'],[profiles,'已保存的连接配置']]){
                    foldSection(node,title,element);
                }
            }
        }
        mast=element('header','','ft-mast');
        const text=element('div','','ft-mast-copy'),links=element('div','','ft-crumb');
        links.append(action(view==='tools'?'角色收藏册':'全部功能',()=>go(view==='tools'?'roles':'results')));
        const [title,lead]=pages[view];
        text.append(links,element('h1',title),element('p',lead));
        if(intro){
            if(view==='api') {
                const status=intro.querySelector('[role=status]');
                if(status)text.append(status);
            }
            const extra=Array.from(intro.querySelectorAll('button')).filter(b=>!b.textContent.includes('收藏册'));
            if(extra.length){const actions=element('div','','ft-mast-actions');actions.append(...extra);text.append(actions);}
            intro.remove();
        }
        mast.append(text);
        rail=element('nav','','ft-sections');rail.setAttribute('aria-label',title+'分区');
        panel.prepend(mast,rail);panel.scrollTop=0;
        if(view==='tools')updateTools();else buildSections();
        polish();
        panel.addEventListener('change',schedule);
        if(view==='preset'){
            panel.addEventListener('keydown',keyAction);
            window.jQuery?.(panel).on('change.lanjiuFolio',selectSelector,schedule);
            observer=new MutationObserver(records=>{
                if(records.some(r=>!r.target.parentElement?.closest('.ft-choice > span') && !(r.target instanceof Element && r.target.matches('.ft-choice > span'))))schedule();
            });
            observer.observe(panel,{subtree:true,childList:true,attributes:true,attributeFilter:['selected']});
        }else if(view==='tools'){
            modeObserver=new MutationObserver(()=>{updateTools();schedule();});
            for(const [id,attribute] of [['rm_ch_create_block','style'],['rm_group_chats_block','style'],['form_create','actiontype'],['avatar_load_preview','src']]){
                const node=panel.querySelector('#'+id);if(node)modeObserver.observe(node,{attributes:true,attributeFilter:[attribute]});
            }
        }
    }
    return {mount,leave,reveal};
}
