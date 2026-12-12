import {el, button, openPanel} from './ui.mjs';
import {icon} from './icons.mjs';
import {passkeyLogin, securityPanel} from './security-ui.mjs';
import {account, request, authenticate, reloadAccount, importRecords} from './store.mjs';

const messages = {
  credentials: '邮箱或密码没对上，再试试？',
  password: '密码需要 10 到 128 个字符。',
  email: '再检查一下邮箱地址吧。',
  invalid_code: '验证码不对或已过期，试试最新那封邮件。',
  registered: '这个邮箱已经注册过啦，去登录吧。',
  not_registered: '这个邮箱还没有账号，先去注册吧。',
  email_unavailable: '邮件没能发出去，请稍后重试。',
  slow_down: '操作有点快，歇一会儿再试吧。',
  unsaved: '还有记录没传上去，联网后再试一次吧。',
  guest_unsaved: '有游客记录没能保存，请检查浏览器存储空间。',
  conflict: '云端已有记录，刷新后再查看吧。',
  signed_out: '登录已过期，请重新登录。',
  account_changed: '账号已切换，请刷新页面。'
};
const states = {
  pending: '正在同步…', synced: '已同步', retry: '等待重新同步', expired: '请重新登录',
  refresh: '云端有新记录', too_large: '记录太大，暂时无法同步', offline: '网络断开了，等待重连'
};
function feedback(out, message, ok = false) {
  out.hidden = !message;
  out.classList.toggle('success', ok);
  out.textContent = message;
}
function showError(out, error) {
  feedback(out, messages[error.message] || '连接没成功，请稍后再试。');
}

function inputField(form, name, label, type, autocomplete, placeholder) {
  const group = el('div', 'auth-field');
  const title = el('label', '', label);
  const line = el('div', 'auth-input');
  const input = el('input');
  input.id = title.htmlFor = 'red-' + name;
  Object.assign(input, {type, name, placeholder, autocomplete, required: true});
  input.spellcheck = false;
  line.append(input);
  group.append(title, line);
  form.append(group);
  return input;
}

let nextSend = 0;
function credentials(mode = 'login', previousEmail = '') {
  const login = mode === 'login', reset = mode === 'reset';
  const title = login ? '登录题本' : reset ? '重设密码' : '注册账号';
  const dialog = openPanel(title, panel => {
    panel.classList.add('auth-dialog');
    const form = el('form');
    form.method = 'post';
    const email = inputField(form, 'email', '邮箱', 'email', 'email', '你的邮箱地址');
    email.value = previousEmail;
    email.maxLength = 254;
    const out = el('p', 'auth-result');
    out.setAttribute('role', 'status');
    out.hidden = true;
    let code, send, interval, busy = false;
    const tick = () => {
      if (!send) return;
      const seconds = Math.ceil((nextSend - Date.now()) / 1000);
      send.disabled = busy || seconds > 0;
      send.textContent = seconds > 0 ? seconds + ' 秒后重发' : '获取验证码';
    };
    if (!login) {
      code = inputField(form, 'code', '邮箱验证码', 'text', 'one-time-code', '8 位数字');
      Object.assign(code, {inputMode: 'numeric', maxLength: 8, pattern: '[0-9]{8}'});
      send = button('获取验证码', null, null, 'quiet');
      code.parentElement.append(send);
      tick();
      interval = setInterval(() => { if (!busy) tick(); }, 1000);
      panel.addEventListener('close', () => clearInterval(interval), {once: true});
      send.onclick = async () => {
        if (busy || !email.reportValidity()) return;
        busy = true;
        send.disabled = true;
        send.textContent = '发送中…';
        feedback(out, '');
        try {
          await request('code', {email: email.value, purpose: mode});
          nextSend = Date.now() + 60000;
          feedback(out, '邮件发出啦，验证码 10 分钟内有效。', true);
          code.focus();
        } catch (error) { showError(out, error); }
        finally { busy = false; tick(); }
      };
    }
    const password = inputField(form, 'password', reset ? '新密码' : '密码', 'password',
      login ? 'current-password' : 'new-password', login ? '输入密码' : '至少 10 个字符');
    password.maxLength = 128;
    if (!login) password.minLength = 10;
    const reveal = button('', 'eye', null, 'quiet reveal-password');
    reveal.setAttribute('aria-label', '显示密码');
    reveal.setAttribute('aria-pressed', 'false');
    reveal.onclick = () => {
      const visible = password.type === 'password';
      password.type = visible ? 'text' : 'password';
      reveal.setAttribute('aria-pressed', String(visible));
      reveal.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
    };
    password.parentElement.append(reveal);
    const carry = el('input');
    carry.type = 'checkbox';
    if (account.hasGuest && mode === 'register') {
      const label = el('label', 'auth-carry');
      label.append(carry, '带上本机的游客记录');
      form.append(label);
    }
    const submit = button(login ? '登录' : reset ? '更新密码并登录' : '验证并注册', null, null, 'primary');
    submit.type = 'submit';
    const links = el('div', 'auth-links');
    const switchTo = (label, target) => {
      const b = button(label, null, null, 'quiet');
      b.onclick = () => { if (!busy) { panel.close(); credentials(target, email.value); } };
      links.append(b);
    };
    if (login) {
      switchTo('注册账号', 'register');
      switchTo('忘记密码？', 'reset');
    } else switchTo('返回登录', 'login');
    if (reset) form.append(el('p','security-description','重设后会退出其他设备，并移除原来的通行密钥。'));
    form.append(out, submit);
    const passkey = login && passkeyLogin(out);
    if (passkey) form.append(passkey);
    form.append(links);
    panel.append(form);
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const label = submit.textContent;
      busy = true;
      tick();
      submit.disabled = true;
      submit.textContent = login ? '正在登录…' : '正在验证…';
      feedback(out, '');
      try {
        await authenticate(mode, {email: email.value, password: password.value, code: code?.value}, carry.checked);
      } catch (error) {
        showError(out, error);
        busy = false;
        submit.disabled = false;
        submit.textContent = label;
        tick();
      }
    };
  });
  dialog.querySelector(previousEmail ? 'input[name=code],input[name=password]' : 'input[name=email]').focus();
}

function profile() {
  const panel = openPanel('我的账号', dialog => {
    dialog.classList.add('auth-dialog');
    const email = el('strong', 'profile-email', account.user.email);
    const state = el('div', 'profile-state');
    state.setAttribute('role', 'status');
    const render = () => {
      state.dataset.status = account.status;
      state.replaceChildren(icon(account.status === 'synced' ? 'correct' : 'sync'), states[account.status] || '');
    };
    render();
    window.addEventListener('coursebook:account', render);
    dialog.addEventListener('close', () => window.removeEventListener('coursebook:account', render), {once: true});
    const out = el('p', 'auth-result');
    out.hidden = true;
    out.setAttribute('role', 'alert');
    const actions = el('div', 'profile-actions');
    function item(text, glyph, run, style = 'ghost') {
      const b = button(text, glyph, null, style);
      b.onclick = async () => {
        feedback(out, '');
        for (const node of actions.children) node.disabled = true;
        try { await run(); }
        catch (error) {
          showError(out, error);
          for (const node of actions.children) node.disabled = false;
        }
      };
      actions.append(b);
    }
    if (account.empty && account.hasGuest) item('导入本机游客记录', 'book', importRecords, 'primary');
    item('同步并刷新', 'sync', () => reloadAccount());
    item('退出登录', 'logout', () => reloadAccount(true));
    const settings = el('div','security-panel');
    dialog.append(email, state, settings, out, actions);
    void securityPanel(settings,out);
  });
  panel.querySelector('.panel-close').focus();
}

export function setupAccount() {
  const toggle = button('', 'user', null, 'quiet');
  toggle.id = 'open-account';
  toggle.setAttribute('aria-haspopup', 'dialog');
  const label = el('span', 'account-label');
  toggle.append(label);
  document.getElementById('tools').before(toggle);
  function render() {
    const active = account.user && account.status !== 'expired';
    label.textContent = active ? '我的账号' : '登录';
    toggle.dataset.status = account.status;
    toggle.disabled = account.status === 'loading';
    const text = active ? '我的账号，' + states[account.status] : account.status === 'expired' ?
      '登录已过期，请重新登录' : account.status === 'offline' ? '暂时连不上账号，当前为游客模式' : '登录或注册';
    toggle.title = text;
    toggle.setAttribute('aria-label', text);
  }
  render();
  window.addEventListener('coursebook:account', render);
  toggle.onclick = () => {
    if (account.user && account.status !== 'expired') profile();
    else credentials('login', account.user?.email);
  };
  const openRequested = () => {
    if (account.status === 'loading') return;
    const params = new URL(location.href).searchParams;
    if (!params.has('account') && (!params.has('practice') || account.user)) return;
    if (account.user) history.replaceState(null,'',location.pathname);
    window.removeEventListener('coursebook:account',openRequested);
    toggle.click();
  };
  window.addEventListener('coursebook:account',openRequested);
  openRequested();
}
