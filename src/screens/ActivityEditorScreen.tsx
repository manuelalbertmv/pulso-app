import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  ACTIVITY_PRIORITY_LABELS,
  ACTIVITY_STATUS_LABELS,
  ActivityPriority,
  ActivityStatus,
  DEFAULT_REMINDER_CONFIG,
} from '../models';
import {
  GlassButton,
  GlassChip,
  GlassDatePicker,
  GlassInput,
  GlassTimePicker,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';
import { toLocalDateIso } from '../utils';

const PRIORITIES: ActivityPriority[] = ['low', 'normal', 'high', 'urgent'];
const STATUSES: ActivityStatus[] = [
  'pending',
  'in_progress',
  'postponed',
  'completed',
  'cancelled',
];
const INTERVAL_PRESETS = [
  { minutes: 15, label: 'Cada 15 m' },
  { minutes: 30, label: 'Cada 30 m' },
  { minutes: 60, label: 'Cada 1 h' },
  { minutes: 120, label: 'Cada 2 h' },
  { minutes: 180, label: 'Cada 3 h' },
  { minutes: 240, label: 'Cada 4 h' },
  { minutes: 360, label: 'Cada 6 h' },
];
const DAYS = [
  { day: 1, label: 'L' },
  { day: 2, label: 'M' },
  { day: 3, label: 'X' },
  { day: 4, label: 'J' },
  { day: 5, label: 'V' },
  { day: 6, label: 'S' },
  { day: 0, label: 'D' },
];

export function ActivityEditorScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    id?: string;
    categoryId?: string;
    clientId?: string;
    dueDate?: string;
  }>();

  const {
    activities,
    categories,
    clients,
    settings,
    createActivity,
    updateActivity,
    deleteActivity,
  } = usePulsoStore();
  const { confirm, showToast } = useFeedbackStore();

  const editing = useMemo(
    () => (params.id ? activities.find((a) => a.id === params.id) ?? null : null),
    [activities, params.id]
  );

  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [categoryId, setCategoryId] = useState(
    editing?.categoryId ?? params.categoryId ?? categories[0]?.id ?? 'cat-otros'
  );
  const [clientId, setClientId] = useState<string | null>(
    editing?.clientId ?? params.clientId ?? null
  );
  const [projectName, setProjectName] = useState(editing?.projectName ?? '');
  const [priority, setPriority] = useState<ActivityPriority>(
    editing?.priority ?? 'normal'
  );
  const [status, setStatus] = useState<ActivityStatus>(
    editing?.status ?? 'pending'
  );
  const [dueDate, setDueDate] = useState(
    editing?.dueDate ?? params.dueDate ?? toLocalDateIso()
  );
  const [scheduledTime, setScheduledTime] = useState(
    editing?.scheduledTime ?? ''
  );

  // Configuración individual de recordatorios persistentes
  const [reminderEnabled, setReminderEnabled] = useState(
    editing?.reminderConfig.enabled ?? false
  );
  const [startTime, setStartTime] = useState(
    editing?.reminderConfig.startTime ?? settings.defaultReminderStartTime
  );
  const [endTime, setEndTime] = useState(
    editing?.reminderConfig.endTime ?? settings.defaultReminderEndTime
  );
  const [intervalMinutes, setIntervalMinutes] = useState(
    editing?.reminderConfig.intervalMinutes ??
      settings.defaultReminderIntervalMinutes
  );
  const [repeatDays, setRepeatDays] = useState<number[]>(
    editing?.reminderConfig.repeatDays ?? DEFAULT_REMINDER_CONFIG.repeatDays
  );

  const [saving, setSaving] = useState(false);

  // Hidrata el editor si la actividad termina de cargarse tras apertura en frío desde una notificación
  useEffect(() => {
    if (!editing) return;
    setTitle(editing.title);
    setDescription(editing.description);
    setCategoryId(editing.categoryId);
    setClientId(editing.clientId);
    setProjectName(editing.projectName ?? '');
    setPriority(editing.priority);
    setStatus(editing.status);
    setDueDate(editing.dueDate ?? '');
    setScheduledTime(editing.scheduledTime ?? '');
    setReminderEnabled(editing.reminderConfig.enabled);
    setStartTime(editing.reminderConfig.startTime);
    setEndTime(editing.reminderConfig.endTime);
    setIntervalMinutes(editing.reminderConfig.intervalMinutes);
    setRepeatDays(editing.reminderConfig.repeatDays);
  }, [editing?.id]);

  const toggleDay = (day: number) => {
    setRepeatDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day]
    );
  };

  const handleSave = async () => {
    if (!title.trim()) {
      showToast('Escribe un título para la actividad.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        categoryId,
        clientId,
        projectName: projectName.trim() || null,
        priority,
        status,
        dueDate: dueDate.trim() || null,
        scheduledTime: scheduledTime.trim() || null,
        reminderConfig: {
          enabled: reminderEnabled,
          startTime: /^\d{2}:\d{2}$/.test(startTime.trim())
            ? startTime.trim()
            : '08:00',
          endTime: /^\d{2}:\d{2}$/.test(endTime.trim())
            ? endTime.trim()
            : '20:00',
          intervalMinutes,
          repeatDays,
        },
      };

      if (editing) {
        await updateActivity(editing.id, payload);
        showToast('Actividad actualizada', 'success');
      } else {
        await createActivity(payload);
        showToast('Actividad creada', 'success');
      }
      router.back();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo guardar la actividad.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editing) return;
    confirm({
      title: 'Eliminar actividad',
      message: `¿Confirmas eliminar "${editing.title}"? Se cancelarán todos sus recordatorios locales pendientes.`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        await deleteActivity(editing.id);
        showToast('Actividad eliminada', 'info');
        router.back();
      },
    });
  };

  return (
    <ObsidianBackdrop showAmbientAura={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 36,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.closeBtn}
          >
            <Ionicons
              name="close"
              size={22}
              color={theme.semantic.text.primary}
            />
          </Pressable>
          <Text style={styles.topTitle}>
            {editing ? 'Editar actividad' : 'Nueva actividad'}
          </Text>
          <View style={styles.topSpacer} />
        </View>

        <ObsidianGlassCard variant="default" style={styles.card}>
          <GlassInput
            label="Título *"
            value={title}
            onChangeText={setTitle}
            placeholder="Ej. Revisar proyecto de cliente"
            containerStyle={styles.field}
          />
          <GlassInput
            label="Descripción"
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder="Detalles, contexto o pasos clave..."
            containerStyle={styles.field}
          />
          <GlassInput
            label="Proyecto relacionado (opcional)"
            value={projectName}
            onChangeText={setProjectName}
            placeholder="Ej. Lanzamiento Q2"
          />
        </ObsidianGlassCard>

        {/* Categoría */}
        <ObsidianGlassCard variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Categoría</Text>
          <View style={styles.wrapRow}>
            {categories.map((cat) => (
              <GlassChip
                key={cat.id}
                label={cat.name}
                color={cat.color}
                selected={categoryId === cat.id}
                onPress={() => setCategoryId(cat.id)}
              />
            ))}
          </View>

          {clients.length > 0 ? (
            <>
              <Text style={[styles.sectionTitle, styles.mt]}>
                Cliente relacionado (opcional)
              </Text>
              <View style={styles.wrapRow}>
                <GlassChip
                  label="Ninguno"
                  selected={!clientId}
                  onPress={() => setClientId(null)}
                />
                {clients.map((cli) => (
                  <GlassChip
                    key={cli.id}
                    label={cli.name}
                    selected={clientId === cli.id}
                    onPress={() => setClientId(cli.id)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </ObsidianGlassCard>

        {/* Prioridad, Estado y Fecha */}
        <ObsidianGlassCard variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Prioridad</Text>
          <View style={styles.wrapRow}>
            {PRIORITIES.map((p) => (
              <GlassChip
                key={p}
                label={ACTIVITY_PRIORITY_LABELS[p]}
                color={theme.semantic.priority[p]}
                selected={priority === p}
                onPress={() => setPriority(p)}
              />
            ))}
          </View>

          {editing ? (
            <>
              <Text style={[styles.sectionTitle, styles.mt]}>Estado</Text>
              <View style={styles.wrapRow}>
                {STATUSES.map((st) => (
                  <GlassChip
                    key={st}
                    label={ACTIVITY_STATUS_LABELS[st]}
                    selected={status === st}
                    onPress={() => setStatus(st)}
                  />
                ))}
              </View>
            </>
          ) : null}

          <View style={styles.mt}>
            <GlassDatePicker
              label="Fecha límite"
              value={dueDate}
              onChange={setDueDate}
            />
            <GlassTimePicker
              label="Hora programada (opcional)"
              value={scheduledTime}
              allowClear
              onChange={setScheduledTime}
            />
            {scheduledTime ? (
              <Text style={styles.hint}>
                Recibirás una alerta local puntual a las {scheduledTime}
                {reminderEnabled
                  ? ', además de los recordatorios repetitivos configurados abajo.'
                  : '. Activa «Recordatorios persistentes» si quieres repetirla hasta completarla.'}
              </Text>
            ) : null}
          </View>
        </ObsidianGlassCard>

        {/* Recordatorios persistentes */}
        <ObsidianGlassCard
          variant="elevated"
          active={reminderEnabled}
          style={styles.card}
        >
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.sectionTitle}>Recordatorios persistentes</Text>
              <Text style={styles.hint}>
                Repite notificaciones locales en iOS hasta marcar la actividad como completada.
              </Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={setReminderEnabled}
              trackColor={{ false: '#2A2538', true: theme.semantic.accent.primary }}
              thumbColor="#F5F3FA"
            />
          </View>

          {reminderEnabled ? (
            <View style={styles.reminderBody}>
              <GlassTimePicker
                label="Hora inicial de recordatorios"
                value={startTime}
                onChange={setStartTime}
              />
              <GlassTimePicker
                label="Hora final de recordatorios"
                value={endTime}
                onChange={setEndTime}
              />

              <Text style={[styles.subLabel, styles.mt]}>
                Intervalo de repetición
              </Text>
              <View style={styles.wrapRow}>
                {INTERVAL_PRESETS.map((preset) => (
                  <GlassChip
                    key={preset.minutes}
                    label={preset.label}
                    selected={intervalMinutes === preset.minutes}
                    onPress={() => setIntervalMinutes(preset.minutes)}
                  />
                ))}
              </View>

              <Text style={[styles.subLabel, styles.mt]}>
                Días de repetición
              </Text>
              <View style={styles.daysRow}>
                {DAYS.map((d) => {
                  const active = repeatDays.includes(d.day);
                  return (
                    <Pressable
                      key={d.day}
                      onPress={() => toggleDay(d.day)}
                      style={[styles.dayPill, active && styles.dayPillActive]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          active && styles.dayTextActive,
                        ]}
                      >
                        {d.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </ObsidianGlassCard>

        <View style={styles.footerActions}>
          <GlassButton
            label={editing ? 'Guardar cambios' : 'Crear actividad'}
            icon="checkmark"
            loading={saving}
            onPress={() => {
              void handleSave();
            }}
          />
          {editing ? (
            <GlassButton
              label="Eliminar actividad"
              variant="danger"
              icon="trash-outline"
              onPress={handleDelete}
            />
          ) : null}
        </View>
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(32, 27, 43, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  topTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
  },
  topSpacer: {
    width: 40,
  },
  card: {
    marginBottom: 14,
  },
  field: {
    marginBottom: 12,
  },
  sectionTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    marginBottom: 8,
  },
  subLabel: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 8,
  },
  hint: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mt: {
    marginTop: 14,
  },
  twoCols: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchCopy: {
    flex: 1,
  },
  reminderBody: {
    marginTop: 14,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 16, 22, 0.72)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  dayPillActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.34)',
    borderColor: theme.semantic.border.active,
  },
  dayText: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.secondary,
  },
  dayTextActive: {
    color: theme.semantic.text.primary,
    fontWeight: '700',
  },
  footerActions: {
    gap: 10,
    marginTop: 4,
  },
});
