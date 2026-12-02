import { test, expect } from '@playwright/test';
import { MainPage } from '../pages/Main';
import { ChargePage } from '../pages/Charge';
import { readFileSync } from 'node:fs';
import path from 'node:path';

test('공개 실행 파일에 인증 토큰과 외부 리소스 참조 없음', () => {
  const files = ['index.html', 'mock-charge.html', 'nexon-main.js', 'nexon-charge.js', 'nexon.css'];
  const patterns = [
    /Bearer\s+[A-Za-z0-9_.-]{15,}/i,
    /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
    /(?:src|href|action)\s*=\s*["'](?:https?:)?\/\//i,
    /(?:@import\s*|url\s*\()\s*["']?(?:https?:)?\/\//i,
  ];
  for (const file of files) {
    const source = readFileSync(path.join(__dirname, '../public', file), 'utf8');
    // Report the filename only: never put matched credentials into reports/traces.
    expect(patterns.some(pattern => pattern.test(source)), `${file}: 공개 리소스 검사`).toBe(false);
  }
});

// 1. 검증할 결제 수단 시나리오 배열 (DDT 기법)
const paymentMethods = [
    { name: '신용카드', method: 'card' },
    { name: '간편결제', method: 'easy' },
    { name: '휴대폰', method: 'phone', telecom: 'kt', phoneNum: '01012345678' }
];

// 2. 전체 테스트 묶음
test.describe('넥슨캐시 결제 및 예외 처리 교차 검증', () => {

    for (const payment of paymentMethods) {
        
        // 💡 결제 수단별로 하위 그룹(describe)을 생성하여 3가지 시나리오를 묶습니다.
        test.describe(`[${payment.name}] 결제 시나리오`, () => {
            
            // 모든 테스트가 실행되기 전 공통 초기화 작업
            test.beforeEach(async ({ page }) => {
                const mainPage = new MainPage(page);
                const chargePage = new ChargePage(page);
                
                await mainPage.goto();
                await mainPage.clickCharge();

                // 결제 수단 선택 분기 처리
                if (payment.method === 'card') {
                    await chargePage.selectCardPayment();
                } else if (payment.method === 'easy') {
                    await chargePage.selectEasyPayment();
                } else if (payment.method === 'phone') {
                    await chargePage.selectPhonePayment(payment.telecom!, payment.phoneNum!);
                }
            });

            // ❌ [예외 케이스 1] 금액 미입력 검증
            test('금액 미입력 시 에러 알림창 검증', async ({ page }) => {
                const chargePage = new ChargePage(page);
                
                // 약관 동의는 체크하지만, 금액은 누르지 않고 결제 시도
                await chargePage.agreeToTerms();
                await chargePage.submitBtn.click(); // 공통 액션 대신 단순 클릭으로 팝업 트리거
                
                // Toast 알림창에 올바른 에러 메시지가 뜨는지 검증
                await expect(chargePage.toastText).toBeVisible();
                await expect(chargePage.toastText).toHaveText('충전할 금액을 입력하거나 선택해주세요.');
            });

            // ❌ [예외 케이스 2] 약관 미동의 검증
            test('약관 미동의 시 에러 알림창 검증', async ({ page }) => {
                const chargePage = new ChargePage(page);
                
                // 금액은 선택하지만, 약관 동의는 하지 않고 결제 시도
                await chargePage.selectAmount50k();
                await chargePage.submitBtn.click();
                
                // Toast 알림창에 올바른 에러 메시지가 뜨는지 검증
                await expect(chargePage.toastText).toBeVisible();
                await expect(chargePage.toastText).toHaveText('충전 및 결제 서비스 약관에 동의해주세요.');
            });

            // ✅ [해피 패스] 정상 결제 및 잔액 갱신 검증
            test('정상 결제 성공 및 잔액 50,000원 갱신 검증', async ({ page }) => {
                const mainPage = new MainPage(page);
                const chargePage = new ChargePage(page);
                
                await chargePage.selectAmount50k();
                await chargePage.agreeToTerms();
                await chargePage.submitPayment(); // 알림창 '확인' 버튼 클릭이 포함된 메서드

                // 메인 페이지로 복귀 후 잔액 검증
                await mainPage.verifyCashBalance('50,000');
            });
            
        }); // end of describe per payment
    }
});
test('직접 입력 금액의 경계 및 단위 검증', async ({ page }) => {
  const main = new MainPage(page); const charge = new ChargePage(page);
  await main.goto(); await main.clickCharge(); await charge.agreeToTerms();
  for (const amount of ['999', '1500', '1000001']) {
    await charge.chargeInput.fill(amount); await charge.submitBtn.click();
    await expect(charge.toastText).toContainText('샘플 정책');
    await page.getByTestId('toast-confirm-btn').click();
    expect(await page.evaluate(() => localStorage.getItem('nexon_cash'))).toBeNull();
  }
  await charge.chargeInput.fill('1000000'); await charge.submitPayment();
  await main.verifyCashBalance('1,000,000');
});

for (const outcome of ['failure', 'cancel']) {
  test(`${outcome}: 잔액 불변 및 재시도`, async ({ page }) => {
    const main = new MainPage(page); const charge = new ChargePage(page);
    await main.goto(); await main.clickCharge(); await charge.selectAmount1k(); await charge.agreeToTerms();
    await page.locator('#mockOutcome').selectOption(outcome); await charge.submitBtn.click();
    await expect(charge.toastText).toContainText(outcome === 'failure' ? '거절' : '취소');
    await page.getByTestId('toast-confirm-btn').click();
    expect(await page.evaluate(() => localStorage.getItem('nexon_cash'))).toBeNull();
    await page.locator('#mockOutcome').selectOption('success'); await charge.submitPayment();
    await main.verifyCashBalance('1,000');
  });
}

test('휴대폰 길이 검증', async ({ page }) => {
  const main = new MainPage(page); const charge = new ChargePage(page);
  await main.goto(); await main.clickCharge(); await charge.selectPhonePayment('kt', '010');
  await charge.selectAmount1k(); await charge.agreeToTerms(); await charge.submitBtn.click();
  await expect(charge.toastText).toHaveText('휴대폰 번호 11자리를 정확히 입력해주세요.');
});

test('중복 클릭 방지 및 새로고침 잔액 유지', async ({ page }) => {
  const main = new MainPage(page); const charge = new ChargePage(page);
  await main.goto(); await main.clickCharge(); await charge.selectAmount1k(); await charge.agreeToTerms();
  await charge.submitBtn.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(charge.submitBtn).toBeDisabled();
  await page.getByTestId('toast-confirm-btn').click(); await page.reload();
  await main.verifyCashBalance('1,000');
});

test('외부 요청 없음, 비공개 파일은 서버에서 접근 불가', async ({ page, request }) => {
  const external: string[] = [];
  page.on('request', req => { if (new URL(req.url()).origin !== 'http://127.0.0.1:4318') external.push(req.url()); });
  const main = new MainPage(page); const charge = new ChargePage(page);
  await main.goto(); await main.clickCharge(); await charge.selectAmount1k(); await charge.agreeToTerms(); await charge.submitPayment();
  expect(external).toEqual([]);
  for (const path of ['/.private/nexon/main.original.html', '/public/index_files/session.aspx', '/index_files/session.aspx', '/.env']) expect((await request.get(path)).status()).toBe(404);
});

test('모바일 레이아웃 및 충전', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const main = new MainPage(page); const charge = new ChargePage(page);
  await main.goto(); await main.clickCharge(); await charge.selectAmount3k(); await charge.agreeToTerms();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/nexon-mobile.png', fullPage: true });
  await charge.submitPayment(); await main.verifyCashBalance('3,000');
});
