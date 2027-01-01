import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { AnimationIntensity } from '../models';
import { buildNotionAuthorizeUrl } from '../integrations/notion';
import { getPulsoService } from '../services';
import { FluidEntrance } from '../animations';
import {
  GlassButton,
  GlassChip,
  GlassInput,
  GlassTimePicker,
  ObsidianBackdrop,
  ObsidianGlassCard,
  SyncStatusPill,
} from '../components';
import { ROUTES } from '../navigation';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';
import { generateId } from '../utils';

export function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    settings,
    syncStatus,
    pendingSyncCount,
    unresolvedConflicts,
    notionMappings,
    syncLogs,
    updateSettings,
    refreshAll,
    syncNow,
    loadDemoDataset,
  } = usePulsoStore();

  const { confirm, showToast } = useFeedbackStore();
  const [userName, setUserName] = useState(settings.userName);
  const [proxyUrl, setProxyUrl] = useState(settings.oauthProxyUrl);
  const [summaryTime, setSummaryTime] = useState(settings.dailySummary.time);
  const [connectingNotion, setConnectingNotion] = useState(false);

  // Sincroniza los campos locales cuando termina bootstrap() o al restaurar copia JSON
  useEffect(() => {
    setUserName(settings.userName);
    setProxyUrl(settings.oauthProxyUrl);
    setSummaryTime(settings.dailySummary.time);
  }, [settings.userName, settings.oauthProxyUrl, settings.dailySummary.time]);

  const handleSaveProfile = async () => {
    await updateSettings({
      userName: userName.trim() || 'Manuel',
      oauthProxyUrl: proxyUrl.trim() || settings.oauthProxyUrl,
      dailySummary: {
        ...settings.dailySummary,
        time: /^\d{2}:\d{2}$/.test(summaryTime.trim())
          ? summaryTime.trim()
          : settings.dailySummary.time,
      },
    });
    showToast('Preferencias locales guardadas', 'success');
  };

  const handleConnectNotionOAuth = async () => {
    const clientId = process.env.EXPO_PUBLIC_NOTION_CLIENT_ID ?? '';
    const cleanProxy = (proxyUrl.trim() || settings.oauthProxyUrl).replace(/\/+$/, '');
    // Notion OAuth exige redirect_uri HTTPS; nuestro proxy en Debian redirige luego a pulso://auth/notion
    const redirectUri =
      process.env.EXPO_PUBLIC_NOTION_REDIRECT_URI ||
      `${cleanProxy}/oauth/notion/callback`;
    const appReturnUrl = Linking.createURL('auth/notion');

    if (!clientId) {
      showToast(
        'Configura EXPO_PUBLIC_NOTION_CLIENT_ID en .env y el proxy OAuth en Debian 13.',
        'warning'
      );
      return;
    }

    setConnectingNotion(true);
    try {
      const state = generateId('oauth');
      const authUrl = buildNotionAuthorizeUrl({
        clientId,
        redirectUri,
        state,
      });

      const result = await WebBrowser.openAuthSessionAsync(authUrl, appReturnUrl);
      if (result.type !== 'success' || !result.url) {
        return;
      }

      const parsed = Linking.parse(result.url);
      const code =
        typeof parsed.queryParams?.code === 'string'
          ? parsed.queryParams.code
          : null;
      const returnedState =
        typeof parsed.queryParams?.state === 'string'
          ? parsed.queryParams.state
          : null;

      if (!code || returnedState !== state) {
        throw new Error('Respuesta OAuth inválida o estado CSRF no coincidente.');
      }

      const service = await getPulsoService();
      const session = await service.notion.exchangeOAuthCode({
        code,
        redirectUri,
        proxyBaseUrl: proxyUrl.trim() || settings.oauthProxyUrl,
      });

      await updateSettings({
        notionConnected: true,
        notionWorkspaceName: session.workspaceName,
        notionWorkspaceId: session.workspaceId,
      });

      showToast(
        `Notion conectado al workspace "${session.workspaceName}"`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo completar OAuth.',
        'error'
      );
    } finally {
      setConnectingNotion(false);
    }
  };

  const handleDisconnectNotion = async () => {
    const service = await getPulsoService();
    await service.notion.disconnect();
    await updateSettings({
      notionConnected: false,
      notionWorkspaceName: null,
      notionWorkspaceId: null,
    });
  };

  const handleExportBackup = async () => {
    try {
      const service = await getPulsoService();
      const json = await service.exportBackupJson();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pulso-backup-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Copia de seguridad JSON descargada', 'success');
        return;
      }

      const backupFile = new File(Paths.document, `pulso-backup-${Date.now()}.json`);
      backupFile.write(json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(backupFile.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Exportar copia de seguridad de PULSO',
        });
      } else {
        showToast('Copia de seguridad guardada localmente', 'success');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo crear la copia de seguridad.',
        'error'
      );
    }
  };

  const applyBackupRestore = (rawJson: string) => {
    confirm({
      title: 'Restaurar copia de seguridad',
      message:
        'Se importarán categorías, clientes, actividades y configuración desde el archivo JSON seleccionado. ¿Deseas continuar?',
      confirmLabel: 'Restaurar',
      onConfirm: async () => {
        try {
          const service = await getPulsoService();
          const res = await service.restoreBackupJson(rawJson);
          await refreshAll();
          showToast(
            `Copia restaurada (${res.restoredActivities} actividades)`,
            'success'
          );
        } catch (err) {
          showToast(
            err instanceof Error
              ? err.message
              : 'El archivo JSON de respaldo no es válido.',
            'error'
          );
        }
      },
    });
  };

  const handleImportBackup = async () => {
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json,.json';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const text = await file.text();
          applyBackupRestore(text);
        };
        input.click();
        return;
      }

      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      const pickedFile = new File(result.assets[0].uri);
      const rawJson = await pickedFile.text();
      applyBackupRestore(rawJson);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'No se pudo leer el archivo de respaldo.',
        'error'
      );
    }
  };

  const handleLoadDemo = () => {
    confirm({
      title: 'Cargar datos de demostración',
      message:
        'Se agregarán 6 actividades y 1 cliente claramente etiquetados como "[Demo]" para probar recordatorios, calendario y filtros.',
      confirmLabel: 'Cargar demo',
      onConfirm: async () => {
        await loadDemoDataset();
        showToast('Datos de demostración cargados', 'success');
      },
    });
  };

  const setIntensity = (animationIntensity: AnimationIntensity) => {
    void updateSettings({ animationIntensity });
  };

  const handleTestNotification = async () => {
    try {
      const service = await getPulsoService();
      const { scheduledTotal } = await service.reminders.scheduleTestNotification(5);
      showToast(
        `Alerta de prueba en 5 s (${scheduledTotal} programadas en iOS). Puedes bloquear la pantalla.`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'No se pudo programar la notificación de prueba.',
        'error'
      );
    }
  };

  return (
    <ObsidianBackdrop>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 128,
          },
        ]}
      >
        <Text style={styles.title}>Configuración</Text>
        <Text style={styles.subtitle}>
          Offline-first · Obsidian Glass · Sincronización Notion
        </Text>

        {/* Perfil y Resumen Diario */}
        <FluidEntrance index={0} distance={12}>
          <ObsidianGlassCard variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Perfil y resumen diario</Text>
          <GlassInput
            label="Tu nombre (para el saludo diario)"
            value={userName}
            onChangeText={setUserName}
            containerStyle={styles.field}
          />
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.rowLabel}>Notificación de resumen diario</Text>
              <Text style={styles.rowHint}>
                Recibe cada mañana el desglose local de tus pendientes sin conexión.
              </Text>
            </View>
            <Switch
              value={settings.dailySummary.enabled}
              onValueChange={(enabled) =>
                void updateSettings({
                  dailySummary: { ...settings.dailySummary, enabled },
                })
              }
              trackColor={{ false: '#2A2538', true: theme.semantic.accent.primary }}
              thumbColor="#F5F3FA"
            />
          </View>
          <GlassTimePicker
            label="Hora del resumen diario"
            value={summaryTime}
            onChange={setSummaryTime}
          />
          <View style={styles.actionStack}>
            <GlassButton
              label="Guardar preferencias"
              variant="secondary"
              icon="save-outline"
              compact
              onPress={() => {
                void handleSaveProfile();
              }}
            />
            <GlassButton
              label="Probar notificación local (5 s)"
              variant="ghost"
              icon="notifications-outline"
              compact
              onPress={() => {
                void handleTestNotification();
              }}
            />
          </View>
          </ObsidianGlassCard>
        </FluidEntrance>

        {/* Preferencias Visuales y Accesibilidad */}
        <FluidEntrance index={1} distance={12}>
          <ObsidianGlassCard variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Experiencia visual y movimiento</Text>
          <Text style={styles.fieldLabel}>Intensidad de animaciones</Text>
          <View style={styles.chipRow}>
            <GlassChip
              label="Completa"
              selected={settings.animationIntensity === 'full'}
              onPress={() => setIntensity('full')}
            />
            <GlassChip
              label="Sutil"
              selected={settings.animationIntensity === 'subtle'}
              onPress={() => setIntensity('subtle')}
            />
            <GlassChip
              label="Reducida"
              selected={settings.animationIntensity === 'reduced'}
              onPress={() => setIntensity('reduced')}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.rowLabel}>Efecto Liquid Glass (Blur nativo)</Text>
              <Text style={styles.rowHint}>
                Translucidez de cristal oscuro en tarjetas y barra inferior.
              </Text>
            </View>
            <Switch
              value={settings.glassBlurEnabled}
              onValueChange={(glassBlurEnabled) =>
                void updateSettings({ glassBlurEnabled })
              }
              trackColor={{ false: '#2A2538', true: theme.semantic.accent.primary }}
              thumbColor="#F5F3FA"
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.rowLabel}>Respuesta háptica iOS</Text>
              <Text style={styles.rowHint}>
                Confirmación táctil sutil al completar tareas y cambiar filtros.
              </Text>
            </View>
            <Switch
              value={settings.hapticsEnabled}
              onValueChange={(hapticsEnabled) =>
                void updateSettings({ hapticsEnabled })
              }
              trackColor={{ false: '#2A2538', true: theme.semantic.accent.primary }}
              thumbColor="#F5F3FA"
            />
          </View>
          </ObsidianGlassCard>
        </FluidEntrance>

        {/* Integración Notion */}
        <FluidEntrance index={2} distance={12}>
          <ObsidianGlassCard variant="elevated" active={settings.notionConnected} style={styles.card}>
          <View style={styles.notionHeader}>
            <Text style={styles.sectionTitle}>Integración con Notion</Text>
            <SyncStatusPill
              status={syncStatus}
              pendingCount={pendingSyncCount}
              conflictCount={unresolvedConflicts.length}
              onPress={() => void syncNow()}
            />
          </View>

          <Text style={styles.rowHint}>
            {settings.notionConnected
              ? `Conectado a ${settings.notionWorkspaceName ?? 'Notion'} · ${notionMappings.length} páginas vinculadas.`
              : 'Conecta mediante OAuth seguro a través de tu servidor intermediario en Debian 13. La app funciona 100% offline aunque el servidor esté apagado.'}
          </Text>

          <GlassInput
            label="URL servidor OAuth intermediario (Debian 13)"
            value={proxyUrl}
            onChangeText={setProxyUrl}
            autoCapitalize="none"
            placeholder="https://pulso-oauth.tu-dominio.com"
            containerStyle={styles.fieldTop}
          />

          <View style={styles.actionStack}>
            {!settings.notionConnected ? (
              <GlassButton
                label="Conectar Notion (OAuth seguro)"
                icon="link-outline"
                loading={connectingNotion}
                onPress={() => {
                  void handleConnectNotionOAuth();
                }}
              />
            ) : (
              <>
                <GlassButton
                  label="Sincronizar ahora"
                  icon="sync-outline"
                  onPress={() => {
                    void syncNow();
                  }}
                />
                <GlassButton
                  label="Importar páginas y bloques"
                  variant="secondary"
                  icon="download-outline"
                  onPress={() => router.push(ROUTES.NOTION_IMPORT)}
                />
                <GlassButton
                  label="Desconectar Notion"
                  variant="danger"
                  compact
                  onPress={() => {
                    void handleDisconnectNotion();
                  }}
                />
              </>
            )}

            {unresolvedConflicts.length > 0 ? (
              <GlassButton
                label={`Resolver ${unresolvedConflicts.length} conflicto(s)`}
                variant="secondary"
                icon="git-compare-outline"
                onPress={() => router.push(ROUTES.CONFLICT_RESOLVER)}
              />
            ) : null}
          </View>

          {syncLogs.length > 0 ? (
            <View style={styles.logsBox}>
              <Text style={styles.logsTitle}>Actividad reciente de sincronización</Text>
              {syncLogs.slice(0, 4).map((log) => (
                <Text key={log.id} style={styles.logItem} numberOfLines={2}>
                  [{log.level.toUpperCase()}] {log.message}
                  {log.details ? ` — ${log.details}` : ''}
                </Text>
              ))}
            </View>
          ) : null}
          </ObsidianGlassCard>
        </FluidEntrance>

        {/* Organización y Respaldos */}
        <FluidEntrance index={3} distance={12}>
          <ObsidianGlassCard variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Organización y copias de seguridad</Text>

          <Pressable
            onPress={() => router.push(ROUTES.CATEGORY_MANAGER)}
            style={styles.menuRow}
          >
            <Ionicons
              name="grid-outline"
              size={20}
              color={theme.semantic.accent.highlight}
            />
            <View style={styles.menuCopy}>
              <Text style={styles.rowLabel}>Gestionar categorías</Text>
              <Text style={styles.rowHint}>
                Crear, editar, eliminar y reorganizar tus categorías.
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.semantic.text.muted}
            />
          </Pressable>

          <Pressable
            onPress={() => router.push(ROUTES.DAILY_SUMMARY)}
            style={[styles.menuRow, styles.menuBorder]}
          >
            <Ionicons
              name="stats-chart-outline"
              size={20}
              color={theme.semantic.accent.highlight}
            />
            <View style={styles.menuCopy}>
              <Text style={styles.rowLabel}>Resumen diario y semanal</Text>
              <Text style={styles.rowHint}>
                Métricas locales, desglose por categoría y vista previa de alertas.
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.semantic.text.muted}
            />
          </Pressable>

          <View style={styles.backupActions}>
            <GlassButton
              label="Exportar copia JSON"
              variant="secondary"
              icon="cloud-download-outline"
              compact
              onPress={() => {
                void handleExportBackup();
              }}
            />
            <GlassButton
              label="Restaurar copia JSON"
              variant="secondary"
              icon="cloud-upload-outline"
              compact
              onPress={() => {
                void handleImportBackup();
              }}
            />
            <GlassButton
              label="Cargar datos de demostración"
              variant="ghost"
              icon="flask-outline"
              compact
              onPress={handleLoadDemo}
            />
          </View>
          </ObsidianGlassCard>
        </FluidEntrance>
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  title: {
    ...theme.semantic.typography.title1,
    color: theme.semantic.text.primary,
  },
  subtitle: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
    marginBottom: 16,
  },
  card: {
    marginBottom: 14,
  },
  sectionTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
    marginBottom: 10,
  },
  field: {
    marginBottom: 12,
  },
  fieldTop: {
    marginTop: 12,
    marginBottom: 12,
  },
  fieldLabel: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  switchCopy: {
    flex: 1,
  },
  rowLabel: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  rowHint: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  notionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  actionStack: {
    gap: 10,
  },
  logsBox: {
    marginTop: 14,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(9, 9, 13, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.12)',
  },
  logsTitle: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.accent,
    marginBottom: 6,
  },
  logItem: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 4,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  menuBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 167, 255, 0.10)',
  },
  menuCopy: {
    flex: 1,
  },
  backupActions: {
    gap: 10,
    marginTop: 12,
  },
});
