/* =============================================================================
 * 프리랜서·셀러 올인원 웹툴 — app.js
 * -----------------------------------------------------------------------------
 * 단일 정적 웹앱(HTML/CSS/JS)입니다. 빌드 도구·서버·외부 라이브러리 없이
 * Cloudflare Pages / Vercel / GitHub Pages 어디에나 폴더째 올리면 바로 동작합니다.
 *
 * 담긴 도구 3종
 *   ① 실마진 계산기   — seller-margin-ext 의 계산식(수수료 프리셋·부가세·CSV) 그대로
 *   ② 계약서 스캐너   — freelancer-mail-contract-ext 의 위험조항 5종 규칙 그대로
 *   ③ 견적 초안 생성  — 같은 확장의 문의 분석 + 템플릿 초안 생성 그대로
 *
 * 무료 한도/라이선스
 *   - 무료: 오늘 스캔 3회 · 견적 2회 · 마진 10회 (도구별 따로 계산)
 *   - Pro : 라이선스 키 활성화 시 전부 무제한
 *   - 키 검증: LICENSE_API_URL 을 채우면 서버(Cloudflare Worker /verify)가 우선,
 *     비워 두면 아래 체크섬(ZSK1-XXXX-XXXX-XX) 오프라인 검증만 사용합니다.
 *   - 키 발급: tools/make-license-key.py (같은 체크섬 알고리즘)
 *
 * v1.1.0 업데이트
 *   - 한국어 / English 토글 (기본 한국어, ?lang=en 으로 바로 영어 모드 진입)
 *   - Pro 업그레이드 선택지: 크몽 · 리틀리 · Gumroad(글로벌/월 구독)
 *   - 결과 리포트 저장(인쇄/PDF) · Gumroad 무료 업데이트 구독 안내
 * ========================================================================== */
(function (root) {
  'use strict';

  /* ============================ 0. 설정 ============================ */
  var CONFIG = {
    PRODUCT: 'zero-cost-saas',
    PRODUCT_NAME: '프리랜서·셀러 올인원 웹툴',
    VERSION: '1.1.0',

    /* 라이선스 검증 서버(선택). 예: 'https://license-worker.내서브도메인.workers.dev/verify' */
    LICENSE_API_URL: '',
    /* Pro 구매 페이지(크몽·Gumroad 상품 URL). 비워 두면 "준비 중" 안내만 표시 */
    BUY_URL: 'https://kmong.com/gig/930412',
    /* 언어별 대표 구매 링크: 한국어=크몽, 영어=Gumroad */
    BUY_URLS: {
      ko: 'https://kmong.com/gig/930412',
      en: 'https://fullfill.gumroad.com'
    },
    KMONG_URL: 'https://kmong.com/gig/930412',
    LITTLY_URL: 'https://litt.ly/fullfill',
    GUMROAD_URL: 'https://fullfill.gumroad.com',

    /* 기본 언어: 'ko' (한국어). URL 의 ?lang=en 으로 영어 모드 바로 열기 가능 */
    DEFAULT_LANG: 'ko',

    /* 오프라인 키: ZSK1-XXXX-XXXX-XX (payload 8자 + 체크섬 2자) */
    KEY_PREFIX: 'ZSK1',
    KEY_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', /* 0/1/I/O 제외 32자 */

    /* 도구별 무료 한도(1일 1회 초기화) */
    FREE_LIMITS: { margin: 10, scan: 3, quote: 2 },
    TOOL_LABELS: { margin: '마진 계산', scan: '계약서 스캔', quote: '견적 초안' },

    STORAGE_KEY: 'zsk_state_v1',
    REQUEST_TIMEOUT_MS: 8000
  };

  /* ============================ 0-1. 다국어 (KR / EN) ============================ */
  var I18N = {
    ko: {
      'meta.title': '프리랜서·셀러 올인원 웹툴 — 견적서 · 계약서 스캔 · 실마진 계산',
      'meta.description': '프리랜서 견적·계약서 위험조항 스캔과 셀러 실마진 계산을 한 화면에서. 회원가입·설치 없이 브라우저에서 바로 쓰는 무료 웹툴.',
      'a11y.skip': '본문으로 바로 가기',
      'hero.eyebrow': '설치 없이 브라우저에서 바로',
      'hero.title': '프리랜서·셀러 올인원 웹툴',
      'hero.lead': '계약서 위험조항 스캔 · 견적 초안 생성 · 스마트스토어/쿠팡 실마진 계산을 한 화면에서',
      'lang.switchAria': '언어 선택',
      'tabs.aria': '도구 선택',
      'tab.margin': '실마진 계산기',
      'tab.marginSub': '판매가 → 순수익',
      'tab.scan': '계약서 스캐너',
      'tab.scanSub': '위험조항 5종',
      'tab.quote': '견적 초안 생성',
      'tab.quoteSub': '문의 → 답장',
      'print.head': '결과 리포트 · 프리랜서·셀러 올인원 웹툴',

      'margin.title': '실마진 계산기',
      'margin.desc': '판매가·원가·배송비를 넣으면 플랫폼 수수료와 부가세를 뺀 순수익이 바로 나옵니다.',
      'margin.lockTitle': '오늘 무료 계산 횟수를 모두 사용했어요.',
      'margin.lockDesc': 'Pro 라이선스를 활성화하면 횟수 제한 없이 계산하고 CSV를 복사할 수 있어요.',
      'margin.presetsAria': '수수료 프리셋',
      'preset.smartstore': '스마트스토어',
      'preset.direct': '직접유입',
      'preset.coupang': '쿠팡',
      'preset.custom': '직접입력',
      'margin.customFee': '수수료율 (%)',
      'margin.customFeePlaceholder': '예: 5.5',
      'margin.salePrice': '판매가 (부가세 포함)',
      'margin.salePricePlaceholder': '예: 29900',
      'margin.cost': '도매 원가 (부가세 포함)',
      'margin.costPlaceholder': '예: 12500',
      'margin.shipping': '배송비 (내가 부담)',
      'margin.shippingPlaceholder': '예: 3000',
      'unit.won': '원',
      'margin.vat': '부가세',
      'margin.vatAria': '부가세 유형',
      'margin.vatGeneral': '일반과세',
      'margin.vatSimplified': '간이과세',
      'margin.resultHead': '예상 순수익',
      'margin.fee': '플랫폼 수수료',
      'margin.vatAmount': '부가세',
      'margin.costTotal': '원가 + 배송비',
      'margin.loss': '적자예요. 판매가·원가를 다시 확인해 보세요.',
      'margin.copyCsv': 'CSV 한 줄 복사',
      'margin.save': '기본값으로 저장',
      'margin.csvCols': '컬럼: 프리셋, 판매가, 도매원가, 배송비, 수수료율(%), 부가세구분, 부가세, 순수익, 마진율(%)',
      'margin.note': '※ 판매가·원가·배송비는 모두 부가세 포함 금액으로 보고 계산합니다. 실제 정산은 옵션·쿠폰·광고비·반품에 따라 달라질 수 있는 참고용 추정치입니다.',
      'vat.generalHint': '일반과세: (판매가 − 원가 − 배송비) ÷ 11을 부가세로 납부한다고 단순화했어요. (매출세액 − 매입세액 기준)',
      'vat.simplifiedHint': '간이과세: 판매가의 1.5%를 부가세로 가정했어요. (소매업 부가가치율 15% × 10%, 매입세액 공제 없음)',

      'scan.title': '계약서 위험조항 스캐너',
      'scan.desc': '계약서·업무 위탁 계약 조항을 붙여넣으면 프리랜서에게 불리한 5가지 패턴을 찾아 수정 요청 문구까지 만들어 줍니다.',
      'scan.lockTitle': '오늘 무료 스캔 횟수를 모두 사용했어요.',
      'scan.lockDesc': 'Pro 라이선스를 활성화하면 횟수 제한 없이 스캔할 수 있어요.',
      'scan.inputLabel': '계약서 조항 붙여넣기',
      'scan.inputPlaceholder': '예) 제5조 지식재산권 일체는 갑에게 귀속된다. 대금은 검수 완료 후 90일 이내 지급한다. 갑은 언제든지 해지할 수 있다.',
      'scan.scanBtn': '위험조항 스캔',
      'scan.clearBtn': '지우기',
      'scan.sampleBtn': '예시 조항 넣기',
      'scan.privacyNote': '입력한 조항은 서버로 전송되지 않고 이 브라우저 안에서만 처리됩니다.',
      'scan.resultsTitle': '스캔 결과',
      'scan.highlightAria': '표시된 원문',
      'scan.disclaimer': '※ 이 도구는 일반적인 패턴만 확인하는 참고용 도구이며 법률 자문이 아닙니다. 금액이 큰 계약은 전문가 검토를 권합니다.',
      'scan.emptyTitle': '스캔 전',
      'scan.emptyDesc': '조항을 붙여넣고 <em>위험조항 스캔</em>을 누르면 결과가 여기에 표시됩니다.',
      'scan.rule1': '무제한 수정·시안 변경',
      'scan.rule2': '과도한 지체상금·손해배상',
      'scan.rule3': '일방적 해지·종료',
      'scan.rule4': '지연 정산 (Net-30 이상)',
      'scan.rule5': '전면적 지식재산권 귀속',
      'scan.badgeClean': '주의 패턴 없음',
      'scan.badgeOnly': '{n}건',
      'scan.badgeWithHigh': '{n}건 · 높은 위험 {h}',
      'scan.noFindingsNote': '입력한 조항에서 5가지 주의 패턴을 찾지 못했어요. 다만 이 도구는 일반적인 패턴만 확인하므로, 중요한 계약은 전문가 검토를 권장합니다.',
      'scan.severityHigh': '높은 위험',
      'scan.severityMedium': '주의',
      'scan.whyPrefix': '왜 주의해야 하나요? ',
      'scan.requestLabel': '수정 요청 문구 제안',
      'scan.copyBtn': '복사',
      'scan.copyDone': '수정 요청 문구를 복사했어요',
      'scan.copyFailed': '복사에 실패했어요',
      'scan.needText': '먼저 계약서 조항을 붙여넣어 주세요',
      'scan.sampleInserted': '예시 조항을 넣었어요',

      'quote.title': '견적 답장 초안 생성',
      'quote.desc': '고객 문의를 붙여넣으면 예산·일정·작업 범위를 읽어 정리하고, 내 단가·기간을 넣은 답장 초안을 만들어 줍니다.',
      'quote.lockTitle': '오늘 무료 초안 생성 횟수를 모두 사용했어요.',
      'quote.lockDesc': 'Pro 라이선스를 활성화하면 횟수 제한 없이 초안을 만들 수 있어요.',
      'quote.profileTitle': '내 프로필',
      'quote.name': '이름 / 활동명',
      'quote.namePlaceholder': '예: 박상호',
      'quote.rate': '기본 단가',
      'quote.ratePlaceholder': '예: 랜딩페이지 150만 원부터',
      'quote.duration': '작업 기간',
      'quote.durationPlaceholder': '예: 착수 후 2주',
      'quote.portfolio': '관련 경험 (선택)',
      'quote.portfolioPlaceholder': '예: 쇼핑몰 랜딩 12건 제작',
      'quote.tone': '말투',
      'quote.tonePolite': '정중하게',
      'quote.toneConcise': '간결하게',
      'quote.toneFriendly': '친근하게',
      'quote.signature': '서명 (선택)',
      'quote.signaturePlaceholder': '예: 박상호 드림 · 010-0000-0000',
      'quote.profileHint': '프로필은 이 브라우저에만 저장됩니다.',
      'quote.inquiryLabel': '고객 문의 내용',
      'quote.inquiryPlaceholder': '고객이 보낸 메일·메시지를 그대로 붙여넣으세요. 예) 안녕하세요, 쇼핑몰 랜딩페이지를 다음 달 15일까지 예산 200만 원으로 제작하고 싶습니다.',
      'quote.generateBtn': '견적 답장 초안 생성',
      'quote.sampleBtn': '예시 문의 넣기',
      'quote.resultTitle': '초안',
      'quote.copyBtn': '복사',
      'quote.outputAria': '생성된 견적 답장 초안',
      'quote.note': '문의에서 읽은 예산·일정은 추정입니다. 보내기 전에 금액과 일정을 직접 확인하세요.',
      'quote.needInquiry': '고객 문의 내용을 먼저 붙여넣어 주세요',
      'quote.generated': '견적 답장 초안을 만들었어요',
      'quote.sampleInserted': '예시 문의를 넣었어요',
      'quote.nothingToCopy': '복사할 초안이 없어요',
      'quote.copied': '초안을 복사했어요',

      'tool.margin': '마진 계산',
      'tool.scan': '계약서 스캔',
      'tool.quote': '견적 초안',
      'limit.margin': '오늘 무료 마진 계산 {limit}회를 모두 사용했어요. Pro로 횟수 제한 없이 쓰세요',
      'limit.scan': '오늘 무료 계약서 스캔 {limit}회를 모두 사용했어요. Pro로 횟수 제한 없이 쓰세요',
      'limit.quote': '오늘 무료 견적 초안 {limit}회를 모두 사용했어요. Pro로 횟수 제한 없이 쓰세요',

      'toast.buyNotConfigured': '구매 페이지 주소가 아직 설정되지 않았어요. 판매자에게 문의해 주세요.',
      'toast.openFailed': '새 창을 열지 못했어요. 주소를 직접 열어 주세요: {url}',
      'toast.priceFirst': '판매가를 먼저 입력해 주세요',
      'toast.csvCopied': 'CSV 한 줄을 복사했어요. 시트에 붙여넣어 보세요.',
      'toast.copyFailedSelect': '복사에 실패했어요. 값을 직접 선택해 주세요.',
      'toast.savedDefault': '기본값으로 저장했어요',
      'toast.printUnavailable': '인쇄 창을 열 수 없어요. 브라우저 메뉴에서 인쇄를 선택해 주세요.',

      'license.title': '라이선스 · 무료 한도',
      'license.keyPlaceholder': '라이선스 키 입력 (예: ZSK1-XXXX-XXXX-XX)',
      'license.activate': '활성화',
      'license.activated': '활성화됨',
      'license.checking': '확인 중…',
      'license.verify': '상태 확인',
      'license.deactivate': '라이선스 해제',
      'license.buy': 'Pro 구매하기',
      'license.note': '라이선스는 이 브라우저에만 저장됩니다(localStorage). 다른 기기에서 쓰려면 그 기기에서도 키를 입력하세요.',
      'license.statusPro': 'Pro 라이선스 활성화됨 · 무제한',
      'license.statusFree': '무료 플랜 · 오늘 사용 {total}회',
      'license.longPro': 'Pro 라이선스가 활성화되어 있어요. 모든 도구를 횟수 제한 없이 쓸 수 있습니다.',
      'license.longFree': '무료 플랜으로 사용 중이에요. 도구별 한도 안에서는 모두 무료입니다.',
      'license.usagePro': 'PRO · 무제한',
      'license.usageFree': '무료 · 오늘 {parts}',
      'license.msgActivated': '라이선스를 활성화했어요. 이제 제한 없이 사용할 수 있어요.',
      'license.msgEmpty': '라이선스 키를 입력해 주세요.',
      'license.msgInvalid': '유효하지 않은 라이선스 키예요. 받은 키를 그대로 붙여넣어 주세요. (형식: ZSK1-XXXX-XXXX-XX)',
      'license.msgBadResponse': '검증 서버 응답을 해석하지 못했어요.',
      'license.msgExpired': '라이선스 기간이 만료되었어요.',
      'license.msgUnknownInvalid': '유효하지 않은 라이선스 키예요.',
      'license.msgNotConfigured': '검증 서버가 설정되지 않았어요.',
      'license.msgNetwork': '검증 서버에 연결하지 못했어요. 네트워크를 확인해 주세요.',
      'license.msgNoLicense': '활성화된 라이선스가 없어요. 키를 입력해 활성화해 주세요.',
      'license.msgVerified': '라이선스가 정상 활성 상태예요.',
      'license.msgNoLongerValid': '라이선스가 더 이상 유효하지 않아요.',
      'license.msgVerifyFailed': '지금은 서버 확인에 실패했어요. 저장된 상태로 계속 사용합니다.',
      'license.msgStoredInvalid': '저장된 키가 유효하지 않아 해제했어요. 키를 다시 입력해 주세요.',
      'license.msgDeactivated': '라이선스를 해제했어요. 무료 플랜으로 돌아갑니다.',
      'license.msgActivateFailed': '라이선스 활성화에 실패했어요.',
      'license.checkingStatus': '라이선스 상태를 확인하는 중…',
      'license.confirmDeactivate': '이 브라우저에서 라이선스를 해제할까요?',
      'license.toastActivated': 'Pro 라이선스를 활성화했어요',

      'upgrade.title': 'Pro로 업그레이드',
      'upgrade.desc': '크몽·리틀리에서 구매하거나, 해외 결제는 Gumroad에서 글로벌/월 구독으로 이용하세요.',
      'upgrade.kmong': '크몽에서 구매 (한국)',
      'upgrade.littly': '리틀리 브랜드 허브',
      'upgrade.gumroad': 'Gumroad — 글로벌/월 구독',

      'resources.saveTitle': '결과 리포트 저장',
      'resources.saveDesc': '입력값은 이 브라우저에 자동 저장됩니다. 지금 화면을 PDF로 저장해 두면 견적·계약 검토 기록으로 남길 수 있어요.',
      'resources.printBtn': '결과 리포트 PDF로 저장 (인쇄)',
      'resources.subscribeTitle': '무료 업데이트 · 뉴스레터 구독',
      'resources.subscribeDesc': '새 계약서 패턴, 견적 템플릿, 셀러 마진 시트 업데이트를 Gumroad에서 무료로 팔로우·구독하세요.',
      'resources.gumroadBtn': 'Gumroad에서 무료 구독',
      'resources.hubBtn': '리틀리 브랜드 허브',

      'footer.privacy': '모든 계산·스캔은 브라우저 안에서만 처리됩니다. 입력한 계약서·문의·가격은 서버로 보내지 않고, 이 기기의 브라우저 저장소에만 남습니다.',
      'footer.copyright': '© 2026 프리랜서·셀러 올인원 웹툴 · 문의 psh4092@gmail.com',
      'footer.gumroad': 'Gumroad 업데이트 구독',
      'footer.kmong': '크몽 스토어 (26종)',
      'footer.hub': '브랜드 허브',

      'faq.title': '자주 묻는 질문',
      'faq.q1': '무료로 쓸 수 있나요?',
      'faq.a1': '네. 회원가입·설치 없이 브라우저에서 바로 쓸 수 있고, 하루 무료 한도(실마진 계산 10회 · 계약서 스캔 3회 · 견적 초안 2회) 안에서는 모두 무료입니다. 입력한 내용은 서버로 전송되지 않고 이 브라우저에만 저장됩니다.',
      'faq.q2': '스마트스토어·쿠팡 수수료는 어떻게 계산하나요?',
      'faq.a2': '스마트스토어 2.73% · 직접유입 0.91% · 쿠팡 10.8% 프리셋을 기본으로 제공하고, 직접입력으로 실제 수수료율을 넣을 수도 있습니다. 판매가·도매 원가·배송비에서 수수료와 부가세(일반과세 ÷11 또는 간이과세)를 뺀 순수익과 마진율을 바로 보여줍니다.',
      'faq.q3': '계약서 스캐너는 어떤 위험조항을 찾아주나요?',
      'faq.a3': '무제한 수정·시안 변경, 과도한 지체상금·손해배상, 일방적 해지, 지연 정산(Net-30 이상), 전면적 지식재산권 귀속 — 5가지 패턴을 찾아 원문에 표시하고 수정 요청 문구까지 만들어 줍니다. 참고용 도구이며 법률 자문이 아닙니다.',
      'faq.q4': '견적 답장 초안은 어떻게 만들어지나요?',
      'faq.a4': '고객 문의 내용을 붙여넣으면 예산·일정·작업 범위를 읽어 정리하고, 내 이름·단가·작업 기간·말투를 넣은 답장 초안을 만들어 복사할 수 있습니다.',
      'faq.q5': '입력한 계약서·문의·가격은 어디로 저장되나요?',
      'faq.a5': '모든 계산과 스캔은 브라우저 안에서만 처리되며 서버로 보내지 않습니다. 입력값과 결과는 이 기기의 브라우저 저장소에 남고, 결과는 PDF 리포트로 저장할 수 있습니다.'
    },
    en: {
      'meta.title': 'Freelancer & Seller Toolkit — Contract Scanner, Quote Draft & Real Margin Calculator',
      'meta.description': 'Scan contracts for risky clauses, draft client quote replies, and calculate real seller margins on one screen. Free browser tools — no signup, no install.',
      'a11y.skip': 'Skip to main content',
      'hero.eyebrow': 'Works right in your browser — no install',
      'hero.title': 'Freelancer & Seller Toolkit',
      'hero.lead': 'Contract risk scanner, quote reply drafts, and a real margin calculator for online sellers — all in one screen',
      'lang.switchAria': 'Language',
      'tabs.aria': 'Choose a tool',
      'tab.margin': 'Real Margin',
      'tab.marginSub': 'Price → Net profit',
      'tab.scan': 'Contract Scanner',
      'tab.scanSub': '5 risky patterns',
      'tab.quote': 'Quote Draft',
      'tab.quoteSub': 'Inquiry → Reply',
      'print.head': 'Report · Freelancer & Seller Toolkit',

      'margin.title': 'Real Margin Calculator',
      'margin.desc': 'Enter your selling price, cost, and shipping to see your net profit after platform fees and VAT.',
      'margin.lockTitle': "You've used all your free calculations for today.",
      'margin.lockDesc': 'Activate Pro to calculate without limits and copy CSV rows.',
      'margin.presetsAria': 'Fee presets',
      'preset.smartstore': 'SmartStore (KR)',
      'preset.direct': 'Direct traffic',
      'preset.coupang': 'Coupang (KR)',
      'preset.custom': 'Custom',
      'margin.customFee': 'Fee rate (%)',
      'margin.customFeePlaceholder': 'e.g. 5.5',
      'margin.salePrice': 'Selling price (VAT incl.)',
      'margin.salePricePlaceholder': 'e.g. 29900',
      'margin.cost': 'Wholesale cost (VAT incl.)',
      'margin.costPlaceholder': 'e.g. 12500',
      'margin.shipping': 'Shipping (you pay)',
      'margin.shippingPlaceholder': 'e.g. 3000',
      'unit.won': 'KRW',
      'margin.vat': 'VAT',
      'margin.vatAria': 'VAT type',
      'margin.vatGeneral': 'General VAT',
      'margin.vatSimplified': 'Simplified VAT',
      'margin.resultHead': 'Estimated net profit',
      'margin.fee': 'Platform fee',
      'margin.vatAmount': 'VAT',
      'margin.costTotal': 'Cost + shipping',
      'margin.loss': "You're selling at a loss. Double-check your price and cost.",
      'margin.copyCsv': 'Copy CSV row',
      'margin.save': 'Save as default',
      'margin.csvCols': 'Columns: preset, selling price, wholesale cost, shipping, fee rate (%), VAT type, VAT, net profit, margin (%)',
      'margin.note': '※ Selling price, cost, and shipping are treated as VAT-inclusive KRW. Actual payouts vary with options, coupons, ad spend, and returns — use this as an estimate.',
      'vat.generalHint': 'General VAT (Korea): simplified as (selling price − cost − shipping) ÷ 11. (Based on output tax − input tax.)',
      'vat.simplifiedHint': 'Simplified VAT (Korea): assumes 1.5% of the selling price as VAT. (Retail value-added rate 15% × 10%, no input tax credit.)',

      'scan.title': 'Contract Risk Scanner',
      'scan.desc': "Paste contract or work-for-hire clauses and we'll flag 5 patterns that hurt freelancers, with suggested redline wording.",
      'scan.lockTitle': "You've used all your free scans for today.",
      'scan.lockDesc': 'Activate Pro to scan without limits.',
      'scan.inputLabel': 'Paste contract clauses',
      'scan.inputPlaceholder': 'e.g. Section 5. All intellectual property shall be assigned to the Client. Payment is due within 90 days of acceptance. The Client may terminate this agreement at any time.',
      'scan.scanBtn': 'Scan for risks',
      'scan.clearBtn': 'Clear',
      'scan.sampleBtn': 'Insert sample clauses',
      'scan.privacyNote': 'Your text never leaves this browser — everything is processed locally.',
      'scan.resultsTitle': 'Scan results',
      'scan.highlightAria': 'Highlighted contract text',
      'scan.disclaimer': '※ This tool checks common patterns for reference only and is not legal advice. For high-value contracts, have a professional review them.',
      'scan.emptyTitle': 'Before you scan',
      'scan.emptyDesc': 'Paste your clauses and press <em>Scan for risks</em> to see results here.',
      'scan.rule1': 'Unlimited revisions',
      'scan.rule2': 'Excessive penalties or damages',
      'scan.rule3': 'Unilateral termination',
      'scan.rule4': 'Slow payment (Net-30 or longer)',
      'scan.rule5': 'Full IP assignment',
      'scan.badgeClean': 'No risky patterns found',
      'scan.badgeOnly': '{n} findings',
      'scan.badgeWithHigh': '{n} findings · {h} high risk',
      'scan.noFindingsNote': 'No risky patterns found in the pasted clauses. This tool only checks common patterns, so have a professional review important contracts.',
      'scan.severityHigh': 'High risk',
      'scan.severityMedium': 'Caution',
      'scan.whyPrefix': 'Why does this matter? ',
      'scan.requestLabel': 'Suggested redline wording',
      'scan.copyBtn': 'Copy',
      'scan.copyDone': 'Suggested wording copied',
      'scan.copyFailed': 'Copy failed',
      'scan.needText': 'Paste your contract clauses first',
      'scan.sampleInserted': 'Sample clauses inserted',

      'quote.title': 'Quote Reply Draft Generator',
      'quote.desc': "Paste a client inquiry and we'll pull out budget, deadline, and scope, then draft a reply with your rate and timeline.",
      'quote.lockTitle': "You've used all your free drafts for today.",
      'quote.lockDesc': 'Activate Pro to generate unlimited drafts.',
      'quote.profileTitle': 'My profile',
      'quote.name': 'Name / brand',
      'quote.namePlaceholder': 'e.g. Alex Kim',
      'quote.rate': 'Base rate',
      'quote.ratePlaceholder': 'e.g. Landing page from $1,200',
      'quote.duration': 'Timeline',
      'quote.durationPlaceholder': 'e.g. 2 weeks from kickoff',
      'quote.portfolio': 'Relevant experience (optional)',
      'quote.portfolioPlaceholder': 'e.g. 12 e-commerce landing pages built',
      'quote.tone': 'Tone',
      'quote.tonePolite': 'Polite',
      'quote.toneConcise': 'Concise',
      'quote.toneFriendly': 'Friendly',
      'quote.signature': 'Signature (optional)',
      'quote.signaturePlaceholder': 'e.g. Alex Kim · +1 555-000-0000',
      'quote.profileHint': 'Your profile is saved in this browser only.',
      'quote.inquiryLabel': 'Client inquiry',
      'quote.inquiryPlaceholder': "Paste the email or message from your client. e.g. Hi, we'd like a landing page for our shop by Dec 15 with a budget of $2,000. It's urgent.",
      'quote.generateBtn': 'Generate quote reply',
      'quote.sampleBtn': 'Insert sample inquiry',
      'quote.resultTitle': 'Draft',
      'quote.copyBtn': 'Copy',
      'quote.outputAria': 'Generated quote reply draft',
      'quote.note': 'Budget and deadline are estimates parsed from the inquiry. Double-check amounts and dates before sending.',
      'quote.needInquiry': 'Paste the client inquiry first',
      'quote.generated': 'Quote reply draft generated',
      'quote.sampleInserted': 'Sample inquiry inserted',
      'quote.nothingToCopy': 'There is no draft to copy',
      'quote.copied': 'Draft copied',

      'tool.margin': 'Margin',
      'tool.scan': 'Scan',
      'tool.quote': 'Quote',
      'limit.margin': "You've used all {limit} free calculations for today. Go Pro to use it without limits.",
      'limit.scan': "You've used all {limit} free contract scans for today. Go Pro to scan without limits.",
      'limit.quote': "You've used all {limit} free quote drafts for today. Go Pro to generate unlimited drafts.",

      'toast.buyNotConfigured': 'The purchase page is not configured yet. Please contact the seller.',
      'toast.openFailed': "Couldn't open a new tab. Please open this link manually: {url}",
      'toast.priceFirst': 'Enter a selling price first',
      'toast.csvCopied': 'CSV row copied — paste it into your spreadsheet.',
      'toast.copyFailedSelect': 'Copy failed. Please select the value manually.',
      'toast.savedDefault': 'Saved as default',
      'toast.printUnavailable': "Couldn't open the print dialog. Use your browser's Print menu instead.",

      'license.title': 'License · Free limits',
      'license.keyPlaceholder': 'Enter license key (e.g. ZSK1-XXXX-XXXX-XX)',
      'license.activate': 'Activate',
      'license.activated': 'Activated',
      'license.checking': 'Checking…',
      'license.verify': 'Check status',
      'license.deactivate': 'Deactivate',
      'license.buy': 'Buy Pro',
      'license.note': 'Your license is stored in this browser only (localStorage). To use it on another device, enter the key there too.',
      'license.statusPro': 'Pro license active · Unlimited',
      'license.statusFree': 'Free plan · {total} used today',
      'license.longPro': 'Your Pro license is active. Every tool works without limits.',
      'license.longFree': "You're on the Free plan. Every tool is free within its daily limits.",
      'license.usagePro': 'PRO · Unlimited',
      'license.usageFree': 'Free · today {parts}',
      'license.msgActivated': 'License activated. You can now use every tool without limits.',
      'license.msgEmpty': 'Please enter a license key.',
      'license.msgInvalid': "That license key isn't valid. Paste the key exactly as you received it. (Format: ZSK1-XXXX-XXXX-XX)",
      'license.msgBadResponse': "Couldn't read the verification server response.",
      'license.msgExpired': 'Your license has expired.',
      'license.msgUnknownInvalid': "That license key isn't valid.",
      'license.msgNotConfigured': 'The verification server is not configured.',
      'license.msgNetwork': "Couldn't reach the verification server. Check your network connection.",
      'license.msgNoLicense': 'No active license. Enter your key to activate.',
      'license.msgVerified': 'Your license is active and valid.',
      'license.msgNoLongerValid': 'This license is no longer valid.',
      'license.msgVerifyFailed': "Couldn't verify with the server right now. Continuing with your saved license.",
      'license.msgStoredInvalid': 'Your saved key was invalid and has been removed. Please enter it again.',
      'license.msgDeactivated': 'License deactivated. You are back on the Free plan.',
      'license.msgActivateFailed': 'License activation failed.',
      'license.checkingStatus': 'Checking license status…',
      'license.confirmDeactivate': 'Deactivate the license in this browser?',
      'license.toastActivated': 'Pro license activated',

      'upgrade.title': 'Upgrade to Pro',
      'upgrade.desc': 'Buy locally on Kmong or browse the Littly hub — or subscribe globally (monthly / lifetime) on Gumroad.',
      'upgrade.kmong': 'Buy on Kmong (Korea)',
      'upgrade.littly': 'Littly brand hub',
      'upgrade.gumroad': 'Gumroad — Global / monthly',

      'resources.saveTitle': 'Save your report',
      'resources.saveDesc': 'Your inputs are saved automatically in this browser. Save this screen as a PDF to keep a record of your quote or contract review.',
      'resources.printBtn': 'Save report as PDF (print)',
      'resources.subscribeTitle': 'Free updates & newsletter',
      'resources.subscribeDesc': 'Follow on Gumroad for free to get new contract patterns, quote templates, and seller margin sheet updates.',
      'resources.gumroadBtn': 'Follow free on Gumroad',
      'resources.hubBtn': 'Littly brand hub',

      'footer.privacy': "Every calculation and scan runs in your browser. Contract text, inquiries, and prices are never uploaded and stay in this device's browser storage.",
      'footer.copyright': '© 2026 Freelancer & Seller Toolkit · Contact psh4092@gmail.com',
      'footer.gumroad': 'Gumroad updates',
      'footer.kmong': 'Kmong store (26 services)',
      'footer.hub': 'Brand hub',

      'faq.title': 'Frequently asked questions',
      'faq.q1': 'Is it free?',
      'faq.a1': 'Yes. It works in your browser with no signup or install, and everything is free within the daily limits (10 margin calculations, 3 contract scans, 2 quote drafts). What you type is never uploaded and stays in this browser only.',
      'faq.q2': 'How are Smart Store and Coupang fees calculated?',
      'faq.a2': 'Presets for Smart Store (2.73%), direct traffic (0.91%), and Coupang (10.8%) are built in, and you can enter your own rate. The tool subtracts platform fees and VAT from your sale price, wholesale cost, and shipping to show net profit and margin rate instantly.',
      'faq.q3': 'What risky clauses does the contract scanner find?',
      'faq.a3': 'It flags five patterns — unlimited revisions, excessive penalties, one-sided termination, delayed payment (Net-30+), and blanket IP assignment — highlights them in your text, and drafts a revision request. It is a reference tool, not legal advice.',
      'faq.q4': 'How does the quote reply draft work?',
      'faq.a4': 'Paste the client inquiry and it extracts the budget, timeline, and scope, then drafts a reply using your name, rate, delivery period, and tone, ready to copy.',
      'faq.q5': 'Where is my contract text or inquiry stored?',
      'faq.a5': 'Every calculation and scan runs locally in your browser and is never sent to a server. Inputs and results stay in this device\'s browser storage, and you can save a PDF report.'
    }
  };

  function currentLang() {
    return state && state.lang === 'en' ? 'en' : 'ko';
  }

  function tIn(lang, key, vars) {
    var table = I18N[lang] || I18N.ko;
    var val = Object.prototype.hasOwnProperty.call(table, key)
      ? table[key]
      : Object.prototype.hasOwnProperty.call(I18N.ko, key)
        ? I18N.ko[key]
        : key;
    if (vars) {
      val = String(val).replace(/\{(\w+)\}/g, function (m, name) {
        return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m;
      });
    }
    return val;
  }

  function t(key, vars) {
    return tIn(currentLang(), key, vars);
  }

  function detectUrlLang() {
    try {
      if (typeof location !== 'undefined' && location && typeof location.search === 'string') {
        var m = /[?&]lang=([a-zA-Z-]+)/.exec(location.search);
        if (m) {
          var v = m[1].toLowerCase();
          if (v === 'en' || v.indexOf('en-') === 0) return 'en';
          if (v === 'ko' || v.indexOf('ko-') === 0) return 'ko';
        }
      }
    } catch (e) {
      /* noop */
    }
    return null;
  }

  /* ============================ 1. 공통 유틸 ============================ */
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toNumber(value) {
    var n = Number(String(value === undefined || value === null ? '' : value).replace(/[^0-9.-]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function groupDigits(n) {
    var s = String(Math.abs(Math.round(n)));
    /* toLocaleString 은 실행 환경(로캘 데이터)에 따라 콤마가 빠질 수 있어 직접 묶는다. */
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatWon(n, lang) {
    var sign = n < 0 ? '-' : '';
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    if (l === 'en') return sign + '₩' + groupDigits(n);
    return sign + groupDigits(n) + '원';
  }

  function formatRate(r) {
    return (r >= 0 ? '' : '-') + Math.abs(r).toFixed(1) + '%';
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ============================ 2. 실마진 계산기 ============================ */
  var PRESETS = {
    smartstore: { name: '스마트스토어', nameEn: 'SmartStore (KR)', rate: 2.73 },
    direct: { name: '직접유입', nameEn: 'Direct traffic', rate: 0.91 },
    coupang: { name: '쿠팡', nameEn: 'Coupang (KR)', rate: 10.8 },
    custom: { name: '직접입력', nameEn: 'Custom', rate: 0 }
  };

  function feeRateOf(settings) {
    var s = settings || {};
    if (s.feePreset === 'custom') return Math.max(0, toNumber(s.customFeeRate));
    return (PRESETS[s.feePreset] || PRESETS.smartstore).rate;
  }

  function presetNameOf(settings, lang) {
    var s = settings || {};
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    var key = s.feePreset === 'custom' ? 'custom' : PRESETS[s.feePreset] ? s.feePreset : 'smartstore';
    return tIn(l, 'preset.' + key);
  }

  /**
   * 판매가·원가·배송비는 부가세 포함으로 간주.
   * 일반과세: 부가세 = max(0, 판매가 - 원가 - 배송비) / 11
   * 간이과세: 부가세 = 판매가 × 1.5% (소매업 부가가치율 15% 가정)
   * (projects/seller-margin-ext/popup.js 와 동일한 식)
   */
  function computeMargin(input) {
    var i = input || {};
    var salePrice = Math.max(0, toNumber(i.salePrice));
    var cost = Math.max(0, toNumber(i.cost));
    var shipping = Math.max(0, toNumber(i.shipping));
    var feeRate = Math.max(0, toNumber(i.feeRate));
    var fee = Math.round((salePrice * feeRate) / 100);
    var vat = 0;
    if (i.vatMode === 'general') {
      vat = Math.round(Math.max(0, salePrice - cost - shipping) / 11);
    } else {
      vat = Math.round(salePrice * 0.015);
    }
    var netProfit = salePrice - cost - shipping - fee - vat;
    var marginRate = salePrice > 0 ? (netProfit / salePrice) * 100 : 0;
    return {
      salePrice: salePrice,
      cost: cost,
      shipping: shipping,
      feeRate: feeRate,
      fee: fee,
      vat: vat,
      netProfit: netProfit,
      marginRate: marginRate
    };
  }

  function marginResultOf(settings) {
    var s = settings || {};
    return computeMargin({
      salePrice: s.salePrice,
      cost: s.cost,
      shipping: s.shipping,
      feeRate: feeRateOf(s),
      vatMode: s.vatMode
    });
  }

  function buildCsvLine(settings, lang) {
    var s = settings || {};
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    var rate = feeRateOf(s);
    var r = marginResultOf(s);
    var vatLabel = tIn(l, s.vatMode === 'general' ? 'margin.vatGeneral' : 'margin.vatSimplified');
    var presetLabel = (presetNameOf(s, l) + ' ' + rate + '%').replace(/,/g, ' ');
    return [
      presetLabel,
      r.salePrice,
      r.cost,
      r.shipping,
      rate,
      vatLabel,
      r.vat,
      r.netProfit,
      r.marginRate.toFixed(2)
    ].join(',');
  }

  /* ============================ 3. 문의 분석 & 견적 초안 ============================ */
  var SCOPE_KEYWORDS = [
    { ko: '로고', en: 'logo' },
    { ko: '브랜딩', en: 'branding' },
    { ko: '랜딩', en: 'landing' },
    { ko: '랜딩페이지', en: 'landing page' },
    { ko: '홈페이지', en: 'homepage' },
    { ko: '웹사이트', en: 'website' },
    { ko: '쇼핑몰', en: 'shop' },
    { ko: '스마트스토어', en: 'smartstore' },
    { ko: '웹앱', en: 'web app' },
    { ko: '앱', en: 'app' },
    { ko: 'iOS', en: 'ios' },
    { ko: '안드로이드', en: 'android' },
    { ko: '상세페이지', en: 'product page' },
    { ko: '배너', en: 'banner' },
    { ko: '포스터', en: 'poster' },
    { ko: '영상', en: 'video' },
    { ko: '편집', en: 'editing' },
    { ko: '카피', en: 'copywriting' },
    { ko: '블로그', en: 'blog' },
    { ko: 'SNS', en: 'social media' },
    { ko: '인스타', en: 'instagram' },
    { ko: 'PPT', en: 'slides' },
    { ko: '발표자료', en: 'presentation' },
    { ko: '번역', en: 'translation' },
    { ko: '데이터', en: 'data' },
    { ko: '크롤링', en: 'scraping' },
    { ko: '자동화', en: 'automation' },
    { ko: '디자인', en: 'design' },
    { ko: '개발', en: 'development' },
    { ko: '리뉴얼', en: 'redesign' },
    { ko: '유지보수', en: 'maintenance' },
    { ko: '명함', en: 'business card' }
  ];

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function analyzeInquiry(text, lang) {
    var source = String(text || '');
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    var signals = { budget: '', deadline: '', scope: [], urgency: false };
    var b, d, i, bm, dm;

    var budgetPatterns = [
      /(?:예산|금액|견적|단가|비용|가격)[^.\n]{0,20}?([0-9][0-9,\.]*\s*(?:만\s*원|만원|원|달러|USD|\$))/i,
      /(?:budget|price|rate|cost|quote|pay)[^.\n]{0,25}?((?:USD|US\$|\$|€|£)\s?[0-9][0-9,\.]*\s?k?|[0-9][0-9,\.]*\s?k?\s?(?:USD|dollars?|EUR|euros?))/i,
      /((?:USD|US\$|\$|€|£)\s?[0-9][0-9,\.]*\s?k?)/i,
      /([0-9][0-9,\.]*\s*(?:만\s*원|만원|원|달러|USD|dollars?))/i
    ];
    for (b = 0; b < budgetPatterns.length; b++) {
      bm = source.match(budgetPatterns[b]);
      if (bm) {
        signals.budget = (bm[1] || bm[0]).replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '');
        break;
      }
    }

    var deadlinePatterns = [
      /(?:[0-9]{4}\s*년\s*)?[0-9]{1,2}\s*월\s*[0-9]{1,2}\s*일(?:\s*(?:까지|이내|전|안에))?/,
      /(?:이번|다음)\s*(?:주|달|월)(?:\s*[0-9]{1,2}\s*일)?(?:\s*(?:까지|이내|전|안에))?/,
      /[0-9]{1,2}\s*(?:주일|주|개월|일)(?:\s*(?:이내|안에|후|까지))?/,
      /(?:내주|모레|이번\s*주말|다음\s*주말)(?:\s*(?:까지|이내))?/,
      /(?:by|before|until|due(?:\s+by)?)\s+(?:the\s+)?(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)?day\b/i,
      /(?:by|before|until|due(?:\s+by)?)\s+(?:the\s+)?(?:\d{1,2}(?:st|nd|rd|th)?\s+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?/i,
      /(?:by|before|until|due(?:\s+by)?)\s+(?:the\s+)?(?:end\s+of\s+)?(?:next\s+|this\s+|the\s+)?(?:week|month|weekend)/i,
      /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?/i,
      /(?:\bwithin\s+|\bin\s+|\bnext\s+)\d{1,2}\s*(?:weeks?|days?|months?)\b/i,
      /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/,
      /\b(?:next|this|end\s+of)\s+(?:week|month|weekend)\b/i
    ];
    for (d = 0; d < deadlinePatterns.length; d++) {
      dm = source.match(deadlinePatterns[d]);
      if (dm && dm[0].trim()) {
        var dl = dm[0].replace(/\s+/g, ' ').trim();
        if (l === 'en') dl = dl.replace(/^(?:by|before|until|due(?:\s+by)?)\s+/i, '');
        signals.deadline = dl;
        break;
      }
    }

    for (i = 0; i < SCOPE_KEYWORDS.length; i++) {
      var pair = SCOPE_KEYWORDS[i];
      var hit = source.indexOf(pair.ko) !== -1;
      if (!hit && pair.en) {
        hit = new RegExp('(?:^|[^A-Za-z0-9])' + escapeRegExp(pair.en) + '(?![A-Za-z0-9])', 'i').test(source);
      }
      if (hit) {
        var label = l === 'en' ? pair.en : pair.ko;
        if (signals.scope.indexOf(label) === -1) signals.scope.push(label);
      }
    }
    if (l === 'en' && signals.scope.length > 1) {
      /* "landing" 과 "landing page" 처럼 포함 관계인 키워드는 긴 쪽만 남긴다 */
      var filtered = [];
      for (i = 0; i < signals.scope.length; i++) {
        var cur = signals.scope[i];
        var dup = false;
        for (var j = 0; j < signals.scope.length; j++) {
          if (i !== j && signals.scope[j].length > cur.length && signals.scope[j].toLowerCase().indexOf(cur.toLowerCase()) !== -1) {
            dup = true;
            break;
          }
        }
        if (!dup) filtered.push(cur);
      }
      signals.scope = filtered;
    }

    signals.urgency = /급하게|급한|급합니다|빠르게|최대한\s*빨리|ASAP|긴급|\b(?:urgent(?:ly)?|rush|as\s+soon\s+as\s+possible)\b/i.test(source);
    return signals;
  }

  function buildEnglishDraft(userProfile, inquiry) {
    var p = userProfile || {};
    var tone = p.tone || 'polite';
    var name = p.name || 'Freelancer';
    var signals = analyzeInquiry(inquiry, 'en');
    var scopeText = signals.scope.length ? signals.scope.slice(0, 4).join(', ') : 'the requested work';
    var isConcise = tone === 'concise';
    var isFriendly = tone === 'friendly';

    var greeting = isFriendly ? 'Hi there,' : 'Hello,';
    var thanks;
    if (isConcise) thanks = 'Thanks for the inquiry. Here is a quick summary and proposal.';
    else if (isFriendly) thanks = "Thanks so much for reaching out! Here's what I put together based on your message.";
    else thanks = 'Thank you for reaching out. Based on your message, here is my proposal.';

    var lines = [];
    lines.push(isConcise ? 'Subject: [Reply] ' + scopeText + ' — quote & timeline' : 'Subject: [Reply] ' + scopeText + ' — quote and timeline');
    lines.push('');
    lines.push(greeting);
    lines.push(thanks);
    lines.push('');

    lines.push('■ Request summary');
    if (signals.scope.length) lines.push('- Scope: ' + signals.scope.join(', '));
    else lines.push('- Scope: ' + scopeText);
    if (signals.deadline) lines.push('- Preferred timeline: ' + signals.deadline);
    if (signals.urgency) lines.push('- Priority: understood as an urgent request');
    if (signals.budget) lines.push('- Budget mentioned: ' + signals.budget);
    lines.push('');

    lines.push('■ Proposal');
    if (p.rate) {
      lines.push('- Rate: ' + p.rate + (signals.budget ? ' (I will adjust the scope around your mentioned budget of ' + signals.budget + ' and confirm a final quote)' : ''));
    } else {
      lines.push('- Rate: I will send a quote once we confirm the exact scope.');
    }
    if (p.duration) {
      lines.push('- Timeline: ' + p.duration + (signals.deadline ? ' (I will confirm whether we can meet your preferred timeline of ' + signals.deadline + ')' : ''));
    } else {
      lines.push('- Timeline: I will share a schedule once the scope is confirmed.');
    }
    if (p.portfolio) lines.push('- Relevant experience: ' + p.portfolio);
    lines.push('');

    lines.push('■ Next steps');
    if (isConcise) {
      lines.push('1) Please reply with the scope, references, and any must-have requirements.');
      lines.push('2) I will send a detailed quote and schedule after reviewing them.');
      lines.push('3) Let me know if the budget or timeline needs adjusting.');
    } else {
      lines.push('1) Could you share the exact scope, reference links, and any must-have features?');
      lines.push('2) Once I review them, I will send a detailed quote and timeline.');
      lines.push('3) If the budget or timeline needs adjusting, tell me your priorities and I will tailor the proposal.');
    }
    lines.push('');
    lines.push(isConcise ? 'Looking forward to your reply.' : 'Looking forward to hearing from you.');
    lines.push('');
    if (p.signature) lines.push(p.signature);
    else {
      lines.push(isFriendly ? 'Cheers,' : 'Best regards,');
      lines.push(name);
    }
    return lines.join('\n');
  }

  function buildTemplateDraft(userProfile, inquiry, lang) {
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    if (l === 'en') return buildEnglishDraft(userProfile, inquiry);

    var p = userProfile || {};
    var tone = p.tone || 'polite';
    var name = p.name || '프리랜서';
    var signals = analyzeInquiry(inquiry, 'ko');
    var scopeText = signals.scope.length ? signals.scope.slice(0, 4).join(', ') : '요청하신 작업';
    var isConcise = tone === 'concise';
    var isFriendly = tone === 'friendly';

    var greeting = '안녕하세요, ' + name + '입니다.';
    if (isFriendly) greeting = '안녕하세요! ' + name + '입니다.';

    var thanks;
    if (isConcise) thanks = '문의 감사합니다. 내용을 아래와 같이 정리해 제안드립니다.';
    else if (isFriendly) thanks = '문의 남겨 주셔서 정말 감사합니다! 보내주신 내용을 바탕으로 아래와 같이 정리해 보았어요.';
    else thanks = '문의 남겨 주셔서 감사합니다. 보내주신 내용을 바탕으로 아래와 같이 제안드립니다.';

    var lines = [];
    lines.push(isConcise ? '제목: [회신] ' + scopeText + ' 견적 및 일정 안내' : '제목: [문의 회신] ' + scopeText + ' 견적·일정 안내드립니다');
    lines.push('');
    lines.push(greeting);
    lines.push(thanks);
    lines.push('');

    lines.push('■ 요청 내용 정리');
    if (signals.scope.length) lines.push('- 관심 분야: ' + signals.scope.join(', '));
    else lines.push('- 문의하신 작업: ' + scopeText);
    if (signals.deadline) lines.push('- 희망 일정: ' + signals.deadline);
    if (signals.urgency) lines.push('- 일정 우선순위: 급한 진행 건으로 이해했습니다');
    if (signals.budget) lines.push('- 언급하신 예산: ' + signals.budget);
    lines.push('');

    lines.push('■ 제안');
    if (p.rate) {
      lines.push('- 단가: ' + p.rate + (signals.budget ? ' (언급하신 예산 ' + signals.budget + '을 기준으로 범위를 조정해 최종 견적을 드리겠습니다)' : ''));
    } else {
      lines.push('- 단가: 상세 범위 확정 후 견적서를 드리겠습니다');
    }
    if (p.duration) {
      lines.push('- 작업 기간: ' + p.duration + (signals.deadline ? ' (희망 일정(' + signals.deadline + ')에 맞출 수 있는지 함께 확인하겠습니다)' : ''));
    } else {
      lines.push('- 작업 기간: 범위 확정 후 일정표를 함께 안내드리겠습니다');
    }
    if (p.portfolio) lines.push('- 관련 경험: ' + p.portfolio);
    lines.push('');

    lines.push('■ 다음 단계');
    if (isConcise) {
      lines.push('1) 작업 범위·레퍼런스·필수 자료를 회신해 주세요.');
      lines.push('2) 확인 후 상세 견적서와 일정표를 보내드리겠습니다.');
      lines.push('3) 예산·일정 조정이 필요하면 편하게 말씀해 주세요.');
    } else {
      lines.push('1) 원하시는 작업 범위, 참고 레퍼런스, 꼭 포함되어야 할 기능이 있다면 회신 부탁드립니다.');
      lines.push('2) 내용을 확인한 뒤 상세 견적서와 일정표를 정리해 보내드리겠습니다.');
      lines.push('3) 예산이나 일정이 조정되어도 괜찮으니, 우선순위를 알려주시면 그에 맞춰 제안드리겠습니다.');
    }
    lines.push('');
    lines.push(isConcise ? '검토 후 회신 주시면 감사하겠습니다.' : '검토 후 편하게 회신 주시면 감사하겠습니다.');
    lines.push('');
    if (p.signature) lines.push(p.signature);
    else {
      lines.push('감사합니다.');
      lines.push(name + ' 드림');
    }
    return lines.join('\n');
  }

  /* ============================ 4. 계약서 위험조항 스캐너 ============================ */
  /* freelancer-mail-contract-ext/sidepanel.js 의 RULES 와 동일합니다. */
  var RULES = [
    {
      id: 'unlimited-revision',
      title: '무제한 수정·시안 변경',
      titleEn: 'Unlimited revisions',
      baseSeverity: 'high',
      patterns: [
        /(?:수정|시안|리비전|디자인\s*변경|보완)[^.\n]{0,25}(?:무제한|제한\s*없이|횟수\s*(?:의\s*)?제한\s*없|제한을\s*두지\s*않|몇\s*번이든|무한)/g,
        /(?:무제한|제한\s*없이|무한)[^.\n]{0,15}(?:수정|시안|리비전|변경)/g,
        /(?:unlimited|infinite)\s+(?:revisions?|rounds?|changes?)/gi,
        /(?:revisions?|rounds?|changes?)[^.\n]{0,25}(?:unlimited|without\s+(?:limit|charge)|no\s+limit|as\s+many\s+times\s+as)/gi
      ],
      explanation: '수정 횟수에 상한이 없으면 작업이 끝나지 않아 사실상 무료 재작업이 계속될 수 있고, 일정과 수익이 모두 무너집니다.',
      explanationEn: 'With no cap on revisions, work never really ends — you can get stuck doing free rework forever while both your schedule and profit collapse.',
      request: '“수정은 시안 1차 확정 후 2회(총 3회)로 제한하며, 범위를 벗어난 추가 수정은 건당 ○○원 또는 시간당 단가로 별도 협의한다”는 문구로 바꿔 달라고 요청하세요.',
      requestEn: 'Ask them to change it to: "Revisions are limited to 2 rounds after the first draft is approved (3 rounds total). Additional changes outside scope are billed separately per item or at an hourly rate."'
    },
    {
      id: 'excessive-penalty',
      title: '과도한 지체상금·손해배상',
      titleEn: 'Excessive penalties or damages',
      baseSeverity: 'medium',
      escalatePatterns: [
        /(?:전액|전부|일체|무제한|제한\s*없|모든|100\s*%|총\s*계약금액|과도|무한)/,
        /(?:\d{2,}(?:\.\d+)?|[2-9](?:\.\d+)?)\s*%/,
        /(?:\ball\b|\bentire\b|\bfull\b|\btotal\b|100\s*%|\bunlimited\b|any\s+and\s+all)/i
      ],
      patterns: [
        /(?:지체\s*상금|위약금|손해배상|배상책임|간접\s*손해|특별\s*손해)[^.\n]{0,45}/g,
        /(?:지체\s*상금|위약금|손해배상)[^.\n]{0,10}(?:을|를)?\s*(?:청구|부과|배상)/g,
        /(?:late\s*(?:fee|penalt(?:y|ies))|liquidated\s+damages?|penalt(?:y|ies)|damages?|indemnif(?:y|ication))[^.\n]{0,45}/gi,
        /(?:liable|liability)\s+for\s+(?:any\s+and\s+all|all|any)\s+(?:damages|losses)/gi
      ],
      explanation: '손해배상·지체상금의 범위나 상한이 없거나 과도한 비율이면, 작은 실수 하나로 계약금 전체를 넘는 배상 책임을 질 수 있습니다. 고의·중과실이 아닌 경우까지 무제한 배상을 지는 조항은 특히 위험합니다.',
      explanationEn: 'If damages or late penalties have no cap, or the rate is excessive, one small mistake can put you on the hook for more than the entire contract value. Unlimited liability even without gross negligence is especially risky.',
      request: '“손해배상·지체상금은 실제로 발생한 직접 손해 범위로 한정하고, 총 계약금액의 10~20%를 상한으로 하며, 고의·중과실이 아닌 경우에는 책임을 지지 않는다”는 단서를 추가해 달라고 요청하세요. 일별 지체상금은 0.05~0.1% 수준으로 조정을 협의하세요.',
      requestEn: 'Ask them to add: "Damages and late penalties are limited to direct losses actually incurred, capped at 10–20% of the total contract amount, and no liability applies absent willful misconduct or gross negligence." Negotiate late penalties down to around 0.05–0.1% per day.'
    },
    {
      id: 'unilateral-termination',
      title: '일방적 해지·종료',
      titleEn: 'Unilateral termination',
      baseSeverity: 'high',
      patterns: [
        /(?:갑|발주자|고객|의뢰인|회사)[은는이가]?\s*(?:언제든지|즉시|임의로|자유롭게)[^.\n]{0,20}(?:해지|해제|종료|취소)/g,
        /(?:일방적(?:으로)?|무조건|예고\s*없이|사전\s*(?:통보|통지)\s*없이)[^.\n]{0,15}(?:해지|해제|종료|취소)/g,
        /(?:언제든지|임의로)[^.\n]{0,10}(?:계약을?\s*)?(?:해지|해제|종료)/g,
        /(?:을|수급인|프리랜서|작업자)[은는이가]?\s*(?:해지|해제|종료)[^.\n]{0,20}(?:할\s*수\s*없|금지|제한)/g,
        /terminate[^.\n]{0,30}(?:at any time|without cause|for convenience)/gi,
        /(?:client|customer|company|buyer)[^.\n]{0,30}(?:may|can|shall\s+be\s+entitled\s+to|reserves?\s+the\s+right\s+to)[^.\n]{0,20}(?:terminate|cancel|end)/gi,
        /(?:terminate|cancel)[^.\n]{0,30}(?:immediately|without\s+(?:cause|notice|liability)|at\s+(?:its|their)\s+(?:sole\s+)?discretion)/gi
      ],
      explanation: '발주자만 아무 때나 해지할 수 있고 이미 진행한 작업의 대금 정산이 보장되지 않으면, 일한 시간만큼 받지 못할 위험이 있습니다. 통지 기간·정산 기준이 없는 해지 조항은 협의가 필요합니다.',
      explanationEn: 'If only the client can terminate at any time and there is no guarantee of payment for work already done, you risk not getting paid for the time you put in. A termination clause without a notice period or settlement rule needs negotiating.',
      request: '“해지는 서면 통지 14일(또는 30일) 전에 상대방에게 통지해야 하며, 해지 시점까지 완료된 작업은 진행률에 따라 비례 정산한다. 발주자 사정에 의한 중도 해지 시에는 진행률에 따른 대금과 중단 비용을 지급한다”는 내용으로 수정해 달라고 요청하세요.',
      requestEn: 'Ask them to change it to: "Either party may terminate with 14 (or 30) days\' written notice. Work completed up to the termination date is paid pro rata. If the client terminates for convenience, completed work and wind-down costs are paid."'
    },
    {
      id: 'late-payment',
      title: '지연 정산 (Net-30 이상)',
      titleEn: 'Slow payment (Net-30 or longer)',
      baseSeverity: 'medium',
      evaluate: function (text) {
        var results = [];
        var i;
        var m;

        var dayRe = /(\d{1,3})\s*일\s*(?:이내|이내에|이내로|후|후에)\s*(?:에\s*)?[^.\n]{0,20}(?:지급|정산|입금|대금|잔금|비용)/g;
        while ((m = dayRe.exec(text))) {
          var days = Number(m[1]);
          if (days >= 30) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: days >= 60 ? 'high' : 'medium', note: days + '일' });
          }
        }

        var afterRe = /(?:검수|완료|납품|인도)\s*(?:후|이후|다음)[^.\n]{0,12}?(\d{1,3})\s*일/g;
        while ((m = afterRe.exec(text))) {
          var days2 = Number(m[1]);
          if (days2 >= 30) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: days2 >= 60 ? 'high' : 'medium', note: days2 + '일' });
          }
        }

        var nextMonthRe = /(?:익월|차월|다음\s*달|다음달)\s*\d{0,2}\s*일?(?:\s*(?:까지|이내|에))?|(?:월\s*)?말일\s*(?:기준|로부터)?\s*\d{0,2}\s*일?(?:\s*(?:이내|까지))?/g;
        while ((m = nextMonthRe.exec(text))) {
          var ctxStart = Math.max(0, m.index - 40);
          var ctxEnd = Math.min(text.length, m.index + m[0].length + 40);
          var ctx = text.slice(ctxStart, ctxEnd);
          if (/(지급|정산|입금|대금|잔금|비용)/.test(ctx)) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: 'medium', note: '익월 정산' });
          }
        }

        var netRe = /Net\s*-?\s*(\d{1,3})/gi;
        while ((m = netRe.exec(text))) {
          var days3 = Number(m[1]);
          if (days3 >= 30) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: days3 >= 60 ? 'high' : 'medium', note: 'Net-' + days3 });
          }
        }

        /* English: "payment ... within 90 days" / "90 days after acceptance" / "end of next month" */
        var enWithinRe = /(?:payment|paid|payable|invoice|settlement|balance|fee)[^.\n]{0,30}?within\s+(\d{1,3})\s*(?:calendar\s+|business\s+)?days?/gi;
        while ((m = enWithinRe.exec(text))) {
          var days4 = Number(m[1]);
          if (days4 >= 30) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: days4 >= 60 ? 'high' : 'medium', note: days4 + ' days' });
          }
        }
        var enDaysRe = /(\d{1,3})\s*(?:calendar\s+|business\s+)?days?\s*(?:after|from|following)\s+[^.\n]{0,25}?(?:acceptance|approval|delivery|completion|invoice|receipt|submission)/gi;
        while ((m = enDaysRe.exec(text))) {
          var days5 = Number(m[1]);
          if (days5 >= 30) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: days5 >= 60 ? 'high' : 'medium', note: days5 + ' days' });
          }
        }
        var enNextMonthRe = /(?:end\s+of\s+(?:the\s+)?(?:following|next)\s+month|following\s+month\s+settlement)/gi;
        while ((m = enNextMonthRe.exec(text))) {
          var enStart = Math.max(0, m.index - 40);
          var enEnd = Math.min(text.length, m.index + m[0].length + 40);
          var enCtx = text.slice(enStart, enEnd);
          if (/(pay|invoice|settle|remit|due)/i.test(enCtx)) {
            results.push({ start: m.index, end: m.index + m[0].length, severity: 'medium', note: 'next-month settlement' });
          }
        }

        results.sort(function (a, b) {
          return a.start - b.start || b.end - a.end;
        });
        var deduped = [];
        var lastEnd = -1;
        for (i = 0; i < results.length; i++) {
          if (results[i].start < lastEnd) continue;
          deduped.push(results[i]);
          lastEnd = results[i].end;
        }
        return deduped;
      },
      explanation: '대금 지급 기한이 검수 후 60일 이상이거나 익월 말 정산이면, 사실상 무이자 외상으로 일하게 됩니다. 현금흐름 부담과 미수 위험이 커지므로 지급 기한 단축과 지연이자 조항이 필요합니다.',
      explanationEn: 'A payment term of 60+ days after acceptance, or settlement at the end of the following month, means you are effectively working as an interest-free lender. Cash-flow strain and non-payment risk grow, so you need a shorter term and a late-interest clause.',
      request: '“대금은 검수 완료 후 14일 이내(최대 30일) 입금하며, 지급 기한을 넘기면 초과 일수에 대해 월 1~2%의 지연이자를 가산한다. 선금(착수금) 30~50%는 계약 시 지급한다”는 조항을 요청하세요.',
      requestEn: 'Ask for: "Payment is due within 14 days (max 30) of acceptance. Overdue amounts accrue 1–2% monthly late interest. A 30–50% deposit is paid on signing."'
    },
    {
      id: 'ip-assignment',
      title: '전면적 지식재산권 귀속',
      titleEn: 'Full IP assignment',
      baseSeverity: 'high',
      patterns: [
        /(?:지식\s*재산권|지재권|저작권|소유권)[^.\n]{0,30}(?:전부|일체|모두|전면적(?:으로)?)[^.\n]{0,18}(?:귀속|양도|이전|포함)/g,
        /(?:지식\s*재산권|저작권|소유권)[^.\n]{0,25}(?:귀속|양도|이전)\s*(?:한다|된다|하는\s*것으로|하기로|됩니다)/g,
        /(?:모든|전부|일체의?)\s*(?:결과물|산출물|저작물|창작물)[^.\n]{0,20}(?:귀속|양도|이전)/g,
        /(?:2차적\s*저작물|변형|재판매|재사용|상표|특허|출원)[^.\n]{0,20}(?:권리)?[^.\n]{0,12}(?:귀속|양도|이전|포함)/g,
        /(?:초안|시안|중간\s*결과물|과정물|소스\s*코드|디자인\s*원본|로고\s*원본)[^.\n]{0,20}(?:귀속|양도|이전|포함)/g,
        /(?:work\s+for\s+hire|all\s+(?:rights?|intellectual\s+property)[^.\n]{0,25}(?:assigned|transferred|belong))/gi,
        /(?:intellectual\s+property|ip\s+rights?|copyrights?|source\s+code|deliverables?)[^.\n]{0,30}(?:shall\s+be\s+|is\s+|are\s+|becomes?\s+)?(?:the\s+(?:sole\s+)?property\s+of|assigned|transferred|vests?\s+in|belong)/gi,
        /(?:assign|transfer)[^.\n]{0,25}(?:intellectual\s+property|copyright|all\s+rights?|ownership|source\s+code)/gi,
        /all\s+rights?,\s*title\s*,?\s*and\s+interest[^.\n]{0,30}/gi
      ],
      explanation: '미완성 시안·초안·소스코드·재사용 가능한 라이브러리까지 전부 귀속되면, 포트폴리오 공개나 다른 프로젝트 재사용이 제한되고 대금을 못 받을 때도 결과물을 쥐고 있기 어렵습니다. 대금 완납과 최종 결과물 사용권 범위로 한정하는 것이 안전합니다.',
      explanationEn: 'If unfinished mockups, drafts, source code, and reusable libraries all transfer to the client, you lose the ability to show portfolio work or reuse code on other projects, and you have little leverage if you go unpaid. It is safer to limit the transfer to final deliverables upon full payment and define the scope of the license.',
      request: '“최종 대금이 전액 납부된 시점에 최종 결과물의 사용권(또는 저작권)만 발주자에게 양도하며, 초안·시안·중간 결과물과 재사용 가능한 라이브러리·프레임워크·기존 작업물의 권리는 프리랜서에게 유보한다. 2차적 저작물 작성·재판매 권한은 별도 협의 항목으로 분리한다. 포트폴리오 게재는 익명 또는 사전 동의 후 허용한다”는 문구로 수정해 달라고 요청하세요.',
      requestEn: 'Ask them to change it to: "Ownership (or a license) of final deliverables transfers to the client only upon full payment. Rights to drafts, intermediate materials, reusable libraries, frameworks, and pre-existing work remain with the freelancer. Secondary use and resale rights are negotiated separately. Portfolio display is allowed anonymously or with prior consent."'
    }
  ];

  function runRuleOnText(rule, text) {
    if (typeof rule.evaluate === 'function') return rule.evaluate(text);
    var matches = [];
    var p;
    for (p = 0; p < rule.patterns.length; p++) {
      var src = rule.patterns[p];
      var re = new RegExp(src.source, src.flags.indexOf('g') === -1 ? src.flags + 'g' : src.flags);
      var m;
      while ((m = re.exec(text))) {
        if (!m[0]) {
          re.lastIndex++;
          continue;
        }
        var start = m.index;
        var end = m.index + m[0].length;
        /* 문장 끝까지 포함해 조항 전체가 보이도록 확장(최대 90자) */
        var snippetEnd = end;
        var tail = text.slice(end, Math.min(text.length, end + 90));
        var stopMatch = tail.match(/\n|다\.\s|\.\s/);
        if (stopMatch && typeof stopMatch.index === 'number') {
          snippetEnd = end + stopMatch.index + stopMatch[0].length;
        } else if (tail.length >= 90) {
          snippetEnd = end + 90;
        }
        matches.push({ start: start, end: snippetEnd });
      }
    }
    matches.sort(function (a, b) {
      return a.start - b.start || b.end - a.end;
    });
    var merged = [];
    for (var i = 0; i < matches.length; i++) {
      var cur = matches[i];
      if (merged.length && cur.start <= merged[merged.length - 1].end) {
        if (cur.end > merged[merged.length - 1].end) merged[merged.length - 1].end = cur.end;
      } else {
        merged.push({ start: cur.start, end: cur.end });
      }
    }
    return merged;
  }

  function extractSentence(text, start, end) {
    var left = text.slice(0, start);
    var right = text.slice(end);
    var leftBreak = Math.max(left.lastIndexOf('\n'), left.lastIndexOf('. '), left.lastIndexOf('다. '), -1);
    var sentenceStart = leftBreak === -1 ? 0 : leftBreak + 1;
    var rightBreakMatch = right.match(/\n|\.\s|다\./);
    var sentenceEnd =
      rightBreakMatch && typeof rightBreakMatch.index === 'number' ? end + rightBreakMatch.index + 1 : text.length;
    return text.slice(sentenceStart, Math.min(sentenceEnd, sentenceStart + 260)).trim();
  }

  function scanContract(text) {
    var source = String(text || '');
    var findings = [];
    for (var r = 0; r < RULES.length; r++) {
      var rule = RULES[r];
      var results = runRuleOnText(rule, source);
      for (var i = 0; i < results.length; i++) {
        var m = results[i];
        var start = Math.max(0, m.start);
        var end = Math.min(source.length, m.end);
        if (end <= start) continue;
        var matched = source.slice(start, end).trim();
        if (!matched) continue;
        var ctxStart = Math.max(0, start - 80);
        var ctxEnd = Math.min(source.length, end + 80);
        var context = source.slice(ctxStart, ctxEnd);
        var severity = m.severity || rule.baseSeverity;
        if (rule.escalatePatterns && severity !== 'high') {
          for (var e = 0; e < rule.escalatePatterns.length; e++) {
            var ere = new RegExp(rule.escalatePatterns[e].source, rule.escalatePatterns[e].flags);
            if (ere.test(context)) {
              severity = 'high';
              break;
            }
          }
        }
        findings.push({
          ruleId: rule.id,
          title: rule.title,
          titleEn: rule.titleEn || rule.title,
          severity: severity,
          start: start,
          end: end,
          matched: matched,
          sentence: extractSentence(source, start, end),
          note: m.note || '',
          explanation: rule.explanation,
          explanationEn: rule.explanationEn || rule.explanation,
          request: rule.request,
          requestEn: rule.requestEn || rule.request
        });
      }
    }
    findings.sort(function (a, b) {
      return a.start - b.start;
    });
    return findings;
  }

  /* 겹치는 구간을 하나로 합쳐 하이라이트 HTML 을 만든다(높은 심각도 우선). */
  function buildHighlightHtml(text, findings) {
    var source = String(text || '');
    var spans = (findings || [])
      .map(function (f) {
        return { start: f.start, end: f.end, severity: f.severity };
      })
      .sort(function (a, b) {
        return a.start - b.start || b.end - a.end;
      });
    var merged = [];
    for (var i = 0; i < spans.length; i++) {
      var cur = spans[i];
      if (merged.length && cur.start <= merged[merged.length - 1].end) {
        var prev = merged[merged.length - 1];
        if (prev.severity !== 'high' && cur.severity === 'high') prev.severity = 'high';
        if (cur.end > prev.end) prev.end = cur.end;
      } else {
        merged.push({ start: cur.start, end: cur.end, severity: cur.severity });
      }
    }
    var html = '';
    var cursor = 0;
    for (var j = 0; j < merged.length; j++) {
      var s = merged[j];
      if (s.start > cursor) html += escapeHtml(source.slice(cursor, s.start));
      html += '<mark class="sev-' + s.severity + '">' + escapeHtml(source.slice(s.start, s.end)) + '</mark>';
      cursor = s.end;
    }
    if (cursor < source.length) html += escapeHtml(source.slice(cursor));
    return html;
  }

  /* ============================ 5. 상태 · 사용 한도 ============================ */
  var memoryStore = {};

  function storageRead() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
        var raw = localStorage.getItem(CONFIG.STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {
      /* 저장소가 막혀 있으면 메모리로 대체 */
    }
    return memoryStore[CONFIG.STORAGE_KEY] ? clone(memoryStore[CONFIG.STORAGE_KEY]) : null;
  }

  function storageWrite(state) {
    memoryStore[CONFIG.STORAGE_KEY] = clone(state);
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
        localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
      }
    } catch (e) {
      /* 저장 실패해도 현재 세션은 계속 동작 */
    }
  }

  function defaultState() {
    return {
      version: 1,
      lang: CONFIG.DEFAULT_LANG || 'ko',
      license: null,
      usage: null,
      settings: {
        feePreset: 'smartstore',
        customFeeRate: 2.73,
        vatMode: 'general',
        salePrice: 0,
        cost: 0,
        shipping: 3000
      },
      profile: { name: '', rate: '', duration: '', portfolio: '', tone: 'polite', signature: '' }
    };
  }

  function normalizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    if (raw.license && typeof raw.license === 'object' && raw.license.key) {
      base.license = {
        key: String(raw.license.key),
        plan: raw.license.plan === 'lifetime' ? 'lifetime' : 'pro',
        active: raw.license.active !== false,
        source: raw.license.source || 'offline',
        expiresAt: raw.license.expiresAt || null,
        activatedAt: raw.license.activatedAt || null
      };
    }
    if (raw.usage && typeof raw.usage === 'object') {
      base.usage = { periodKey: String(raw.usage.periodKey || ''), counts: {} };
      var keys = Object.keys(CONFIG.FREE_LIMITS);
      for (var i = 0; i < keys.length; i++) {
        var v = raw.usage.counts ? Number(raw.usage.counts[keys[i]]) : 0;
        base.usage.counts[keys[i]] = isFinite(v) && v > 0 ? Math.floor(v) : 0;
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      var s = raw.settings;
      base.settings = {
        feePreset: PRESETS[s.feePreset] ? s.feePreset : base.settings.feePreset,
        customFeeRate: isFinite(Number(s.customFeeRate)) ? Number(s.customFeeRate) : base.settings.customFeeRate,
        vatMode: s.vatMode === 'simplified' ? 'simplified' : 'general',
        salePrice: Math.max(0, toNumber(s.salePrice)),
        cost: Math.max(0, toNumber(s.cost)),
        shipping: Math.max(0, toNumber(s.shipping))
      };
    }
    if (raw.profile && typeof raw.profile === 'object') {
      var p = raw.profile;
      base.profile = {
        name: String(p.name || ''),
        rate: String(p.rate || ''),
        duration: String(p.duration || ''),
        portfolio: String(p.portfolio || ''),
        tone: p.tone === 'concise' || p.tone === 'friendly' ? p.tone : 'polite',
        signature: String(p.signature || '')
      };
    }
    base.lang = raw.lang === 'en' ? 'en' : 'ko';
    return base;
  }

  var state = normalizeState(storageRead());

  function getState() {
    return state;
  }

  function setState(next) {
    state = normalizeState(next);
    storageWrite(state);
    return state;
  }

  function saveState() {
    storageWrite(state);
  }

  function periodKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function isLicenseActive(lic, now) {
    if (!lic || typeof lic !== 'object' || !lic.key || !lic.active) return false;
    if (lic.expiresAt) {
      var t = Date.parse(lic.expiresAt);
      if (isFinite(t) && t > 0 && (now || new Date()).getTime() > t) return false;
    }
    return true;
  }

  function isPro() {
    return isLicenseActive(state.license, new Date());
  }

  function ensureUsage() {
    var pk = periodKey(new Date());
    if (!state.usage || state.usage.periodKey !== pk) {
      state.usage = { periodKey: pk, counts: {} };
      var keys = Object.keys(CONFIG.FREE_LIMITS);
      for (var i = 0; i < keys.length; i++) state.usage.counts[keys[i]] = 0;
    }
    return state.usage;
  }

  function quotaSnapshot() {
    var usage = ensureUsage();
    var pro = isPro();
    var out = { pro: pro, periodKey: usage.periodKey, tools: {} };
    var keys = Object.keys(CONFIG.FREE_LIMITS);
    for (var i = 0; i < keys.length; i++) {
      var tool = keys[i];
      var limit = CONFIG.FREE_LIMITS[tool];
      var used = Math.min(Math.max(0, Number(usage.counts[tool]) || 0), limit);
      out.tools[tool] = {
        label: t('tool.' + tool),
        limit: limit,
        used: used,
        remaining: pro ? null : Math.max(0, limit - used),
        exhausted: !pro && used >= limit
      };
    }
    return out;
  }

  /**
   * 도구 1회 사용을 시도한다.
   * @returns {{allowed:boolean, reason:string, tool:string, used:number, limit:number, remaining:number}}
   */
  function consumeUsage(tool) {
    if (!Object.prototype.hasOwnProperty.call(CONFIG.FREE_LIMITS, tool)) {
      return { allowed: true, reason: 'unknown', tool: tool, used: 0, limit: null, remaining: null };
    }
    var limit = CONFIG.FREE_LIMITS[tool];
    if (isPro()) {
      return { allowed: true, reason: 'pro', tool: tool, used: 0, limit: null, remaining: null };
    }
    var usage = ensureUsage();
    var used = Math.max(0, Number(usage.counts[tool]) || 0);
    if (used >= limit) {
      return { allowed: false, reason: 'limit', tool: tool, used: used, limit: limit, remaining: 0 };
    }
    usage.counts[tool] = used + 1;
    saveState();
    return { allowed: true, reason: 'free', tool: tool, used: used + 1, limit: limit, remaining: Math.max(0, limit - (used + 1)) };
  }

  /* ============================ 6. 라이선스 키 ============================ */
  /* 키 형식: ZSK1-XXXX-XXXX-CC (payload 8자 + 체크섬 2자, 대문자/숫자 32자 알파벳) */
  function normalizeKey(raw) {
    return String(raw === undefined || raw === null ? '' : raw)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  function keyChecksum(payload) {
    var alpha = CONFIG.KEY_ALPHABET;
    var c0 = 0;
    var c1 = 0;
    for (var i = 0; i < payload.length; i++) {
      var idx = alpha.indexOf(payload.charAt(i));
      if (idx < 0) return '';
      c0 += idx * (i + 7);
      c1 += idx * (i + 13);
    }
    return alpha.charAt(c0 % 32) + alpha.charAt(c1 % 32);
  }

  function formatKey(normalized) {
    var k = String(normalized || '');
    if (k.length !== 14) return k;
    return k.slice(0, 4) + '-' + k.slice(4, 8) + '-' + k.slice(8, 12) + '-' + k.slice(12);
  }

  function isValidKey(raw) {
    var k = normalizeKey(raw);
    if (k.length !== 14) return false;
    if (k.indexOf(CONFIG.KEY_PREFIX) !== 0) return false;
    var payload = k.slice(4, 12);
    var check = k.slice(12);
    var expected = keyChecksum(payload);
    return !!expected && expected === check;
  }

  function saveLicense(key, plan, source, expiresAt) {
    state.license = {
      key: normalizeKey(key),
      plan: plan === 'lifetime' ? 'lifetime' : 'pro',
      active: true,
      source: source || 'offline',
      expiresAt: expiresAt || null,
      activatedAt: new Date().toISOString()
    };
    saveState();
  }

  function normalizeRemoteResponse(httpOk, data) {
    if (!data || typeof data !== 'object') {
      return { ok: false, code: 'BAD_RESPONSE', message: t('license.msgBadResponse') };
    }
    if (httpOk && data.valid === true) {
      var expiresAt = data.expiresAt || (data.license_key && data.license_key.expires_at) || null;
      if (expiresAt === '') expiresAt = null;
      if (expiresAt) {
        var ts = Date.parse(expiresAt);
        if (isFinite(ts) && ts > 0 && ts <= Date.now()) {
          return { ok: false, code: 'EXPIRED', message: t('license.msgExpired') };
        }
      }
      return { ok: true, plan: data.plan === 'lifetime' ? 'lifetime' : 'pro', expiresAt: expiresAt };
    }
    var msg =
      data.message ||
      data.error ||
      (data.errors && data.errors[0] && data.errors[0].detail) ||
      t('license.msgUnknownInvalid');
    return { ok: false, code: 'INVALID', message: String(msg) };
  }

  function requestVerify(key, cb) {
    var url = CONFIG.LICENSE_API_URL;
    if (!url || typeof fetch !== 'function') {
      cb({ ok: false, code: 'NOT_CONFIGURED', message: t('license.msgNotConfigured') });
      return;
    }
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) {
        try {
          controller.abort();
        } catch (e) {
          /* noop */
        }
      }
    }, CONFIG.REQUEST_TIMEOUT_MS);
    var opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: normalizeKey(key), product: CONFIG.PRODUCT })
    };
    if (controller) opts.signal = controller.signal;
    fetch(url, opts)
      .then(function (res) {
        return res.json().then(
          function (data) {
            return { ok: res.ok, data: data };
          },
          function () {
            return { ok: false, data: null };
          }
        );
      })
      .then(function (r) {
        clearTimeout(timer);
        cb(normalizeRemoteResponse(r.ok, r.data));
      })
      .catch(function () {
        clearTimeout(timer);
        cb({ ok: false, code: 'NETWORK', message: t('license.msgNetwork') });
      });
  }

  /** 라이선스 활성화. cb({ ok, message, state }) */
  function activate(rawKey, cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    var key = normalizeKey(rawKey);
    if (!key) {
      done({ ok: false, code: 'EMPTY', message: t('license.msgEmpty') });
      return;
    }
    var offlineOk = isValidKey(key);

    function accept(plan, source, expiresAt) {
      saveLicense(key, plan, source, expiresAt);
      done({ ok: true, message: t('license.msgActivated'), state: quotaSnapshot() });
    }

    if (CONFIG.LICENSE_API_URL) {
      requestVerify(key, function (res) {
        if (res.ok) {
          accept(res.plan, 'server', res.expiresAt);
          return;
        }
        if (res.code === 'NETWORK' && offlineOk) {
          /* 서버에 닿지 않을 때만 오프라인 키를 인정(서버 응답이 있으면 서버가 우선) */
          accept('pro', 'offline', null);
          return;
        }
        done({ ok: false, code: res.code, message: res.message || t('license.msgActivateFailed') });
      });
      return;
    }

    if (!offlineOk) {
      done({
        ok: false,
        code: 'INVALID',
        message: t('license.msgInvalid')
      });
      return;
    }
    accept('pro', 'offline', null);
  }

  /** 저장된 라이선스 재확인. cb({ ok, message, state }) */
  function verifyLicense(cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    if (!state.license || !state.license.active) {
      done({ ok: false, message: t('license.msgNoLicense'), state: quotaSnapshot() });
      return;
    }
    if (CONFIG.LICENSE_API_URL) {
      requestVerify(state.license.key, function (res) {
        if (res.ok) {
          state.license.plan = res.plan;
          state.license.expiresAt = res.expiresAt || null;
          saveState();
          done({ ok: true, message: t('license.msgVerified'), state: quotaSnapshot() });
          return;
        }
        if (res.code === 'INVALID' || res.code === 'EXPIRED' || res.code === 'INACTIVE') {
          state.license = null;
          saveState();
          done({ ok: false, message: res.message || t('license.msgNoLongerValid'), state: quotaSnapshot() });
          return;
        }
        done({ ok: false, message: t('license.msgVerifyFailed'), state: quotaSnapshot() });
      });
      return;
    }
    if (!isValidKey(state.license.key)) {
      state.license = null;
      saveState();
      done({ ok: false, message: t('license.msgStoredInvalid'), state: quotaSnapshot() });
      return;
    }
    done({ ok: true, message: t('license.msgVerified'), state: quotaSnapshot() });
  }

  function deactivate(cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    state.license = null;
    saveState();
    done({ ok: true, message: t('license.msgDeactivated'), state: quotaSnapshot() });
  }

  function buyUrlFor(lang) {
    var l = lang === 'en' || lang === 'ko' ? lang : currentLang();
    var urls = CONFIG.BUY_URLS || {};
    return urls[l] || CONFIG.BUY_URL;
  }

  function openBuyPage() {
    var url = buyUrlFor(currentLang());
    if (!url || /YOUR|placeholder|example\.com/i.test(url)) {
      showToast(t('toast.buyNotConfigured'));
      return;
    }
    try {
      if (root && typeof root.open === 'function') {
        root.open(url, '_blank', 'noopener');
        return;
      }
    } catch (e) {
      /* noop */
    }
    showToast(t('toast.openFailed', { url: url }));
  }

  /* ============================ 7. 클립보드 · 토스트 ============================ */
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(
          function () {
            return true;
          },
          function () {
            return fallbackCopy(text);
          }
        );
      }
    } catch (e) {
      /* fallback */
    }
    return Promise.resolve(fallbackCopy(text));
  }

  var toastTimer = null;
  function showToast(message) {
    var box = $('toast');
    if (!box) return;
    box.textContent = message;
    if (box.classList) box.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (box.classList) box.classList.remove('show');
    }, 2400);
  }

  /* ============================ 8. UI ============================ */
  function $(id) {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    return document.getElementById(id);
  }

  var el = {};
  var calcTimer = null;
  var saveTimer = null;
  var lastFindings = [];
  var lastHighlightText = '';
  var scanHasRun = false;
  var lastQuoteInquiry = '';

  var SAMPLE_CONTRACT =
    '제5조 지식재산권 일체는 갑에게 귀속된다. 대금은 검수 완료 후 90일 이내 지급한다. ' +
    '갑은 언제든지 해지할 수 있다. 수정은 무제한으로 할 수 있다. 지체상금은 계약금 전액으로 한다.';
  var SAMPLE_INQUIRY =
    '안녕하세요, 쇼핑몰 랜딩페이지를 다음 달 15일까지 예산 200만 원으로 제작하고 싶습니다. ' +
    '급하게 준비 중이라 빠르게 진행 가능한지도 궁금합니다.';
  var SAMPLE_CONTRACT_EN =
    'Section 5. All intellectual property shall be assigned to the Client. ' +
    'Payment is due within 90 days of acceptance. The Client may terminate this agreement at any time. ' +
    'Revisions are unlimited. Late penalties equal 100% of the total contract amount.';
  var SAMPLE_INQUIRY_EN =
    "Hi, we'd like a landing page for our shop by Dec 15 with a budget of $2,000. " +
    "It's urgent, so please let us know if you can start right away.";

  function sampleContract() {
    return currentLang() === 'en' ? SAMPLE_CONTRACT_EN : SAMPLE_CONTRACT;
  }

  function sampleInquiry() {
    return currentLang() === 'en' ? SAMPLE_INQUIRY_EN : SAMPLE_INQUIRY;
  }

  function cacheEls() {
    el = {
      tabMargin: $('tabMargin'),
      tabScan: $('tabScan'),
      tabQuote: $('tabQuote'),
      panelMargin: $('panel-margin'),
      panelScan: $('panel-scan'),
      panelQuote: $('panel-quote'),
      langKo: $('langKo'),
      langEn: $('langEn'),
      metaDesc: $('metaDesc'),
      buyLinks: $('buyLinks'),
      buyKmong: $('buyKmong'),
      buyLittly: $('buyLittly'),
      buyGumroad: $('buyGumroad'),
      printReportBtn: $('printReportBtn'),

      chips: null,
      segs: null,
      customRow: $('customRow'),
      customFee: $('customFee'),
      salePrice: $('salePrice'),
      cost: $('cost'),
      shipping: $('shipping'),
      vatHint: $('vatHint'),
      resultCard: $('resultCard'),
      presetBadge: $('presetBadge'),
      netProfit: $('netProfit'),
      marginRate: $('marginRate'),
      feeAmount: $('feeAmount'),
      vatAmount: $('vatAmount'),
      costTotal: $('costTotal'),
      lossWarning: $('lossWarning'),
      copyCsvBtn: $('copyCsvBtn'),
      saveBtn: $('saveBtn'),
      marginLock: $('marginLock'),

      contractText: $('contractText'),
      scanBtn: $('scanBtn'),
      scanClearBtn: $('scanClearBtn'),
      scanSampleBtn: $('scanSampleBtn'),
      scanResults: $('scanResults'),
      scanEmpty: $('scanEmpty'),
      scanBadge: $('scanBadge'),
      highlightBox: $('highlightBox'),
      findings: $('findings'),
      scanLock: $('scanLock'),

      pName: $('pName'),
      pRate: $('pRate'),
      pDuration: $('pDuration'),
      pPortfolio: $('pPortfolio'),
      pTone: $('pTone'),
      pSignature: $('pSignature'),
      inquiryText: $('inquiryText'),
      quoteBtn: $('quoteBtn'),
      quoteSampleBtn: $('quoteSampleBtn'),
      quoteResult: $('quoteResult'),
      quoteOutput: $('quoteOutput'),
      copyQuoteBtn: $('copyQuoteBtn'),
      quoteLock: $('quoteLock'),

      licenseBadge: $('licenseBadge'),
      licenseStatus: $('licenseStatus'),
      licenseStatusLong: $('licenseStatusLong'),
      usageSummary: $('usageSummary'),
      licenseKeyInput: $('licenseKeyInput'),
      licenseActivateBtn: $('licenseActivateBtn'),
      licenseVerifyBtn: $('licenseVerifyBtn'),
      licenseDeactivateBtn: $('licenseDeactivateBtn'),
      licenseBuyBtn: $('licenseBuyBtn'),
      licenseMsg: $('licenseMsg'),
      toast: $('toast')
    };
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      el.chips = Array.prototype.slice.call(document.querySelectorAll('.chip'));
      el.segs = Array.prototype.slice.call(document.querySelectorAll('.seg'));
    } else {
      el.chips = [];
      el.segs = [];
    }
  }

  function setText(node, text) {
    if (node) node.textContent = text;
  }

  function setHidden(node, hidden) {
    if (node) node.hidden = !!hidden;
  }

  /* ---------- 다국어 적용 (KR / EN) ---------- */
  function updateLangButtons() {
    var isEn = currentLang() === 'en';
    if (el.langKo) {
      if (el.langKo.classList) el.langKo.classList.toggle('active', !isEn);
      if (el.langKo.setAttribute) el.langKo.setAttribute('aria-pressed', !isEn ? 'true' : 'false');
    }
    if (el.langEn) {
      if (el.langEn.classList) el.langEn.classList.toggle('active', isEn);
      if (el.langEn.setAttribute) el.langEn.setAttribute('aria-pressed', isEn ? 'true' : 'false');
    }
  }

  function reorderBuyLinks(lang) {
    if (!el.buyLinks) return;
    var order = lang === 'en' ? [el.buyGumroad, el.buyLittly, el.buyKmong] : [el.buyKmong, el.buyLittly, el.buyGumroad];
    for (var i = 0; i < order.length; i++) {
      var node = order[i];
      if (!node) continue;
      if (node.classList) {
        node.classList.toggle('primary', i === 0);
        node.classList.toggle('ghost', i !== 0);
      }
      if (el.buyLinks.appendChild) el.buyLinks.appendChild(node);
    }
  }

  function applyStaticI18n() {
    if (typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return;
    var list, i, node, key;
    list = document.querySelectorAll('[data-i18n]');
    for (i = 0; i < list.length; i++) {
      node = list[i];
      key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    }
    list = document.querySelectorAll('[data-i18n-html]');
    for (i = 0; i < list.length; i++) {
      node = list[i];
      key = node.getAttribute('data-i18n-html');
      if (key) node.innerHTML = t(key);
    }
    list = document.querySelectorAll('[data-i18n-placeholder]');
    for (i = 0; i < list.length; i++) {
      node = list[i];
      key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', t(key));
    }
    list = document.querySelectorAll('[data-i18n-aria-label]');
    for (i = 0; i < list.length; i++) {
      node = list[i];
      key = node.getAttribute('data-i18n-aria-label');
      if (key) node.setAttribute('aria-label', t(key));
    }
  }

  function refreshDynamicTranslations() {
    if (scanHasRun && lastHighlightText) renderScan(lastHighlightText);
    if (el.quoteResult && el.quoteResult.hidden === false && lastQuoteInquiry) {
      if (el.quoteOutput) el.quoteOutput.value = buildTemplateDraft(state.profile, lastQuoteInquiry, currentLang());
    }
    setLicenseMsg('', false);
  }

  function applyLanguage(lang, opts) {
    var next = lang === 'en' ? 'en' : 'ko';
    state.lang = next;
    if (!opts || opts.persist !== false) saveState();
    if (typeof document === 'undefined' || !document) return;
    try {
      if (document.documentElement) document.documentElement.lang = next;
      document.title = t('meta.title');
      var meta = document.getElementById ? document.getElementById('metaDesc') : null;
      if (meta && meta.setAttribute) meta.setAttribute('content', t('meta.description'));
    } catch (e) {
      /* noop */
    }
    applyStaticI18n();
    updateLangButtons();
    reorderBuyLinks(next);
    if (el.salePrice) {
      renderPresetUi();
      renderVatUi();
      renderMarginResult();
      renderQuota();
      refreshDynamicTranslations();
    }
  }

  function switchTab(tab) {
    var isMargin = tab === 'margin';
    var isScan = tab === 'scan';
    var isQuote = 'quote' === tab;
    var map = [
      { btn: el.tabMargin, panel: el.panelMargin, on: isMargin },
      { btn: el.tabScan, panel: el.panelScan, on: isScan },
      { btn: el.tabQuote, panel: el.panelQuote, on: isQuote }
    ];
    for (var i = 0; i < map.length; i++) {
      var item = map[i];
      if (item.btn) {
        if (item.btn.classList) item.btn.classList.toggle('active', item.on);
        item.btn.setAttribute('aria-selected', item.on ? 'true' : 'false');
      }
      if (item.panel) {
        item.panel.hidden = !item.on;
        if (item.panel.classList) item.panel.classList.toggle('active', item.on);
      }
    }
  }

  /* ---------- 마진 ---------- */
  function readMarginInputs() {
    if (!el.salePrice) return;
    state.settings.salePrice = Math.max(0, toNumber(el.salePrice.value));
    state.settings.cost = Math.max(0, toNumber(el.cost.value));
    state.settings.shipping = Math.max(0, toNumber(el.shipping.value));
    state.settings.customFeeRate = Math.max(0, toNumber(el.customFee.value));
  }

  function syncMarginInputs() {
    if (!el.salePrice) return;
    var s = state.settings;
    el.salePrice.value = s.salePrice > 0 ? String(Math.round(s.salePrice)) : '';
    el.cost.value = s.cost > 0 ? String(Math.round(s.cost)) : '';
    el.shipping.value = s.shipping >= 0 ? String(Math.round(s.shipping)) : '';
    el.customFee.value = s.customFeeRate > 0 ? String(s.customFeeRate) : '';
  }

  function renderPresetUi() {
    var s = state.settings;
    for (var i = 0; i < (el.chips || []).length; i++) {
      var chip = el.chips[i];
      var active = chip.getAttribute('data-preset') === s.feePreset;
      if (chip.classList) chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    setHidden(el.customRow, s.feePreset !== 'custom');
  }

  function renderVatUi() {
    var general = state.settings.vatMode === 'general';
    for (var i = 0; i < (el.segs || []).length; i++) {
      var seg = el.segs[i];
      var active = seg.getAttribute('data-vat') === state.settings.vatMode;
      if (seg.classList) seg.classList.toggle('active', active);
      seg.setAttribute('aria-checked', active ? 'true' : 'false');
    }
    setText(el.vatHint, general ? t('vat.generalHint') : t('vat.simplifiedHint'));
  }

  function renderMarginResult() {
    if (!el.netProfit) return;
    var s = state.settings;
    var rate = feeRateOf(s);
    var r = marginResultOf(s);
    var lang = currentLang();
    if (r.salePrice <= 0) {
      /* 아직 판매가를 넣지 않은 상태: 배송비만으로 -3,000원이 보이지 않게 0으로 표시 */
      setText(el.netProfit, formatWon(0, lang));
      setText(el.marginRate, formatRate(0));
      setText(el.feeAmount, formatWon(0, lang));
      setText(el.vatAmount, formatWon(0, lang));
      setText(el.costTotal, formatWon(0, lang));
      setText(el.presetBadge, presetNameOf(s, lang) + ' ' + rate + '%');
      if (el.resultCard && el.resultCard.classList) el.resultCard.classList.remove('loss');
      setHidden(el.lossWarning, true);
      return;
    }
    setText(el.netProfit, formatWon(r.netProfit, lang));
    setText(el.marginRate, formatRate(r.marginRate));
    setText(el.feeAmount, formatWon(r.fee, lang));
    setText(el.vatAmount, formatWon(r.vat, lang));
    setText(el.costTotal, formatWon(r.cost + r.shipping, lang));
    setText(el.presetBadge, presetNameOf(s, lang) + ' ' + rate + '%');
    if (el.resultCard && el.resultCard.classList) el.resultCard.classList.toggle('loss', r.netProfit < 0);
    setHidden(el.lossWarning, !(r.salePrice > 0 && r.netProfit < 0));
  }

  function limitMessage(tool) {
    var limit = CONFIG.FREE_LIMITS[tool];
    return t('limit.' + tool, { limit: limit });
  }

  function chargeMarginAndRender() {
    readMarginInputs();
    if (state.settings.salePrice <= 0 && state.settings.cost <= 0) {
      renderMarginResult();
      return;
    }
    var res = consumeUsage('margin');
    if (res.allowed) {
      renderMarginResult();
      renderQuota();
    } else {
      renderQuota();
      showToast(limitMessage('margin'));
    }
  }

  function scheduleCalc(delay) {
    if (calcTimer) clearTimeout(calcTimer);
    calcTimer = setTimeout(function () {
      calcTimer = null;
      chargeMarginAndRender();
    }, delay === undefined ? 600 : delay);
  }

  function scheduleSave(delay) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveState();
    }, delay === undefined ? 250 : delay);
  }

  /* ---------- 스캔 ---------- */
  function renderScan(text) {
    var findings = scanContract(text);
    lastFindings = findings;
    lastHighlightText = text;
    scanHasRun = true;
    setHidden(el.scanResults, false);
    setHidden(el.scanEmpty, true);

    if (!findings.length) {
      setText(el.scanBadge, t('scan.badgeClean'));
      if (el.scanBadge && el.scanBadge.classList) {
        el.scanBadge.classList.add('clean');
        el.scanBadge.classList.remove('has-high');
      }
      if (el.highlightBox) el.highlightBox.textContent = text;
      if (el.findings) {
        el.findings.innerHTML = '';
        var p = document.createElement('p');
        p.className = 'empty-note';
        p.textContent = t('scan.noFindingsNote');
        el.findings.appendChild(p);
      }
      return;
    }

    var highCount = 0;
    for (var i = 0; i < findings.length; i++) if (findings[i].severity === 'high') highCount++;
    setText(
      el.scanBadge,
      highCount ? t('scan.badgeWithHigh', { n: findings.length, h: highCount }) : t('scan.badgeOnly', { n: findings.length })
    );
    if (el.scanBadge && el.scanBadge.classList) {
      el.scanBadge.classList.toggle('has-high', highCount > 0);
      el.scanBadge.classList.remove('clean');
    }
    if (el.highlightBox) el.highlightBox.innerHTML = buildHighlightHtml(text, findings);
    renderFindings(findings);
  }

  function renderFindings(findings) {
    if (!el.findings) return;
    el.findings.innerHTML = '';
    var lang = currentLang();
    for (var i = 0; i < findings.length; i++) {
      var f = findings[i];
      var isEn = lang === 'en';
      var card = document.createElement('div');
      card.className = 'finding sev-' + f.severity;

      var head = document.createElement('div');
      head.className = 'finding-head';
      var pill = document.createElement('span');
      pill.className = 'sev-pill ' + f.severity;
      pill.textContent = f.severity === 'high' ? t('scan.severityHigh') : t('scan.severityMedium');
      var title = document.createElement('span');
      title.className = 'finding-title';
      title.textContent = isEn ? f.titleEn || f.title : f.title;
      head.appendChild(pill);
      head.appendChild(title);
      card.appendChild(head);

      var quote = document.createElement('p');
      quote.className = 'finding-quote';
      quote.textContent = '“' + f.matched.replace(/\s+/g, ' ').trim().slice(0, 180) + '”';
      card.appendChild(quote);

      var explain = document.createElement('p');
      explain.className = 'finding-explain';
      explain.textContent = t('scan.whyPrefix') + (isEn ? f.explanationEn || f.explanation : f.explanation);
      card.appendChild(explain);

      var reqHead = document.createElement('div');
      reqHead.className = 'finding-request-head';
      var reqLabel = document.createElement('span');
      reqLabel.className = 'finding-request-label';
      reqLabel.textContent = t('scan.requestLabel');
      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-req-btn';
      copyBtn.setAttribute('data-index', String(i));
      copyBtn.textContent = t('scan.copyBtn');
      reqHead.appendChild(reqLabel);
      reqHead.appendChild(copyBtn);
      card.appendChild(reqHead);

      var request = document.createElement('p');
      request.className = 'finding-request';
      request.textContent = isEn ? f.requestEn || f.request : f.request;
      card.appendChild(request);

      el.findings.appendChild(card);
    }
  }

  function doScan() {
    var text = el.contractText ? el.contractText.value : '';
    if (!String(text).trim()) {
      showToast(t('scan.needText'));
      if (el.contractText && el.contractText.focus) el.contractText.focus();
      return;
    }
    var res = consumeUsage('scan');
    if (!res.allowed) {
      renderQuota();
      showToast(limitMessage('scan'));
      return;
    }
    renderScan(text);
    renderQuota();
  }

  /* ---------- 견적 ---------- */
  function readProfileInputs() {
    if (!el.pName) return;
    state.profile = {
      name: el.pName.value.trim(),
      rate: el.pRate.value.trim(),
      duration: el.pDuration.value.trim(),
      portfolio: el.pPortfolio.value.trim(),
      tone: el.pTone.value,
      signature: el.pSignature.value.trim()
    };
  }

  function syncProfileInputs() {
    if (!el.pName) return;
    var p = state.profile;
    el.pName.value = p.name || '';
    el.pRate.value = p.rate || '';
    el.pDuration.value = p.duration || '';
    el.pPortfolio.value = p.portfolio || '';
    el.pTone.value = p.tone || 'polite';
    el.pSignature.value = p.signature || '';
  }

  function doQuote() {
    var inquiry = el.inquiryText ? el.inquiryText.value.trim() : '';
    if (!inquiry) {
      showToast(t('quote.needInquiry'));
      if (el.inquiryText && el.inquiryText.focus) el.inquiryText.focus();
      return;
    }
    var res = consumeUsage('quote');
    if (!res.allowed) {
      renderQuota();
      showToast(limitMessage('quote'));
      return;
    }
    readProfileInputs();
    saveState();
    lastQuoteInquiry = inquiry;
    var draft = buildTemplateDraft(state.profile, inquiry, currentLang());
    if (el.quoteOutput) el.quoteOutput.value = draft;
    setHidden(el.quoteResult, false);
    renderQuota();
    showToast(t('quote.generated'));
  }

  /* ---------- 라이선스·한도 표시 ---------- */
  function renderQuota() {
    var snap = quotaSnapshot();
    var pro = snap.pro;
    var total = 0;
    var keys = Object.keys(snap.tools);
    var parts = [];
    for (var i = 0; i < keys.length; i++) {
      var tool = snap.tools[keys[i]];
      total += tool.used;
      parts.push(tool.label + ' ' + tool.used + '/' + tool.limit);
    }

    if (el.licenseBadge) {
      el.licenseBadge.textContent = pro ? 'PRO' : 'FREE';
      if (el.licenseBadge.classList) el.licenseBadge.classList.toggle('pro', pro);
    }
    setText(el.licenseStatus, pro ? t('license.statusPro') : t('license.statusFree', { total: total }));
    setText(el.licenseStatusLong, pro ? t('license.longPro') : t('license.longFree'));
    setText(el.usageSummary, pro ? t('license.usagePro') : t('license.usageFree', { parts: parts.join(' · ') }));

    setHidden(el.marginLock, !snap.tools.margin.exhausted);
    setHidden(el.scanLock, !snap.tools.scan.exhausted);
    setHidden(el.quoteLock, !snap.tools.quote.exhausted);
    if (el.resultCard && el.resultCard.classList) el.resultCard.classList.toggle('locked', snap.tools.margin.exhausted);

    if (el.licenseDeactivateBtn) {
      setHidden(el.licenseDeactivateBtn, !pro);
      el.licenseDeactivateBtn.textContent = t('license.deactivate');
    }
    if (el.licenseVerifyBtn) {
      setHidden(el.licenseVerifyBtn, false);
      el.licenseVerifyBtn.textContent = t('license.verify');
    }
    if (el.licenseBuyBtn) el.licenseBuyBtn.textContent = t('license.buy');
    if (el.licenseKeyInput) {
      el.licenseKeyInput.disabled = pro;
      if (pro) el.licenseKeyInput.value = '';
    }
    if (el.licenseActivateBtn) {
      el.licenseActivateBtn.disabled = pro;
      el.licenseActivateBtn.textContent = pro ? t('license.activated') : t('license.activate');
    }
  }

  function setLicenseMsg(text, isError) {
    if (!el.licenseMsg) return;
    if (!text) {
      el.licenseMsg.hidden = true;
      el.licenseMsg.textContent = '';
      return;
    }
    el.licenseMsg.hidden = false;
    el.licenseMsg.textContent = text;
    if (el.licenseMsg.classList) {
      el.licenseMsg.classList.toggle('error', !!isError);
    }
  }

  function bindEvents() {
    if (el.tabMargin) el.tabMargin.addEventListener('click', function () { switchTab('margin'); });
    if (el.tabScan) el.tabScan.addEventListener('click', function () { switchTab('scan'); });
    if (el.tabQuote) el.tabQuote.addEventListener('click', function () { switchTab('quote'); });

    /* 언어 전환 / 결과 리포트 인쇄 */
    if (el.langKo) el.langKo.addEventListener('click', function () { applyLanguage('ko'); });
    if (el.langEn) el.langEn.addEventListener('click', function () { applyLanguage('en'); });
    if (el.printReportBtn) {
      el.printReportBtn.addEventListener('click', function () {
        try {
          if (root && typeof root.print === 'function') {
            root.print();
            return;
          }
        } catch (e) {
          /* noop */
        }
        showToast(t('toast.printUnavailable'));
      });
    }

    /* 마진: 프리셋 */
    for (var i = 0; i < (el.chips || []).length; i++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          state.settings.feePreset = chip.getAttribute('data-preset');
          if (state.settings.feePreset === 'custom' && (!state.settings.customFeeRate || state.settings.customFeeRate <= 0)) {
            state.settings.customFeeRate = 2.73;
            if (el.customFee) el.customFee.value = '2.73';
          }
          renderPresetUi();
          scheduleSave(150);
          if (isPro()) {
            renderMarginResult();
            renderQuota();
          } else {
            scheduleCalc(200);
          }
        });
      })(el.chips[i]);
    }

    /* 마진: 부가세 */
    for (var j = 0; j < (el.segs || []).length; j++) {
      (function (seg) {
        seg.addEventListener('click', function () {
          state.settings.vatMode = seg.getAttribute('data-vat');
          renderVatUi();
          scheduleSave(150);
          if (isPro()) {
            renderMarginResult();
            renderQuota();
          } else {
            scheduleCalc(200);
          }
        });
      })(el.segs[j]);
    }

    var onMarginInput = function () {
      readMarginInputs();
      scheduleSave(300);
      if (isPro()) {
        renderMarginResult();
      } else {
        scheduleCalc(600);
      }
    };
    var marginInputs = [el.salePrice, el.cost, el.shipping, el.customFee];
    for (var k = 0; k < marginInputs.length; k++) {
      if (!marginInputs[k]) continue;
      marginInputs[k].addEventListener('input', onMarginInput);
      marginInputs[k].addEventListener('change', onMarginInput);
    }

    if (el.copyCsvBtn) {
      el.copyCsvBtn.addEventListener('click', function () {
        readMarginInputs();
        if (calcTimer) {
          clearTimeout(calcTimer);
          calcTimer = null;
        }
        if (state.settings.salePrice <= 0) {
          showToast(t('toast.priceFirst'));
          if (el.salePrice && el.salePrice.focus) el.salePrice.focus();
          return;
        }
        var res = consumeUsage('margin');
        if (!res.allowed) {
          renderQuota();
          showToast(limitMessage('margin'));
          return;
        }
        var line = buildCsvLine(state.settings, currentLang());
        copyText(line).then(function (ok) {
          showToast(ok ? t('toast.csvCopied') : t('toast.copyFailedSelect'));
        });
        renderMarginResult();
        renderQuota();
      });
    }

    if (el.saveBtn) {
      el.saveBtn.addEventListener('click', function () {
        readMarginInputs();
        saveState();
        showToast(t('toast.savedDefault'));
      });
    }

    /* 스캔 */
    if (el.scanBtn) el.scanBtn.addEventListener('click', doScan);
    if (el.scanClearBtn) {
      el.scanClearBtn.addEventListener('click', function () {
        if (el.contractText) el.contractText.value = '';
        setHidden(el.scanResults, true);
        setHidden(el.scanEmpty, false);
        lastFindings = [];
        lastHighlightText = '';
        scanHasRun = false;
      });
    }
    if (el.scanSampleBtn) {
      el.scanSampleBtn.addEventListener('click', function () {
        if (el.contractText) el.contractText.value = sampleContract();
        showToast(t('scan.sampleInserted'));
      });
    }
    if (el.findings) {
      el.findings.addEventListener('click', function (e) {
        var target = e && e.target;
        var cls = (target && target.className) || '';
        if (String(cls).indexOf('copy-req-btn') === -1) return;
        var idx = Number(target.getAttribute('data-index'));
        var finding = lastFindings[idx];
        if (!finding) return;
        var wording = currentLang() === 'en' ? finding.requestEn || finding.request : finding.request;
        copyText(wording).then(function (ok) {
          showToast(ok ? t('scan.copyDone') : t('scan.copyFailed'));
        });
      });
    }

    /* 견적 */
    if (el.quoteBtn) el.quoteBtn.addEventListener('click', doQuote);
    if (el.quoteSampleBtn) {
      el.quoteSampleBtn.addEventListener('click', function () {
        if (el.inquiryText) el.inquiryText.value = sampleInquiry();
        showToast(t('quote.sampleInserted'));
      });
    }
    if (el.copyQuoteBtn) {
      el.copyQuoteBtn.addEventListener('click', function () {
        var text = el.quoteOutput ? el.quoteOutput.value : '';
        if (!text.trim()) {
          showToast(t('quote.nothingToCopy'));
          return;
        }
        copyText(text).then(function (ok) {
          showToast(ok ? t('quote.copied') : t('toast.copyFailedSelect'));
        });
      });
    }
    var profileInputs = [el.pName, el.pRate, el.pDuration, el.pPortfolio, el.pTone, el.pSignature];
    for (var m = 0; m < profileInputs.length; m++) {
      if (!profileInputs[m]) continue;
      profileInputs[m].addEventListener('input', function () {
        readProfileInputs();
        scheduleSave(300);
      });
      profileInputs[m].addEventListener('change', function () {
        readProfileInputs();
        scheduleSave(150);
      });
    }

    /* 라이선스 */
    if (el.licenseActivateBtn) {
      el.licenseActivateBtn.addEventListener('click', function () {
        var key = el.licenseKeyInput ? el.licenseKeyInput.value : '';
        el.licenseActivateBtn.disabled = true;
        el.licenseActivateBtn.textContent = t('license.checking');
        setLicenseMsg('', false);
        activate(key, function (res) {
          setLicenseMsg(res.message, !res.ok);
          if (res.ok) showToast(t('license.toastActivated'));
          renderQuota();
          if (res.ok) renderMarginResult();
        });
      });
    }
    if (el.licenseVerifyBtn) {
      el.licenseVerifyBtn.addEventListener('click', function () {
        setLicenseMsg(t('license.checkingStatus'), false);
        verifyLicense(function (res) {
          setLicenseMsg(res.message, !res.ok);
          renderQuota();
        });
      });
    }
    if (el.licenseDeactivateBtn) {
      el.licenseDeactivateBtn.addEventListener('click', function () {
        var confirmed = true;
        try {
          if (typeof root.confirm === 'function') confirmed = root.confirm(t('license.confirmDeactivate'));
        } catch (e) {
          confirmed = true;
        }
        if (!confirmed) return;
        deactivate(function (res) {
          setLicenseMsg(res.message, false);
          renderQuota();
        });
      });
    }
    if (el.licenseBuyBtn) el.licenseBuyBtn.addEventListener('click', openBuyPage);
  }

  function init() {
    cacheEls();
    if (!el.salePrice) return; /* DOM 이 없으면(순수 로직 테스트) UI 초기화 생략 */
    var urlLang = detectUrlLang();
    if (urlLang) state.lang = urlLang;
    applyLanguage(state.lang, { persist: false });
    syncMarginInputs();
    renderPresetUi();
    renderVatUi();
    syncProfileInputs();
    renderMarginResult();
    renderQuota();
    bindEvents();
  }

  if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', init);
  }

  /* ============================ 9. 외부 공개 ============================ */
  root.ZSK = {
    CONFIG: CONFIG,
    PRESETS: PRESETS,
    RULES: RULES,
    I18N: I18N,
    SAMPLE_CONTRACT: SAMPLE_CONTRACT,
    SAMPLE_INQUIRY: SAMPLE_INQUIRY,
    SAMPLE_CONTRACT_EN: SAMPLE_CONTRACT_EN,
    SAMPLE_INQUIRY_EN: SAMPLE_INQUIRY_EN,

    t: t,
    tIn: tIn,
    currentLang: currentLang,
    detectUrlLang: detectUrlLang,
    applyLanguage: applyLanguage,
    buyUrlFor: buyUrlFor,

    computeMargin: computeMargin,
    marginResultOf: marginResultOf,
    feeRateOf: feeRateOf,
    presetNameOf: presetNameOf,
    buildCsvLine: buildCsvLine,
    toNumber: toNumber,
    formatWon: formatWon,
    formatRate: formatRate,
    escapeHtml: escapeHtml,

    analyzeInquiry: analyzeInquiry,
    buildTemplateDraft: buildTemplateDraft,

    scanContract: scanContract,
    buildHighlightHtml: buildHighlightHtml,
    extractSentence: extractSentence,

    getState: getState,
    setState: setState,
    saveState: saveState,
    periodKey: periodKey,
    isPro: isPro,
    quotaSnapshot: quotaSnapshot,
    consumeUsage: consumeUsage,

    normalizeKey: normalizeKey,
    formatKey: formatKey,
    keyChecksum: keyChecksum,
    isValidKey: isValidKey,
    activate: activate,
    verifyLicense: verifyLicense,
    deactivate: deactivate,
    openBuyPage: openBuyPage,

    init: init,
    switchTab: switchTab,
    renderQuota: renderQuota,
    /* 디버깅·테스트용: 현재 캐시된 DOM 참조 */
    uiElements: function () {
      return el;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
