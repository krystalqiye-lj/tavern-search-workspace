// Keep the native targets and delegated handlers, including controls supplied by extensions.
const labels={
    mes_edit:'编辑消息',mes_copy:'复制文字',mes_translate:'翻译消息',sd_message_gen:'生成图片',
    mes_narrate:'朗读',mes_prompt:'查看提示词',mes_hide:'不发给 AI',mes_unhide:'重新发给 AI',
    mes_media_gallery:'图片网格',mes_media_list:'图片列表',mes_embed:'添加文件或图片',
    mes_swipe_picker:'查看回复版本',mes_create_bookmark:'保存进度点',mes_create_branch:'从这里另开对话',mes_bookmark:'打开进度点',
};
const label=el=>Object.keys(labels).map(k=>el.classList.contains(k)&&labels[k]).find(Boolean) ||
    el.dataset.tsLabel||el.getAttribute('aria-label')||el.title?.split('\n')[0]||el.innerText.trim();
const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
export function setupMessageActions(chat){
    const host=make('div');host.id='ts-message-actions';document.body.append(host);
    const shadow=host.attachShadow({mode:'open'});
    const css=make('style',`
        :host{font:15px/1.45 system-ui,"PingFang SC",sans-serif}
        dialog{box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:min(76dvh,600px);padding:0;
          background:#2d2e30;color:#f8f8f7;border:1px solid #ffffff29;border-radius:20px;box-shadow:0 15px 60px #0006;
          overflow:auto;overscroll-behavior:contain;font:inherit;color-scheme:dark}
        :host([data-tone=night]) dialog{background:#202123}
        dialog::backdrop{background:rgba(12,12,14,.45)}
        header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 14px 6px 20px}
        h2{margin:0;font-size:19px;font-weight:600;letter-spacing:-.02em}
        button{font:inherit;line-height:1.3;cursor:pointer;color:inherit;background:none;border:0;min-height:44px;
         border-radius:9px;text-align:left;padding:8px 12px}
        button:hover{background:#ffffff14}button:focus-visible{outline:2px solid #fafafa;outline-offset:-2px}
        header button{font-size:14px;color:#d9d9d7}
        section{padding:0 14px 14px}
        .main,.more{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
        .main button{background:#ffffff12;font-weight:550}.main button:first-child{background:#eeeeec;color:#1a1b1c}
        .more:not(:empty){border-top:1px solid #ffffff24;margin-top:12px;padding-top:6px}
        button:disabled{opacity:.5;cursor:default}
        @media(max-width:600px){dialog{margin:auto auto max(8px,env(safe-area-inset-bottom))}}
        :host([data-tone=day]) dialog{background:#fff;color:#202122;color-scheme:light;border-color:#dededc}
        :host([data-tone=day]) header button{color:#494a4c}
        :host([data-tone=day]) .main button{color:#232426;background:#eee}
        :host([data-tone=day]) .main button:first-child{color:#fff;background:#242526}
        :host([data-tone=day]) .more{border-color:#dededc}
        :host([data-tone=day]) button:focus-visible{outline-color:#242526}
        @media(forced-colors:active){button{border:1px solid ButtonText}}
    `);
    const dialog=make('dialog'),head=make('header'),title=make('h2'),close=make('button','关闭');
    title.id='actions-heading';dialog.setAttribute('aria-labelledby',title.id);
    const content=make('section'),primary=make('div'),more=make('div');primary.className='main';more.className='more';
    head.append(title,close);content.append(primary,more);dialog.append(head,content);shadow.append(css,dialog);
    let trigger=null,from=null;
    close.type='button';close.onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
        if(e.target!==dialog)return;
        const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    });
    dialog.addEventListener('close',()=>{trigger?.setAttribute('aria-expanded','false');trigger=null;from=null;});
    const dismiss=()=>{if(dialog.open)dialog.close();};
    const c=SillyTavern.getContext();c.eventSource.on(c.eventTypes.CHAT_CHANGED,dismiss);
    chat.addEventListener('click',event=>{
        const button=event.target.closest('.extraMesButtonsHint');
        if(document.body.dataset.tsView!=='chat'||!button||button.closest('.mes_text,.mes_reasoning'))return;
        const msg=button.closest('.mes'),group=button.closest('.mes_buttons');if(!msg||!group)return;
        event.preventDefault();event.stopImmediatePropagation();
        trigger=button;from=msg;host.dataset.tone=document.body.dataset.tsTone;
        const role=msg.getAttribute('is_user')==='true'?'我的':msg.querySelector('.name_text')?.textContent.trim()||'角色';
        title.textContent=role==='我的'?'我的消息':role+'的消息';
        primary.replaceChildren();more.replaceChildren();
        const edit=group.querySelector(':scope > .mes_edit'),copy=group.querySelector('.extraMesButtons > .mes_copy');
        const targets=[...new Set([edit,copy,...group.querySelectorAll(':scope > .extraMesButtons > *, :scope > .mes_button')])];
        for(const node of targets){
            if(!node || node===button || node.hidden || node.classList.contains('displayNone') || node.style.display==='none')continue;
            if(node!==edit && getComputedStyle(node).display==='none')continue;
            const text=label(node);if(!text)continue;
            const item=make('button',text);item.type='button';
            item.disabled=node.matches(':disabled,[aria-disabled=true],.disabled');
            item.onclick=e=>{
                if(!node.isConnected||!from?.contains(node)){dismiss();return;}
                dismiss();
                node.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,
                    ctrlKey:e.ctrlKey,altKey:e.altKey,shiftKey:e.shiftKey,metaKey:e.metaKey}));
            };
            (node===edit||node===copy?primary:more).append(item);
        }
        button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','true');
        if(!dialog.open)dialog.showModal();
        (primary.querySelector('button')||close).focus({preventScroll:true});
    },true);
    return dismiss;
}
