const raw = Number(localStorage.getItem('nexon_cash') || 0);
const balance = Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
document.querySelector('[data-testid="current-cash"]').textContent = balance.toLocaleString('ko-KR');
