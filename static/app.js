document.addEventListener('DOMContentLoaded', () => {
  // PWA Service Worker 등록 (오프라인 실행 및 iPhone 홈 화면 앱 지원)
  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[PWA] Service Worker 등록 생략:', err);
    });
  }

  // 단독 실행 모드(iPhone PWA / 정적 호스팅 / file://) 자동 감지
  let isStandaloneMode = window.location.protocol === 'file:';

  function getLocalDateStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  async function detectStandaloneMode() {
    if (window.location.protocol === 'file:') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'standalone') return true;
    const host = window.location.hostname || '';
    if (
      host.endsWith('.github.io') ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.pages.dev')
    ) {
      return true;
    }
    try {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 1500);
      const res = await fetch('/api/settings', { signal: controller.signal });
      clearTimeout(tid);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      return !(res.ok && ct.includes('application/json'));
    } catch (e) {
      return true;
    }
  }

  // Elements
  const btnGenerate = document.getElementById('btn-generate');
  const categorySelect = document.getElementById('category-select');
  const styleSelect = document.getElementById('style-select');
  const modelSelect = document.getElementById('model-select');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingTimer = document.getElementById('loading-timer');
  const statusBanner = document.getElementById('status-banner');
  const statusMessage = document.getElementById('status-message');
  const btnCloseBanner = document.getElementById('btn-close-banner');
  
  // Sheet Elements
  const displayCategory = document.getElementById('display-category');
  const displayStyle = document.getElementById('display-style');
  const displayDate = document.getElementById('display-date');
  const displayChars = document.getElementById('display-chars');
  const displayTitle = document.getElementById('display-title');
  const displayAuthor = document.getElementById('display-author');
  const displayContent = document.getElementById('display-content');
  const displaySource = document.getElementById('display-source');
  const a4Sheet = document.getElementById('a4-sheet');

  // Sidebar Elements
  const datesList = document.getElementById('dates-list');
  const btnShowRecent = document.getElementById('btn-show-recent');

  // Tools
  const btnFontSmaller = document.getElementById('btn-font-smaller');
  const btnFontReset = document.getElementById('btn-font-reset');
  const btnFontLarger = document.getElementById('btn-font-larger');
  const btnCopy = document.getElementById('btn-copy');
  const btnPrint = document.getElementById('btn-print');
  const btnPublish = document.getElementById('btn-publish');

  // Modal Elements (Settings)
  const btnOpenSettings = document.getElementById('btn-open-settings');
  const settingsModal = document.getElementById('settings-modal');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const btnCancelSettings = document.getElementById('btn-cancel-settings');
  const btnSaveSettings = document.getElementById('btn-save-settings');
  const inputApiKey = document.getElementById('input-api-key');
  const modalDefaultModel = document.getElementById('modal-default-model');
  const keyStatusText = document.getElementById('key-status-text');
  const apiStatusDot = document.getElementById('api-status-dot');
  const mobileApiStatusDot = document.getElementById('mobile-api-status-dot');
  const runtimeModeBadge = document.getElementById('runtime-mode-badge');
  const iosInstallGuide = document.getElementById('ios-install-guide');
  const localBackupSection = document.getElementById('local-backup-section');
  const btnExportRecords = document.getElementById('btn-export-records');
  const btnImportRecords = document.getElementById('btn-import-records');
  const inputImportRecords = document.getElementById('input-import-records');

  // Mobile Elements
  const appSidebar = document.getElementById('app-sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const btnMobileMenu = document.getElementById('btn-mobile-menu');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');
  const btnMobileSettings = document.getElementById('btn-mobile-settings');
  const topToolbar = document.getElementById('top-toolbar');
  const optionsBackdrop = document.getElementById('options-backdrop');
  const btnCloseOptions = document.getElementById('btn-close-options');
  const btnMobileOptions = document.getElementById('btn-mobile-options');
  const btnMobileGenerate = document.getElementById('btn-mobile-generate');
  const btnMobileShare = document.getElementById('btn-mobile-share');
  const btnMobilePublish = document.getElementById('btn-mobile-publish');

  // Publish Modal Elements
  const publishModal = document.getElementById('publish-modal');
  const btnClosePublishModal = document.getElementById('btn-close-publish-modal');
  const btnCancelPublish = document.getElementById('btn-cancel-publish');
  const publishStartDate = document.getElementById('publish-start-date');
  const publishEndDate = document.getElementById('publish-end-date');
  const publishSummaryText = document.getElementById('publish-summary-text');
  const publishBookTitle = document.getElementById('publish-book-title');
  const publishBookAuthor = document.getElementById('publish-book-author');
  const publishBookSubtitle = document.getElementById('publish-book-subtitle');
  const optCover = document.getElementById('opt-cover');
  const optToc = document.getElementById('opt-toc');
  const optPageNum = document.getElementById('opt-page-num');
  const optRuledLines = document.getElementById('opt-ruled-lines');
  const publishFontScale = document.getElementById('publish-font-scale');
  const publishMarginScale = document.getElementById('publish-margin-scale');
  const btnPreviewBook = document.getElementById('btn-preview-book');
  const btnDownloadPdf = document.getElementById('btn-download-pdf');
  const btnPrintBook = document.getElementById('btn-print-book');

  // Preview Modal Elements
  const publishPreviewModal = document.getElementById('publish-preview-modal');
  const previewModalTitle = document.getElementById('preview-modal-title');
  const previewPaperBadge = document.getElementById('preview-paper-badge');
  const previewPageCount = document.getElementById('preview-page-count');
  const btnClosePreview = document.getElementById('btn-close-preview');
  const btnPreviewDownloadPdf = document.getElementById('btn-preview-download-pdf');
  const btnPreviewPrint = document.getElementById('btn-preview-print');
  const bookPrintContainer = document.getElementById('book-print-container');

  let currentRecord = null;
  let currentFontSize = 1.15; // rem
  let activeDateFilter = null;
  let timerInterval = null;
  let cachedPublishRecords = [];

  // ==================== 오프라인 엄선 보관함 (다양한 스타일별 엄선) ====================
  const CURATED_FALLBACKS = [
    {
      title: "수필(隨筆) - 청자 연적과 난초",
      author: "피천득",
      category: "가벼운 일상 에세이",
      style: "🌿 따뜻한 서정과 쉼",
      source_info: "피천득, 수필집 《인연》 (1996)",
      content: "수필은 청자 연적이다. 수필은 난이요, 옥(玉)이요, 수선이다.\n수필은 결코 화려하지 않다. 그러나 은은하고 그윽한 품위를 지닌다.\n수필의 맛은 청초하고 담담하며, 때로는 소박한 생활인의 정취를 담고 있다.\n\n마음이 울적할 때, 비 오는 날 창가에 앉아 김이 모락모락 오르는 따뜻한 차 한 잔을 마시듯\n수필을 읽고 쓰는 일은 우리네 팍팍한 일상에 작은 쉼표를 찍어주는 일이다.\n가장 아끼는 펜을 꺼내어 종이 위에 사각사각 소리를 내며 글을 옮겨 적는 순간,\n복잡했던 마음의 먼지는 가라앉고 잔잔한 온기만이 방 안에 가득 찬다."
    },
    {
      title: "칼의 노래 - 빗속의 바다와 쇠",
      author: "김훈",
      category: "소설",
      style: "🗡️ 묵직한 건조체 (하드보일드)",
      source_info: "김훈, 소설 《칼의 노래》 (생각의나무, 2001)",
      content: "바람이 불어 바다는 울부짖고 있었다.\n물결은 뱃전을 때려 하얗게 부서졌고, 포구의 돌들은 젖어서 검었다.\n비는 사선으로 내리꽂혔다. 세상의 모든 소음이 빗줄기와 바람 소리 속에 묻혔다.\n\n나는 갑판에 서서 젖은 칼자루를 쥐었다.\n칼은 차갑고 무거웠으며, 손바닥에 닿는 무쇠의 감촉은 비정했다.\n적은 물길을 따라 올라오고 있을 것이었다.\n희망이나 절망 따위의 감정은 칼날 위에 얹혀 있지 않았다.\n오직 사선(死線)을 넘나드는 군사들의 거친 숨소리와 바다의 염분만이\n살아서 꿈틀거리는 현실의 전부였다."
    },
    {
      title: "차라투스트라는 이렇게 말했다 - 세 가지 변화",
      author: "프리드리히 니체",
      category: "위대한 사상가의 명언 및 철학 수필",
      style: "⚡ 명징한 통찰 (아포리즘)",
      source_info: "프리드리히 니체, 《차라투스트라는 이렇게 말했다 (Also sprach Zarathustra)》 (1883)",
      content: "정신이 어떻게 낙타가 되고, 낙타는 사자가 되며, 사자는 마침내 어린아이가 되는가를 나는 그대들에게 말하노라.\n인내하는 강한 정신에게 묻는다. 무엇이 가장 무거운 짐인가?\n낙타는 무거운 짐을 지고 사막으로 달려간다.\n\n그러나 가장 외로운 사막에서 두 번째 변화가 일어난다.\n정신은 사자가 되어 자유를 쟁취하고 스스로의 사막의 주인이 되고자 한다.\n사자는 외친다. '나는 원한다!'라고.\n\n그렇다면 사자조차 하지 못하는 일을 어린아이가 어찌 해낼 수 있는가?\n어린아이는 순결이며 망각이고, 새로운 출발이며 유희요, 스스로 굴러가는 바퀴이며 첫 움직임이자 성스러운 긍정이다.\n그렇다. 창조의 유희를 위해서는 성스러운 긍정이 필요하다."
    },
    {
      title: "창백한 푸른 점",
      author: "칼 세이건",
      category: "에세이",
      style: "🌌 지적 경이와 우주적 사색",
      source_info: "칼 세이건, 《창백한 푸른 점 (Pale Blue Dot)》 (1994)",
      content: "저 점을 다시 보라. 저것이 여기다. 저것이 우리의 고향이며, 저것이 우리다.\n우리가 사랑하는 모든 이들, 우리가 알고 있는 모든 이들, 역사 속에 존재했던 모든 인류가\n햇빛 속에 떠도는 먼지 한 톨 위에서 살다 갔다.\n\n우리의 모든 환희와 고통, 서로 충돌하는 수천 개의 종교와 이데올로기,\n모든 사냥꾼과 약탈자, 모든 영웅과 비겁자, 문명의 창조자와 파괴자,\n어머니와 아버지, 꿈 많은 아이, 발명가와 탐험가가 모두 바로 저곳에 있었다.\n\n우주라는 거대한 암흑의 무대 속에서 우리의 지구는 너무나 외로운 얼룩 하나에 불과하다.\n우리가 아는 유일한 보금자리인 이 창백한 푸른 점을 다정하게 대하고 보존해야 할 책임이 우리 모두에게 있다."
    },
    {
      title: "인생의 역설과 웃음",
      author: "마크 트웨인",
      category: "에세이",
      style: "☕ 유쾌한 기지와 해학",
      source_info: "마크 트웨인, 《인생의 짧은 이야기들》",
      content: "인간이란 참으로 기묘한 동물이다.\n자신이 저지른 어리석은 실수를 진지하게 곱씹느라 밤잠을 설치면서도,\n이튿날 아침이면 똑같은 실수를 훨씬 더 대담하고 창의적인 방식으로 반복하곤 한다.\n\n걱정거리가 너무 많아서 괴롭다면 이 사실을 기억하라.\n내가 평생 동안 했던 걱정의 90퍼센트는 결코 실제로 일어나지 않았다.\n그리고 나머지 10퍼센트는 내가 걱정하든 말든 상관없이 어김없이 일어났다.\n\n인류에게는 정말 효과적인 무기가 딱 하나 주어져 있다. 그것은 바로 웃음이다.\n어떤 거대한 권력이나 찌푸린 엄숙함도 유쾌한 폭소 앞에서는 순식간에 맥을 못 추는 법이다."
    },
    {
      title: "인듀어런스 - 불굴의 항해",
      author: "어니스트 섀클턴",
      category: "여행기",
      style: "🏔️ 웅장한 서사와 도전",
      source_info: "어니스트 섀클턴, 《남극 탐험기 (South)》 (1919)",
      content: "배가 얼음 속에 갇혀 부서져 나갈 때, 우리는 항해의 목표를 바꾸었다.\n남극점 정복은 이제 아무런 의미가 없었다. 우리의 단 하나의 목표는 스물일곱 명 대원 모두가 살아서 돌아가는 것이었다.\n\n영하 40도의 칼바람과 삐걱거리는 빙판 위에서 우리는 작은 보트를 끌고 전진했다.\n몸은 동상에 걸려 감각을 잃어가고 배고픔은 뼛속까지 시려왔지만,\n어느 누구도 절망을 입 밖으로 내지 않았다.\n\n어둠이 깊을수록 새벽은 가까워지는 법이다.\n얼어붙은 파도 너머로 희미한 땅의 능선이 보였을 때,\n인간의 의지는 거대한 자연의 냉혹함보다 더 질기고 위대하다는 사실을 우리는 온몸으로 알았다."
    },
    {
      title: "호접지몽(胡蝶之夢) - 나비의 꿈",
      author: "장자(莊子)",
      category: "위대한 사상가의 명언 및 철학 수필",
      style: "📜 동양 고전과 유유자적한 사유",
      source_info: "장자, 《장자 (내편 제물론)》",
      content: "옛날에 장주(莊周)가 꿈에 나비가 되었다.\n훨훨 날아다니는 나비가 되어 스스로 유쾌하고 뜻에 맞아,\n자신이 장주인 줄을 알지 못하였다.\n\n그러다가 갑자기 잠을 깨어보니 엄연히 장주였다.\n알지 못하겠구나, 장주가 꿈에 나비가 되었던 것인가,\n아니면 나비가 꿈에 장주가 된 것인가?\n\n장주와 나비 사이에는 반드시 구분이 있을 것이니, 이를 일러 사물의 변화(物化)라 한다.\n천지와 나는 함께 태어났고, 만물과 나는 하나이다.\n어찌 세상의 덧없는 시비와 분별에 얽매여 스스로의 자유를 잃어버리겠는가."
    },
    {
      title: "테오에게 보낸 편지 - 별이 빛나는 밤",
      author: "빈센트 반 고흐",
      category: "편지글",
      style: "💌 진솔한 편지와 고백",
      source_info: "빈센트 반 고흐, 서간집 《영혼의 편지 (Letters to Theo)》",
      content: "사랑하는 테오에게,\n\n지도에서 도시나 마을을 가리키는 검은 점을 보면 꿈을 꾸게 되듯,\n밤하늘에서 반짝이는 별들을 바라볼 때면 나 역시 아득한 꿈속으로 빠져들곤 한단다.\n우리가 기차를 타고 타라스콩이나 루앙으로 가듯, 죽음을 통해 별에 도달할 수 있는 것은 아닐까?\n\n어려움과 궁핍 속에서도 내 영혼은 불꽃처럼 타오르고 있단다.\n사람들은 나를 이상한 몽상가라고 부를지 모르지만,\n나는 캔버스 위에 살아 있는 빛과 색채를 쏟아붓지 않고서는 하루도 살아갈 수가 없다.\n밤하늘의 별들은 단순한 빛이 아니라, 영원 속으로 흘러가는 푸른 촛불 같구나."
    },
    {
      title: "서시(序詩)",
      author: "윤동주",
      category: "시",
      style: "🌿 따뜻한 서정과 쉼",
      source_info: "윤동주, 유고 시집 《하늘과 바람과 별과 시》 (1948)",
      content: "죽는 날까지 하늘을 우러러\n한 점 부끄럼이 없기를,\n잎새에 이는 바람에도\n나는 괴로워했다.\n별을 노래하는 마음으로\n모든 죽어가는 것을 사랑해야지\n그리고 나한테 주어진 길을\n걸어가야겠다.\n\n오늘 밤에도 별이 바람에 스치운다.\n\n계절이 지나가는 하늘에는\n가을로 가득 차 있습니다.\n나는 아무 걱정도 없이\n가을 속의 별들을 다 헤일 듯합니다.\n가슴 속에 하나 둘 새겨지는 별을\n이제 다 못 헤는 것은\n쉬이 아침이 오는 까닭이요,\n내일 밤이 남은 까닭이요,\n아직 나의 청춘이 다하지 않은 까닭입니다."
    },
    {
      title: "월든(Walden) - 숲속의 생활",
      author: "헨리 데이비드 소로",
      category: "에세이",
      style: "📜 동양 고전과 유유자적한 사유",
      source_info: "헨리 데이비드 소로, 《월든 (Walden)》 (1854)",
      content: "내가 숲속으로 들어간 것은 인생을 의도적으로 살아보기 위해서였다.\n다시 말해 인생의 본질적인 사실들만을 직면해보고,\n인생이 가르쳐주는 바를 내가 배울 수 있는지 알아보고 싶었으며,\n그리하여 마침내 죽음에 이르렀을 때 내가 헛된 삶을 살지 않았음을 깨닫고 싶었다.\n\n나는 깊이 있게 살기를 바랐고, 인생의 모든 골수를 빼먹고 싶었으며,\n스파르타인처럼 강인하게 살아 삶이 아닌 것은 모두 박멸하고 싶었다.\n\n우리의 삶은 사소한 일들에 의해 흐트러지고 있다.\n정직한 사람은 대개 열 손가락만 있으면 충분하고, 극단적인 경우라도 발가락 열 개만 더하면\n자신의 모든 일을 셀 수 있을 것이다. 단순하게, 단순하게, 단순하게 살라!\n그대의 일을 백 가지나 천 가지로 늘리지 말고 두세 가지로 줄여라."
    },
    {
      title: "어린 왕자 - 길들임의 의미",
      author: "앙투안 드 생텍쥐페리",
      category: "소설",
      style: "🎈 순수한 동심과 상상",
      source_info: "앙투안 드 생텍쥐페리, 《어린 왕자 (Le Petit Prince)》 (1943)",
      content: "\"안녕.\" 여우가 말했다.\n\"안녕.\" 어린 왕자가 정중하게 대답하고 돌아섰지만 아무것도 보이지 않았다.\n\"나 여기 있어. 사과나무 밑에.\" 그 목소리가 말했다.\n\"너는 누구니? 참 예쁘구나.\" 어린 왕자가 말했다.\n\"난 여우야.\" 여우가 말했다.\n\"이리 와서 나와 함께 놀자. 난 지금 너무 쓸쓸해.\" 어린 왕자가 제안했다.\n\"난 너와 놀 수 없어. 길들여지지 않았으니까.\" 여우가 말했다.\n\n\"'길들인다'는 게 무슨 뜻이야?\" 어린 왕자가 물었다.\n\"그건 너무 잊혀진 일이지. 관계를 맺는다는 뜻이야.\" 여우가 말했다.\n\"관계를 맺는다고?\"\n\"그래. 넌 나에게 아직은 수많은 다른 소년들과 다를 바 없는 한 아이에 지나지 않아.\n그래서 난 네가 필요하지 않아. 너 역시 내가 필요하지 않고.\n하지만 네가 나를 길들인다면, 우리는 서로에게 이 세상에서 유일한 존재가 될 거야.\n밀밭이 황금빛으로 물들 때마다 난 너를 기억하게 될 거야.\""
    },
    {
      title: "강아지똥과 민들레",
      author: "권정생",
      category: "소설",
      style: "🎈 순수한 동심과 상상",
      source_info: "권정생, 동화 《강아지똥》 (1969)",
      content: "돌담 밑에 덩그러니 놓인 강아지똥은 슬펐습니다.\n지나가던 참새도 더럽다고 휑하니 날아가 버리고,\n달구지 바퀴도 자신을 밟고 지나가지 않았습니다.\n\"나는 세상에서 제일 더럽고 쓸모없는 존재인가 봐.\" 강아지똥은 눈물을 흘렸습니다.\n\n겨울이 지나고 봄비가 보슬보슬 내리던 날,\n강아지똥 바로 곁에서 작은 초록 싹 하나가 고개를 쏙 내밀었습니다.\n\"안녕? 난 민들레야. 난 너의 온몸이 녹아 내 뿌리로 스며들어야만 예쁜 노란 꽃을 피울 수 있단다.\"\n강아지똥은 너무 기뻐서 눈물을 흘리며 민들레 뿌리를 꼭 껴안았습니다.\n자신도 누군가의 가장 아름다운 꽃이 될 수 있다는 사실을 비로소 알았기 때문입니다."
    },
    {
      title: "그리스인 조르바 - 자유와 영혼",
      author: "니코스 카잔차키스",
      category: "소설",
      style: "🏔️ 웅장한 서사와 도전",
      source_info: "니코스 카잔차키스, 《그리스인 조르바 (Zorba the Greek)》 (1946)",
      content: "나는 아무것도 바라지 않는다. 나는 아무것도 두려워하지 않는다. 나는 자유다.\n인간이 자기 자신을 구원할 수 있는 길은 오직 하나뿐이다.\n그것은 끊임없이 투쟁하고, 의심하고, 스스로를 넘어서며 전진하는 것이다.\n\n조르바는 나에게 삶을 사랑하고 죽음을 두려워하지 않는 법을 가르쳐 주었다.\n그는 먹을 때는 먹는 일에 온 영혼을 쏟았고, 사랑할 때는 온몸으로 사랑했으며,\n일할 때는 대지 깊숙이 뿌리를 박은 거목처럼 일했다.\n\"선생님, 산다는 게 도대체 무엇입니까? 두 손으로 흙을 쥐고 그 냄새를 깊이 들이마셔 보세요.\n바다의 푸른 물결에 몸을 던져 헤엄쳐 보세요. 그 속에 모든 대답이 들어 있습니다.\""
    },
    {
      title: "데미안 - 나를 찾아가는 길",
      author: "헤르만 헤세",
      category: "소설",
      style: "⚡ 명징한 통찰 (아포리즘)",
      source_info: "헤르만 헤세, 《데미안 (Demian)》 (1919)",
      content: "내 속에서 솟아 나오려는 것, 바로 그것을 나는 살아보려 했다.\n왜 그것이 그토록 어려웠을까?\n한 사람 한 사람의 삶은 자기 자신에게로 이르는 길이다.\n일찍이 그 어떤 사람도 완전히 자기 자신이 되어본 적은 없었다.\n그럼에도 누구나 자기 자신이 되려고 애쓴다.\n새는 알에서 나오려고 투쟁한다.\n알은 세계이다. 태어나려는 자는 하나의 세계를 깨뜨려야 한다.\n새는 신에게로 날아간다. 그 신의 이름은 아프락사스다."
    },
    {
      title: "명상록 - 내면의 고요",
      author: "마르쿠스 아우렐리우스",
      category: "위대한 사상가의 명언 및 철학 수필",
      style: "⚡ 명징한 통찰 (아포리즘)",
      source_info: "마르쿠스 아우렐리우스, 《명상록 (Meditations)》",
      content: "인간의 영혼은 외부의 사건에 의해 상처받지 않는다.\n오직 그 사건을 바라보는 자신의 생각과 판단에 의해서만 흔들릴 뿐이다.\n언제든 그대의 내면으로 물러서라. 인간이 찾아갈 수 있는 그 어떤 휴양지보다\n더 조용하고 번잡하지 않은 곳은 바로 자신의 영혼 속이다.\n그곳으로 들어가 잠시 머물며 마음을 가라앉히고 다시 삶의 의무로 돌아오라."
    },
    {
      title: "무소유의 역설",
      author: "법정",
      category: "에세이",
      style: "📜 동양 고전과 유유자적한 사유",
      source_info: "법정 스님, 산문집 《무소유》 (1976)",
      content: "우리는 필요에 의해서 물건을 갖게 되지만,\n때로는 그 물건 때문에 적잖게 마음이 쓰이게 된다.\n무엇인가를 갖는다는 것은 다른 한편 무엇인가에 얽매이는 일이다.\n크게 버리는 사람만이 크게 얻을 수 있다.\n아무것도 갖지 않을 때 비로소 온 세상을 갖게 된다는 것은 무소유의 역설적인 진리이다."
    }
  ];

  // ==================== 데이터 어댑터 (iPhone/브라우저 단독 실행 + Mac 로컬 서버 자동 전환) ====================
  const dataAdapter = {
    _rawApiKey: '',

    async getSettings() {
      if (isStandaloneMode) {
        const key = localStorage.getItem('gemini_api_key') || '';
        const model = localStorage.getItem('gemini_model') || 'gemini-3.8-flash';
        this._rawApiKey = key;
        const isSet = key.length > 5;
        return {
          has_api_key: isSet,
          masked_key: isSet ? key.substring(0, 6) + '...' + key.substring(key.length - 4) : '',
          preferred_model: model
        };
      } else {
        const res = await fetch('/api/settings');
        return await res.json();
      }
    },

    async saveSettings(apiKey, model) {
      if (isStandaloneMode) {
        if (apiKey) {
          this._rawApiKey = apiKey.trim();
          localStorage.setItem('gemini_api_key', this._rawApiKey);
        }
        if (model) {
          localStorage.setItem('gemini_model', model);
        }
        return { success: true };
      } else {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: apiKey ? apiKey.trim() : '', model: model || '' })
        });
        // 서버 모드에서는 API 키를 브라우저 localStorage에 평문 저장하지 않고 서버 DB로만 관리
        try { localStorage.removeItem('gemini_api_key'); } catch (e) {}
        return await res.json();
      }
    },

    async getDates() {
      if (isStandaloneMode) {
        const records = this._getLocalRecords();
        const dateMap = {};
        records.forEach(r => {
          dateMap[r.date] = (dateMap[r.date] || 0) + 1;
        });
        const dates = Object.keys(dateMap).sort().reverse().map(d => ({
          date: d,
          count: dateMap[d]
        }));
        return { dates };
      } else {
        const res = await fetch('/api/dates');
        return await res.json();
      }
    },

    async getRecords(dateStr) {
      if (isStandaloneMode) {
        const records = this._getLocalRecords();
        const filtered = dateStr
          ? records.filter(r => r.date === dateStr).slice().reverse()
          : records.slice(-30).reverse();
        return { records: filtered };
      } else {
        const url = dateStr ? `/api/records?date=${encodeURIComponent(dateStr)}` : '/api/records';
        const res = await fetch(url);
        return await res.json();
      }
    },

    async getPublishRecords(startDate, endDate) {
      if (isStandaloneMode) {
        const records = this._getLocalRecords();
        const filtered = records.filter(r => {
          if (startDate && r.date < startDate) return false;
          if (endDate && r.date > endDate) return false;
          return true;
        });
        filtered.sort((a, b) => a.date.localeCompare(b.date) || (a.id - b.id));
        return { records: filtered };
      } else {
        let url = '/api/publish/records';
        const params = [];
        if (startDate) params.push(`start=${encodeURIComponent(startDate)}`);
        if (endDate) params.push(`end=${encodeURIComponent(endDate)}`);
        if (params.length > 0) url += `?${params.join('&')}`;
        const res = await fetch(url);
        return await res.json();
      }
    },

    async getRecordById(id) {
      if (isStandaloneMode) {
        const records = this._getLocalRecords();
        const found = records.find(r => String(r.id) === String(id));
        return { record: found };
      } else {
        const res = await fetch(`/api/records/${id}`);
        return await res.json();
      }
    },

    _getTitleHistory() {
      try {
        const raw = localStorage.getItem('handwriting_title_history');
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    },

    _saveTitleHistory(title) {
      if (!title) return;
      try {
        const hist = this._getTitleHistory();
        if (!hist.includes(title)) {
          hist.push(title);
          localStorage.setItem('handwriting_title_history', JSON.stringify(hist.slice(-300)));
        }
      } catch (e) {}
    },

    _isLocalDuplicate(title, content) {
      const records = this._getLocalRecords();
      const hist = this._getTitleHistory();
      const normTitle = (title || '').replace(/\s+/g, '').toLowerCase();
      const normContent = (content || '').replace(/\s+/g, '');
      const allTitles = records.map(r => r.title || '').concat(hist);
      const titleDup = allTitles.some(t => {
        const nt = t.replace(/\s+/g, '').toLowerCase();
        return nt && normTitle && (nt === normTitle || (nt.length >= 4 && normTitle.includes(nt)) || (normTitle.length >= 4 && nt.includes(normTitle)));
      });
      const contentDup = records.some(r => (r.content || '').replace(/\s+/g, '') === normContent);
      return titleDup || contentDup;
    },

    // 생성: 서버 모드에서는 서버 API, 단독 모드(iPhone PWA 등)에서는 브라우저 직접 호출
    async generate(preferredCategory, preferredStyle, preferredModel) {
      const apiKey = this._rawApiKey || localStorage.getItem('gemini_api_key');
      const targetModel = preferredModel || localStorage.getItem('gemini_model') || 'gemini-3.8-flash';
      const today = getLocalDateStr();
      const nowStr = new Date().toLocaleString();

      // 서버 모드: 서버 /api/generate 단일 호출 (서버 측 curl --ipv4로 최적화)
      if (!isStandaloneMode) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 18000);
          const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category: preferredCategory, style: preferredStyle, model: targetModel }),
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          return await res.json();
        } catch (e) {
          console.warn('[서버 API 호출 실패]:', e);
          return await this._generateFallback(preferredCategory, preferredStyle, '서버 연결 지연으로 보관함에서 제공되었습니다.');
        }
      }

      // 단독 모드(iPhone PWA / 정적 웹): 기기에서 직접 Gemini API 호출
      let fallbackReason = '';
      if (!apiKey) {
        fallbackReason = 'API 키 미등록 — ⚙️ 설정에서 키를 등록하면 AI가 새 글을 생성합니다.';
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        fallbackReason = '오프라인 상태 — 내장 보관함에서 제공되었습니다.';
      } else {
        try {
          const directData = await this._fetchGeminiDirect(apiKey, preferredCategory, preferredStyle, targetModel);
          if (directData && directData.content) {
            directData.date = today;
            directData.created_at = nowStr;
            const records = this._getLocalRecords();
            records.push(directData);
            localStorage.setItem('handwriting_records', JSON.stringify(records));
            this._saveTitleHistory(directData.title);
            return { record: directData };
          }
          fallbackReason = 'Gemini 응답 지연으로 엄선 보관함에서 제공되었습니다.';
        } catch (e) {
          console.warn('[브라우저 직접 호출 실패]:', e);
          fallbackReason = e && e.userMessage ? e.userMessage : 'Gemini API 연결 지연으로 엄선 보관함에서 제공되었습니다.';
        }
      }

      // 폴백: 엄선 보관함
      return await this._generateFallback(preferredCategory, preferredStyle, fallbackReason);
    },

    async _fetchGeminiDirect(apiKey, preferredCategory, preferredStyle, targetModel) {
      const categories = ["가벼운 일상 에세이", "시", "소설", "에세이", "여행기", "위대한 사상가의 명언 및 철학 수필", "편지글"];

      const styleMap = {
        healing: { name: "🌿 따뜻한 서정과 쉼", tone: "차분하고 다정한 서정적 문체", authors: "피천득, 법정, 릴케" },
        aphorism: { name: "⚡ 명징한 통찰 (아포리즘)", tone: "군더더기 없는 짧고 단호한 문장 (~다, ~인가?)", authors: "니체, 카뮈, 에머슨" },
        hardboiled: { name: "🗡️ 묵직한 건조체 (하드보일드)", tone: "감상을 배제하고 사물의 차가운 물성과 사실을 묘사하는 묵직한 건조체", authors: "김훈, 헤밍웨이" },
        cosmos: { name: "🌌 지적 경이와 우주적 사색", tone: "별과 원자, 시공간의 장대함과 지적 설렘", authors: "칼 세이건, 파인만" },
        humor: { name: "☕ 유쾌한 기지와 해학", tone: "인생의 부조리를 웃음으로 승화하는 위트와 풍자", authors: "마크 트웨인, 채만식" },
        epic: { name: "🏔️ 웅장한 서사와 도전", tone: "역경에 굴하지 않는 인간의 불굴의 투지와 기개", authors: "잭 런던, 섀클턴" },
        classic: { name: "📜 동양 고전과 유유자적한 사유", tone: "안빈낙도와 물아일체, 옛 선비의 관조적 풍류", authors: "장자, 박지원" },
        pure: { name: "🎈 순수한 동심과 상상", tone: "맑고 투명한 시선, 동화적 감성과 따스함", authors: "생텍쥐페리, 권정생" },
        letter: { name: "💌 진솔한 편지와 고백", tone: "진심을 전하는 절절하고 다정한 서간체", authors: "고흐, 릴케" },
        drama: { name: "🎭 소설적 장면과 대화", tone: "인물 간의 긴장감 넘치는 대화와 극적 갈등", authors: "도스토옙스키, 헤세" }
      };

      const styleKeys = Object.keys(styleMap);
      const chosenKey = (preferredStyle && styleMap[preferredStyle]) ? preferredStyle : styleKeys[Math.floor(Math.random() * styleKeys.length)];
      const styleInfo = styleMap[chosenKey];

      const existingTitles = this._getLocalRecords().map(r => r.title).concat(this._getTitleHistory()).slice(-40);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const cat = preferredCategory || categories[Math.floor(Math.random() * categories.length)];
        const excludeNote = existingTitles.length > 0
          ? `7. 중복 절대 금지 목록(아래 제목과 겹치지 않는 완전히 새로운 작품/주제 선정): ${existingTitles.map(t => `'${t}'`).join(', ')}\n`
          : '';
        const seed = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

        const prompt = `당신은 대한민국 최고 수준의 문장가이자 필사(손글씨 연습) 텍스트 큐레이터입니다.
진부한 클리셰(비스듬한 햇살, 골목길 감나무, 커피 한 잔, 발걸음, 온기)를 절대 쓰지 마십시오.

1. 분야: ${cat}
2. 스타일: ${styleInfo.name}
3. 톤 및 문체: ${styleInfo.tone}
4. 참고 작가풍: ${styleInfo.authors}
5. 분량: 손글씨 필사용 (공백 포함 약 450자~850자 내외). 읽기 편하게 2~4개 문단으로 나눌 것.
6. 출처 표기: 실존 원작 정보(작가명, 《작품명》) 또는 'Gemini AI 창작' 명시.
${excludeNote}8. 다양성 시드: ${seed}

반드시 순수 JSON만 응답:
{
  "title": "작품 제목",
  "author": "작가/인물명",
  "category": "${cat}",
  "style": "${styleInfo.name}",
  "content": "본문 텍스트",
  "source_info": "원작 또는 출처"
}`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 14000);

        try {
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                maxOutputTokens: 2048,
                thinkingConfig: { thinkingLevel: "low" }
              }
            })
          });
          clearTimeout(timeoutId);

          let jsonResp;
          if (!resp.ok) {
            if (resp.status === 401 || resp.status === 403) {
              const err = new Error('Invalid API Key');
              err.userMessage = 'API 키가 올바르지 않습니다. ⚙️ 설정에서 키를 확인해주세요.';
              throw err;
            }
            if (resp.status === 429 || resp.status === 503) {
              const err = new Error('Rate limit');
              err.userMessage = 'API 호출 한도 초과/혼잡으로 엄선 보관함에서 제공되었습니다.';
              throw err;
            }
            // thinkingConfig 미지원 모델 호환을 위한 1회 재시도
            const controller2 = new AbortController();
            const timeoutId2 = setTimeout(() => controller2.abort(), 14000);
            const resp2 = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller2.signal,
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  responseMimeType: "application/json",
                  maxOutputTokens: 2048
                }
              })
            });
            clearTimeout(timeoutId2);
            if (!resp2.ok) {
              if (resp2.status === 401 || resp2.status === 403) {
                const err = new Error('Invalid API Key');
                err.userMessage = 'API 키가 올바르지 않습니다. ⚙️ 설정에서 키를 확인해주세요.';
                throw err;
              }
              return null;
            }
            jsonResp = await resp2.json();
          } else {
            jsonResp = await resp.json();
          }

          const rawText = jsonResp?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const clean = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
          const parsed = JSON.parse(clean);
          const itemTitle = (parsed.title || '무제').trim();
          const itemAuthor = (parsed.author || '작자 미상').trim();
          const itemContent = (parsed.content || '').trim();
          const itemSource = (parsed.source_info || `${itemAuthor}, 《${itemTitle}》`).trim();
          const itemStyle = (parsed.style || styleInfo.name).trim();

          if (!itemContent) continue;

          if (attempt < 2 && this._isLocalDuplicate(itemTitle, itemContent)) {
            this._saveTitleHistory(itemTitle);
            existingTitles.push(itemTitle);
            continue;
          }

          return {
            id: Date.now(),
            title: itemTitle,
            author: itemAuthor,
            category: parsed.category || cat,
            style: itemStyle,
            content: itemContent,
            char_count: itemContent.length,
            source_info: itemSource,
            meta_message: `Gemini AI (${targetModel})로 생성되었습니다. [${itemStyle}]`,
            source: 'gemini_api'
          };
        } catch (err) {
          clearTimeout(timeoutId);
          if (err && err.userMessage) throw err;
          if (attempt >= 2) throw err;
        }
      }
      return null;
    },

    _generateFallback(preferredCategory, preferredStyle, customMessage) {
      const records = this._getLocalRecords();
      const existingTitles = records.map(r => r.title);
      const today = getLocalDateStr();
      const nowStr = new Date().toLocaleString();

      let candidates = CURATED_FALLBACKS.filter(c => !existingTitles.includes(c.title));
      const allUsed = candidates.length === 0;
      if (allUsed) candidates = CURATED_FALLBACKS;

      if (preferredStyle) {
        const stylePrefixMap = {
          healing: "🌿",
          aphorism: "⚡",
          hardboiled: "🗡️",
          cosmos: "🌌",
          humor: "☕",
          epic: "🏔️",
          classic: "📜",
          pure: "🎈",
          letter: "💌",
          drama: "🎭"
        };
        const pfx = stylePrefixMap[preferredStyle];
        if (pfx) {
          const matched = candidates.filter(c => c.style && c.style.includes(pfx));
          if (matched.length > 0) candidates = matched;
        }
      }

      let chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const itemTitle = chosen.title + (allUsed ? ' (다시 필사)' : '');
      const newRecord = {
        id: Date.now(),
        title: itemTitle,
        author: chosen.author,
        category: chosen.category,
        style: chosen.style || '🌿 따뜻한 서정과 쉼',
        content: chosen.content,
        char_count: chosen.content.length,
        source_info: chosen.source_info || `${chosen.author}, 《${chosen.title}》`,
        date: today,
        created_at: nowStr,
        meta_message: customMessage || '보관함에서 즉시 로드되었습니다.',
        source: 'curated_fallback'
      };
      records.push(newRecord);
      localStorage.setItem('handwriting_records', JSON.stringify(records));
      return { record: newRecord };
    },

    exportLocalRecords() {
      return {
        app: 'maum-pilsa',
        version: 1,
        exported_at: new Date().toISOString(),
        records: this._getLocalRecords(),
        title_history: this._getTitleHistory()
      };
    },

    importLocalRecords(jsonText) {
      const parsed = JSON.parse(jsonText);
      const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.records) ? parsed.records : null);
      if (!incoming) throw new Error('올바른 필사 백업 JSON 형식이 아닙니다.');

      const current = this._getLocalRecords();
      const existingHashes = new Set(current.map(r => (r.content || '').replace(/\s+/g, '')));
      let added = 0;

      incoming.forEach((item, idx) => {
        if (!item || !item.content) return;
        const hash = String(item.content).replace(/\s+/g, '');
        if (existingHashes.has(hash)) return;
        existingHashes.add(hash);
        current.push({
          id: item.id || (Date.now() + idx),
          title: item.title || '무제',
          author: item.author || '작자 미상',
          category: item.category || '문학',
          style: item.style || '',
          content: item.content,
          char_count: item.char_count || item.content.length,
          source_info: item.source_info || '',
          date: item.date || getLocalDateStr(),
          created_at: item.created_at || new Date().toLocaleString()
        });
        added++;
      });

      localStorage.setItem('handwriting_records', JSON.stringify(current));
      if (Array.isArray(parsed.title_history)) {
        const mergedHist = Array.from(new Set(this._getTitleHistory().concat(parsed.title_history))).slice(-300);
        localStorage.setItem('handwriting_title_history', JSON.stringify(mergedHist));
      }
      return { added, total: current.length };
    },

    _getLocalRecords() {
      try {
        const raw = localStorage.getItem('handwriting_records');
        if (!raw) {
          const first = {
            id: 1,
            title: CURATED_FALLBACKS[0].title,
            author: CURATED_FALLBACKS[0].author,
            category: CURATED_FALLBACKS[0].category,
            style: CURATED_FALLBACKS[0].style,
            source_info: CURATED_FALLBACKS[0].source_info,
            content: CURATED_FALLBACKS[0].content,
            char_count: CURATED_FALLBACKS[0].content.length,
            date: getLocalDateStr(),
            created_at: new Date().toLocaleString()
          };
          localStorage.setItem('handwriting_records', JSON.stringify([first]));
          return [first];
        }
        return JSON.parse(raw);
      } catch (e) {
        return [];
      }
    }
  };

  // ==================== 모바일 드로어 & 옵션 시트 제어 ====================
  function openMobileSidebar() {
    if (!appSidebar) return;
    closeMobileOptions();
    appSidebar.classList.add('mobile-open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('hidden');
    document.body.classList.add('mobile-overlay-open');
  }

  function closeMobileSidebar() {
    if (!appSidebar) return;
    appSidebar.classList.remove('mobile-open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
    document.body.classList.remove('mobile-overlay-open');
  }

  function openMobileOptions() {
    if (!topToolbar) return;
    closeMobileSidebar();
    topToolbar.classList.add('mobile-open');
    if (optionsBackdrop) optionsBackdrop.classList.remove('hidden');
    document.body.classList.add('mobile-overlay-open');
  }

  function closeMobileOptions() {
    if (!topToolbar) return;
    topToolbar.classList.remove('mobile-open');
    if (optionsBackdrop) optionsBackdrop.classList.add('hidden');
    document.body.classList.remove('mobile-overlay-open');
  }

  if (btnMobileMenu) btnMobileMenu.addEventListener('click', openMobileSidebar);
  if (btnCloseSidebar) btnCloseSidebar.addEventListener('click', closeMobileSidebar);
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  if (btnMobileOptions) btnMobileOptions.addEventListener('click', openMobileOptions);
  if (btnCloseOptions) btnCloseOptions.addEventListener('click', closeMobileOptions);
  if (optionsBackdrop) optionsBackdrop.addEventListener('click', closeMobileOptions);

  if (btnMobileSettings) {
    btnMobileSettings.addEventListener('click', () => {
      closeMobileSidebar();
      closeMobileOptions();
      settingsModal.classList.remove('hidden');
    });
  }

  if (btnMobileGenerate) {
    btnMobileGenerate.addEventListener('click', () => {
      closeMobileOptions();
      btnGenerate.click();
    });
  }

  if (btnMobilePublish) {
    btnMobilePublish.addEventListener('click', () => {
      closeMobileOptions();
      btnPublish.click();
    });
  }

  if (btnMobileShare) {
    btnMobileShare.addEventListener('click', async () => {
      if (!currentRecord) return;
      const sourceText = (currentRecord.source_info && currentRecord.source_info.trim())
        ? currentRecord.source_info
        : '출처 정보 없음';
      const fullText = `[${currentRecord.title}] - ${currentRecord.author}\n\n${currentRecord.content}\n\n― 출처: ${sourceText}`;

      if (navigator.share) {
        try {
          await navigator.share({
            title: `${currentRecord.title} - 마음 필사`,
            text: fullText
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      // Web Share 미지원 시 클립보드 복사로 자동 전환
      btnCopy.click();
    });
  }

  function updateRuntimeModeUI() {
    if (runtimeModeBadge) {
      if (isStandaloneMode) {
        runtimeModeBadge.innerHTML = '📱 <strong>단독 앱 모드</strong> · 기기 로컬 저장 &amp; Gemini 직접 호출';
        runtimeModeBadge.className = 'runtime-mode-badge standalone';
      } else {
        runtimeModeBadge.innerHTML = '💻 <strong>로컬 서버 모드</strong> · Mac SQLite DB 연동 중';
        runtimeModeBadge.className = 'runtime-mode-badge server';
      }
    }
    if (localBackupSection) {
      localBackupSection.classList.toggle('hidden', !isStandaloneMode);
    }
    if (iosInstallGuide) {
      const ua = navigator.userAgent || '';
      const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isInstalledPWA = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
      iosInstallGuide.classList.toggle('hidden', !(isIOS && !isInstalledPWA));
    }
  }

  // ==================== 초기 로딩 ====================
  init();

  async function init() {
    isStandaloneMode = await detectStandaloneMode();
    updateRuntimeModeUI();
    await checkApiSettings();
    await loadDates();
    await loadRecentRecords(true);

    // 최신 날짜의 글 목록을 사이드바에 즉시 펼쳐서 표시
    const firstDateGroup = document.querySelector('.date-group');
    if (firstDateGroup) {
      const header = firstDateGroup.querySelector('.date-header');
      if (header) {
        const dateStr = header.getAttribute('data-date');
        toggleDateGroup(dateStr, firstDateGroup);
      }
    }
  }

  // ==================== API Key & 모델 설정 확인 ====================
  async function checkApiSettings() {
    try {
      const data = await dataAdapter.getSettings();
      if (data.has_api_key) {
        apiStatusDot.classList.add('connected');
        apiStatusDot.title = 'Gemini API 연동됨';
        if (mobileApiStatusDot) mobileApiStatusDot.classList.add('connected');
        keyStatusText.textContent = `현재 등록된 키: ${data.masked_key}`;
        keyStatusText.style.color = '#27ae60';
      } else {
        apiStatusDot.classList.remove('connected');
        apiStatusDot.title = 'Gemini API 미연동 (보관함 모드)';
        if (mobileApiStatusDot) mobileApiStatusDot.classList.remove('connected');
        keyStatusText.textContent = '등록된 API 키가 없습니다.';
        keyStatusText.style.color = '#888';
      }
      if (data.preferred_model) {
        modelSelect.value = data.preferred_model;
        modalDefaultModel.value = data.preferred_model;
      }
    } catch (e) {
      console.error('설정 로드 실패', e);
    }
  }

  // ==================== 날짜 목록 로드 ====================
  async function loadDates() {
    try {
      const data = await dataAdapter.getDates();
      renderDates(data.dates || []);
    } catch (e) {
      datesList.innerHTML = '<div class="empty-state">날짜 목록을 불러오지 못했습니다.</div>';
    }
  }

  function renderDates(dates) {
    if (!dates || dates.length === 0) {
      datesList.innerHTML = '<div class="empty-state">생성된 필사 기록이 없습니다. 상단에서 새로 생성해보세요.</div>';
      return;
    }

    datesList.innerHTML = '';
    dates.forEach(d => {
      const groupEl = document.createElement('div');
      groupEl.className = `date-group ${activeDateFilter === d.date ? 'active' : ''}`;
      groupEl.innerHTML = `
        <div class="date-header" data-date="${d.date}">
          <span>📅 ${d.date}</span>
          <span class="date-badge">${d.count}편</span>
        </div>
        <div class="date-records-list hidden" id="records-for-${d.date}">
          <div class="loading-sub">목록 불러오는 중...</div>
        </div>
      `;

      const header = groupEl.querySelector('.date-header');
      header.addEventListener('click', () => toggleDateGroup(d.date, groupEl));
      datesList.appendChild(groupEl);
    });
  }

  async function toggleDateGroup(dateStr, groupEl) {
    const listEl = groupEl.querySelector(`#records-for-${dateStr}`);
    const isHidden = listEl.classList.contains('hidden');

    document.querySelectorAll('.date-group').forEach(el => {
      if (el !== groupEl) {
        el.classList.remove('active');
        const otherList = el.querySelector('.date-records-list');
        if (otherList) otherList.classList.add('hidden');
      }
    });

    if (isHidden) {
      groupEl.classList.add('active');
      listEl.classList.remove('hidden');
      activeDateFilter = dateStr;
      btnShowRecent.classList.remove('active');

      try {
        const data = await dataAdapter.getRecords(dateStr);
        renderRecordsList(listEl, data.records || []);
      } catch (e) {
        listEl.innerHTML = '<div class="empty-state">기록 조회 오류</div>';
      }
    } else {
      groupEl.classList.remove('active');
      listEl.classList.add('hidden');
      activeDateFilter = null;
    }
  }

  function renderRecordsList(container, records) {
    if (!records || records.length === 0) {
      container.innerHTML = '<div class="empty-state">기록이 없습니다.</div>';
      return;
    }
    container.innerHTML = '';
    records.forEach(r => {
      const itemEl = document.createElement('div');
      itemEl.className = `record-item ${currentRecord && currentRecord.id === r.id ? 'selected' : ''}`;
      itemEl.innerHTML = `
        <div class="record-item-title">${escapeHtml(r.title)}</div>
        <div class="record-item-meta">
          <span>${escapeHtml(r.author || '미상')}</span>
          <span>•</span>
          <span>${r.category || '기타'}</span>
        </div>
      `;
      itemEl.addEventListener('click', () => {
        document.querySelectorAll('.record-item').forEach(i => i.classList.remove('selected'));
        itemEl.classList.add('selected');
        loadRecordDetail(r.id);
        closeMobileSidebar();
      });
      container.appendChild(itemEl);
    });
  }

  // ==================== 최근 목록 로드 ====================
  async function loadRecentRecords(autoSelectFirst = false) {
    try {
      const data = await dataAdapter.getRecords(null);
      const records = data.records || [];
      if (records.length > 0 && autoSelectFirst) {
        loadRecordDetail(records[0].id);
      }
    } catch (e) {
      console.error('최근 기록 로드 오류', e);
    }
  }

  btnShowRecent.addEventListener('click', async () => {
    btnShowRecent.classList.add('active');
    const firstDateGroup = document.querySelector('.date-group');
    if (firstDateGroup) {
      const header = firstDateGroup.querySelector('.date-header');
      if (header) {
        const dateStr = header.getAttribute('data-date');
        toggleDateGroup(dateStr, firstDateGroup);
      }
    }
    await loadRecentRecords(false);
  });

  // ==================== 단일 기록 상세 조회 ====================
  async function loadRecordDetail(id) {
    try {
      const data = await dataAdapter.getRecordById(id);
      if (data.record) {
        renderSheet(data.record);
      }
    } catch (e) {
      showBanner('기록을 불러오지 못했습니다.', 'error');
    }
  }

  function renderSheet(record) {
    currentRecord = record;
    displayTitle.textContent = record.title;
    displayAuthor.textContent = record.author || '작자 미상';
    displayCategory.textContent = record.category || '필사';

    if (displayStyle) {
      if (record.style) {
        displayStyle.textContent = record.style;
        displayStyle.style.display = 'inline-block';
      } else {
        displayStyle.style.display = 'none';
      }
    }

    displayDate.textContent = record.date;
    displayChars.textContent = `${record.char_count || record.content.length}자 (A4 1장)`;
    displayContent.textContent = record.content;

    // 회색 글씨로 글의 출처 기록
    let sourceText = record.source_info;
    if (!sourceText || !sourceText.trim()) {
      const author = record.author || '작자 미상';
      const title = record.title || '무제';
      sourceText = '출처 정보 없음';
    }
    if (displaySource) {
      displaySource.textContent = `― 출처: ${sourceText}`;
    }
  }

  // ==================== 새 글 생성 (경과 시간 타이머 포함) ====================
  btnGenerate.addEventListener('click', async () => {
    closeMobileOptions();
    const category = categorySelect.value;
    const style = styleSelect ? styleSelect.value : '';
    const model = modelSelect.value;
    
    // 타이머 시작
    let startTime = Date.now();
    loadingTimer.textContent = '0.0';
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      let elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      loadingTimer.textContent = elapsed;
    }, 100);

    loadingOverlay.classList.remove('hidden');

    try {
      const data = await dataAdapter.generate(category, style, model);
      clearInterval(timerInterval);
      loadingOverlay.classList.add('hidden');

      if (data.record) {
        renderSheet(data.record);
        await loadDates();
        let totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
        showBanner(`새로운 필사 글 「${data.record.title}」이(가) ${totalTime}초 만에 보관되었습니다. (${data.record.meta_message || ''})`, 'success');
      } else {
        showBanner(data.error || '필사 글 생성 중 일시적인 문제가 발생했습니다.', 'error');
      }
    } catch (e) {
      clearInterval(timerInterval);
      loadingOverlay.classList.add('hidden');
      showBanner('통신 중 문제가 발생했습니다.', 'error');
    }
  });

  // ==================== 글자 크기 조절 ====================
  btnFontSmaller.addEventListener('click', () => {
    if (currentFontSize > 0.9) {
      currentFontSize -= 0.1;
      applyFontSize();
    }
  });

  btnFontReset.addEventListener('click', () => {
    currentFontSize = 1.15;
    applyFontSize();
  });

  btnFontLarger.addEventListener('click', () => {
    if (currentFontSize < 1.6) {
      currentFontSize += 0.1;
      applyFontSize();
    }
  });

  function applyFontSize() {
    displayContent.style.fontSize = `${currentFontSize}rem`;
  }

  // ==================== 복사 & 일반 인쇄 ====================
  btnCopy.addEventListener('click', () => {
    closeMobileOptions();
    if (!currentRecord) return;
    let sourceText = currentRecord.source_info;
    if (!sourceText || !sourceText.trim()) {
      sourceText = '출처 정보 없음';
    }
    const fullText = `[${currentRecord.title}] - ${currentRecord.author}\n\n${currentRecord.content}\n\n― 출처: ${sourceText}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fullText).then(() => {
        showBanner('필사 내용과 출처가 클립보드에 복사되었습니다.', 'success');
      }).catch(() => {
        fallbackCopyText(fullText);
      });
    } else {
      fallbackCopyText(fullText);
    }
  });

  function fallbackCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showBanner('필사 내용과 출처가 클립보드에 복사되었습니다.', 'success');
    } catch (e) {
      showBanner('복사 권한을 확인해주세요.', 'error');
    }
  }

  btnPrint.addEventListener('click', () => {
    closeMobileOptions();
    document.body.classList.remove('publishing-mode');
    window.print();
  });

  // ==================== 출판 (나만의 책 출판 / PDF 제작) ====================
  btnPublish.addEventListener('click', async () => {
    closeMobileOptions();
    // 기본 날짜 설정: 이번 달 1일 ~ 오늘 (로컬 시간 기준)
    const today = new Date();
    const todayStr = getLocalDateStr(today);
    const firstDayStr = getLocalDateStr(new Date(today.getFullYear(), today.getMonth(), 1));

    if (!publishStartDate.value) publishStartDate.value = firstDayStr;
    if (!publishEndDate.value) publishEndDate.value = todayStr;

    publishModal.classList.remove('hidden');
    await updatePublishCount();
  });

  btnClosePublishModal.addEventListener('click', () => publishModal.classList.add('hidden'));
  btnCancelPublish.addEventListener('click', () => publishModal.classList.add('hidden'));

  // 기간 입력 변경 감지
  publishStartDate.addEventListener('change', updatePublishCount);
  publishEndDate.addEventListener('change', updatePublishCount);

  // 프리셋 버튼
  document.querySelectorAll('.btn-preset').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const preset = btn.dataset.preset;
      const today = new Date();
      const todayStr = today.toISOString().slice(0, 10);
      publishEndDate.value = todayStr;

      if (preset === 'all') {
        publishStartDate.value = '';
        publishEndDate.value = '';
      } else if (preset === 'month') {
        publishStartDate.value = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
      } else if (preset === '30days') {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        publishStartDate.value = d.toISOString().slice(0, 10);
      } else if (preset === '7days') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        publishStartDate.value = d.toISOString().slice(0, 10);
      }
      await updatePublishCount();
    });
  });

  // 종이 크기 카드 선택 인터랙션
  document.querySelectorAll('.paper-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.paper-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      const radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    });
  });

  async function updatePublishCount() {
    publishSummaryText.textContent = '선택된 기간의 기록을 조회하는 중...';
    try {
      const data = await dataAdapter.getPublishRecords(publishStartDate.value, publishEndDate.value);
      cachedPublishRecords = data.records || [];
      const count = cachedPublishRecords.length;

      if (count === 0) {
        publishSummaryText.innerHTML = `선택된 기간에 해당하는 필사 글이 없습니다. (기간을 넓혀보세요)`;
        publishSummaryText.style.color = '#c0392b';
      } else {
        const estPages = count + (optCover.checked ? 1 : 0) + (optToc.checked ? 1 : 0) + 1;
        publishSummaryText.innerHTML = `선택된 기간의 필사 글: <strong>${count}편</strong> (표지/목차 포함 예상 분량: 약 <strong>${estPages}페이지</strong>)`;
        publishSummaryText.style.color = '#314256';
      }
    } catch (e) {
      publishSummaryText.textContent = '기록 조회 중 오류가 발생했습니다.';
    }
  }

  function getPublishOptions() {
    const selectedRadio = document.querySelector('input[name="paper-size"]:checked');
    const paperSize = selectedRadio ? selectedRadio.value : 'a5';
    const fontScale = publishFontScale ? publishFontScale.value : 'compact';
    const marginScale = publishMarginScale ? publishMarginScale.value : 'wide';
    return {
      paperSize: paperSize,
      fontScale: fontScale,
      marginScale: marginScale,
      title: publishBookTitle.value.trim() || '마음 필사: 고요한 사색의 시간',
      author: publishBookAuthor.value.trim() || '필사자',
      subtitle: publishBookSubtitle.value.trim() || '손으로 길어 올린 삶의 여백, 하루 15분의 사색',
      hasCover: optCover.checked,
      hasToc: optToc.checked,
      hasPageNum: optPageNum.checked,
      hasRuledLines: optRuledLines.checked,
      startDate: publishStartDate.value,
      endDate: publishEndDate.value
    };
  }

  // 종이 규격별 목차 한 페이지당 수록 항목 수 (넉넉한 하단 여백 및 단정함 확보)
  function getTocItemsPerPage(paperSize) {
    switch (paperSize) {
      case 'a4':
        return { firstPage: 20, otherPages: 24 };
      case 'b5':
        return { firstPage: 17, otherPages: 20 };
      case 'b6':
        return { firstPage: 12, otherPages: 14 };
      case 'letter':
        return { firstPage: 20, otherPages: 23 };
      case 'a5':
      default:
        return { firstPage: 15, otherPages: 16 };
    }
  }

  // 목차 항목들을 페이지별로 분할
  function chunkTocRecords(records, paperSize) {
    const { firstPage, otherPages } = getTocItemsPerPage(paperSize);
    const chunks = [];
    if (!records || records.length === 0) return chunks;

    chunks.push(records.slice(0, firstPage));
    let startIdx = firstPage;
    while (startIdx < records.length) {
      chunks.push(records.slice(startIdx, startIdx + otherPages));
      startIdx += otherPages;
    }
    return chunks;
  }

  // 책 출판용 텍스트 정제: 산문/소설/에세이는 문단 내부의 인위적인 강제 개행(\n)을 부드러운 단행본 문장 흐름으로 연결
  // (시의 경우는 각 행의 고유한 줄바꿈을 온전히 보존)
  function formatBookContent(content, category) {
    if (!content) return '';
    const trimmed = content.replace(/\r\n/g, '\n').trim();
    if (category === '시') {
      return trimmed;
    }

    const paras = trimmed.split(/\n{2,}/);
    const formattedParas = paras.map(para => {
      const lines = para.split('\n').map(l => l.trim()).filter(Boolean);
      // 대화체("..."로 시작하는 행들)가 연속되는 경우 대화 행 구분 유지
      const isDialogueList = lines.length > 1 && lines.every(l => /^["'“‘\-]/.test(l));
      if (isDialogueList) {
        return lines.join('\n');
      }
      // 일반 산문 문단: 문장 중간의 부자연스러운 \n을 공백으로 합쳐서 유려한 조판 문단으로 변환
      return lines.join(' ');
    });
    return formattedParas.join('\n\n');
  }

  // 저자명 표기 정제 (러시아어 키릴 문자 오기 방지)
  function cleanAuthor(author) {
    if (!author) return '작자 미상';
    return author.replace(/фон/g, '폰').replace(/[\u0400-\u04FF]/g, '').trim();
  }

  // HTML 특수문자 이스케이프 유틸리티
  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }

  // 판형 및 글자 크기/마진 옵션에 따른 페이지별 허용 줄 수 계산 (A4, B5, A5, B6, Letter 완벽 대응)
  function getPageLineBudget(options, isPoetry = false) {
    const paper = options.paperSize || 'a5';
    const font = options.fontScale || 'normal';
    const hasRuled = !!options.hasRuledLines;

    // 단행본 실측 조판 기준 각 판형별 1페이지 수용 가능 줄 수 및 CPL
    // 표준 필사 글(350~650자)은 문단 분리와 관계없이 1페이지에 온전히 완결되도록 충분한 행 수 보장
    const baseBudgets = {
      'a4':     { cpl: 38, p1: 36, cont: 40 },
      'b5':     { cpl: 34, p1: 30, cont: 35 },
      'a5':     { cpl: 30, p1: 25, cont: 30 },
      'b6':     { cpl: 26, p1: 19, cont: 24 },
      'letter': { cpl: 38, p1: 33, cont: 38 }
    };

    const base = baseBudgets[paper] || baseBudgets['a5'];
    let cpl = base.cpl;
    let p1Lines = base.p1;
    let contLines = base.cont;

    if (font === 'compact') {
      cpl = Math.round(cpl * 1.08);
      p1Lines = Math.round(p1Lines * 1.08);
      contLines = Math.round(contLines * 1.08);
    } else if (font === 'relaxed') {
      cpl = Math.round(cpl * 0.90);
      p1Lines = Math.round(p1Lines * 0.90);
      contLines = Math.round(contLines * 0.90);
    }

    const ruledLinesDeduction = hasRuled ? 4 : 0;
    return { cpl, p1Lines, contLines, ruledLinesDeduction };
  }

  // 텍스트의 시각적 줄 수 계산
  function getVisualLineCount(text, cpl, isPoetry = false) {
    if (!text) return 0;
    const lines = text.split('\n');
    let total = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) {
        total += isPoetry ? 0.6 : 0.5; // 시의 연간 여백 및 일반 문단 간격
      } else {
        let w = 0;
        for (let j = 0; j < line.length; j++) {
          w += line.charCodeAt(j) > 127 ? 1 : 0.55;
        }
        total += Math.max(1, Math.ceil(w / cpl));
      }
    }
    return total;
  }

  // 본문 텍스트 페이지 조판
  // [핵심 원칙]:
  // 1. 문단이 나뉜다고 해서 페이지를 인위적으로 나누지 않는다. (모든 문단은 한 페이지 안에서 자연스럽게 유지)
  // 2. 1편의 글은 1페이지 안에 온전히 담는 것을 기본 원칙으로 한다.
  // 3. 750자 초과 초대형 장문만 페이지를 가득 채운 후 자연스럽게 다음 페이지로 연결한다.
  function splitContentIntoPages(content, category, budget) {
    if (!content) return [''];
    const isPoetry = (category === '시');
    const formatted = formatBookContent(content, category);
    const p1Limit = Math.max(10, budget.p1Lines - budget.ruledLinesDeduction);
    const contLimit = Math.max(12, budget.contLines);

    const totalVisual = getVisualLineCount(formatted, budget.cpl, isPoetry);

    // [원칙 1] 1페이지 허용 한도 내이면 문단 수에 관계없이 무조건 1페이지로 완결
    if (totalVisual <= p1Limit) {
      return [formatted];
    }

    // [원칙 2] 1페이지를 명백히 초과하는 초대형 장문인 경우에만 연속 분할
    // 문단 단위로 성기게 쪼개지 않고, 페이지를 알차게 채운 뒤 자연스럽게 다음 페이지로 연결
    const pages = [];
    let remainingText = formatted;

    while (remainingText.length > 0) {
      const curLimit = (pages.length === 0) ? p1Limit : contLimit;
      const remVisual = getVisualLineCount(remainingText, budget.cpl, isPoetry);

      if (remVisual <= curLimit) {
        pages.push(remainingText.trim());
        break;
      }

      if (isPoetry) {
        // 시의 경우: 행 단위로 현재 페이지 한도까지 채우고 다음 페이지로 넘김
        const lines = remainingText.split('\n');
        let curAcc = '';
        let curPageLines = [];
        let splitIdx = 0;

        for (let i = 0; i < lines.length; i++) {
          const candidate = curAcc.length > 0 ? (curAcc + '\n' + lines[i]) : lines[i];
          const candVl = getVisualLineCount(candidate, budget.cpl, true);
          if (candVl <= curLimit) {
            curAcc = candidate;
            curPageLines.push(lines[i]);
            splitIdx = i + 1;
          } else {
            break;
          }
        }

        if (splitIdx === 0) splitIdx = 1;
        pages.push(lines.slice(0, splitIdx).join('\n').trim());
        remainingText = lines.slice(splitIdx).join('\n').trim();
      } else {
        // 산문의 경우: 문장 단위로 현재 페이지를 최대한 꽉 채우고 넘김 (문단 단위 강제 분할 금지)
        const sentences = remainingText.match(/[^.!?]+[.!?]+(?:\s+|\n+|$)|[^.!?]+(?:\n+|$)/g) || [remainingText];
        let curAcc = '';
        let curPageSents = [];
        let splitIdx = 0;

        for (let i = 0; i < sentences.length; i++) {
          const candidate = curAcc + sentences[i];
          const candVl = getVisualLineCount(candidate.trim(), budget.cpl, false);
          if (candVl <= curLimit) {
            curAcc = candidate;
            curPageSents.push(sentences[i]);
            splitIdx = i + 1;
          } else {
            break;
          }
        }

        if (splitIdx === 0) splitIdx = 1;
        pages.push(curPageSents.join('').trim());
        remainingText = sentences.slice(splitIdx).join('').trim();
      }
    }

    return pages.length > 0 ? pages : [formatted];
  }

  // 책 페이지 조판 HTML 생성
  function buildBookPages(records, options) {
    if (!records || records.length === 0) {
      return '<div class="book-page"><div class="empty-state">출판할 글이 없습니다. 기간을 다시 설정해주세요.</div></div>';
    }

    // 각 글의 사전 분할 계산
    const splitRecords = records.map(rec => {
      let sourceText = rec.source_info;
      if (!sourceText || !sourceText.trim()) {
        sourceText = '출처 정보 없음';
      }
      const isPoetry = (rec.category === '시');
      const budget = getPageLineBudget(options, isPoetry);
      const parts = splitContentIntoPages(rec.content, rec.category || '', budget);
      const authorClean = cleanAuthor(rec.author);
      return {
        rec: { ...rec, author: authorClean },
        sourceText,
        parts,
        isPoetry
      };
    });

    let pagesHtml = '';
    let currentPageNum = 1;

    // 1. 책 표지 (Cover Page)
    if (options.hasCover) {
      const dateRangeStr = (options.startDate && options.endDate)
        ? `${options.startDate} ~ ${options.endDate}`
        : (options.startDate ? `${options.startDate} 이후` : (options.endDate ? `${options.endDate} 이전` : '전체 기간'));

      pagesHtml += `
        <div class="book-page cover-page" data-page="cover">
          <div class="cover-border-frame"></div>
          <div class="cover-border-inner"></div>
          <h1 class="cover-title">${escapeHtml(options.title)}</h1>
          <div class="cover-divider"></div>
          <p class="cover-subtitle">${escapeHtml(options.subtitle)}</p>
          <p class="cover-author">${escapeHtml(options.author)} 엮음</p>
          <p class="cover-period">${escapeHtml(dateRangeStr)} (총 ${records.length}편)</p>
        </div>
      `;
      currentPageNum = 2;
    } else {
      currentPageNum = 1;
    }

    // 2. 목차 페이지 (Table of Contents) - 복수 페이지 분할 및 정확한 시작 페이지 번호 연동
    if (options.hasToc) {
      const tocChunks = chunkTocRecords(records, options.paperSize);
      const tocPagesCount = tocChunks.length;
      const firstEntryPageNum = currentPageNum + tocPagesCount;

      // 각 글의 시작 페이지 번호 사전 매핑
      let entryPageTracker = firstEntryPageNum;
      const recordStartPages = [];
      splitRecords.forEach(item => {
        recordStartPages.push(entryPageTracker);
        entryPageTracker += item.parts.length;
      });

      let globalRecordIdx = 0;
      tocChunks.forEach((chunk, chunkIdx) => {
        const isFirstTocPage = (chunkIdx === 0);
        let itemsHtml = '';

        chunk.forEach(rec => {
          const entryPage = recordStartPages[globalRecordIdx];
          itemsHtml += `
            <div class="toc-item">
              <div class="toc-item-left">
                <span class="toc-num">${String(globalRecordIdx + 1).padStart(2, '0')}.</span>
                <span class="toc-item-title" title="${escapeHtml(rec.title)}">${escapeHtml(rec.title)}</span>
                <span class="toc-item-author">${escapeHtml(rec.author || '미상')}</span>
              </div>
              ${options.hasPageNum ? `<div class="toc-page-num">${entryPage}</div>` : ''}
            </div>
          `;
          globalRecordIdx++;
        });

        const tocTitleHtml = '<h2 class="toc-title">목 차</h2>';

        pagesHtml += `
          <div class="book-page toc-page" data-page="toc-${chunkIdx + 1}">
            <div class="toc-content-wrap">
              <div class="toc-header-wrap">
                ${tocTitleHtml}
                <div class="toc-divider"></div>
              </div>
              <div class="toc-list">
                ${itemsHtml}
              </div>
            </div>
            <div class="book-page-footer">${options.hasPageNum ? `- ${currentPageNum} -` : ''}</div>
          </div>
        `;
        currentPageNum++;
      });
    }

    // 3. 본문 페이지들 조판 (자연스러운 단행본 스타일: 이어지는 페이지에 불필요한 헤더 없이 본문만 연결)
    splitRecords.forEach(({ rec, sourceText, parts, isPoetry }) => {
      const totalParts = parts.length;

      parts.forEach((partText, partIdx) => {
        const isFirstPart = (partIdx === 0);
        const isLastPart = (partIdx === totalParts - 1);

        let ruledLinesHtml = '';
        if (options.hasRuledLines && isLastPart) {
          ruledLinesHtml = `
            <div class="book-ruled-lines">
              <div class="ruled-line"></div>
              <div class="ruled-line"></div>
              <div class="ruled-line"></div>
              <div class="ruled-line"></div>
            </div>
          `;
        }

        // 1. 헤더/제목 영역 (Header & Title Zone: 첫 페이지는 제목/저자/메타, 이어진 페이지는 러닝헤드)
        let headerHtml = '';
        if (isFirstPart) {
          headerHtml = `
            <header class="page-header-zone">
              <div class="book-entry-meta">
                <span class="book-entry-category">${escapeHtml(rec.category || '필사')}</span>
                <span class="book-entry-date">${escapeHtml(rec.date)}</span>
              </div>
              <h2 class="book-entry-title">${escapeHtml(rec.title)}</h2>
              <div class="book-entry-author">${escapeHtml(rec.author || '작자 미상')}</div>
            </header>
          `;
        } else {
          headerHtml = `
            <header class="page-header-zone continued-header">
              <div class="running-head">
                <span class="running-head-title">${escapeHtml(rec.title)}</span>
                <span class="running-head-author">${escapeHtml(rec.author || '작자 미상')}</span>
              </div>
            </header>
          `;
        }

        // 3. 각주/출처 영역 (Source / Footnote Zone: 글의 마지막 페이지 하단에 배치)
        let sourceZoneHtml = '';
        if (isLastPart) {
          sourceZoneHtml = `
            <section class="page-source-zone">
              <div class="book-entry-source">― 출처: ${escapeHtml(sourceText)}</div>
              ${ruledLinesHtml}
            </section>
          `;
        }

        // 4. 페이지 번호 영역 (Footer / Folio Zone: 항상 최하단)
        const footerZoneHtml = `
          <footer class="page-footer-zone">
            ${options.hasPageNum ? `- ${currentPageNum} -` : ''}
          </footer>
        `;

        pagesHtml += `
          <div class="book-page entry-page${isFirstPart ? '' : ' entry-continued-page'}${isPoetry ? ' category-poetry' : ''}" data-page="${currentPageNum}">
            ${headerHtml}
            <main class="page-body-zone">
              <article class="book-entry-body">${escapeHtml(partText)}</article>
            </main>
            ${sourceZoneHtml}
            ${footerZoneHtml}
          </div>
        `;
        currentPageNum++;
      });
    });

    // 4. 판권지 / 뒷표지 (Colophon)
    const todayStr = new Date().toISOString().slice(0, 10);
    pagesHtml += `
      <div class="book-page colophon-page" data-page="${currentPageNum}">
        <div></div>
        <div class="colophon-box">
          <div class="colophon-title">${escapeHtml(options.title)}</div>
          <p>• 엮은이: ${escapeHtml(options.author)}</p>
          <p>• 출판 발행일: ${todayStr}</p>
          <p>• 규격 판형: ${options.paperSize.toUpperCase()}</p>
          <p>• 수록 편수: 총 ${records.length}편의 명문장</p>
          <p style="margin-top: 8px; font-size: 0.76rem; color: #888;">
            이 책은 「마음 필사(筆寫)」 애플리케이션의 출판 시스템을 통해 정갈하게 제작되었습니다.
          </p>
        </div>
        <div class="book-page-footer">${options.hasPageNum ? `- ${currentPageNum} -` : ''}</div>
      </div>
    `;

    return pagesHtml;
  }

  // 동적 인쇄 스타일 주입 (@page size)
  function applyDynamicPrintStyle(paperSize) {
    let existing = document.getElementById('dynamic-publish-print-style');
    if (!existing) {
      existing = document.createElement('style');
      existing.id = 'dynamic-publish-print-style';
      document.head.appendChild(existing);
    }

    const cssSizeMap = {
      'a5': '148mm 210mm',
      'a4': '210mm 297mm',
      'b5': '182mm 257mm',
      'b6': '128mm 182mm',
      'letter': '216mm 279mm'
    };
    const sizeStr = cssSizeMap[paperSize] || '148mm 210mm';

    existing.innerHTML = `
      @media print {
        @page {
          size: ${sizeStr};
          margin: 0 !important;
        }
      }
    `;
  }

  // 책 미리보기 열기
  btnPreviewBook.addEventListener('click', async () => {
    if (!cachedPublishRecords || cachedPublishRecords.length === 0) {
      await updatePublishCount();
      if (cachedPublishRecords.length === 0) {
        alert('출판할 필사 글이 없습니다. 기간을 확인해주세요.');
        return;
      }
    }

    const options = getPublishOptions();
    applyDynamicPrintStyle(options.paperSize);

    bookPrintContainer.className = `book-container ${options.paperSize}-size font-${options.fontScale} margin-${options.marginScale}`;
    bookPrintContainer.innerHTML = buildBookPages(cachedPublishRecords, options);

    const totalPages = bookPrintContainer.querySelectorAll('.book-page').length;
    previewModalTitle.textContent = options.title;
    previewPaperBadge.textContent = options.paperSize.toUpperCase();
    previewPageCount.textContent = `총 ${totalPages}페이지`;

    publishModal.classList.add('hidden');
    publishPreviewModal.classList.remove('hidden');
  });

  btnClosePreview.addEventListener('click', () => {
    publishPreviewModal.classList.add('hidden');
  });

  // 고화질 PDF 출판 인쇄
  async function triggerBookPrint() {
    if (!cachedPublishRecords || cachedPublishRecords.length === 0) {
      await updatePublishCount();
      if (cachedPublishRecords.length === 0) {
        alert('출판할 필사 글이 없습니다. 기간을 확인해주세요.');
        return;
      }
    }

    const options = getPublishOptions();
    applyDynamicPrintStyle(options.paperSize);

    bookPrintContainer.className = `book-container ${options.paperSize}-size font-${options.fontScale} margin-${options.marginScale}`;
    bookPrintContainer.innerHTML = buildBookPages(cachedPublishRecords, options);

    document.body.classList.add('publishing-mode');

    // 인쇄 실행
    setTimeout(() => {
      window.print();
    }, 200);

    const cleanup = () => {
      document.body.classList.remove('publishing-mode');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
  }

  btnPrintBook.addEventListener('click', triggerBookPrint);
  btnPreviewPrint.addEventListener('click', triggerBookPrint);

  // PDF 파일 직접 다운로드 (html2pdf 사용)
  async function triggerPdfDownload() {
    if (!cachedPublishRecords || cachedPublishRecords.length === 0) {
      await updatePublishCount();
      if (cachedPublishRecords.length === 0) {
        alert('출판할 필사 글이 없습니다. 기간을 확인해주세요.');
        return;
      }
    }

    const options = getPublishOptions();
    bookPrintContainer.className = `book-container ${options.paperSize}-size font-${options.fontScale} margin-${options.marginScale}`;
    bookPrintContainer.innerHTML = buildBookPages(cachedPublishRecords, options);

    if (typeof html2pdf === 'undefined') {
      showBanner('PDF 변환 모듈을 불러오는 중입니다. 대신 고화질 인쇄로 PDF를 저장하실 수 있습니다.', 'info');
      triggerBookPrint();
      return;
    }

    showBanner(`「${options.title}」(${options.paperSize.toUpperCase()}) PDF 전자책을 생성 중입니다...`, 'info');

    const dimMap = {
      'a5': [148, 210],
      'a4': [210, 297],
      'b5': [182, 257],
      'b6': [128, 182],
      'letter': [215.9, 279.4]
    };
    const format = dimMap[options.paperSize] || [148, 210];
    const safeFilename = `${options.title.replace(/[\\/:*?"<>|]/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;

    const opt = {
      margin: 0,
      filename: safeFilename,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: format, orientation: 'portrait' }
    };

    try {
      await html2pdf().set(opt).from(bookPrintContainer).save();
      showBanner(`「${safeFilename}」출판 PDF 다운로드가 완료되었습니다!`, 'success');
    } catch (err) {
      console.error('html2pdf 생성 실패:', err);
      showBanner('PDF 직접 저장 중 브라우저 제한이 발생했습니다. [고화질 PDF 출판 인쇄] 버튼을 이용해 PDF로 저장해주세요.', 'error');
    }
  }

  btnDownloadPdf.addEventListener('click', triggerPdfDownload);
  btnPreviewDownloadPdf.addEventListener('click', triggerPdfDownload);

  // ==================== 설정 모달 ====================
  btnOpenSettings.addEventListener('click', () => {
    closeMobileSidebar();
    settingsModal.classList.remove('hidden');
  });

  btnCloseModal.addEventListener('click', () => settingsModal.classList.add('hidden'));
  btnCancelSettings.addEventListener('click', () => settingsModal.classList.add('hidden'));

  // 단독 모드 백업 / 복원
  if (btnExportRecords) {
    btnExportRecords.addEventListener('click', () => {
      try {
        const payload = dataAdapter.exportLocalRecords();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `maum_pilsa_backup_${getLocalDateStr()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showBanner(`필사 기록 ${payload.records.length}편이 JSON 파일로 백업되었습니다.`, 'success');
      } catch (e) {
        showBanner('백업 파일 생성 중 오류가 발생했습니다.', 'error');
      }
    });
  }

  if (btnImportRecords && inputImportRecords) {
    btnImportRecords.addEventListener('click', () => {
      inputImportRecords.value = '';
      inputImportRecords.click();
    });
    inputImportRecords.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = dataAdapter.importLocalRecords(text);
        await loadDates();
        await loadRecentRecords(true);
        showBanner(`백업 복원 완료! 새 기록 ${res.added}편 추가 (총 ${res.total}편 보관 중)`, 'success');
      } catch (err) {
        showBanner(err.message || '백업 파일을 읽는 중 오류가 발생했습니다.', 'error');
      }
    });
  }

  btnSaveSettings.addEventListener('click', async () => {
    const key = inputApiKey.value.trim();
    const model = modalDefaultModel.value;

    try {
      const data = await dataAdapter.saveSettings(key, model);
      if (data.success) {
        settingsModal.classList.add('hidden');
        inputApiKey.value = '';
        modelSelect.value = model;
        await checkApiSettings();
        showBanner('Gemini API 설정이 성공적으로 저장되었습니다!', 'success');
      } else {
        alert(data.error || '저장 실패');
      }
    } catch (e) {
      alert('설정 저장 중 오류가 발생했습니다.');
    }
  });

  // ==================== 배너 알림 ====================
  function showBanner(msg, type = 'info') {
    statusMessage.textContent = msg;
    statusBanner.className = `status-banner ${type}`;
    statusBanner.classList.remove('hidden');

    setTimeout(() => {
      statusBanner.classList.add('hidden');
    }, 6000);
  }

  btnCloseBanner.addEventListener('click', () => {
    statusBanner.classList.add('hidden');
  });
});

