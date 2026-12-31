'use client';

import { useCallback, useEffect, useState } from 'react';
import { translateLingGoUi } from '../i18n-bridge';
import type { AgentConfigAdminView, AgentConfigStatus } from '../types';

export function useModelConfig({
  opened,
  baseApi,
  activeSiteId,
  onConfigSaved,
}: {
  opened: boolean;
  baseApi: string;
  activeSiteId: number;
  onConfigSaved: (status: AgentConfigStatus) => void;
}) {
  const [configAdminView, setConfigAdminView] = useState<AgentConfigAdminView | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [configTesting, setConfigTesting] = useState(false);
  const [configBaseUrl, setConfigBaseUrl] = useState('');
  const [configApiKey, setConfigApiKey] = useState('');
  const [configModel, setConfigModel] = useState('');
  const [configVisionEnabled, setConfigVisionEnabled] = useState(true);
  const [gatewayManagedByDeployment, setGatewayManagedByDeployment] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSavedNotice, setConfigSavedNotice] = useState<string | null>(null);
  const [configTestResult, setConfigTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [configVersion, setConfigVersion] = useState<number | undefined>(undefined);
  const [approvedConnections, setApprovedConnections] = useState<
    Array<{ id: string; label: string; allowedModels: string[] }> | null
  >(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState('');

  const loadConfig = useCallback(async () => {
    setConfigError(null);
    setConfigTestResult(null);
    setConfigSavedNotice(null);
    setConfigApiKey('');
    setConfigLoading(true);
    try {
      const res = await fetch(`${baseApi}/config?siteId=${activeSiteId}`, { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        version?: number;
        config?:
          | (AgentConfigAdminView & { connectionId?: string })
          | { connectionId?: string; model?: string; visionEnabled?: boolean }
          | null;
        approvedConnections?: Array<{ id: string; label: string; allowedModels: string[] }>;
        gatewayManagedByDeployment?: boolean;
        message?: string;
      };
      if (!res.ok || !json.ok) {
        setConfigError(json.message || translateLingGoUi('settings.errLoadConfig', '加载 AI 配置失败'));
        return;
      }

      setConfigVersion(typeof json.version === 'number' ? json.version : undefined);

      if (Array.isArray(json.approvedConnections)) {
        setApprovedConnections(json.approvedConnections);
        const connId =
          json.config?.connectionId || json.approvedConnections[0]?.id || '';
        const matchedConn = json.approvedConnections.find((c) => c.id === connId);
        const nextModel =
          json.config?.model || matchedConn?.allowedModels[0] || '';
        const nextVision = json.config?.visionEnabled ?? false;
        setSelectedConnectionId(connId);
        setConfigModel(nextModel);
        setConfigVisionEnabled(nextVision);
        setGatewayManagedByDeployment(true);
        setConfigAdminView({
          configured: Boolean(connId && nextModel),
          missing: connId && nextModel ? [] : ['model'],
          apiBaseUrl: matchedConn?.label ?? '',
          hasApiKey: true,
          apiKeyMasked: translateLingGoUi('settings.managedKey', '受控连接密钥'),
          model: nextModel,
          visionEnabled: nextVision,
          source: json.config ? 'database' : 'none',
        });
        return;
      }

      if (!json.config) {
        setConfigError(json.message || translateLingGoUi('settings.errLoadConfig', '加载 AI 配置失败'));
        return;
      }
      setApprovedConnections(null);
      const legacyConfig = json.config as AgentConfigAdminView;
      setGatewayManagedByDeployment(Boolean(json.gatewayManagedByDeployment));
      setConfigAdminView(legacyConfig);
      setConfigBaseUrl(legacyConfig.apiBaseUrl || '');
      setConfigModel(legacyConfig.model || '');
      setConfigVisionEnabled(legacyConfig.visionEnabled);
    } catch {
      setConfigError(translateLingGoUi('settings.errLoadConfigNet', '网络请求失败，无法加载 AI 配置。'));
    } finally {
      setConfigLoading(false);
    }
  }, [baseApi, activeSiteId]);

  useEffect(() => {
    if (!opened) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadConfig();
    });
    return () => {
      cancelled = true;
    };
  }, [opened, loadConfig]);

  const handleTestConfig = useCallback(async () => {
    setConfigTesting(true);
    setConfigError(null);
    setConfigTestResult(null);
    try {
      const bodyPayload = approvedConnections
        ? {
            connectionId: selectedConnectionId,
            model: configModel.trim(),
          }
        : {
            ...(!gatewayManagedByDeployment ? { apiBaseUrl: configBaseUrl.trim() } : {}),
            ...(!gatewayManagedByDeployment && configApiKey.trim()
              ? { apiKey: configApiKey.trim() }
              : {}),
            model: configModel.trim(),
          };
      const res = await fetch(`${baseApi}/config?siteId=${activeSiteId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      setConfigTestResult({
        ok: Boolean(res.ok && json.ok),
        message:
          json.message ||
          (res.ok && json.ok
            ? translateLingGoUi('settings.connOk', '连接成功')
            : translateLingGoUi('settings.connFail', '连接失败')),
      });
    } catch {
      setConfigTestResult({
        ok: false,
        message: translateLingGoUi('settings.connNetFail', '网络请求失败，未能完成连通性测试。'),
      });
    } finally {
      setConfigTesting(false);
    }
  }, [
    approvedConnections,
    selectedConnectionId,
    configModel,
    gatewayManagedByDeployment,
    configBaseUrl,
    configApiKey,
    baseApi,
    activeSiteId,
  ]);

  const handleSaveConfig = useCallback(async () => {
    setConfigSaving(true);
    setConfigError(null);
    setConfigSavedNotice(null);
    try {
      const bodyPayload = approvedConnections
        ? {
            connectionId: selectedConnectionId,
            model: configModel.trim(),
            visionEnabled: configVisionEnabled,
            ...(configVersion !== undefined ? { version: configVersion } : {}),
          }
        : {
            ...(!gatewayManagedByDeployment ? { apiBaseUrl: configBaseUrl.trim() } : {}),
            ...(!gatewayManagedByDeployment && configApiKey.trim()
              ? { apiKey: configApiKey.trim() }
              : {}),
            model: configModel.trim(),
            visionEnabled: configVisionEnabled,
          };
      const res = await fetch(`${baseApi}/config?siteId=${activeSiteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        version?: number;
        config?: (AgentConfigAdminView & { connectionId?: string }) | null;
        message?: string;
      };
      if (!res.ok || !json.ok || !json.config) {
        setConfigError(json.message || translateLingGoUi('settings.errSaveConfig', '保存模型配置失败'));
        return;
      }
      if (typeof json.version === 'number') {
        setConfigVersion(json.version);
      }
      if (approvedConnections) {
        const nextView: AgentConfigAdminView = {
          configured: Boolean(selectedConnectionId && configModel.trim()),
          missing: selectedConnectionId && configModel.trim() ? [] : ['model'],
          apiBaseUrl:
            approvedConnections.find((c) => c.id === selectedConnectionId)?.label ?? '',
          hasApiKey: true,
          apiKeyMasked: translateLingGoUi('settings.managedKey', '受控连接密钥'),
          model: configModel.trim(),
          visionEnabled: configVisionEnabled,
          source: 'database',
        };
        setConfigAdminView(nextView);
        onConfigSaved({
          configured: nextView.configured,
          missing: nextView.missing,
          model: nextView.model || null,
          visionEnabled: nextView.visionEnabled,
          source: 'database',
        });
      } else {
        const legacySaved = json.config as AgentConfigAdminView;
        setConfigAdminView(legacySaved);
        onConfigSaved({
          configured: legacySaved.configured,
          missing: legacySaved.missing,
          model: legacySaved.model || null,
          visionEnabled: legacySaved.visionEnabled,
          source: legacySaved.source,
        });
      }
      setConfigApiKey('');
      setConfigSavedNotice(translateLingGoUi('settings.savedNotice', '配置已保存并立即生效。'));
    } catch {
      setConfigError(translateLingGoUi('settings.errSaveConfigNet', '网络请求失败，无法保存配置。'));
    } finally {
      setConfigSaving(false);
    }
  }, [
    approvedConnections,
    selectedConnectionId,
    configModel,
    configVisionEnabled,
    configVersion,
    gatewayManagedByDeployment,
    configBaseUrl,
    configApiKey,
    baseApi,
    activeSiteId,
    onConfigSaved,
  ]);

  return {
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
  };
}

export type ModelConfigState = ReturnType<typeof useModelConfig>;
