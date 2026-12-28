'use client';

import { useMemo, useState } from 'react';
import {
  Badge,
  Card,
  Code,
  Group,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import {
  DEFAULT_MULTI_LANG_LIST,
  DatePicker,
  DateRangePicker,
  GroupedSelect,
  MultiLangTabs,
  MultiTypeInput,
  TimezoneTip,
  formatLocalDateTime,
  validateMultiLangValues,
  type GroupedSelectOption,
  type GroupedSelectTab,
  type MultiLangValue,
  type TimezoneEntry,
} from '@/controls';
import { useLingGoLocale, type SiteLocale } from '@/lib/linggo-i18n';

interface ControlsPgCopy {
  zones: TimezoneEntry[];
  tabs: GroupedSelectTab[];
  options: GroupedSelectOption[];
  searchTypes: Array<{ value: string; label: string }>;
  announcementLabel: string;
  dateCardTitle: string;
  dateCardDesc: string;
  singleDateLabel: string;
  rangeDateLabel: string;
  tipLabel: string;
  selectCardTitle: string;
  selectCardDesc: string;
  singleGroupLabel: string;
  singleGroupPlaceholder: string;
  multiGroupLabel: string;
  multiGroupPlaceholder: string;
  multiTypeLabel: string;
  multiLangTitle: string;
  validationPrefix: string;
  allLangsFilled: string;
  multiLangDesc: string;
  titlePreviewSuffix: string;
  demoSuffix: string;
  titlePreviewPlaceholder: string;
  bodySuffix: string;
  bodyPlaceholderPrefix: string;
  bodyPlaceholderSuffix: string;
  echoTitle: string;
}

const PG_COPY: Record<SiteLocale, ControlsPgCopy> = {
  zh_CN: {
    zones: [
      { key: 'hk', label: '香港/台北', timezone: 'Asia/Hong_Kong' },
      { key: 'jp', label: '东京', timezone: 'Asia/Tokyo' },
      { key: 'utc', label: 'UTC', timezone: 'UTC' },
    ],
    tabs: [
      { code: 'CN', name: '国服测试组' },
      { code: 'TW', name: '港台区' },
      { code: 'JP', name: '日本区' },
    ],
    options: [
      { value: '1001', label: '1001 - 凌霄一服', groupCode: 'CN' },
      { value: '1002', label: '1002 - 星河二服', groupCode: 'CN' },
      { value: '2001', label: '2001 - 苍穹一服', groupCode: 'TW' },
      { value: '2002', label: '2002 - 蓬莱二服', groupCode: 'TW' },
      { value: '3001', label: '3001 - 東京一区', groupCode: 'JP' },
      { value: '3002', label: '3002 - 大阪二区', groupCode: 'JP' },
    ],
    searchTypes: [
      { value: 'playerId', label: '玩家 ID' },
      { value: 'nickname', label: '角色名' },
      { value: 'account', label: '账号' },
    ],
    announcementLabel: '公告正文',
    dateCardTitle: '时间选择与多时区换算',
    dateCardDesc: '零业务耦合，支持日历、时分秒微调、14 组常用预设区间及基于 Intl 的多时区实时换算。',
    singleDateLabel: '单时间点选择器',
    rangeDateLabel: '时间范围选择器（含 14 组预设）',
    tipLabel: '独立多时区提示条（TimezoneTip）：',
    selectCardTitle: '分组选择器与组合查询框',
    selectCardDesc: '支持多分组标签页切换、搜索、全选本组、直填 ID 回车追加与已选角标计数。',
    singleGroupLabel: '单选分组选择器',
    singleGroupPlaceholder: '选择一个区服',
    multiGroupLabel: '多选分组选择器（支持直填 ID 回车）',
    multiGroupPlaceholder: '选择多个区服',
    multiTypeLabel: '分段切换 + 文本组合查询',
    multiLangTitle: '多语言标签页表单容器（MultiLangTabs）',
    validationPrefix: '校验提示：',
    allLangsFilled: '全部语言已填写',
    multiLangDesc: '已填语言标签自动亮圆点，配合 validateMultiLangValues 可一键做必填校验。',
    titlePreviewSuffix: '标题预览',
    demoSuffix: ' · 展厅示例',
    titlePreviewPlaceholder: '填写下方正文后自动预览',
    bodySuffix: '公告正文',
    bodyPlaceholderPrefix: '请输入',
    bodyPlaceholderSuffix: '内容…',
    echoTitle: '实时返回值回显',
  },
  zh_HK: {
    zones: [
      { key: 'hk', label: '香港/台北', timezone: 'Asia/Hong_Kong' },
      { key: 'jp', label: '東京', timezone: 'Asia/Tokyo' },
      { key: 'utc', label: 'UTC', timezone: 'UTC' },
    ],
    tabs: [
      { code: 'CN', name: '國服測試組' },
      { code: 'TW', name: '港台區' },
      { code: 'JP', name: '日本區' },
    ],
    options: [
      { value: '1001', label: '1001 - 凌霄一服', groupCode: 'CN' },
      { value: '1002', label: '1002 - 星河二服', groupCode: 'CN' },
      { value: '2001', label: '2001 - 蒼穹一服', groupCode: 'TW' },
      { value: '2002', label: '2002 - 蓬萊二服', groupCode: 'TW' },
      { value: '3001', label: '3001 - 東京一區', groupCode: 'JP' },
      { value: '3002', label: '3002 - 大阪二區', groupCode: 'JP' },
    ],
    searchTypes: [
      { value: 'playerId', label: '玩家 ID' },
      { value: 'nickname', label: '角色名' },
      { value: 'account', label: '帳號' },
    ],
    announcementLabel: '公告正文',
    dateCardTitle: '時間選擇與多時區換算',
    dateCardDesc: '零業務耦合，支援日曆、時分秒微調、14 組常用預設區間及基於 Intl 的多時區即時換算。',
    singleDateLabel: '單時間點選擇器',
    rangeDateLabel: '時間範圍選擇器（含 14 組預設）',
    tipLabel: '獨立多時區提示條（TimezoneTip）：',
    selectCardTitle: '分組選擇器與組合查詢框',
    selectCardDesc: '支援多分組分頁切換、搜尋、全選本組、直填 ID 按 Enter 追加與已選角標計數。',
    singleGroupLabel: '單選分組選擇器',
    singleGroupPlaceholder: '選擇一個伺服器',
    multiGroupLabel: '多選分組選擇器（支援直填 ID 按 Enter）',
    multiGroupPlaceholder: '選擇多個伺服器',
    multiTypeLabel: '分段切換 + 文字組合查詢',
    multiLangTitle: '多語系分頁表單容器（MultiLangTabs）',
    validationPrefix: '校驗提示：',
    allLangsFilled: '全部語系已填寫',
    multiLangDesc: '已填語系分頁自動亮圓點，配合 validateMultiLangValues 可一鍵做必填校驗。',
    titlePreviewSuffix: '標題預覽',
    demoSuffix: ' · 展廳示範',
    titlePreviewPlaceholder: '填寫下方正文後自動預覽',
    bodySuffix: '公告正文',
    bodyPlaceholderPrefix: '請輸入',
    bodyPlaceholderSuffix: '內容…',
    echoTitle: '即時回傳值預覽',
  },
  en_US: {
    zones: [
      { key: 'hk', label: 'HK / Taipei', timezone: 'Asia/Hong_Kong' },
      { key: 'jp', label: 'Tokyo', timezone: 'Asia/Tokyo' },
      { key: 'utc', label: 'UTC', timezone: 'UTC' },
    ],
    tabs: [
      { code: 'CN', name: 'CN QA' },
      { code: 'TW', name: 'HK / TW' },
      { code: 'JP', name: 'Japan' },
    ],
    options: [
      { value: '1001', label: '1001 - Realm Alpha', groupCode: 'CN' },
      { value: '1002', label: '1002 - Realm Nova', groupCode: 'CN' },
      { value: '2001', label: '2001 - Azure Peak', groupCode: 'TW' },
      { value: '2002', label: '2002 - Jade Harbor', groupCode: 'TW' },
      { value: '3001', label: '3001 - Tokyo 01', groupCode: 'JP' },
      { value: '3002', label: '3002 - Osaka 02', groupCode: 'JP' },
    ],
    searchTypes: [
      { value: 'playerId', label: 'Player ID' },
      { value: 'nickname', label: 'Nickname' },
      { value: 'account', label: 'Account' },
    ],
    announcementLabel: 'Announcement Body',
    dateCardTitle: 'Date Picker & Multi-Timezone',
    dateCardDesc: 'Zero domain coupling with calendar, HH:MM:SS tuning, 14 presets, and live Intl timezone conversion.',
    singleDateLabel: 'Single Timestamp Picker',
    rangeDateLabel: 'Date Range Picker (14 Presets)',
    tipLabel: 'Standalone Multi-Timezone Tip (TimezoneTip):',
    selectCardTitle: 'Grouped Select & Multi-Type Query',
    selectCardDesc: 'Group tabs, search, select-all per tab, Enter-to-add raw IDs, and selected badge count.',
    singleGroupLabel: 'Single Grouped Select',
    singleGroupPlaceholder: 'Select a server',
    multiGroupLabel: 'Multi Grouped Select (Enter raw IDs)',
    multiGroupPlaceholder: 'Select multiple servers',
    multiTypeLabel: 'Segmented Type + Text Query',
    multiLangTitle: 'Multi-Language Tabs Form (MultiLangTabs)',
    validationPrefix: 'Validation: ',
    allLangsFilled: 'All languages filled',
    multiLangDesc: 'Filled tabs light up a dot indicator and pair with validateMultiLangValues for required checks.',
    titlePreviewSuffix: ' Title Preview',
    demoSuffix: ' · Showcase',
    titlePreviewPlaceholder: 'Auto-filled when body below has text',
    bodySuffix: 'Announcement Body',
    bodyPlaceholderPrefix: 'Enter ',
    bodyPlaceholderSuffix: ' content…',
    echoTitle: 'Live Value Output',
  },
  ja_JP: {
    zones: [
      { key: 'hk', label: '香港 / 台北', timezone: 'Asia/Hong_Kong' },
      { key: 'jp', label: '東京', timezone: 'Asia/Tokyo' },
      { key: 'utc', label: 'UTC', timezone: 'UTC' },
    ],
    tabs: [
      { code: 'CN', name: 'CN テスト' },
      { code: 'TW', name: '香港・台湾' },
      { code: 'JP', name: '日本' },
    ],
    options: [
      { value: '1001', label: '1001 - Realm Alpha', groupCode: 'CN' },
      { value: '1002', label: '1002 - Realm Nova', groupCode: 'CN' },
      { value: '2001', label: '2001 - 蒼穹サーバー 1', groupCode: 'TW' },
      { value: '2002', label: '2002 - 蓬莱サーバー 2', groupCode: 'TW' },
      { value: '3001', label: '3001 - 東京 1区', groupCode: 'JP' },
      { value: '3002', label: '3002 - 大阪 2区', groupCode: 'JP' },
    ],
    searchTypes: [
      { value: 'playerId', label: 'プレイヤーID' },
      { value: 'nickname', label: 'キャラクター名' },
      { value: 'account', label: 'アカウント' },
    ],
    announcementLabel: 'お知らせ本文',
    dateCardTitle: '日時選択とマルチタイムゾーン換算',
    dateCardDesc: '業務非依存でカレンダー・秒単位調整・14種プリセット・Intl ベースのリアルタイム換算に対応。',
    singleDateLabel: '単一日時ピッカー',
    rangeDateLabel: '日時範囲ピッカー（14種プリセット）',
    tipLabel: '単体タイムゾーン表示（TimezoneTip）：',
    selectCardTitle: 'グループ選択と複合検索',
    selectCardDesc: 'タブ切替、検索、グループ全選択、ID 直接入力＋Enter 追加、選択数バッジに対応。',
    singleGroupLabel: '単一グループ選択',
    singleGroupPlaceholder: 'サーバーを選択',
    multiGroupLabel: '複数グループ選択（ID 直接入力可）',
    multiGroupPlaceholder: '複数サーバーを選択',
    multiTypeLabel: '種別切替 + テキスト複合検索',
    multiLangTitle: '多言語タブフォーム（MultiLangTabs）',
    validationPrefix: '検証エラー：',
    allLangsFilled: 'すべての言語が入力済み',
    multiLangDesc: '入力済みタブにインジケーターが点灯し、validateMultiLangValues で必須検証できます。',
    titlePreviewSuffix: ' タイトルプレビュー',
    demoSuffix: ' · ショーケース',
    titlePreviewPlaceholder: '下の本文を入力すると自動表示',
    bodySuffix: 'お知らせ本文',
    bodyPlaceholderPrefix: '',
    bodyPlaceholderSuffix: ' の内容を入力…',
    echoTitle: 'リアルタイム戻り値',
  },
  ko_KR: {
    zones: [
      { key: 'hk', label: '홍콩 / 타이베이', timezone: 'Asia/Hong_Kong' },
      { key: 'jp', label: '도쿄', timezone: 'Asia/Tokyo' },
      { key: 'utc', label: 'UTC', timezone: 'UTC' },
    ],
    tabs: [
      { code: 'CN', name: 'CN 테스트' },
      { code: 'TW', name: '홍콩·대만' },
      { code: 'JP', name: '일본' },
    ],
    options: [
      { value: '1001', label: '1001 - Realm Alpha', groupCode: 'CN' },
      { value: '1002', label: '1002 - Realm Nova', groupCode: 'CN' },
      { value: '2001', label: '2001 - 창공 서버 1', groupCode: 'TW' },
      { value: '2002', label: '2002 - 봉래 서버 2', groupCode: 'TW' },
      { value: '3001', label: '3001 - 도쿄 1서버', groupCode: 'JP' },
      { value: '3002', label: '3002 - 오사카 2서버', groupCode: 'JP' },
    ],
    searchTypes: [
      { value: 'playerId', label: '플레이어 ID' },
      { value: 'nickname', label: '캐릭터명' },
      { value: 'account', label: '계정' },
    ],
    announcementLabel: '공지 본문',
    dateCardTitle: '날짜 선택 및 다중 시간대 변환',
    dateCardDesc: '비즈니스 결합 없이 캘린더, 시분초 조정, 14가지 프리셋, Intl 기반 실시간 시간대 변환을 지원합니다.',
    singleDateLabel: '단일 날짜/시간 선택기',
    rangeDateLabel: '기간 선택기 (14종 프리셋)',
    tipLabel: '독립 다중 시간대 팁 (TimezoneTip):',
    selectCardTitle: '그룹 선택기 & 복합 검색창',
    selectCardDesc: '그룹 탭 전환, 검색, 그룹 전체 선택, ID 직접 입력(Enter) 및 선택 배지를 지원합니다.',
    singleGroupLabel: '단일 그룹 선택기',
    singleGroupPlaceholder: '서버를 선택하세요',
    multiGroupLabel: '다중 그룹 선택기 (ID 직접 입력 지원)',
    multiGroupPlaceholder: '여러 서버 선택',
    multiTypeLabel: '유형 전환 + 텍스트 복합 검색',
    multiLangTitle: '다국어 탭 폼 컨테이너 (MultiLangTabs)',
    validationPrefix: '유효성 검사: ',
    allLangsFilled: '모든 언어 입력 완료',
    multiLangDesc: '입력된 언어 탭에 점이 켜지며 validateMultiLangValues로 필수 입력을 검증할 수 있습니다.',
    titlePreviewSuffix: ' 제목 미리보기',
    demoSuffix: ' · 쇼케이스',
    titlePreviewPlaceholder: '아래 본문을 입력하면 자동 표시됩니다',
    bodySuffix: '공지 본문',
    bodyPlaceholderPrefix: '',
    bodyPlaceholderSuffix: ' 내용을 입력하세요…',
    echoTitle: '실시간 반환값 미리보기',
  },
};

export default function AdminControlsPlayground() {
  const { locale } = useLingGoLocale();
  const c = PG_COPY[locale] ?? PG_COPY.zh_CN;
  const { startDefault, endDefault, nowDefault } = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    return {
      nowDefault: formatLocalDateTime(now),
      startDefault: formatLocalDateTime(startOfDay),
      endDefault: formatLocalDateTime(endOfDay),
    };
  }, []);

  const [singleDate, setSingleDate] = useState<string>(nowDefault);
  const [rangeStart, setRangeStart] = useState<string>(startDefault);
  const [rangeEnd, setRangeEnd] = useState<string>(endDefault);
  const [singleGroupVal, setSingleGroupVal] = useState<string>('1001');
  const [multiGroupVal, setMultiGroupVal] = useState<string[]>(['1001', '2001']);
  const [searchValue, setSearchValue] = useState<Record<string, string> | undefined>({
    playerId: '88001234',
  });
  const [multiLangVal, setMultiLangVal] = useState<MultiLangValue>({
    CN: '欢迎来到灵构 LingGO 全能力交互展厅。',
    TW: '歡迎來到靈構 LingGO 全能力互動展廳。',
    EN: 'Welcome to the LingGO interactive showcase.',
    JP: '',
    KR: '',
  });

  const langValidationError = validateMultiLangValues(
    multiLangVal,
    DEFAULT_MULTI_LANG_LIST,
    c.announcementLabel
  );

  return (
    <Stack gap="lg">
      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
        <Card withBorder radius="md" p="lg">
          <Group justify="space-between" mb="xs">
            <Title order={2}>{c.dateCardTitle}</Title>
            <Badge variant="light" color="blue">
              DatePicker / DateRangePicker
            </Badge>
          </Group>
          <Text c="dimmed" mb="md">
            {c.dateCardDesc}
          </Text>
          <Stack gap="md">
            <DatePicker
              label={c.singleDateLabel}
              value={singleDate}
              onChange={setSingleDate}
              zones={c.zones}
              sourceTimezone="Asia/Hong_Kong"
              w="100%"
            />
            <DateRangePicker
              label={c.rangeDateLabel}
              startValue={rangeStart}
              endValue={rangeEnd}
              onChange={(s, e) => {
                setRangeStart(s);
                setRangeEnd(e);
              }}
              zones={c.zones}
              sourceTimezone="Asia/Hong_Kong"
              w="100%"
            />
            <div>
              <Text size="xs" c="dimmed" mb={4}>
                {c.tipLabel}
              </Text>
              <TimezoneTip
                value={[rangeStart, rangeEnd]}
                zones={c.zones}
                sourceTimezone="Asia/Hong_Kong"
              />
            </div>
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg">
          <Group justify="space-between" mb="xs">
            <Title order={2}>{c.selectCardTitle}</Title>
            <Badge variant="light" color="blue">
              GroupedSelect / MultiTypeInput
            </Badge>
          </Group>
          <Text c="dimmed" mb="md">
            {c.selectCardDesc}
          </Text>
          <Stack gap="md">
            <GroupedSelect
              label={c.singleGroupLabel}
              placeholder={c.singleGroupPlaceholder}
              tabs={c.tabs}
              options={c.options}
              value={singleGroupVal}
              onChange={setSingleGroupVal}
              w="100%"
            />
            <GroupedSelect
              multiple
              label={c.multiGroupLabel}
              placeholder={c.multiGroupPlaceholder}
              tabs={c.tabs}
              options={c.options}
              value={multiGroupVal}
              onChange={setMultiGroupVal}
              w="100%"
            />
            <MultiTypeInput
              label={c.multiTypeLabel}
              options={c.searchTypes}
              value={searchValue}
              onChange={setSearchValue}
              w="100%"
            />
          </Stack>
        </Card>
      </SimpleGrid>

      <Card withBorder radius="md" p="lg">
        <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
          <Title order={2}>{c.multiLangTitle}</Title>
          <Badge variant="light" color={langValidationError ? 'orange' : 'teal'}>
            {langValidationError ? `${c.validationPrefix}${langValidationError}` : c.allLangsFilled}
          </Badge>
        </Group>
        <Text c="dimmed" mb="md">
          {c.multiLangDesc}
        </Text>
        <MultiLangTabs
          value={multiLangVal}
          onChange={setMultiLangVal}
          renderField={(lang, fieldValue, onFieldChange) => (
            <Stack gap="xs" pt="sm">
              <TextInput
                label={`${lang.label}${c.titlePreviewSuffix}`}
                value={fieldValue ? `${lang.code}${c.demoSuffix}` : ''}
                readOnly
                placeholder={c.titlePreviewPlaceholder}
              />
              <Textarea
                label={`${lang.label} (${lang.code}) ${c.bodySuffix}`}
                placeholder={`${c.bodyPlaceholderPrefix}${lang.label}${c.bodyPlaceholderSuffix}`}
                minRows={3}
                value={fieldValue}
                onChange={(e) => onFieldChange(e.currentTarget.value)}
              />
            </Stack>
          )}
        />
      </Card>

      <Card withBorder radius="md" p="lg">
        <Title order={2} mb="xs">
          {c.echoTitle}
        </Title>
        <Code block style={{ fontSize: 12 }}>
          {JSON.stringify(
            {
              singleDate,
              dateRange: [rangeStart, rangeEnd],
              singleGroupVal,
              multiGroupVal,
              searchValue: searchValue ?? null,
              multiLangFilled: Object.entries(multiLangVal)
                .filter(([, v]) => v.trim())
                .map(([k]) => k),
            },
            null,
            2
          )}
        </Code>
      </Card>
    </Stack>
  );
}
