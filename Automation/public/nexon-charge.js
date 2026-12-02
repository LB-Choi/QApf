
        document.addEventListener('DOMContentLoaded', () => {
            let currentCash = Number(localStorage.getItem('nexon_cash') || 0);
 if (!Number.isSafeInteger(currentCash) || currentCash < 0) currentCash = 0;
 let completed = false;
            let selectedAmount = 0; 

            const inputField = document.getElementById('txtTotalPayAmount');
            const cashRemainField = document.getElementById('cashRemain');
            const cashAfterField = document.getElementById('cashAfter');
            const agreementCheckbox = document.getElementById('chkAgreement');
            const toast = document.getElementById('toastMessage');
            const toastText = document.getElementById('toastText');
            const toastConfirmBtn = document.getElementById('toastConfirmBtn');
            const submitBtn = document.getElementById('btnSubmitPayment');
            
            let toastAction = null; // 확인 버튼을 눌렀을 때 실행할 함수 저장소

            function showToast(message, isSuccess = false, callback = null) {
                toastText.innerText = message;
                toast.style.background = isSuccess ? '#28a745' : '#ff3b30'; // 성공은 초록, 실패는 빨강
                toast.style.display = 'flex'; // flex로 설정해 텍스트와 버튼을 나란히 배치
                toastAction = callback; // 전달받은 다음 동작 저장
            }

            // 확인 버튼 클릭 이벤트
            toastConfirmBtn.addEventListener('click', () => {
                toast.style.display = 'none'; // 1. 알림창 닫기
                if (toastAction) {
                    toastAction(); // 2. 저장해둔 다음 동작이 있다면 실행
                    toastAction = null; // 실행 후 초기화
                }
            });
            
            // 초기값 세팅
            cashRemainField.innerText = currentCash.toLocaleString() + '원';
            cashAfterField.innerText = currentCash.toLocaleString() + '원';

            // ==========================================
            // 💡 1. 결제수단 탭 전환 로직
            // ==========================================
            const methodBtns = document.querySelectorAll('.payMethodSec button');
            const detailSections = {
                'card': document.getElementById('detail-card'),
                'easy': document.getElementById('detail-easy'),
                'phone': document.getElementById('detail-phone')
            };

            methodBtns.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    // 메인 탭 활성화 처리
                    methodBtns.forEach(b => b.classList.remove('active'));
                    e.target.classList.add('active');

                    // 모든 상세 섹션 숨기기
                    Object.values(detailSections).forEach(sec => sec.classList.remove('active'));
                    
                    // 클릭한 탭에 맞는 상세 섹션만 보여주기
                    const method = e.target.getAttribute('data-method');
                    if(detailSections[method]) {
                        detailSections[method].classList.add('active');
                    }
                });
            });

            // ==========================================
            // 💡 2. 하위 버튼 (카드종류, 간편결제종류) 활성화 로직
            // ==========================================
            document.querySelectorAll('.sub_btn_group').forEach(group => {
                const subBtns = group.querySelectorAll('button');
                subBtns.forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        subBtns.forEach(b => b.classList.remove('active'));
                        e.target.classList.add('active');
                    });
                });
            });

            // ==========================================
            // 💡 3. 휴대폰 번호 입력창 제어 (숫자만 11자리)
            // ==========================================
            const phoneInput = document.getElementById('phoneNumInput');
            phoneInput.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/[^0-9]/g, ''); // 숫자 외 입력 차단
            });

            // ==========================================
            // 💡 4. 금액 입력 및 잔액 계산 로직 (기존과 동일)
            // ==========================================
            document.querySelectorAll('.layerCashlist button').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const amountType = e.target.getAttribute('data-amount');
                    if (amountType === 'custom') {
                        inputField.value = '';
                        selectedAmount = 0;
                        inputField.focus();
                    } else {
                        selectedAmount = parseInt(amountType, 10);
                        inputField.value = selectedAmount.toLocaleString();
                    }
                    cashAfterField.innerText = (currentCash + selectedAmount).toLocaleString() + '원';
                });
            });

            inputField.addEventListener('input', (e) => {
                let val = e.target.value.replace(/[^0-9]/g, '');
                if (val === '') {
                    selectedAmount = 0;
                    e.target.value = '';
                } else {
                    selectedAmount = parseInt(val, 10);
                    e.target.value = selectedAmount.toLocaleString();
                }
                cashAfterField.innerText = (currentCash + selectedAmount).toLocaleString() + '원';
            });

            // ==========================================
            // 💡 5. 결제 및 검증 로직
            // ==========================================
            submitBtn.addEventListener('click', (e) => {
                e.preventDefault();
 if (completed) return;
                
                if (detailSections['phone'].classList.contains('active')) {
                    if (phoneInput.value.length !== 11) {
                        // 에러 팝업: 확인을 누르면 전화번호 입력창으로 포커스
                        showToast('휴대폰 번호 11자리를 정확히 입력해주세요.', false, () => {
                            phoneInput.focus();
                        });
                        return;
                    }
                }

                if (!agreementCheckbox.checked) {
                    // 단순 에러 팝업
                    showToast('충전 및 결제 서비스 약관에 동의해주세요.');
                    return; 
                }

                if (selectedAmount === 0) {
                    // 에러 팝업: 확인을 누르면 금액 입력창으로 포커스
                    showToast('충전할 금액을 입력하거나 선택해주세요.', false, () => {
                        inputField.focus();
                    });
                    return; 
                }

                if (!Number.isSafeInteger(selectedAmount) || selectedAmount < 1000 || selectedAmount > 1000000 || selectedAmount % 1000) {
 showToast('샘플 정책: 1,000원~1,000,000원, 1,000원 단위로 입력해주세요.'); return;
 }
 const outcome = document.getElementById('mockOutcome').value;
 if (outcome !== 'success') { showToast(outcome === 'failure' ? '모의 승인이 거절되었습니다.' : '모의 결제가 취소되었습니다.'); return; }
 if (!Number.isSafeInteger(currentCash + selectedAmount)) { showToast('잔액 한도를 초과했습니다.'); return; }
 completed = true; submitBtn.disabled = true;
 // 가상 잔액만 로컬 저장
                currentCash += selectedAmount;
                localStorage.setItem('nexon_cash', currentCash.toString());
                
                // 성공 팝업: 확인을 누르면 메인 페이지로 이동
                showToast('결제가 완료되었습니다. 확인을 누르면 메인으로 이동합니다.', true, () => {
                    window.location.href = './index.html'; 
                });
            });
        });
    