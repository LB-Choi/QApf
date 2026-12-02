const $ = id => document.getElementById(id);
const money = n => n.toLocaleString('ko-KR');
let balance = 0, amount = 0, pending = null, busy = false, ready = false;
let methods = [], selected = 'stovepay';
const charging = location.pathname === '/payment/stove';
document.body.classList.toggle('charging', charging);
$('history').hidden = charging; $('charge').hidden = !charging;
function totals() {
  $('amount').value = money(amount); $('amount').dataset.amount = String(amount);
  $('final_cash').textContent = money(amount); $('will_cash').textContent = `₩${money(amount)}`;
  $('after').textContent = `${money(balance + amount)}원`;
  const policy = methods.find(m => m.id === selected);
  document.querySelectorAll('[data-method]').forEach(button => {
    const item = methods.find(m => m.id === button.dataset.method);
    button.disabled = !!item.unavailable || amount < item.min || amount > item.max;
    button.setAttribute('aria-pressed', String(selected === item.id));
  });
  $('selected_paytool_name').textContent = policy?.name || '';
  $('paytool_info').textContent = policy ? `${policy.name} : ${money(policy.min)}원~${money(policy.max)}원 (제공 HTML 기준)` : '';
  $('btn_fillup').disabled = !ready || busy || !policy || policy.unavailable || amount < policy.min || amount > policy.max || !$('chk_payment').checked;
}
for (const increment of [1000, 3000, 5000, 10000]) {
  const button = document.createElement('button'); button.type = 'button'; button.dataset.cash = increment; button.textContent = `+ ${money(increment)}`;
  button.onclick = () => {
    if (amount + increment > 500000) { $('error').textContent = '최대 500,000원까지 선택할 수 있습니다.'; return; }
    amount += increment; $('error').textContent = ''; totals();
  }; $('cash_list').append(button);
}
$('amount_reset').onclick = () => { amount = 0; $('error').textContent = ''; totals(); };
$('btn_etc').onclick = () => { $('payment_bottom').hidden = !$('payment_bottom').hidden; $('btn_etc').setAttribute('aria-expanded', String(!$('payment_bottom').hidden)); };
for (const id of ['chk_total', 'chk_payment']) $(id).onchange = () => { $('chk_total').checked = $('chk_payment').checked = $(id).checked; totals(); };
async function load() {
  try {
    const responses = await Promise.all([fetch('/api/account'), fetch('/methods.json')]);
    if (responses.some(r => !r.ok)) throw Error();
    const [account, policies] = await Promise.all(responses.map(r => r.json()));
    methods = policies; balance = account.balance;
    for (const policy of methods) {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.method = policy.id; button.textContent = policy.name;
      button.onclick = () => { selected = policy.id; totals(); };
      $(policy.extra ? 'payment_bottom' : 'paytool_top').append(button);
    }
    document.querySelectorAll('[data-testid=balance]').forEach(el => el.textContent = money(balance));
    $('empty').hidden = account.orders.length > 0;
    for (const order of account.orders) {
      const row = document.createElement('tr');
      for (const text of [new Date(order.date).toLocaleString('ko-KR'), order.id, methods.find(m => m.id === order.method)?.name || order.method, `${money(order.amount)}원`, '충전 완료']) { const cell = document.createElement('td'); cell.textContent = text; row.append(cell); }
      $('orders').append(row);
    }
    ready = true; totals();
  } catch { $('error').textContent = '계정 정보를 불러오지 못했습니다. 페이지를 새로고침해주세요.'; }
}
$('payment').onsubmit = event => {
  event.preventDefault(); if ($('btn_fillup').disabled) return;
  $('error').textContent = '';
  pending = { amount, method: selected, agreed: $('chk_payment').checked, outcome: $('outcome').value, key: crypto.randomUUID() };
  $('confirm-detail').textContent = `${methods.find(m => m.id === selected).name} · ${money(amount)}원`; $('confirm').showModal();
};
$('close').onclick = () => $('confirm').close();
$('confirm').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
$('approve').onclick = async () => {
  if (busy || !pending) return;
  busy = true; $('approve').disabled = true; $('close').disabled = true; totals();
  try {
    const response = await fetch('/api/charge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pending) });
    const result = await response.json();
    if (!response.ok) $('error').textContent = result.error;
    else {
      $('charge').hidden = true; $('complete').hidden = false;
      $('receipt-amount').textContent = `${money(result.order.amount)}원`;
      $('receipt-id').textContent = `주문 번호: ${result.order.id}`;
      $('receipt-balance').textContent = `${money(result.balance)}원`;
    }
    $('confirm').close(); pending = null;
  } catch { $('confirm-detail').textContent = '연결 오류입니다. 모의 결제 승인을 다시 눌러 결과를 확인해주세요.'; }
  finally { busy = false; $('approve').disabled = false; $('close').disabled = false; totals(); }
};
load();
