import { doNewChat, isChatSaving, isGenerating, menu_type, select_selected_character } from '/script.js';
import { SWIPE_DIRECTION, SWIPE_SOURCE } from '/scripts/constants.js';
import { favsToHotswap } from '/scripts/RossAscends-mods.js';

const context = () => SillyTavern.getContext();
const byAvatar = avatar => context().characters.find(card => card?.avatar === avatar);
const isFavorite = card => [true, 'true'].includes(card.data?.extensions?.fav ?? card.fav);
const serif = 'jr-title';

// The template stays inert. Card HTML, styles and resource URLs never enter the journal.
function plain(value) {
    const template = document.createElement('template');
    template.innerHTML = String(value || '');
    template.content.querySelectorAll('style,script,template,iframe,noscript,svg').forEach(node => node.remove());
    template.content.querySelectorAll('p,div,br,li,summary').forEach(node => node.prepend(' '));
    return template.content.textContent.replace(/\s+/g, ' ').trim();
}

function cardNotes(card) {
    return plain(card.data?.creator_notes || card.creatorcomment);
}

function scenes(card, notes) {
    const messages = [card.first_mes || card.data?.first_mes, ...(card.data?.alternate_greetings || [])];
    if (!messages[0]) messages.shift();
    const hint = notes.match(/开[场局](?:白)?\s*[：:]\s*([^。；;\n]+)/u)?.[1];
    const titles = hint?.split(/\s*[／/、|｜]\s*/u).map(title => title.trim());
    return messages.map((message, index) => {
        const title = titles?.length === messages.length && titles[index]?.length <= 36 ? titles[index] : '';
        return { title: title || (index ? '备选开场 ' + index : '默认开场'), message, index };
    });
}

function tagsOf(card) {
    const { tags, tagMap } = context();
    const assigned = (tagMap?.[card.avatar] || []).map(id => tags?.find(tag => tag.id === id)?.name);
    return [...new Set([...(card.data?.tags || card.tags || []), ...assigned].filter(Boolean))];
}

export function createJournal({ element, action, go }) {
    let term = '', favoritesOnly = false, sort = 'name', refreshLibrary, countMoment, busy = false;
    const profile = avatar => go('profile', '', '全部', avatar);
    const tools = () => go('tools');
    const el = element;
    function photo(card, original = false) {
        const img = el('img');
        img.alt = original ? card.name + '的角色立绘' : '';
        img.loading = original ? 'eager' : 'lazy';
        img.decoding = 'async';
        const thumbnail = context().getThumbnailUrl('avatar', card.avatar);
        img.src = original ? '/characters/' + encodeURIComponent(card.avatar) : thumbnail;
        img.onerror = () => {
            img.onerror = null;
            img.src = original ? thumbnail : '/img/ai4.png';
        };
        return img;
    }

    function tile(card, original = false) {
        const button = action('', () => profile(card.avatar), 'jr-card');
        button.append(photo(card, original), el('strong', card.name));
        const caption = cardNotes(card).split(/[。！？\n]/u)[0] || tagsOf(card).slice(0, 2).join(' · ');
        if (caption) button.append(el('small', caption));
        return button;
    }

    function matches(card, words) {
        const text = [card.name, card.data?.creator, ...tagsOf(card)].join(' ').toLocaleLowerCase();
        return words.toLocaleLowerCase().trim().split(/\s+/).every(word => text.includes(word));
    }

    function hits(container, words) {
        const cards = context().characters.filter(card => card && matches(card, words));
        if (cards.length) {
            const grid = el('div', '', 'jr-grid');
            grid.append(...cards.map(card=>tile(card)));
            container.append(grid);
        }
        return cards.length;
    }

    function recent(main) {
        const cards=context().characters.filter(card=>card?.avatar && Number(card.date_last_chat)>0)
            .sort((a,b)=>b.date_last_chat-a.date_last_chat).slice(0,3);
        if(!cards.length)return;
        const section=el('div','','ed-recent');
        section.setAttribute('role','group');section.setAttribute('aria-label','最近聊过');
        const label=el('p','最近聊过 · ','ed-recent-label');
        const count=el('span',String(cards.length));
        count.setAttribute('data-count','');label.dataset.moment='counter-rolls';
        label.append(count);
        section.append(label);
        const list=el('div');
        for(const card of cards){
            const button=action('',async()=>{
                if(busy)return;
                busy=true;button.disabled=true;
                try{
                    await activate(card.avatar);
                    if(main.isConnected)go('chat');
                }catch(error){if(main.isConnected)live.textContent=error.message;}
                finally{busy=false;button.disabled=false;}
            });
            button.setAttribute('aria-label','继续和'+card.name+'聊天');
            const frame=el('span','','ed-recent-portrait'),portrait=photo(card,true);
            portrait.loading='lazy';portrait.alt='';frame.append(portrait);
            button.append(frame,el('span',card.name));list.append(button);
        }
        const live=el('small');live.setAttribute('role','status');
        section.append(list,live);main.append(section);
        Promise.all([import('./assets/moments/counter-rolls/moment.js'),import('./assets/moments/lib.js')])
            .then(([module,motion])=>{
                if(!label.isConnected)return;
                countMoment=module.default(label,{duration:650},{...motion,reduced:motion.still});
                if(motion.still())label.dataset.momentStill='static';
                label.dataset.momentMounted='1';
            }).catch(()=>{ /* The count is already rendered as text. */ });
    }
    function collection(main) {
        const head = el('div', '', 'jr-head');
        head.append(el('h1', '角色收藏册', serif), action('添加与整理', () => go('manage'), 'jr-button'));
        const bar = el('div', '', 'jr-filters');
        const field = el('input');
        field.type = 'search'; field.value = term; field.placeholder = '搜角色名、标签或作者';
        field.setAttribute('aria-label', field.placeholder);
        const select = el('select');
        select.setAttribute('aria-label', '角色排列顺序');
        for (const [value, title] of [['name','按名字'], ['recent','最近聊过'], ['added','最近添加']]) {
            const option = el('option', title); option.value = value; select.append(option);
        }
        select.value = sort;
        const fav = action('已收藏', () => { favoritesOnly = !favoritesOnly; draw(); }, 'jr-filter');
        const count = el('small'); count.setAttribute('role', 'status');
        const grid = el('div', '', 'jr-grid');
        function draw() {
            const cards = context().characters.filter(card => card && (!favoritesOnly || isFavorite(card)) && matches(card, term));
            const field = sort === 'recent' ? 'date_last_chat' : 'date_added';
            cards.sort((a,b) => (sort === 'name' ? 0 : (Number(b[field]) || 0) - (Number(a[field]) || 0)) || a.name.localeCompare(b.name,'zh'));
            fav.setAttribute('aria-pressed', String(favoritesOnly));
            count.textContent = cards.length + ' 位角色';
            grid.replaceChildren(...cards.map((card,i)=>tile(card,i===0)));
            if (!cards.length) grid.append(el('p', term || favoritesOnly ? '没有匹配的角色，可以换个词或取消收藏筛选。' : '收藏册还是空的，从「添加与整理」导入第一张卡吧。'));
        }
        field.oninput = () => { term = field.value; draw(); };
        select.onchange = () => { sort = select.value; draw(); };
        bar.append(field, fav, select, count);
        main.append(head, bar, grid);
        draw();
        refreshLibrary = draw;
    }

    function row(label, fn, hint) {
        const button = action('', fn, 'jr-row');
        const title = el('span', label);
        if (hint) title.append(el('small', hint));
        const arrow = el('span', '↗', 'jr-arrow'); arrow.setAttribute('aria-hidden','true');
        button.append(title, arrow);
        return button;
    }

    function native(id) {
        const node = document.getElementById(id);
        if (!node) throw new Error('当前酒馆没有提供这个入口。');
        node.click();
    }

    function manage(main, destination) {
        main.append(action('← 角色收藏册', () => go('roles'), 'jr-back'), el('h1', '添加与整理', serif));
        const list = el('div', '', 'jr-options');
        const file = row('从设备导入角色卡', () => native('character_import_button'), '选择保存在手机或电脑里的角色文件');
        list.append(file,
            row('从链接导入', () => native('external_import_button'), '粘贴角色卡的分享地址'),
            row('创作新角色', () => { native('rm_button_create'); tools(); }),
            row('创建群聊', () => { native('rm_button_group_chats'); tools(); }),
            row('群聊、标签与批量整理', () => { native('rm_button_characters'); tools(); }, '打开完整角色管理工具'));
        const imported = el('div', '', 'jr-imported');
        imported.setAttribute('aria-live','polite');
        const known = new Set(context().characters.map(card => card.avatar));
        refreshLibrary = () => {
            for (const card of context().characters) {
                if (!card || known.has(card.avatar)) continue;
                known.add(card.avatar);
                imported.append(row('查看新角色「' + card.name + '」', () => profile(card.avatar)));
            }
        };
        main.append(imported, list);
        if (destination === 'importCard') requestAnimationFrame(() => { file.focus(); });
    }

    async function activate(avatar) {
        if (isGenerating() || isChatSaving) throw new Error('酒馆正在生成或保存，等它完成后再试。');
        const index = context().characters.findIndex(card => card?.avatar === avatar);
        if (index < 0) throw new Error('这张卡已移动或删除，请返回收藏册。');
        await context().selectCharacterById(index);
        const current = context();
        if (current.groupId || current.characters[current.characterId]?.avatar !== avatar)
            throw new Error('酒馆还没有切换到这个角色，请稍后再试。');
        return current;
    }

    async function toggleFavorite(card) {
        const next = !isFavorite(card);
        const response = await fetch('/api/characters/merge-attributes', {
            method: 'POST', headers: context().getRequestHeaders(),
            body: JSON.stringify({ name: card.name, avatar: card.avatar, fav: next, data: { extensions: { fav: next } } }),
        });
        if (!response.ok) throw new Error('收藏状态保存失败，请再试一次。');
        await context().getOneCharacter(card.avatar);
        const current = context();
        if (isFavorite(byAvatar(card.avatar)) !== next) throw new Error('收藏已提交，请刷新核对状态。');
        if (current.characters[current.characterId]?.avatar === card.avatar && menu_type === 'character_edit')
            select_selected_character(current.characterId, { switchMenu: false });
        await favsToHotswap();
        return next;
    }

    async function startScene(avatar, index, activeView) {
        const active = await activate(avatar);
        if (!activeView()) return;
        const previous = active.getCurrentChatId();
        await doNewChat();
        const current = context();
        if (current.characters[current.characterId]?.avatar !== avatar || current.groupId ||
            !current.getCurrentChatId() || current.getCurrentChatId() === previous || current.chat.length !== 1)
            throw new Error('酒馆未能确认新对话。请打开当前对话查看。');
        if (index) {
            if (index >= (current.chat[0].swipes?.length || 0)) throw new Error('这张卡的开场已变更，请重新打开档案。');
            await current.swipe.to(null, SWIPE_DIRECTION.RIGHT, {source: SWIPE_SOURCE.SWIPE_PICKER, forceMesId: 0, forceSwipeId: index, forceDuration: 0});
            if (current.chat[0].swipe_id !== index) throw new Error('新对话已建立。打开对话后，可用第一条消息的箭头选择开场。');
        }
    }

    async function detail(main, avatar) {
        main.append(action('← 角色收藏册', () => go('roles'), 'jr-back'));
        const status = el('p', '', 'jr-status'); status.setAttribute('role','status'); main.append(status);
        const cardId = context().characters.findIndex(card => card?.avatar === avatar);
        if (cardId < 0) { status.textContent = '收藏册里没有找到这张卡。'; return; }
        try {
            if (context().characters[cardId].shallow) {
                status.textContent = '正在读取角色卡…';
                await context().unshallowCharacter(cardId);
            }
            if (!main.isConnected) return;
            const card = byAvatar(avatar);
            if (!card || card.shallow) throw new Error();
            status.textContent = '';
            const spread = el('div', '', 'jr-spread');
            const figure = el('figure'); figure.append(photo(card,true));
            const caption = el('figcaption');
            caption.append(el('span', '角色立绘'), el('i', card.data?.creator || 'Portrait'));
            figure.append(caption);
            const info = el('section', '', 'jr-profile');
            const notes = cardNotes(card);
            const intro = notes.split(/(?:[零一二三四五六七八九十\d]+[个条种幕])?开[场局](?:白)?\s*[：:]/u)[0].replace(/[。；\s]+$/u,'').trim();
            info.append(el('h1', card.name, serif));
            if (intro) info.append(el('p', intro, 'jr-subtitle'));
            const tags = tagsOf(card);
            if (tags.length) info.append(el('small', tags.join('  ·  '), 'jr-tags'));
            const buttons = el('div', '', 'jr-profile-actions');
            const leaf = el('div', '', 'jr-leaf');
            const live = el('p', '', 'jr-status'); live.setAttribute('role','status');
            const activeView = () => main.isConnected && new URLSearchParams(location.hash.slice(1)).get('to') === avatar;
            function run(fn) {
                return async () => {
                    if (busy) return;
                    busy = true; info.inert = true; live.textContent = '';
                    try { await fn(); }
                    catch (error) { if (activeView()) live.textContent = error.message || '操作未完成，请重试。'; }
                    finally { busy = false; info.inert = false; }
                };
            }
            const fav = action('', run(async () => paintFavorite(await toggleFavorite(byAvatar(avatar)))), 'jr-fav');
            function paintFavorite(value) { fav.textContent = value ? '已收藏' : '收藏角色'; fav.setAttribute('aria-pressed', String(value)); }
            paintFavorite(isFavorite(card));
            const edit = action('档案管理', () => showArchive());
            const chat = action('打开对话', run(async () => { await activate(avatar); if (activeView()) go('chat'); }), 'jr-primary');
            buttons.append(chat, fav, edit);
            function editor(target) {
                return run(async () => {
                    await activate(avatar);
                    if (!activeView()) return;
                    if (target === 'stats') document.querySelector('.rm_stats_button')?.click();
                    else if (['char_connections_button','dupe_button','delete_button'].includes(target)) native(target);
                    else go('tools','','全部',target);
                });
            }
            function showArchive() {
                edit.setAttribute('aria-pressed','true');
                const head = el('div','','jr-head'); head.append(el('h2','档案管理'),action('返回开场',showScenes,'jr-back'));
                leaf.replaceChildren(head);
                function group(title, entries) {
                    const group = el('details'); group.append(el('summary',title));
                    for (const [label,target] of entries) group.append(row(label,editor(target)));
                    leaf.append(group);
                }
                group('角色内容与设定', [['编辑人物描述','description_textarea'],['编辑开场白','firstmessage_textarea'],['作者说明与卡片样式','creators_note_styles_button'],['高级定义','advanced_div'],['角色世界书','world_button'],['绑定我的身份','char_connections_button']]);
                group('整理与备份', [['整理标签','tagInput'],['查看使用统计','stats'],['导出角色卡','export_button'],['复制角色','dupe_button'],['删除角色…','delete_button']]);
                leaf.append(row('完整角色编辑器',editor('')));
            }
            function showScenes() {
                edit.setAttribute('aria-pressed','false');
                leaf.replaceChildren(el('h2','选一幕开场'));
                const all = scenes(card, notes);
                if (!all.length) { leaf.append(el('p','这张卡没有预写开场，可以直接打开对话。')); return; }
                const preview = el('div','','jr-preview');
                const list = el('div','','jr-stories');
                for (const scene of all) {
                    const button = action('',() => {
                        for (const other of list.children) other.setAttribute('aria-pressed', String(other === button));
                        preview.replaceChildren(el('p',plain(scene.message).slice(0,230) || '此开场包含卡片自定义内容，可在对话里查看。'),
                            action('用这一幕新建对话',run(async () => { await startScene(avatar,scene.index,activeView); if (activeView()) go('chat'); }),'jr-primary'));
                    },'jr-story');
                    button.setAttribute('aria-pressed','false');
                    button.append(el('i',String(scene.index+1).padStart(2,'0')),el('span',scene.title),el('span','↗','jr-arrow')); list.append(button);
                }
                leaf.append(list, preview);
            }
            info.append(buttons, leaf, live); spread.append(figure,info); main.append(spread);
            showScenes();
        } catch { if (main.isConnected) status.textContent = '暂时读不到角色卡，请返回收藏册后重试。'; }
    }

    const current = context();
    current.eventSource.on(current.eventTypes.CHARACTER_PAGE_LOADED, () => refreshLibrary?.());
    current.eventSource.on(current.eventTypes.CHARACTER_DELETED, ({character}) => {
        const route = new URLSearchParams(location.hash.slice(1));
        if (route.get('page') === 'profile' && route.get('to') === character?.avatar) go('roles');
    });
    return { collection, recent, detail, hits, manage, leave: () => { refreshLibrary=null;countMoment?.destroy?.();countMoment=null; } };
}
