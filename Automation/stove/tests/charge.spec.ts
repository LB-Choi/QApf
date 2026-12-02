import { test, expect, Page } from '@playwright/test';
async function prepare(page: Page, method = '신용카드') {
  await page.goto('/');
  await page.getByRole('link', { name: '캐시 충전', exact: true }).click();
  await page.getByRole('button', { name: '+ 10,000', exact: true }).click();
  if (['신용카드', '휴대폰'].includes(method)) await page.getByRole('button', { name: '기타 결제수단', exact: true }).click();
  await page.getByRole('button', { name: method, exact: true }).click();
  await page.locator('#chk_total').check();
}
async function approve(page: Page) {
  await page.getByRole('button', { name: '충전하기', exact: true }).click();
  await page.getByRole('button', { name: '모의 결제 승인', exact: true }).click();
}
for (const method of ['신용카드', '카카오페이', '휴대폰']) {
  test(`${method}: 완료 및 내역, 새로고침 후 잔액`, async ({ page }) => {
    const external: string[] = [];
    page.on('request', req => { if (new URL(req.url()).hostname !== '127.0.0.1') external.push(req.url()); });
    await prepare(page, method); await approve(page);
    await expect(page.getByRole('heading', { name: '충전이 완료되었습니다' })).toBeVisible();
    await expect(page.locator('#receipt-balance')).toHaveText('10,000원');
    await page.reload();
    await page.goto('/History/UserCashList.aspx');
    await expect(page.getByTestId('balance').first()).toHaveText('10,000');
    await expect(page.locator('#orders tr')).toHaveCount(1);
    await expect(page.locator('#orders')).toContainText(method);
    expect(external).toEqual([]);
  });
}
test('금액 누적, 초기화, 전체/개별 동의 연동', async ({ page }) => {
  await page.goto('/payment/stove');
  await expect(page.locator('#btn_fillup')).toBeDisabled();
  await page.getByRole('button', { name: '+ 1,000', exact: true }).click();
  await page.getByRole('button', { name: '+ 3,000', exact: true }).click();
  await expect(page.locator('#amount')).toHaveValue('4,000');
  await expect(page.locator('#will_cash')).toHaveText('₩4,000');
  await expect(page.locator('#btn_fillup')).toBeDisabled();
  await page.locator('#chk_total').check();
  await expect(page.locator('#chk_payment')).toBeChecked();
  await expect(page.locator('#btn_fillup')).toBeEnabled();
  await page.locator('#chk_payment').uncheck();
  await expect(page.locator('#chk_total')).not.toBeChecked();
  await expect(page.locator('#btn_fillup')).toBeDisabled();
  await page.locator('#amount_reset').click();
  await expect(page.locator('#amount')).toHaveValue('0');
});
for (const outcome of ['failure', 'cancel', 'timeout']) {
  test(`${outcome}: 잔액 불변 후 재시도 성공`, async ({ page }) => {
    await prepare(page);
    await page.getByText('QA 시나리오 설정').click();
    await page.getByLabel('모의 결제 결과').selectOption(outcome);
    await approve(page); await expect(page.getByRole('alert')).not.toBeEmpty();
    const account = await (await page.request.get('/api/account')).json();
    expect(account).toEqual({ balance: 0, orders: [] });
    await page.getByLabel('모의 결제 결과').selectOption('success');
    await approve(page);
    await expect(page.locator('#receipt-balance')).toHaveText('10,000원');
  });
}
test('확인창에서 돌아가면 충전하지 않음', async ({ page }) => {
  await prepare(page); await page.getByRole('button', { name: '충전하기', exact: true }).click();
  await page.getByRole('button', { name: '돌아가기', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect((await (await page.request.get('/api/account')).json()).balance).toBe(0);
});
test('서버 검증 및 동시 중복 주문 방지', async ({ request }) => {
  await request.get('/api/account');
  const data = { amount: 100000, method: 'card', agreed: true, outcome: 'success', key: 'test-order-0001' };
  for (const invalid of [{ amount: 999 }, { amount: 100001 }, { agreed: false }, { method: 'invalid' }]) {
    expect((await request.post('/api/charge', { data: { ...data, ...invalid } })).status()).toBe(400);
  }
  const results = await Promise.all(Array.from({ length: 3 }, () => request.post('/api/charge', { data })));
  const bodies = await Promise.all(results.map(r => r.json()));
  expect(new Set(bodies.map(b => b.order.id)).size).toBe(1);
  expect((await request.post('/api/charge', { data: { ...data, amount: 1000 } })).status()).toBe(409);
  const account = await (await request.get('/api/account')).json();
  expect(account.balance).toBe(100000); expect(account.orders).toHaveLength(1);
});
test('응답 유실 후 동일 주문 재시도는 한 번만 충전', async ({ page }) => {
  await prepare(page);
  await page.route('**/api/charge', async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await approve(page);
  await expect(page.locator('#confirm-detail')).toContainText('연결 오류');
  await page.getByRole('button', { name: '모의 결제 승인', exact: true }).click();
  await expect(page.locator('#receipt-balance')).toHaveText('10,000원');
  expect((await (await page.request.get('/api/account')).json()).orders).toHaveLength(1);
});
test('모바일 화면에서 최소 금액 충전', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page); await page.locator('#amount_reset').click(); await page.getByRole('button', { name: '+ 1,000', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: 'stove-results/mobile-charge.png', fullPage: true });
  await approve(page); await expect(page.locator('#receipt-balance')).toHaveText('1,000원');
});

test('토스 최소 금액과 휴대폰 최대 금액에 따른 선택/충전 상태', async ({ page }) => {
  await page.goto('/payment/stove');
  await page.getByRole('button', { name: '+ 1,000', exact: true }).click();
  await expect(page.getByRole('button', { name: '토스', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '+ 3,000', exact: true }).click();
  await page.getByRole('button', { name: '+ 1,000', exact: true }).click();
  await expect(page.getByRole('button', { name: '토스', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '토스', exact: true }).click();
  await expect(page.locator('#selected_paytool_name')).toHaveText('토스');
  await page.locator('#amount_reset').click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '+ 10,000', exact: true }).click();
  await page.locator('#btn_etc').click();
  await page.getByRole('button', { name: '휴대폰', exact: true }).click();
  await page.locator('#chk_total').check();
  await expect(page.locator('#btn_fillup')).toBeEnabled();
  await page.getByRole('button', { name: '+ 1,000', exact: true }).click();
  await expect(page.getByRole('button', { name: '휴대폰', exact: true })).toBeDisabled();
  await expect(page.locator('#btn_fillup')).toBeDisabled();
  await page.getByRole('button', { name: '신용카드', exact: true }).click();
  await expect(page.locator('#btn_fillup')).toBeEnabled();
  await expect(page.getByRole('button', { name: '계좌이체', exact: true })).toBeDisabled();
});

for (const entry of [
  { method: 'toss', min: 5000, max: 500000 },
  { method: 'phone', min: 1000, max: 50000 },
  { method: 'culture', min: 1000, max: 100000 },
]) {
  test(`${entry.method}: API 최소/최대 경계 검증`, async ({ request }) => {
    await request.get('/api/account');
    for (const amount of [entry.min - 1000, entry.max + 1000]) {
      const result = await request.post('/api/charge', { data: { amount, method: entry.method, agreed: true, outcome: 'success', key: `reject-${amount}` } });
      expect(result.status()).toBe(400);
    }
    for (const amount of [entry.min, entry.max]) {
      const result = await request.post('/api/charge', { data: { amount, method: entry.method, agreed: true, outcome: 'success', key: `accept-${amount}` } });
      expect(result.status()).toBe(200);
    }
    expect((await (await request.get('/api/account')).json()).balance).toBe(entry.min + entry.max);
  });
}
