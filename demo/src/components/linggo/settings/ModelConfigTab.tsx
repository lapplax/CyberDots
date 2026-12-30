'use client';

import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import {
  LgAlert as Alert,
  LgButton as Button,
  LgPasswordInput as PasswordInput,
  LgSelect as Select,
  LgSwitch as Switch,
  LgTextInput as TextInput,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { useLingGoUiT } from '../i18n-bridge';
import type { ModelConfigState } from './useModelConfig';

export function ModelConfigTab({
  state,
  activeAccentColor,
}: {
  state: ModelConfigState;
  activeAccentColor: 'blue' | 'teal' | 'yellow';
}) {
  const { t } = useLingGoUiT();
  const {
    configAdminView,
    configLoading,
    configSaving,
    configTesting,
    configBaseUrl,
    setConfigBaseUrl,
    configApiKey,
    setConfigApiKey,
    configModel,
    setConfigModel,
    configVisionEnabled,
    setConfigVisionEnabled,
    gatewayManagedByDeployment,
    configError,
    configSavedNotice,
    configTestResult,
    approvedConnections,
    selectedConnectionId,
    setSelectedConnectionId,
    handleTestConfig,
    handleSaveConfig,
  } = state;

  return (
    <div className="flex flex-col gap-3">
      {configLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-neutral-500 dark:text-neutral-400">
          <Sparkles className="h-4 w-4 animate-pulse text-[var(--cyberdots-skel-accent)]" />
          <span>{t('settings.loadingConfig', '正在读取当前配置…')}</span>
        </div>
      ) : (
        <>
          {configError && (
            <Alert color="red" icon={<AlertTriangle className="h-4 w-4" />}>
              <span className="text-xs">{configError}</span>
            </Alert>
          )}
          {configSavedNotice && (
            <Alert color="teal" icon={<CheckCircle2 className="h-4 w-4" />}>
              <span className="text-xs">{configSavedNotice}</span>
            </Alert>
          )}
          {configTestResult && (
            <Alert
              color={configTestResult.ok ? 'teal' : 'red'}
              icon={
                configTestResult.ok ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )
              }
            >
              <span className="text-xs">{configTestResult.message}</span>
            </Alert>
          )}

          {approvedConnections ? (
            <>
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--cyberdots-text,#171716)]">
                  {t('settings.gatewayConnLabel', '已批准网关连接')} <span className="text-red-500">*</span>
                </div>
                <div className="text-[11px] text-[var(--cyberdots-text-muted,#73736e)]">
                  {t('settings.gatewayConnDesc', '生产模式仅允许选择当前工作区已授权的连接，密钥由服务端托管')}
                </div>
                <Select
                  className="w-full"
                  value={selectedConnectionId}
                  onChange={(nextConnId) => {
                    setSelectedConnectionId(nextConnId);
                    const conn = approvedConnections.find((c) => c.id === nextConnId);
                    if (conn && !conn.allowedModels.includes(configModel)) {
                      setConfigModel(conn.allowedModels[0] || '');
                    }
                  }}
                  data={approvedConnections.map((c) => ({
                    value: c.id,
                    label: c.label,
                  }))}
                />
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--cyberdots-text,#171716)]">
                  {t('settings.managedModelLabel', '默认模型名称')} <span className="text-red-500">*</span>
                </div>
                <div className="text-[11px] text-[var(--cyberdots-text-muted,#73736e)]">
                  {t('settings.managedModelDesc', '仅可从该连接授权的模型白名单中选择')}
                </div>
                <Select
                  className="w-full"
                  value={configModel}
                  onChange={setConfigModel}
                  data={(
                    approvedConnections.find((c) => c.id === selectedConnectionId)
                      ?.allowedModels ?? (configModel ? [configModel] : [])
                  ).map((m) => ({ value: m, label: m }))}
                />
              </div>
            </>
          ) : (
            <>
              <TextInput
                label="API Base URL"
                description={
                  gatewayManagedByDeployment
                    ? t('settings.baseUrlDescManaged', '由部署配置管理，后台只读')
                    : t('settings.baseUrlDesc', '兼容 OpenAI /v1/responses 的网关地址')
                }
                readOnly={gatewayManagedByDeployment}
                placeholder="https://ai.example.com/v1"
                required
                value={configBaseUrl}
                onChange={setConfigBaseUrl}
                wrapInput={(children) => (
                  <div className="relative">
                    {children}
                    <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                  </div>
                )}
              />

              <PasswordInput
                label="API Key"
                disabled={gatewayManagedByDeployment}
                description={
                  gatewayManagedByDeployment
                    ? t('settings.apiKeyDescManaged', '由部署 Secret 注入，后台不可修改')
                    : configAdminView?.hasApiKey
                      ? t('settings.apiKeyDescSaved', '当前已配置（{masked}），留空则保留原密钥', {
                          masked: configAdminView.apiKeyMasked ?? '***',
                        })
                      : t('settings.apiKeyDescEmpty', '将私有保存于数据库，不会暴露给前台')
                }
                placeholder={
                  configAdminView?.hasApiKey
                    ? t('settings.apiKeyPlaceholderSaved', '留空保持原有 API Key 不变')
                    : t('settings.apiKeyPlaceholderEmpty', '请输入 API Key')
                }
                value={configApiKey}
                onChange={setConfigApiKey}
                wrapInput={(children) => (
                  <div className="relative">
                    {children}
                    <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                  </div>
                )}
              />

              <TextInput
                label={t('settings.modelLabel', '默认模型名称')}
                description={t('settings.modelDesc', '需支持 /v1/responses 与 Tool Calling')}
                placeholder={t('settings.modelPlaceholder', '例如 deepseek-v4.1-flash / gpt-5 / claude-sonnet-4-5')}
                required
                value={configModel}
                onChange={setConfigModel}
                wrapInput={(children) => (
                  <div className="relative">
                    {children}
                    <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                  </div>
                )}
              />
            </>
          )}

          <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3">
            <LingGoDotPerimeterOverlay radius={12} hoverOnly />
            <Switch
              label={t('settings.visionLabel', '启用多模态识图')}
              description={t('settings.visionDesc', '开启后可直接理解对话中上传或粘贴的截图与图片')}
              checked={configVisionEnabled}
              onChange={setConfigVisionEnabled}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="relative inline-flex">
              <Button
                variant="default"
                loading={configTesting}
                disabled={
                  configSaving ||
                  !configModel.trim() ||
                  (approvedConnections
                    ? !selectedConnectionId
                    : !configBaseUrl.trim())
                }
                onClick={() => void handleTestConfig()}
              >
                {t('settings.testConn', '测试连通性')}
              </Button>
              <LingGoDotPerimeterOverlay
                radius={6}
                hoverOnly
                disabled={
                  configSaving ||
                  !configModel.trim() ||
                  (approvedConnections
                    ? !selectedConnectionId
                    : !configBaseUrl.trim())
                }
              />
            </span>
            <span className="relative inline-flex">
              <Button
                color={activeAccentColor}
                loading={configSaving}
                disabled={
                  configTesting ||
                  !configModel.trim() ||
                  (approvedConnections
                    ? !selectedConnectionId
                    : !configBaseUrl.trim() ||
                      (!configAdminView?.hasApiKey && !configApiKey.trim()))
                }
                onClick={() => void handleSaveConfig()}
              >
                {t('settings.saveApply', '保存并生效')}
              </Button>
              <LingGoDotPerimeterOverlay
                radius={6}
                hoverOnly
                disabled={
                  configTesting ||
                  !configModel.trim() ||
                  (approvedConnections
                    ? !selectedConnectionId
                    : !configBaseUrl.trim() ||
                      (!configAdminView?.hasApiKey && !configApiKey.trim()))
                }
              />
            </span>
          </div>
        </>
      )}
    </div>
  );
}
