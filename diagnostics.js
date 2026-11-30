import {copyActions} from './error-copy.js';
const rules=[
    ['save',/could not be saved|unable to save|failed to save|无法保存|保存失败|保存不了/i,'这次修改还没保存','先复制刚刚输入的文字。另开一个页面，用平时的地址进入酒馆。能打开后，回到原页面再点保存。','聊天 保存',''],
    ['csrf',/csrf/i,'酒馆需要重新确认你的登录状态','先复制还没发送或保存的文字。重新打开你平时用的酒馆地址，登录后再试。','session 多用户',''],
    ['card',/could not import character|invalid character card|角色卡.*(?:无效|损坏)|无法导入角色|导入角色.*失败/i,'酒馆没能读出这张角色卡','点「导入文件」，选择分享者发来的原文件。如果收到的是聊天截图或压缩过的图片，请对方再发一次原文件。','角色卡 导入失败','manage'],
    ['world',/world info.*(?:invalid|no entries)|failed to import world|世界书.*(?:无效|没有条目|失败)/i,'酒馆没能读出这本世界书','点「导入文件」，选中原文件，看识别结果是不是世界书。如果仍然失败，请分享者重新导出一份。','世界书 导入','world'],
    ['quota',/insufficient[_ ]quota|exceeded.*current quota|余额不足|额度耗尽|配额不足/i,'这个账号的可用额度可能用完了','打开提供模型服务的网站，登录你拿密钥时用的账号，查看剩余额度。还有额度的话，再看看它有没有限制每分钟能发几次消息。','API quota','api'],
    ['auth',/\b401\b|unauthorized|invalid[_ ]api[_ ]key|incorrect api key|密钥无效|身份验证失败/i,'连接时没能验证你的身份','如果刚才在连模型，打开下方的连接设置，选好服务商，把这家的密钥重新粘贴进去，再点「连接」。如果刚才在登录酒馆，先重新登录。','API key connection','api'],
    ['access',/\b403\b|forbidden|permission denied|权限不足|没有权限/i,'当前账号没有使用权限','如果刚才在连模型，到服务商网站看这个账号能用哪些模型，再回来选择其中一个。如果打开酒馆时就被拦住，请酒馆管理员检查你的访问权限。','API forbidden 权限','api'],
    ['limit',/\b429\b|rate[_ ]limit|too many requests|请求过于频繁|限流/i,'消息发得太快了','先停一下。如果原提示写了要等多久，等够时间再发一次。如果还是同样的提示，到服务商网站看账号的使用限额。','API rate limit','api'],
    ['url',/invalid.*(?:endpoint|url)|not a valid url|不是有效的\s*url|无效的.*(?:端点|url)|端点.*无效|地址.*无效/i,'连接地址可能填错了','在服务商的连接说明里找到它提供给酒馆使用的地址。把整段复制到连接设置的地址栏，再点「连接」。','custom endpoint connection','api'],
    ['missing',/\b404\b|model[_ ]not[_ ]found|模型不存在/i,'没找到这个地址或模型','把连接设置里的地址和服务商给你的地址对照一下。然后打开模型列表，选一个这个账号可以用的模型再试。','model endpoint','api'],
    ['context',/context[_ ]length|maximum context|too many tokens|上下文.*(?:超|过长)|提示词都没空间/i,'这次发给模型的文字可能太多了','保留当前聊天，另开一段对话，只发一句短消息。如果新对话能回复，再回到原对话，减少一次发送的聊天记录或背景资料。','上下文 context length','preset'],
    ['timeout',/timed?\s*out|timeout|etimedout|超时|\b504\b/i,'等了太久，还没收到回复','稍等一会儿，再发一句短消息试试。如果每次都要等很久，去服务商网站看看有没有维护通知。','API timeout','api'],
    ['network',/failed to fetch|networkerror|network error|econnrefused|econnreset|enotfound|无法访问 ST 服务器|st server cannot be reached|网络错误|连接被拒绝/i,'运行酒馆的设备没连上模型服务','如果你在手机上聊天，先到运行酒馆的电脑上试着打开模型服务的网站。如果模型也装在电脑上，看看它是否已经启动，再回酒馆点「连接」。','self-hosted api 网络','api'],
    ['service',/\b50[023]\b|bad gateway|service unavailable|internal server error/i,'这次请求没能处理完','稍等一会儿，再试一次。如果还是同样的报错，看看酒馆能不能正常打开，再到模型服务的网站看有没有维护通知。','API connection','api'],
];
const unknown={id:'unknown',title:'还没有足够线索确定原因',step:'你刚才是在打开酒馆、连接模型，还是发送消息？把这一步和看到的提示写在下面。有错误码就点「复制错误码」，没有的话可以点「复制报错原文」。',terms:'FAQ 常见问题',page:''};
export function diagnose(text){
    const input=String(text||'').slice(0,4000);
    const match=rules.find(([,pattern])=>pattern.test(input));
    if(!match)return unknown;
    const [id,,title,step,terms,page]=match;
    return {id,title,step,terms,page};
}
export function wantsDiagnosis(text){
    return /报错|出错|错误|排查|故障|连不上|连接不上|链接不上|连接失败|连不起来|无法连接|无法访问|联不上|接不上|不通|超时|失败|保存不了|导不进|打不开|没反应|失效|加载不出|发不出去|用不了|不生效|\berror\b/i.test(text)||diagnose(text).id!=='unknown';
}
export function watchConnect(report){
    let lastClick=-Infinity;
    const click=event=>{if(event.target.closest?.('.api_button'))lastClick=performance.now();};
    document.addEventListener('click',click,true);
    const previous=window.fetch;
    function monitored(input,...rest){
        const result=previous.call(this,input,...rest);
        if(performance.now()-lastClick>60000)return result;
        let url;try{url=new URL(input instanceof Request?input.url:input,location.href);}catch{return result;}
        if(url.origin!==location.origin||!/^\/api\/backends\/[\w-]+\/status$/.test(url.pathname))return result;
        result.then(async response=>{
            const status=response.ok?'':'HTTP '+response.status;
            let data;
            if(response.headers.get('content-type')?.includes('json')){
                try{data=await response.clone().json();}catch{ /* A status may still be available. */ }
            }
            if(!status && (!data?.error || data.bypass))return;
            const hint=[status,data?.message,typeof data?.error==='string'?data.error:data?.error?.message,data?.error?.code,data?.code]
                .filter(v=>(typeof v==='string'&&v.length)||typeof v==='number').join(' · ');
            report(diagnose(hint),'模型连接检查',safeNetworkText(hint));
        },error=>{if(error?.name!=='AbortError')report(diagnose(error?.message),'模型连接检查',safeNetworkText(error?.message));}).catch(()=>{});
        return result;
    }
    window.fetch=monitored;
    return ()=>{document.removeEventListener('click',click,true);if(window.fetch===monitored)window.fetch=previous;};
}
function safeNetworkText(text){
    return String(text||'').replace(/\b(?:sk|sess)-[\w-]+|\bBearer\s+[^\s,;]+|([?&](?:key|token|api_key)=)[^&\s]+/gi,'〔已隐藏密钥〕');
}
export function monitorErrors(report){
    const toast='#toast-container .toast-error,#toast-container .toast-warning',popup='dialog.popup[open] .popup-content';
    const seen=new WeakMap();
    function inspect(node){
        if(!node.isConnected)return;
        const isToast=node.matches(toast);
        let raw;
        if(isToast){
            raw=[...node.querySelectorAll(':scope > .toast-title,:scope > .toast-message')].map(e=>(e.innerText||e.textContent).trim()).filter(Boolean).join('\n');
        }else{
            if(node.querySelector('input:not([readonly]):not([type=hidden]),select,textarea:not([readonly]),form'))return;
            const content=node.cloneNode(true);content.querySelectorAll('.ts-error-tools,#toast-container,script,style').forEach(el=>el.remove());
            for(const field of content.querySelectorAll('textarea[readonly],input[readonly]'))field.replaceWith(document.createTextNode(field.value||field.textContent));
            content.querySelectorAll('h1,h2,h3,h4,p,br,pre,div,li').forEach(el=>el.append('\n'));
            raw=content.textContent.trim();
            const heading=node.querySelector('h1,h2,h3,h4,strong,b')?.textContent.trim()||'';
            if(!/error|failed|failure|exception|报错|错误|失败|异常/i.test(heading||raw.slice(0,90)) && diagnose(raw).id==='unknown')return;
        }
        if(!raw||seen.get(node)===raw)return;
        const info=diagnose(raw);
        if(isToast && node.matches('.toast-warning') && info.id==='unknown' && !wantsDiagnosis(raw) && !/invalid|unsupported|corrupt|无效|不支持|损坏/i.test(raw))return;
        seen.set(node,raw);
        const old=node.querySelector(':scope > .ts-error-tools');old?.remove();
        node.append(copyActions(raw));
        report(info,isToast?'酒馆原始提示':'酒馆报错窗口',raw,true);
    }
    function collect(target,set){
        const el=target?.nodeType===1?target:target?.parentElement;
        if(!el || el.closest('.ts-error-tools'))return;
        const owner=el.closest(toast+','+popup);if(owner)set.add(owner);
    }
    const selector=toast+','+popup;
    const observer=new MutationObserver(records=>{
        const changed=new Set();
        for(const record of records){
            collect(record.target,changed);
            if(record.type==='attributes')record.target.querySelectorAll(selector).forEach(el=>changed.add(el));
            for(const node of record.addedNodes){
                if(node.nodeType!==1||node.matches('.ts-error-tools'))continue;
                if(node.matches(selector))changed.add(node);
                if(node.childElementCount)node.querySelectorAll(selector).forEach(el=>changed.add(el));
            }
        }
        changed.forEach(inspect);
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open']});
    document.querySelectorAll(selector).forEach(inspect);
    let traffic;
    if(typeof PerformanceObserver==='function'&&PerformanceObserver.supportedEntryTypes?.includes('resource')){
        traffic=new PerformanceObserver(list=>{
            for(const entry of list.getEntries()){
                if(!(entry.responseStatus>=400)||!['fetch','xmlhttprequest'].includes(entry.initiatorType))continue;
                const url=new URL(entry.name,location.href);
                if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))continue;
                const source=/^\/api\/backends\//.test(url.pathname)?'模型请求':/^\/api\/chats\//.test(url.pathname)?'聊天请求':'酒馆请求';
                report(diagnose(String(entry.responseStatus)),source,'HTTP '+entry.responseStatus);
            }
        });
        traffic.observe({entryTypes:['resource']});
    }
    const runtime=event=>{if(event instanceof ErrorEvent && event.message&&!/ResizeObserver loop|^Script error\.?$/i.test(event.message))report(diagnose(event.message),'页面运行错误',safeNetworkText(event.message));};
    const rejected=event=>{if(event.reason?.name!=='AbortError'){const raw=safeNetworkText(typeof event.reason==='string'?event.reason:event.reason?.message);report(diagnose(raw),'页面操作',raw);}};
    window.addEventListener('error',runtime);
    window.addEventListener('unhandledrejection',rejected);
    const restore=watchConnect(report);
    return ()=>{restore();observer.disconnect();traffic?.disconnect();window.removeEventListener('error',runtime);window.removeEventListener('unhandledrejection',rejected);};
}
