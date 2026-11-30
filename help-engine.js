import {chineseAnswer} from './answer-language.js';
export const normalize = value => String(value).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'').replace(/这么(选|导|聊)/g,'怎么$1');

const concepts = {
    look:/美化|好看|难看|好看的|装饰|漂亮|打扮|换个样|外观|皮肤|界面样式|换个风格/,
    card:/角色卡|人物卡|人设卡|卡片|卡面|卡自带|卡本身|卡的|这张卡|这个卡|开场白|状态栏|小剧场|小手机|立绘|正则/,
    style:/聊天.*(?:美化|样式|样子|气泡|排版)|气泡|对话框|消息框|排版/,
    background:/壁纸|墙纸|背景图|换.*背景|聊天背景/,
    world:/世界书|世界观|故事背景|背景设定|背景资料|人物关系|lorebook/,
    font:/字体|字号|文字大小|看不清字|字.{0,4}(?:太[大小]|大一点|小一点|放大|缩小)|放大.{0,3}字/,
    tone:/白天|白色模式|夜间|日间|黑夜|深色|浅色|暗色|天黑|刺眼|太亮|太暗|护眼/,
    load:/导入|导进|导进去|上传|载入|放进|加进|怎么用.{0,3}文件|朋友.{0,4}发|别人.{0,4}给/,
    choose:/选|挑|切换|换个|换一个|换成/,
    people:/找人|人物|角色|聊天对象|和谁|跟谁|聊谁/,
    preset:/预设|文风|口吻|语气|写作风格|回复风格|preset/,
    self:/面具|我扮演|身份|我是谁|我的名字|我的头像|怎么称呼我/,
    api:/api|apikey|密钥|接口|服务商|模型|连不上|连接失败|接不上|key填/,
    talk:/聊天|对话|说话|打招呼|开聊|发消息|开始玩|怎么玩/,
    first:/新手|第一次|入门|怎么开始|从哪开始|要怎么|如何|怎么/,
    stuck:/不回|没回复|没反应|发不出|不理我|不能聊|聊不了|不说话|没法聊|卡住了/,
    history:/记录|旧对话|上次|存档|接着聊/,
};
const route = (id,page,title,path,help,target='')=>({id,page,title,path,help,target});
export const paths=[
    route('autoImport','imports','自动识别要导入的文件','首页 › 导入文件','点「选择文件」，看清识别出的名称，再决定导入、更新或跳过。'),
    route('appearance','settings','调整酒馆的整体外观','设置 › 用户设置 › 界面主题','如果你想改变整个界面的样子，从这里查看外观设置。','#UI-Theme-Block'),
    route('style','settings','改变聊天消息的排版','设置 › 用户设置 › 聊天样式','这里可以切换平铺、气泡或文档样式；不会改写角色卡。','#chat_display'),
    route('cardStyle','extensions','检查角色卡自带的美化','扩展 › 正则 › 当前角色的规则','卡面、状态栏或开场白可能由角色卡自己的内容或规则生成。先选中那张卡，再查看它有没有附带规则。','#scoped_scripts_block'),
    route('font','settings','调整文字大小','设置 › 用户设置 › 字体缩放','拖动字体缩放来调大或调小文字。','#font_scale'),
    route('tone','home','切换白天或夜间外观','酒馆搜索 › 右上角 › 切到日间／夜间','点击右上角的切换按钮。只影响这套搜索主题。','[data-ts-tone-button]'),
    route('background','background','更换聊天背景图','设置 › 背景 › 背景图库','从图库选一张作为背景。锁定了专属背景的对话可能单独显示。'),
    route('chatBackdrop','chat','更换聊天背景、调整亮度和模糊度','对话 › 聊天背景','可以用角色立绘、上传自己的照片，或切换到酒馆图库。拖动滑块可以边看边调。'),
    route('guide','guide','检查聊天准备情况','对话 › 开始聊天 › 准备检查','只检查已有设置，不会发送消息。'),
    route('continue','chat','回到当前对话','对话 › 当前对话','接着已有内容聊天；输入文字后再发送。'),
    route('role','roles','选择聊天对象','角色 › 角色列表','在角色列表里点你想聊天的人。'),
    route('importCard','manage','导入朋友发的角色卡','角色 › 管理角色 › 导入角色卡','选择角色卡文件，导入后再选中这个角色。','#character_import_button'),
    route('importPreset','preset','导入回复预设','设置 › 回复方式 › 当前接口的预设 › 导入','预设管的是 AI 怎么写，不是聊天对象。请使用与你当前接口对应的预设。','activePresetImport'),
    route('importWorld','world','导入世界书','设置 › 故事背景 › 导入世界书','世界书保存故事背景。先选择它的文件，再决定给哪个角色使用。','#world_import_button'),
    route('importChat','chat','导入以前的聊天记录','对话 › 对话工具 › 管理聊天文件 › 导入','先选中记录所属的角色，再打开对话工具中的聊天文件管理。','#options_button'),
    route('model','api','选择负责回复的服务或模型','设置 › 模型连接 › 服务类型与模型','先确定你使用哪家服务，再查看该服务支持的模型。','#main_api'),
    route('persona','persona','选择自己扮演的身份','角色 › 我的身份 › 面具','面具是你扮演的人，不是跟你聊天的角色。'),
    route('length','preset','调整回复长度','设置 › 回复预设 › 最大回复长度','调低上限可以让回复短一些。这里按模型的文字单位计数，与实际字数会有差别。','responseLength'),
    route('preset','preset','调整角色回复的文风','设置 › 回复方式 › 预设','选择或调整预设来改变回复风格。'),
];
const byId=new Map(paths.map(path=>[path.id,path]));
export function interpret(question) {
    const term=normalize(question), has=Object.fromEntries(Object.entries(concepts).map(([key,pattern])=>[key,pattern.test(term)]));
    function answer(ids,prompt='',ambiguous=false){return {paths:ids.map(id=>byId.get(id)),prompt,ambiguous};}
    if(!term)return answer([]);
    if(has.stuck && (!has.api || has.talk || has.people))return answer(['guide']);
    if(!has.world && (has.background || /(?:角色|人物|立绘|图片|照片|头像|壁纸).*当背景|背景.*(?:亮|暗|糊|虚化|清晰|照片|透明)|(?:背景|聊天|图片|立绘|壁纸).*(?:亮度|模糊|虚化)|(?:调整?|改|设置)(?:模糊度|亮度)/.test(term)))return answer(['chatBackdrop','background']);
    if(has.load){
        if(has.history)return answer(['importChat']);
        if(has.world)return answer(['importWorld']);
        if(has.preset)return answer(['importPreset']);
        if(has.people||has.card||/png|charx/.test(term))return answer(['importCard']);
        if(!has.look&&!has.api)return answer(['autoImport','importChat'],'不清楚文件是角色卡、预设还是世界书，可以点「导入文件」让酒馆识别。如果是聊天记录，点「导入聊天记录」。');
    }
    if(/(?:回复|回答|回话|输出|内容|写得|说得|每次写|每次回).{0,12}(?:太长|太短|长一点|短一点|短点|长点|字数|长度|啰嗦|简短|精简|太多|太少)|(?:字数|回复长度|最大回复|少写点|多写点)|(?:多|少|短|长)一?点.{0,4}(?:回复|回答)/.test(term))return answer(['length']);
    if(has.world && !has.background)return answer([]);
    if(has.font)return answer(['font']);
    if(has.tone)return answer(['tone']);
    if(has.card && (has.look||/正则|开场白|状态栏|小剧场|小手机|卡面/.test(term)))return answer(['cardStyle']);
    if(has.style)return answer(['style','background']);
    if(has.look)return answer(['style','cardStyle','appearance'],'你想改整个聊天窗口，还是某张角色卡自己的样子？它们不是同一个设置。',true);
    if(has.self)return answer(['persona']);
    if(has.api)return answer(['model']);
    if(has.preset)return answer(['preset']);
    if(has.history)return answer(['continue']);
    if(has.people && (has.choose||/找|跟谁|和谁/.test(term)))return answer(['role']);
    if(has.talk && (has.first||/开始|想聊/.test(term)))return answer(['guide']);
    if(has.choose && !has.people && term.length<18)return answer(['role','model','preset','persona'],'你想选什么？选聊天对象、选回复模型和选自己扮演的身份，入口不同。',true);
    return answer([]);
}
export function rankFeatures(question,features,limit=6) {
    const term=normalize(question);
    if(term.length<2)return [];
    const clean=term.replace(/我想要|请问|我想|能不能|可不可以|要怎么|怎么|如何|在哪里|在哪|酒馆里|我应该|一下|请帮我|能否|呢|吗/g,'');
    if(clean.length<2)return [];
    const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
    const tokens=[...segmenter.segment(clean)].map(part=>part.segment).filter(word=>word.length>=2);
    return features.map(feature=>{
        const title=normalize(feature.title),text=normalize(feature.keywords||feature.title);
        const score=(title===clean?90:title.includes(clean)?50:0)+(text.includes(clean)?30:0)+tokens.reduce((sum,token)=>sum+(title.includes(token)?12:text.includes(token)?5:0),0);
        return {feature,score};
    }).filter(hit=>hit.score>0).sort((first,second)=>second.score-first.score).slice(0,limit).map(hit=>hit.feature);
}
export function parseAdvice(raw,allowed) {
    const value=JSON.parse(String(raw).trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,''));
    if(typeof value.answer!=='string'||!value.answer.trim()||!Array.isArray(value.ids))throw new Error('invalid advice');
    const answer=chineseAnswer(value.answer);if(!answer)throw new Error('解答需要使用中文');
    return {answer:answer.slice(0,650),ids:[...new Set(value.ids)].filter(id=>allowed.has(id)).slice(0,3)};
}
