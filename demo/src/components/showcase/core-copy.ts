import type { SiteLocale } from '@/lib/linggo-i18n';

export interface CoreTryPromptItem {
  readonly tag: string;
  readonly text: string;
}

export interface CorePageExtraCopy {
  pillars: readonly [
    { title: string; desc: string },
    { title: string; desc: string },
    { title: string; desc: string },
  ];
  kpiStorage: string;
  kpiConversations: string;
  kpiNotesAndTools: string;
  tryLabel: string;
  tryCopied: string;
  tryPrompts: readonly [CoreTryPromptItem, CoreTryPromptItem, CoreTryPromptItem];
  tabTools: (count: number) => string;
  tabNotes: (count: number) => string;
  expandHint: string;
  latestNotesHint: (shown: number, total: number) => string;
  riskLabels: {
    read: string;
    write: string;
    destructive: string;
  };
  emptyActionBtn: string;
}

export const CORE_EXTRA_COPY: Record<SiteLocale, CorePageExtraCopy> = {
  zh_CN: {
    pillars: [
      { title: '零框架侧边抽屉', desc: '无 Mantine 依赖，直接嵌入任意 React / Next.js 宿主' },
      { title: '高危操作二次确认', desc: '写入与破坏性工具先弹确认卡，原子认领防并发重复' },
      { title: '会话与记忆持久化', desc: '刷新页面保留上下文与演示备忘，支持多租户生产表' },
    ],
    kpiStorage: '当前存储引擎',
    kpiConversations: '已落库会话',
    kpiNotesAndTools: '演示备忘 / 工具',
    tryLabel: '打开抽屉后可试（点击复制指令）',
    tryCopied: '已复制',
    tryPrompts: [
      { tag: '写入', text: '新增「上线前检查」备忘' },
      { tag: '查询', text: '列出当前所有备忘记录' },
      { tag: '高危确认', text: '清空所有演示备忘记录' },
    ],
    tabTools: (count) => `已注册工具 (${count})`,
    tabNotes: (count) => `演示备忘 (${count})`,
    expandHint: '点击任意一行展开详细说明',
    latestNotesHint: (shown, total) =>
      total > shown ? `仅展示最近 ${shown} 条（共 ${total} 条）` : `共 ${total} 条演示记录`,
    riskLabels: { read: '只读', write: '写入', destructive: '高危' },
    emptyActionBtn: '写入一条演示备忘',
  },
  zh_HK: {
    pillars: [
      { title: '零框架側邊抽屜', desc: '無 Mantine 依賴，直接嵌入任意 React / Next.js 宿主' },
      { title: '高危操作二次確認', desc: '寫入與破壞性工具先彈確認卡，原子認領防並發重複' },
      { title: '會話與記憶持久化', desc: '重新整理保留上下文與示範備忘，支援多租戶生產表' },
    ],
    kpiStorage: '目前儲存引擎',
    kpiConversations: '已入庫會話',
    kpiNotesAndTools: '示範備忘 / 工具',
    tryLabel: '開啟抽屜後可試（點擊複製指令）',
    tryCopied: '已複製',
    tryPrompts: [
      { tag: '寫入', text: '新增「上線前檢查」備忘' },
      { tag: '查詢', text: '列出目前所有備忘記錄' },
      { tag: '高危確認', text: '清空所有示範備忘記錄' },
    ],
    tabTools: (count) => `已註冊工具 (${count})`,
    tabNotes: (count) => `示範備忘 (${count})`,
    expandHint: '點擊任意一列展開詳細說明',
    latestNotesHint: (shown, total) =>
      total > shown ? `僅顯示最近 ${shown} 條（共 ${total} 條）` : `共 ${total} 條示範記錄`,
    riskLabels: { read: '唯讀', write: '寫入', destructive: '高危' },
    emptyActionBtn: '寫入一條示範備忘',
  },
  en_US: {
    pillars: [
      { title: 'Zero-Mantine Drawer', desc: 'Framework-agnostic sidebar & settings modal for any React/Next.js host' },
      { title: 'Safe Confirm Gate', desc: 'Write & destructive tools pause for confirmation with atomic claim guards' },
      { title: 'Persistent Memory', desc: 'Conversations & demo notes survive reloads; ready for multi-tenant DB' },
    ],
    kpiStorage: 'Storage Engine',
    kpiConversations: 'Saved Conversations',
    kpiNotesAndTools: 'Notes / Tools',
    tryLabel: 'Try in drawer (click to copy)',
    tryCopied: 'Copied',
    tryPrompts: [
      { tag: 'Write', text: 'Add a "Pre-release check" note' },
      { tag: 'Read', text: 'List all current demo notes' },
      { tag: 'Confirm', text: 'Clear all demo notes' },
    ],
    tabTools: (count) => `Tools (${count})`,
    tabNotes: (count) => `Demo Notes (${count})`,
    expandHint: 'Click any row to inspect details',
    latestNotesHint: (shown, total) =>
      total > shown ? `Showing latest ${shown} of ${total}` : `${total} demo notes`,
    riskLabels: { read: 'Read', write: 'Write', destructive: 'High Risk' },
    emptyActionBtn: 'Create a sample note',
  },
  ja_JP: {
    pillars: [
      { title: 'ゼロフレームワーク', desc: 'Mantine 非依存のドロワーと設定モーダルを任意の React へ組込み' },
      { title: '高リスク二次確認', desc: '書込・破壊的操作は確認カードで一時停止し多重実行を防止' },
      { title: '永続セッション', desc: '会話とデモメモをリロード後も保持し本番マルチテナントに対応' },
    ],
    kpiStorage: 'ストレージ',
    kpiConversations: '保存済み会話',
    kpiNotesAndTools: 'メモ / ツール',
    tryLabel: 'ドロワーで試す（クリックでコピー）',
    tryCopied: 'コピー済み',
    tryPrompts: [
      { tag: '書込', text: '「公開前チェック」メモを追加' },
      { tag: '照会', text: '現在のメモ一覧を表示して' },
      { tag: '確認', text: 'デモメモをすべて削除して' },
    ],
    tabTools: (count) => `登録ツール (${count})`,
    tabNotes: (count) => `デモメモ (${count})`,
    expandHint: '行をクリックすると詳細を表示します',
    latestNotesHint: (shown, total) =>
      total > shown ? `最新 ${shown} 件を表示（全 ${total} 件）` : `全 ${total} 件`,
    riskLabels: { read: '読取', write: '書込', destructive: '高リスク' },
    emptyActionBtn: 'サンプルメモを作成',
  },
  ko_KR: {
    pillars: [
      { title: '제로 프레임워크 드로어', desc: 'Mantine 없이 모든 React / Next.js 호스트에 바로 마운트' },
      { title: '고위험 2차 확인 게이트', desc: '쓰기·삭제 도구는 확인 카드로 일시 중지하며 중복 실행을 방지' },
      { title: '세션·메모 영속화', desc: '새로고침 후에도 대화와 메모 유지, 멀티테넌트 DB 연동 지원' },
    ],
    kpiStorage: '스토리지 엔진',
    kpiConversations: '저장된 대화',
    kpiNotesAndTools: '데모 메모 / 도구',
    tryLabel: '드로어에서 바로 시도(클릭하여 복사)',
    tryCopied: '복사됨',
    tryPrompts: [
      { tag: '쓰기', text: '"배포 전 점검" 메모 추가해 줘' },
      { tag: '조회', text: '현재 데모 메모 목록 보여 줘' },
      { tag: '2차 확인', text: '모든 데모 메모 삭제해 줘' },
    ],
    tabTools: (count) => `등록된 도구 (${count})`,
    tabNotes: (count) => `데모 메모 (${count})`,
    expandHint: '행을 클릭하면 상세 설명이 펼쳐집니다',
    latestNotesHint: (shown, total) =>
      total > shown ? `최근 ${shown}건 표시(전체 ${total}건)` : `전체 ${total}건`,
    riskLabels: { read: '읽기', write: '쓰기', destructive: '고위험' },
    emptyActionBtn: '샘플 메모 작성',
  },
};
