import {account, request, authenticate} from './store.mjs';
import {button, el, openPanel} from './ui.mjs';

const main = 'https://rettheory.top';
const auth = () => window.SimpleWebAuthnBrowser;
const supported = () => !!auth()?.browserSupportsWebAuthn();
const post = (action, payload = {}) => request(action, {userId:account.user.id, ...payload});
const errors = {
  InvalidStateError:'这台设备已保存过通行密钥。',
  NotAllowedError:'已取消，也可以用密码登录。',
  AbortError:'操作已取消。', passkey_failed:'通行密钥验证没成功，请重新试一次。',
  key_limit:'最多保存 8 个通行密钥，请先移除不用的密钥。',
  link_expired:'绑定请求已过期，请重新发起。',
  already_linked:'其中一个账号已绑定，请先解除原来的绑定。',
  signed_out:'请重新登录后再操作。', account_changed:'账号已切换，请刷新页面。'
};

function action(label, run, out, style = 'ghost', glyph) {
  const b = button(label,glyph,null,style);
  b.onclick = async () => {
    b.disabled = true;
    b.setAttribute('aria-busy','true');
    out.hidden = true;
    out.classList.remove('success');
    try { await run(); }
    catch (err) {
      out.textContent = errors[err.name] || errors[err.message] || '暂时没连上，请稍后再试。';
      out.hidden = false;
    } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
  };
  return b;
}

export function passkeyLogin(out) {
  if (!supported()) return null;
  return action('用通行密钥登录', async () => {
    const optionsJSON = await request('passkey-options',{});
    const response = await auth().startAuthentication({optionsJSON});
    await authenticate('passkey-login',{response},false);
  },out,'ghost','passkey');
}

function confirmAction(title, description, yes) {
  return new Promise(resolve => {
    const dialog = openPanel(title, box => {
      box.classList.add('auth-dialog');
      const actions = el('div','action-group');
      const cancel = button('取消'), ok = button(yes,null,null,'primary');
      cancel.onclick = () => box.close();
      ok.onclick = () => box.close('yes');
      actions.append(cancel,ok);
      box.append(el('p','security-description',description),actions);
    });
    dialog.addEventListener('close',()=>resolve(dialog.returnValue === 'yes'),{once:true});
  });
}

function passkeys(initial, refresh) {
  let keys = initial;
  openPanel('通行密钥', panel => {
    panel.classList.add('auth-dialog');
    const list = el('div','credential-list');
    const out = el('p','auth-result');
    out.hidden = true;
    out.setAttribute('role','status');
    const name = el('input');
    name.placeholder = '设备名称（选填）';
    name.setAttribute('aria-label','设备名称');
    name.maxLength = 32;
    const input = el('div','auth-input');
    input.append(name);
    const add = action('添加通行密钥',async () => {
      const optionsJSON = await post('passkey-create');
      const response = await auth().startRegistration({optionsJSON});
      const result = await post('passkey-save',{response,name:name.value});
      keys = result.keys; name.value=''; draw(); refresh(keys);
    },out,'primary','passkey');
    function draw() {
      list.replaceChildren();
      if (!keys.length) list.append(el('p','security-description','下次登录，解锁设备就好。'));
      for (const key of keys) {
        const row = el('div','credential-row');
        const text = el('div');
        const when = new Date(key.lastUsed || key.created).toLocaleDateString('zh-CN');
        text.append(el('strong','',key.name), el('small','',(key.lastUsed ? '上次使用 ' : '添加于 ') + when));
        const remove = action('移除', async () => {
          if (!await confirmAction('移除通行密钥？', '移除后，这把密钥将无法登录题本。','移除')) return;
          keys = (await post('passkey-delete',{id:key.id})).keys;
          draw(); refresh(keys);
        },out,'quiet');
        remove.setAttribute('aria-label','移除 '+key.name);
        row.append(text, remove); list.append(row);
      }
    }
    draw();
    panel.append(list,out);
    if (supported()) {
      const form = el('div','profile-actions');
      form.append(input,add);panel.append(form);
    } else panel.append(el('p','security-description','当前浏览器不支持添加通行密钥。'));
  });
}

async function bind(out) {
  const challenge = await post('link-start');
  const response = await fetch(main+'/api/account/coursebook/authorize', {
    method:'POST', credentials:'include', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000),
    headers:{'Content-Type':'application/json','X-Coursebook':'1'}, body:JSON.stringify(challenge)
  });
  if (response.status === 401) {
    const link = el('a','','登录主站后再绑定');
    link.href = main+'/login?next=/account';
    link.rel = 'noopener noreferrer'; link.target = '_blank';
    out.replaceChildren(link); out.hidden = false;
    return;
  }
  if (!response.ok) throw Error('unavailable');
  const result = await response.json();
  if (!result.same && !await confirmAction('邮箱不一样，确认绑定吗？',
    '主站 UID '+result.uid+' 将能查看你的进度、错题和星标数量。','确认绑定')) return;
  return (await post('link-finish',{proof:result.proof})).link;
}

export async function securityPanel(section, out) {
  section.textContent = '正在读取账号设置…';
  try {
    const info = await post('manage');
    function render() {
      const keys = action('通行密钥', () => passkeys(info.keys, updated => {
        info.keys = updated; render();
      }),out,'quiet','passkey');
      keys.append(el('small','',info.keys.length ? info.keys.length + ' 把' : '添加'));
      const linked = info.link;
      const mainButton = action(linked ? '已绑定主站' : '绑定主站账号',async()=>{
        if (!linked) {
          info.link = await bind(out);
          if (info.link) render();
        } else if (await confirmAction('解除主站绑定？','主站上的学习统计会被删除，题本记录会保留。','解除绑定')) {
          await post('unlink'); info.link = null; render();
        }
      },out,'quiet','link');
      mainButton.append(el('small','',linked ? 'UID '+linked.uid+' · 解绑' : '仅自己可见'));
      const description = el('p','security-description', linked?.pending ?
        '正在重试同步主站统计。' : '主站仅显示各科进度、错题数和星标数。');
      section.replaceChildren(keys,mainButton,description);
      if (linked) {
        const view = el('a','','查看主站账号');
        view.href = main+'/account';view.target = '_blank';view.rel='noopener noreferrer';
        description.append(' ',view);
      }
    }
    render();
  } catch {
    section.replaceChildren(action('重新读取账号设置',()=>securityPanel(section,out),out,'quiet'));
  }
}
