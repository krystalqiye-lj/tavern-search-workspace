import {saveSettings} from '/script.js';
import {themeDialog} from './theme-dialog.js';
const cost=text=>Array.from(text).reduce((sum,ch)=>sum+(/\p{Script=Han}/u.test(ch)?2:1),0);
export function homeName(heading,ctx){
    const prefs=ctx.extensionSettings,name=()=>prefs.tavernHomeTitle||'Tavern';
    const word=document.createElement('button');word.type='button';word.className='ts-name-button';word.textContent=name();
    word.setAttribute('aria-label','更改首页名称，当前为'+name());word.title='长按或右键更改名称';heading.replaceChildren(word);
    const fit=()=>{
        word.style.fontSize='inherit';const available=heading.clientWidth;
        if(available&&word.scrollWidth>available)word.style.fontSize=Math.floor(parseFloat(getComputedStyle(heading).fontSize)*available/word.scrollWidth)+'px';
    };
    const observer=new ResizeObserver(fit);observer.observe(heading);
    let timer,origin,open=false;
    function edit(){
        clearTimeout(timer);if(open)return;open=true;
        const v=themeDialog('更改首页名称',()=>{open=false;word.focus({preventScroll:true});});
        const input=v.make('input');input.value=name();input.id='title';input.autocomplete='off';
        const label=v.make('label','首页名称');label.htmlFor='title';
        const hint=v.make('p','最多 6 个汉字或 12 个英文字母，空格也占一位。');const status=v.make('span');status.setAttribute('role','status');
        const save=v.button('保存',async()=>{if(save.disabled)return;save.disabled=true;prefs.tavernHomeTitle=input.value.trim();await saveSettings();word.textContent=name();word.setAttribute('aria-label','更改首页名称，当前为'+name());fit();v.close();},true);
        function validate(){const value=input.value.trim();const ok=/^[\p{Script=Han}A-Za-z]+(?: [\p{Script=Han}A-Za-z]+)*$/u.test(value)&&cost(value)<=12;
            save.disabled=!ok;status.textContent=!value?'请输入一个名称。':cost(value)>12?'名称太长，请少写几个字。':!ok?'请使用汉字、英文字母或词间空格。':'';}
        input.oninput=validate;input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!save.disabled)save.click();};
        const reset=v.button('恢复 Tavern',()=>{input.value='Tavern';validate();input.focus();});const links=v.make('div');links.className='links';links.append(reset);
        v.body.append(label,hint,input,status,links);v.footer.append(v.button('取消',v.close),save);validate();v.show();input.focus();input.select();
    }
    word.oncontextmenu=e=>{e.preventDefault();edit();};word.onclick=e=>{if(e.detail===0)edit();};
    word.onpointerdown=e=>{if(e.button!==0)return;origin=[e.clientX,e.clientY];timer=setTimeout(edit,550);};
    word.onpointermove=e=>{if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>8)clearTimeout(timer);};
    word.onpointerup=word.onpointercancel=word.onpointerleave=()=>{clearTimeout(timer);origin=null;};
    return ()=>{clearTimeout(timer);observer.disconnect();};
}
