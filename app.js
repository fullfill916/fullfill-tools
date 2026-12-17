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
 * ========================================================================== */
(function (root) {
  'use strict';

  /* ============================ 0. 설정 ============================ */
  var CONFIG = {
    PRODUCT: 'zero-cost-saas',
    PRODUCT_NAME: '프리랜서·셀러 올인원 웹툴',
    VERSION: '1.0.0',

    /* 라이선스 검증 서버(선택). 예: 'https://license-worker.내서브도메인.workers.dev/verify' */
    LICENSE_API_URL: '',
    /* Pro 구매 페이지(크몽·Gumroad 상품 URL). 비워 두면 "준비 중" 안내만 표시 */
    BUY_URL: 'https://kmong.com/gig/930412',

    /* 오프라인 키: ZSK1-XXXX-XXXX-XX (payload 8자 + 체크섬 2자) */
    KEY_PREFIX: 'ZSK1',
    KEY_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', /* 0/1/I/O 제외 32자 */

    /* 도구별 무료 한도(1일 1회 초기화) */
    FREE_LIMITS: { margin: 10, scan: 3, quote: 2 },
    TOOL_LABELS: { margin: '마진 계산', scan: '계약서 스캔', quote: '견적 초안' },

    STORAGE_KEY: 'zsk_state_v1',
    REQUEST_TIMEOUT_MS: 8000
  };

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

  function formatWon(n) {
    var sign = n < 0 ? '-' : '';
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
    smartstore: { name: '스마트스토어', rate: 2.73 },
    direct: { name: '직접유입', rate: 0.91 },
    coupang: { name: '쿠팡', rate: 10.8 },
    custom: { name: '직접입력', rate: 0 }
  };

  function feeRateOf(settings) {
    var s = settings || {};
    if (s.feePreset === 'custom') return Math.max(0, toNumber(s.customFeeRate));
    return (PRESETS[s.feePreset] || PRESETS.smartstore).rate;
  }

  function presetNameOf(settings) {
    var s = settings || {};
    if (s.feePreset === 'custom') return '직접입력';
    return (PRESETS[s.feePreset] || PRESETS.smartstore).name;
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

  function buildCsvLine(settings) {
    var s = settings || {};
    var rate = feeRateOf(s);
    var r = marginResultOf(s);
    var vatLabel = s.vatMode === 'general' ? '일반과세' : '간이과세';
    var presetLabel = (presetNameOf(s) + ' ' + rate + '%').replace(/,/g, ' ');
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
  function analyzeInquiry(text) {
    var t = String(text || '');
    var signals = { budget: '', deadline: '', scope: [], urgency: false };
    var b, d, s, bm, dm;

    var budgetPatterns = [
      /(?:예산|금액|견적|단가|비용|가격)[^.\n]{0,20}?([0-9][0-9,\.]*\s*(?:만\s*원|만원|원|달러|USD|\$))/i,
      /([0-9][0-9,\.]*\s*(?:만\s*원|만원|원|달러|USD))/i
    ];
    for (b = 0; b < budgetPatterns.length; b++) {
      bm = t.match(budgetPatterns[b]);
      if (bm) {
        signals.budget = (bm[1] || bm[0]).replace(/\s+/g, ' ').trim();
        break;
      }
    }

    var deadlinePatterns = [
      /(?:[0-9]{4}\s*년\s*)?[0-9]{1,2}\s*월\s*[0-9]{1,2}\s*일(?:\s*(?:까지|이내|전|안에))?/,
      /(?:이번|다음)\s*(?:주|달|월)(?:\s*[0-9]{1,2}\s*일)?(?:\s*(?:까지|이내|전|안에))?/,
      /[0-9]{1,2}\s*(?:주일|주|개월|일)(?:\s*(?:이내|안에|후|까지))?/,
      /(?:내주|모레|이번\s*주말|다음\s*주말)(?:\s*(?:까지|이내))?/
    ];
    for (d = 0; d < deadlinePatterns.length; d++) {
      dm = t.match(deadlinePatterns[d]);
      if (dm && dm[0].trim()) {
        signals.deadline = dm[0].replace(/\s+/g, ' ').trim();
        break;
      }
    }

    var scopeKeywords = [
      '로고', '브랜딩', '랜딩', '랜딩페이지', '홈페이지', '웹사이트', '쇼핑몰', '스마트스토어', '웹앱', '앱',
      'iOS', '안드로이드', '상세페이지', '배너', '포스터', '영상', '편집', '카피', '블로그', 'SNS', '인스타',
      'PPT', '발표자료', '번역', '데이터', '크롤링', '자동화', '디자인', '개발', '리뉴얼', '유지보수', '명함'
    ];
    for (s = 0; s < scopeKeywords.length; s++) {
      if (t.indexOf(scopeKeywords[s]) !== -1) signals.scope.push(scopeKeywords[s]);
    }

    signals.urgency = /급하게|급한|급합니다|빠르게|최대한\s*빨리|ASAP|긴급/i.test(t);
    return signals;
  }

  function buildTemplateDraft(userProfile, inquiry) {
    var p = userProfile || {};
    var tone = p.tone || 'polite';
    var name = p.name || '프리랜서';
    var signals = analyzeInquiry(inquiry);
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
      baseSeverity: 'high',
      patterns: [
        /(?:수정|시안|리비전|디자인\s*변경|보완)[^.\n]{0,25}(?:무제한|제한\s*없이|횟수\s*(?:의\s*)?제한\s*없|제한을\s*두지\s*않|몇\s*번이든|무한)/g,
        /(?:무제한|제한\s*없이|무한)[^.\n]{0,15}(?:수정|시안|리비전|변경)/g,
        /(?:unlimited|infinite)\s+(?:revisions?|rounds?|changes?)/gi
      ],
      explanation: '수정 횟수에 상한이 없으면 작업이 끝나지 않아 사실상 무료 재작업이 계속될 수 있고, 일정과 수익이 모두 무너집니다.',
      request: '“수정은 시안 1차 확정 후 2회(총 3회)로 제한하며, 범위를 벗어난 추가 수정은 건당 ○○원 또는 시간당 단가로 별도 협의한다”는 문구로 바꿔 달라고 요청하세요.'
    },
    {
      id: 'excessive-penalty',
      title: '과도한 지체상금·손해배상',
      baseSeverity: 'medium',
      escalatePatterns: [
        /(?:전액|전부|일체|무제한|제한\s*없|모든|100\s*%|총\s*계약금액|과도|무한)/,
        /(?:\d{2,}(?:\.\d+)?|[2-9](?:\.\d+)?)\s*%/
      ],
      patterns: [
        /(?:지체\s*상금|위약금|손해배상|배상책임|간접\s*손해|특별\s*손해)[^.\n]{0,45}/g,
        /(?:지체\s*상금|위약금|손해배상)[^.\n]{0,10}(?:을|를)?\s*(?:청구|부과|배상)/g
      ],
      explanation: '손해배상·지체상금의 범위나 상한이 없거나 과도한 비율이면, 작은 실수 하나로 계약금 전체를 넘는 배상 책임을 질 수 있습니다. 고의·중과실이 아닌 경우까지 무제한 배상을 지는 조항은 특히 위험합니다.',
      request: '“손해배상·지체상금은 실제로 발생한 직접 손해 범위로 한정하고, 총 계약금액의 10~20%를 상한으로 하며, 고의·중과실이 아닌 경우에는 책임을 지지 않는다”는 단서를 추가해 달라고 요청하세요. 일별 지체상금은 0.05~0.1% 수준으로 조정을 협의하세요.'
    },
    {
      id: 'unilateral-termination',
      title: '일방적 해지·종료',
      baseSeverity: 'high',
      patterns: [
        /(?:갑|발주자|고객|의뢰인|회사)[은는이가]?\s*(?:언제든지|즉시|임의로|자유롭게)[^.\n]{0,20}(?:해지|해제|종료|취소)/g,
        /(?:일방적(?:으로)?|무조건|예고\s*없이|사전\s*(?:통보|통지)\s*없이)[^.\n]{0,15}(?:해지|해제|종료|취소)/g,
        /(?:언제든지|임의로)[^.\n]{0,10}(?:계약을?\s*)?(?:해지|해제|종료)/g,
        /(?:을|수급인|프리랜서|작업자)[은는이가]?\s*(?:해지|해제|종료)[^.\n]{0,20}(?:할\s*수\s*없|금지|제한)/g,
        /terminate[^.\n]{0,30}(?:at any time|without cause|for convenience)/gi
      ],
      explanation: '발주자만 아무 때나 해지할 수 있고 이미 진행한 작업의 대금 정산이 보장되지 않으면, 일한 시간만큼 받지 못할 위험이 있습니다. 통지 기간·정산 기준이 없는 해지 조항은 협의가 필요합니다.',
      request: '“해지는 서면 통지 14일(또는 30일) 전에 상대방에게 통지해야 하며, 해지 시점까지 완료된 작업은 진행률에 따라 비례 정산한다. 발주자 사정에 의한 중도 해지 시에는 진행률에 따른 대금과 중단 비용을 지급한다”는 내용으로 수정해 달라고 요청하세요.'
    },
    {
      id: 'late-payment',
      title: '지연 정산 (Net-30 이상)',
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
      request: '“대금은 검수 완료 후 14일 이내(최대 30일) 입금하며, 지급 기한을 넘기면 초과 일수에 대해 월 1~2%의 지연이자를 가산한다. 선금(착수금) 30~50%는 계약 시 지급한다”는 조항을 요청하세요.'
    },
    {
      id: 'ip-assignment',
      title: '전면적 지식재산권 귀속',
      baseSeverity: 'high',
      patterns: [
        /(?:지식\s*재산권|지재권|저작권|소유권)[^.\n]{0,30}(?:전부|일체|모두|전면적(?:으로)?)[^.\n]{0,18}(?:귀속|양도|이전|포함)/g,
        /(?:지식\s*재산권|저작권|소유권)[^.\n]{0,25}(?:귀속|양도|이전)\s*(?:한다|된다|하는\s*것으로|하기로|됩니다)/g,
        /(?:모든|전부|일체의?)\s*(?:결과물|산출물|저작물|창작물)[^.\n]{0,20}(?:귀속|양도|이전)/g,
        /(?:2차적\s*저작물|변형|재판매|재사용|상표|특허|출원)[^.\n]{0,20}(?:권리)?[^.\n]{0,12}(?:귀속|양도|이전|포함)/g,
        /(?:초안|시안|중간\s*결과물|과정물|소스\s*코드|디자인\s*원본|로고\s*원본)[^.\n]{0,20}(?:귀속|양도|이전|포함)/g,
        /(?:work\s+for\s+hire|all\s+(?:rights?|intellectual\s+property)[^.\n]{0,25}(?:assigned|transferred|belong))/gi
      ],
      explanation: '미완성 시안·초안·소스코드·재사용 가능한 라이브러리까지 전부 귀속되면, 포트폴리오 공개나 다른 프로젝트 재사용이 제한되고 대금을 못 받을 때도 결과물을 쥐고 있기 어렵습니다. 대금 완납과 최종 결과물 사용권 범위로 한정하는 것이 안전합니다.',
      request: '“최종 대금이 전액 납부된 시점에 최종 결과물의 사용권(또는 저작권)만 발주자에게 양도하며, 초안·시안·중간 결과물과 재사용 가능한 라이브러리·프레임워크·기존 작업물의 권리는 프리랜서에게 유보한다. 2차적 저작물 작성·재판매 권한은 별도 협의 항목으로 분리한다. 포트폴리오 게재는 익명 또는 사전 동의 후 허용한다”는 문구로 수정해 달라고 요청하세요.'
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
          severity: severity,
          start: start,
          end: end,
          matched: matched,
          sentence: extractSentence(source, start, end),
          note: m.note || '',
          explanation: rule.explanation,
          request: rule.request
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
        label: CONFIG.TOOL_LABELS[tool],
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
      return { ok: false, code: 'BAD_RESPONSE', message: '검증 서버 응답을 해석하지 못했어요.' };
    }
    if (httpOk && data.valid === true) {
      var expiresAt = data.expiresAt || (data.license_key && data.license_key.expires_at) || null;
      if (expiresAt === '') expiresAt = null;
      if (expiresAt) {
        var t = Date.parse(expiresAt);
        if (isFinite(t) && t > 0 && t <= Date.now()) {
          return { ok: false, code: 'EXPIRED', message: '라이선스 기간이 만료되었어요.' };
        }
      }
      return { ok: true, plan: data.plan === 'lifetime' ? 'lifetime' : 'pro', expiresAt: expiresAt };
    }
    var msg =
      data.message ||
      data.error ||
      (data.errors && data.errors[0] && data.errors[0].detail) ||
      '유효하지 않은 라이선스 키예요.';
    return { ok: false, code: 'INVALID', message: String(msg) };
  }

  function requestVerify(key, cb) {
    var url = CONFIG.LICENSE_API_URL;
    if (!url || typeof fetch !== 'function') {
      cb({ ok: false, code: 'NOT_CONFIGURED', message: '검증 서버가 설정되지 않았어요.' });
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
        cb({ ok: false, code: 'NETWORK', message: '검증 서버에 연결하지 못했어요. 네트워크를 확인해 주세요.' });
      });
  }

  /** 라이선스 활성화. cb({ ok, message, state }) */
  function activate(rawKey, cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    var key = normalizeKey(rawKey);
    if (!key) {
      done({ ok: false, code: 'EMPTY', message: '라이선스 키를 입력해 주세요.' });
      return;
    }
    var offlineOk = isValidKey(key);

    function accept(plan, source, expiresAt) {
      saveLicense(key, plan, source, expiresAt);
      done({ ok: true, message: '라이선스를 활성화했어요. 이제 제한 없이 사용할 수 있어요.', state: quotaSnapshot() });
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
        done({ ok: false, code: res.code, message: res.message || '라이선스 활성화에 실패했어요.' });
      });
      return;
    }

    if (!offlineOk) {
      done({
        ok: false,
        code: 'INVALID',
        message: '유효하지 않은 라이선스 키예요. 받은 키를 그대로 붙여넣어 주세요. (형식: ZSK1-XXXX-XXXX-XX)'
      });
      return;
    }
    accept('pro', 'offline', null);
  }

  /** 저장된 라이선스 재확인. cb({ ok, message, state }) */
  function verifyLicense(cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    if (!state.license || !state.license.active) {
      done({ ok: false, message: '활성화된 라이선스가 없어요. 키를 입력해 활성화해 주세요.', state: quotaSnapshot() });
      return;
    }
    if (CONFIG.LICENSE_API_URL) {
      requestVerify(state.license.key, function (res) {
        if (res.ok) {
          state.license.plan = res.plan;
          state.license.expiresAt = res.expiresAt || null;
          saveState();
          done({ ok: true, message: '라이선스가 정상 활성 상태예요.', state: quotaSnapshot() });
          return;
        }
        if (res.code === 'INVALID' || res.code === 'EXPIRED' || res.code === 'INACTIVE') {
          state.license = null;
          saveState();
          done({ ok: false, message: res.message || '라이선스가 더 이상 유효하지 않아요.', state: quotaSnapshot() });
          return;
        }
        done({ ok: false, message: '지금은 서버 확인에 실패했어요. 저장된 상태로 계속 사용합니다.', state: quotaSnapshot() });
      });
      return;
    }
    if (!isValidKey(state.license.key)) {
      state.license = null;
      saveState();
      done({ ok: false, message: '저장된 키가 유효하지 않아 해제했어요. 키를 다시 입력해 주세요.', state: quotaSnapshot() });
      return;
    }
    done({ ok: true, message: '라이선스가 정상 활성 상태예요.', state: quotaSnapshot() });
  }

  function deactivate(cb) {
    var done = typeof cb === 'function' ? cb : function () {};
    state.license = null;
    saveState();
    done({ ok: true, message: '라이선스를 해제했어요. 무료 플랜으로 돌아갑니다.', state: quotaSnapshot() });
  }

  function openBuyPage() {
    var url = CONFIG.BUY_URL;
    if (!url || /YOUR|placeholder|example\.com/i.test(url)) {
      showToast('구매 페이지 주소가 아직 설정되지 않았어요. 판매자에게 문의해 주세요.');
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
    showToast('새 창을 열지 못했어요. 주소를 직접 열어 주세요: ' + url);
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

  var SAMPLE_CONTRACT =
    '제5조 지식재산권 일체는 갑에게 귀속된다. 대금은 검수 완료 후 90일 이내 지급한다. ' +
    '갑은 언제든지 해지할 수 있다. 수정은 무제한으로 할 수 있다. 지체상금은 계약금 전액으로 한다.';
  var SAMPLE_INQUIRY =
    '안녕하세요, 쇼핑몰 랜딩페이지를 다음 달 15일까지 예산 200만 원으로 제작하고 싶습니다. ' +
    '급하게 준비 중이라 빠르게 진행 가능한지도 궁금합니다.';

  function cacheEls() {
    el = {
      tabMargin: $('tabMargin'),
      tabScan: $('tabScan'),
      tabQuote: $('tabQuote'),
      panelMargin: $('panel-margin'),
      panelScan: $('panel-scan'),
      panelQuote: $('panel-quote'),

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
    setText(
      el.vatHint,
      general
        ? '일반과세: (판매가 − 원가 − 배송비) ÷ 11을 부가세로 납부한다고 단순화했어요. (매출세액 − 매입세액 기준)'
        : '간이과세: 판매가의 1.5%를 부가세로 가정했어요. (소매업 부가가치율 15% × 10%, 매입세액 공제 없음)'
    );
  }

  function renderMarginResult() {
    if (!el.netProfit) return;
    var s = state.settings;
    var rate = feeRateOf(s);
    var r = marginResultOf(s);
    if (r.salePrice <= 0) {
      /* 아직 판매가를 넣지 않은 상태: 배송비만으로 -3,000원이 보이지 않게 0으로 표시 */
      setText(el.netProfit, formatWon(0));
      setText(el.marginRate, formatRate(0));
      setText(el.feeAmount, formatWon(0));
      setText(el.vatAmount, formatWon(0));
      setText(el.costTotal, formatWon(0));
      setText(el.presetBadge, presetNameOf(s) + ' ' + rate + '%');
      if (el.resultCard && el.resultCard.classList) el.resultCard.classList.remove('loss');
      setHidden(el.lossWarning, true);
      return;
    }
    setText(el.netProfit, formatWon(r.netProfit));
    setText(el.marginRate, formatRate(r.marginRate));
    setText(el.feeAmount, formatWon(r.fee));
    setText(el.vatAmount, formatWon(r.vat));
    setText(el.costTotal, formatWon(r.cost + r.shipping));
    setText(el.presetBadge, presetNameOf(s) + ' ' + rate + '%');
    if (el.resultCard && el.resultCard.classList) el.resultCard.classList.toggle('loss', r.netProfit < 0);
    setHidden(el.lossWarning, !(r.salePrice > 0 && r.netProfit < 0));
  }

  function limitMessage(tool) {
    var limit = CONFIG.FREE_LIMITS[tool];
    var label = CONFIG.TOOL_LABELS[tool] || '사용';
    return '오늘 무료 ' + label + ' ' + limit + '회를 모두 사용했어요. Pro로 횟수 제한 없이 쓰세요';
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
    setHidden(el.scanResults, false);
    setHidden(el.scanEmpty, true);

    if (!findings.length) {
      setText(el.scanBadge, '주의 패턴 없음');
      if (el.scanBadge && el.scanBadge.classList) {
        el.scanBadge.classList.add('clean');
        el.scanBadge.classList.remove('has-high');
      }
      if (el.highlightBox) el.highlightBox.textContent = text;
      if (el.findings) {
        el.findings.innerHTML = '';
        var p = document.createElement('p');
        p.className = 'empty-note';
        p.textContent =
          '입력한 조항에서 5가지 주의 패턴을 찾지 못했어요. 다만 이 도구는 일반적인 패턴만 확인하므로, 중요한 계약은 전문가 검토를 권장합니다.';
        el.findings.appendChild(p);
      }
      return;
    }

    var highCount = 0;
    for (var i = 0; i < findings.length; i++) if (findings[i].severity === 'high') highCount++;
    setText(el.scanBadge, findings.length + '건' + (highCount ? ' · 높은 위험 ' + highCount : ''));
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
    for (var i = 0; i < findings.length; i++) {
      var f = findings[i];
      var card = document.createElement('div');
      card.className = 'finding sev-' + f.severity;

      var head = document.createElement('div');
      head.className = 'finding-head';
      var pill = document.createElement('span');
      pill.className = 'sev-pill ' + f.severity;
      pill.textContent = f.severity === 'high' ? '높은 위험' : '주의';
      var title = document.createElement('span');
      title.className = 'finding-title';
      title.textContent = f.title;
      head.appendChild(pill);
      head.appendChild(title);
      card.appendChild(head);

      var quote = document.createElement('p');
      quote.className = 'finding-quote';
      quote.textContent = '“' + f.matched.replace(/\s+/g, ' ').trim().slice(0, 180) + '”';
      card.appendChild(quote);

      var explain = document.createElement('p');
      explain.className = 'finding-explain';
      explain.textContent = '왜 주의해야 하나요? ' + f.explanation;
      card.appendChild(explain);

      var reqHead = document.createElement('div');
      reqHead.className = 'finding-request-head';
      var reqLabel = document.createElement('span');
      reqLabel.className = 'finding-request-label';
      reqLabel.textContent = '수정 요청 문구 제안';
      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-req-btn';
      copyBtn.setAttribute('data-index', String(i));
      copyBtn.textContent = '복사';
      reqHead.appendChild(reqLabel);
      reqHead.appendChild(copyBtn);
      card.appendChild(reqHead);

      var request = document.createElement('p');
      request.className = 'finding-request';
      request.textContent = f.request;
      card.appendChild(request);

      el.findings.appendChild(card);
    }
  }

  function doScan() {
    var text = el.contractText ? el.contractText.value : '';
    if (!String(text).trim()) {
      showToast('먼저 계약서 조항을 붙여넣어 주세요');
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
      showToast('고객 문의 내용을 먼저 붙여넣어 주세요');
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
    var draft = buildTemplateDraft(state.profile, inquiry);
    if (el.quoteOutput) el.quoteOutput.value = draft;
    setHidden(el.quoteResult, false);
    renderQuota();
    showToast('견적 답장 초안을 만들었어요');
  }

  /* ---------- 라이선스·한도 표시 ---------- */
  function renderQuota() {
    var snap = quotaSnapshot();
    var pro = snap.pro;
    var total = 0;
    var keys = Object.keys(snap.tools);
    var parts = [];
    for (var i = 0; i < keys.length; i++) {
      var t = snap.tools[keys[i]];
      total += t.used;
      parts.push(t.label + ' ' + t.used + '/' + t.limit);
    }

    if (el.licenseBadge) {
      el.licenseBadge.textContent = pro ? 'PRO' : 'FREE';
      if (el.licenseBadge.classList) el.licenseBadge.classList.toggle('pro', pro);
    }
    setText(el.licenseStatus, pro ? 'Pro 라이선스 활성화됨 · 무제한' : '무료 플랜 · 오늘 사용 ' + total + '회');
    setText(
      el.licenseStatusLong,
      pro
        ? 'Pro 라이선스가 활성화되어 있어요. 모든 도구를 횟수 제한 없이 쓸 수 있습니다.'
        : '무료 플랜으로 사용 중이에요. 도구별 한도 안에서는 모두 무료입니다.'
    );
    setText(el.usageSummary, pro ? 'PRO · 무제한' : '무료 · 오늘 ' + parts.join(' · '));

    setHidden(el.marginLock, !snap.tools.margin.exhausted);
    setHidden(el.scanLock, !snap.tools.scan.exhausted);
    setHidden(el.quoteLock, !snap.tools.quote.exhausted);
    if (el.resultCard && el.resultCard.classList) el.resultCard.classList.toggle('locked', snap.tools.margin.exhausted);

    if (el.licenseDeactivateBtn) setHidden(el.licenseDeactivateBtn, !pro);
    if (el.licenseVerifyBtn) setHidden(el.licenseVerifyBtn, false);
    if (el.licenseKeyInput) {
      el.licenseKeyInput.disabled = pro;
      if (pro) el.licenseKeyInput.value = '';
    }
    if (el.licenseActivateBtn) {
      el.licenseActivateBtn.disabled = pro;
      el.licenseActivateBtn.textContent = pro ? '활성화됨' : '활성화';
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
          showToast('판매가를 먼저 입력해 주세요');
          if (el.salePrice && el.salePrice.focus) el.salePrice.focus();
          return;
        }
        var res = consumeUsage('margin');
        if (!res.allowed) {
          renderQuota();
          showToast(limitMessage('margin'));
          return;
        }
        var line = buildCsvLine(state.settings);
        copyText(line).then(function (ok) {
          showToast(ok ? 'CSV 한 줄을 복사했어요. 시트에 붙여넣어 보세요.' : '복사에 실패했어요. 값을 직접 선택해 주세요.');
        });
        renderMarginResult();
        renderQuota();
      });
    }

    if (el.saveBtn) {
      el.saveBtn.addEventListener('click', function () {
        readMarginInputs();
        saveState();
        showToast('기본값으로 저장했어요');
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
      });
    }
    if (el.scanSampleBtn) {
      el.scanSampleBtn.addEventListener('click', function () {
        if (el.contractText) el.contractText.value = SAMPLE_CONTRACT;
        showToast('예시 조항을 넣었어요');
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
        copyText(finding.request).then(function (ok) {
          showToast(ok ? '수정 요청 문구를 복사했어요' : '복사에 실패했어요');
        });
      });
    }

    /* 견적 */
    if (el.quoteBtn) el.quoteBtn.addEventListener('click', doQuote);
    if (el.quoteSampleBtn) {
      el.quoteSampleBtn.addEventListener('click', function () {
        if (el.inquiryText) el.inquiryText.value = SAMPLE_INQUIRY;
        showToast('예시 문의를 넣었어요');
      });
    }
    if (el.copyQuoteBtn) {
      el.copyQuoteBtn.addEventListener('click', function () {
        var text = el.quoteOutput ? el.quoteOutput.value : '';
        if (!text.trim()) {
          showToast('복사할 초안이 없어요');
          return;
        }
        copyText(text).then(function (ok) {
          showToast(ok ? '초안을 복사했어요' : '복사에 실패했어요');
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
        el.licenseActivateBtn.textContent = '확인 중…';
        setLicenseMsg('', false);
        activate(key, function (res) {
          setLicenseMsg(res.message, !res.ok);
          if (res.ok) showToast('Pro 라이선스를 활성화했어요');
          renderQuota();
          if (res.ok) renderMarginResult();
        });
      });
    }
    if (el.licenseVerifyBtn) {
      el.licenseVerifyBtn.addEventListener('click', function () {
        setLicenseMsg('라이선스 상태를 확인하는 중…', false);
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
          if (typeof root.confirm === 'function') confirmed = root.confirm('이 브라우저에서 라이선스를 해제할까요?');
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
    SAMPLE_CONTRACT: SAMPLE_CONTRACT,
    SAMPLE_INQUIRY: SAMPLE_INQUIRY,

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
