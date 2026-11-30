const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
export function themeDialog(title,onClose=()=>{}){
    const host=make('div'),root=host.attachShadow({mode:'open'}),style=make('style');
    host.dataset.tone=document.body.dataset.tsTone||'day';
    style.textContent=`
      :host{--surface:#fff;--ink:#202122;--muted:#5e6064;--line:#dededb;--wash:#f5f5f3;color-scheme:light}
      :host([data-tone=night]){--surface:#242526;--ink:#f7f7f5;--muted:#c4c5c5;--line:#48494b;--wash:#303133;color-scheme:dark}
      *{box-sizing:border-box}dialog{position:fixed;inset:0;width:min(540px,calc(100% - 32px));max-width:none;max-height:min(78dvh,720px);padding:0;overflow:hidden;
        border:1px solid var(--line);border-radius:20px;background:var(--surface);color:var(--ink);font:16px/1.5 system-ui,"PingFang SC",sans-serif;box-shadow:0 18px 70px #0003}
      dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#10111466}
      header,footer{flex:none;padding:16px 22px}header{border-bottom:1px solid var(--line)}h2{font-size:21px;margin:0;font-weight:650}
      main{overflow:auto;padding:18px 22px;overscroll-behavior:contain;min-height:0}footer{border-top:1px solid var(--line);display:flex;gap:8px;justify-content:flex-end}
      p{margin:0 0 10px;color:var(--muted);font-size:14px}label{display:block;font-weight:580;margin:0 0 6px}
      button,input,textarea,select{font:inherit;color:var(--ink)}button{border:0;background:var(--wash);border-radius:10px;padding:8px 14px;min-height:44px;cursor:pointer}
      button.primary{color:var(--surface);background:var(--ink)}button:disabled{opacity:.45;cursor:default}
      input:not([type=checkbox]),textarea,select{display:block;width:100%;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:10px 12px;min-height:44px;line-height:1.55}
      select{margin-bottom:14px}textarea{resize:vertical;max-height:42dvh;min-height:74px;margin:0 0 10px}textarea.code{font-family:ui-monospace,monospace}
      textarea.paragraph{resize:none;field-sizing:content;max-height:none;min-height:3lh;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:8px 4px 12px;margin:0 0 4px}
      textarea.paragraph:focus-visible{outline-offset:-2px}textarea.paragraph:only-child{min-height:7lh}
      .links:has(>button[hidden]:only-child){display:none}
      .links{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px}.links button{padding-inline:10px;background:transparent;text-decoration:underline;text-underline-offset:3px}
      small{color:var(--muted)}[role=status]{display:block;margin-top:8px;font-size:14px}
      :focus-visible{outline:2px solid var(--ink);outline-offset:2px}button:active{opacity:.75}
      @media(max-width:600px){dialog{margin:auto auto 0;width:100%;max-height:min(85dvh,var(--room,85dvh));bottom:var(--keyboard,0px);border-radius:20px 20px 0 0}
        header,main,footer{padding:14px 18px}footer{padding-bottom:max(14px,env(safe-area-inset-bottom))}}
    `;
    const dialog=make('dialog'),header=make('header'),heading=make('h2',title),body=make('main'),footer=make('footer');
    heading.id='heading';dialog.setAttribute('aria-labelledby','heading');header.append(heading);dialog.append(header,body,footer);root.append(style,dialog);document.body.append(host);
    const fit=()=>{const v=window.visualViewport;if(v){host.style.setProperty('--room',Math.max(160,v.height-12)+'px');host.style.setProperty('--keyboard',Math.max(0,innerHeight-v.height-v.offsetTop)+'px');}};
    const close=()=>{if(dialog.open)dialog.close();};
    dialog.addEventListener('close',()=>{window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',fit);host.remove();onClose();},{once:true});
    const button=(text,fn,primary=false)=>{const b=make('button',text);b.type='button';b.onclick=fn;if(primary)b.className='primary';return b;};
    return {body,footer,dialog,close,button,make,show(){fit();window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);dialog.showModal();}};
}
