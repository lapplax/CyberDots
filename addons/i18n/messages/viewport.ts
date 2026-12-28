import type { LocaleDictionary, MessagesByLocale } from '../bridge';

const zhCN: LocaleDictionary = {
  'title': '实时画面预览',
  'status.connecting': '连接直播中',
  'status.fallback': '已降级截图',
  'status.static': '截图模式',
  'mode.ariaLabel': '画面模式',
  'mode.live': '直播',
  'mode.static': '静态',
  'zoom.title': '放大预览画面',
  'fallback.notice': '直播暂不可用，已自动切到最新静态截图。{caption}',
  'lightbox.close': '关闭大图预览',
};

const zhHK: LocaleDictionary = {
  'title': '即時畫面預覽',
  'status.connecting': '連線直播中',
  'status.fallback': '已降級截圖',
  'status.static': '截圖模式',
  'mode.ariaLabel': '畫面模式',
  'mode.live': '直播',
  'mode.static': '靜態',
  'zoom.title': '放大預覽畫面',
  'fallback.notice': '直播暫不可用，已自動切換至最新靜態截圖。{caption}',
  'lightbox.close': '關閉大圖預覽',
};

const enUS: LocaleDictionary = {
  'title': 'Live viewport preview',
  'status.connecting': 'Connecting…',
  'status.fallback': 'Snapshot fallback',
  'status.static': 'Static mode',
  'mode.ariaLabel': 'Viewport mode',
  'mode.live': 'Live',
  'mode.static': 'Static',
  'zoom.title': 'Expand preview',
  'fallback.notice': 'Live stream unavailable; switched to latest static snapshot. {caption}',
  'lightbox.close': 'Close preview',
};

const jaJP: LocaleDictionary = {
  'title': 'ライブ画面プレビュー',
  'status.connecting': '接続中…',
  'status.fallback': 'スナップショット切替',
  'status.static': '静止画モード',
  'mode.ariaLabel': '画面モード',
  'mode.live': 'ライブ',
  'mode.static': '静止画',
  'zoom.title': '拡大プレビュー',
  'fallback.notice': 'ライブ配信に接続できないため、最新の静止画に切り替えました。{caption}',
  'lightbox.close': '拡大表示を閉じる',
};

const koKR: LocaleDictionary = {
  'title': '실시간 화면 미리보기',
  'status.connecting': '라이브 연결 중…',
  'status.fallback': '스크린샷 전환',
  'status.static': '정적 모드',
  'mode.ariaLabel': '화면 모드',
  'mode.live': '라이브',
  'mode.static': '정적',
  'zoom.title': '크게 보기',
  'fallback.notice': '라이브를 사용할 수 없어 최신 정적 스크린샷으로 전환했습니다. {caption}',
  'lightbox.close': '확대 미리보기 닫기',
};

export const VIEWPORT_MESSAGES: MessagesByLocale = {
  zh_CN: { viewport: zhCN },
  zh_HK: { viewport: zhHK },
  en_US: { viewport: enUS },
  ja_JP: { viewport: jaJP },
  ko_KR: { viewport: koKR },
};
