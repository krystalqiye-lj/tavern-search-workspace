// Each search field owns its popup. Focus stays in the field while browsing results.
let sequence=0;

export function attachSuggestions(form,field,find){
    const list=document.createElement('div');
    list.className='ed-suggestions';
    list.id='ts-suggestions-'+(++sequence);
    list.setAttribute('role','listbox');
    list.setAttribute('aria-label','可打开的功能路径');
    form.setAttribute('role','search');
    field.id='ts-search-field-'+sequence;
    const label=document.createElement('label');
    label.htmlFor=field.id;label.className='ed-visually-hidden';label.textContent='搜索酒馆';
    form.prepend(label);
    field.setAttribute('role','combobox');
    field.setAttribute('aria-autocomplete','list');
    field.setAttribute('aria-controls',list.id);
    field.autocomplete='off';
    form.append(list);
    let active=-1,options=[],composing=false;
    function close(){
        list.hidden=true;active=-1;
        field.removeAttribute('aria-activedescendant');
        field.setAttribute('aria-expanded','false');
    }
    function show(){
        const term=field.value.trim();
        if(!term || composing){close();return;}
        options=find(term).slice(0,4);
        if(!options.length){close();return;}
        list.replaceChildren();
        active=-1;field.removeAttribute('aria-activedescendant');
        for(const [i,item] of options.entries()){
            const row=document.createElement('div'),label=document.createElement('strong'),path=document.createElement('small');
            row.id=list.id+'-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected','false');
            label.textContent=item.title;path.textContent=item.path;
            row.append(label,path);
            row.addEventListener('mousedown',event=>event.preventDefault());
            row.onclick=()=>{close();item.open();};
            list.append(row);
        }
        list.hidden=false;field.setAttribute('aria-expanded','true');
    }
    close();
    field.addEventListener('input',show);field.addEventListener('focus',show);
    field.addEventListener('compositionstart',()=>{composing=true;close();});
    field.addEventListener('compositionend',()=>{composing=false;show();});
    field.addEventListener('keydown',event=>{
        if(composing||event.isComposing||event.keyCode===229)return;
        if(event.key==='Escape'&&!list.hidden){event.preventDefault();event.stopPropagation();close();return;}
        if(list.hidden)return;
        if(event.key==='Enter'&&active>=0){event.preventDefault();options[active].open();close();return;}
        if(!['ArrowDown','ArrowUp'].includes(event.key))return;
        event.preventDefault();
        active=(active<0?(event.key==='ArrowDown'?0:options.length-1):(active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length);
        for(const [i,row] of [...list.children].entries())row.setAttribute('aria-selected',String(i===active));
        field.setAttribute('aria-activedescendant',list.children[active].id);
        list.children[active].scrollIntoView({block:'nearest'});
    });
    form.addEventListener('submit',event=>{if(composing){event.preventDefault();event.stopImmediatePropagation();}},true);
    form.addEventListener('focusout',event=>{if(!form.contains(event.relatedTarget))close();});
}
