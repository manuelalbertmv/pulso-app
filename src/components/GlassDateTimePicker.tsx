import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { triggerHaptic } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';
import {
  addDays,
  formatDateSpanishShort,
  formatTimeHHMM,
  getMonthCalendarMatrix,
  getMonthTitleSpanish,
  parseLocalDateIso,
  parseTimeHHMM,
  toLocalDateIso,
} from '../utils';
import { GlassChip } from './GlassChip';
import { ObsidianGlassCard } from './ObsidianGlassCard';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

interface GlassDatePickerProps {
  label: string;
  value: string; // YYYY-MM-DD o ''
  onChange: (nextIso: string) => void;
}

/**
 * Selector visual de fecha Obsidian Glass con accesos rápidos (Hoy, Mañana,
 * Próx. lunes, Sin fecha) y calendario mensual desplegable sin tecleo manual.
 */
export function GlassDatePicker({
  label,
  value,
  onChange,
}: GlassDatePickerProps) {
  const hapticsEnabled = usePulsoStore((s) => s.settings.hapticsEnabled);
  const [expanded, setExpanded] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayIso = toLocalDateIso(today);
  const tomorrowIso = toLocalDateIso(addDays(today, 1));
  const nextMondayIso = useMemo(() => {
    const day = today.getDay();
    const diff = day === 0 ? 1 : 8 - day;
    return toLocalDateIso(addDays(today, diff));
  }, [today]);

  const initialCursor = value ? parseLocalDateIso(value) : today;
  const [cursor, setCursor] = useState<Date>(initialCursor);

  useEffect(() => {
    if (value) {
      setCursor(parseLocalDateIso(value));
    }
  }, [value]);

  const matrix = useMemo(
    () => getMonthCalendarMatrix(cursor.getFullYear(), cursor.getMonth()),
    [cursor]
  );

  const selectDate = (iso: string) => {
    void triggerHaptic('selection', hapticsEnabled);
    onChange(iso);
    setExpanded(false);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>

      <Pressable
        onPress={() => {
          void triggerHaptic('selection', hapticsEnabled);
          setExpanded((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDateSpanishShort(value) : 'Sin fecha'}`}
        style={[styles.trigger, expanded && styles.triggerActive]}
      >
        <Ionicons
          name="calendar-outline"
          size={17}
          color={theme.semantic.accent.highlight}
        />
        <Text style={styles.triggerValue}>
          {value ? `${formatDateSpanishShort(value)} (${value})` : 'Sin fecha límite'}
        </Text>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={theme.semantic.text.secondary}
        />
      </Pressable>

      <View style={styles.presetsRow}>
        <GlassChip
          label="Hoy"
          selected={value === todayIso}
          onPress={() => selectDate(todayIso)}
        />
        <GlassChip
          label="Mañana"
          selected={value === tomorrowIso}
          onPress={() => selectDate(tomorrowIso)}
        />
        <GlassChip
          label="Próx. lunes"
          selected={value === nextMondayIso}
          onPress={() => selectDate(nextMondayIso)}
        />
        <GlassChip
          label="Sin fecha"
          selected={!value}
          onPress={() => selectDate('')}
        />
      </View>

      {expanded ? (
        <ObsidianGlassCard variant="elevated" active padding={12} style={styles.calBox}>
          <View style={styles.monthBar}>
            <Pressable
              onPress={() =>
                setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))
              }
              hitSlop={8}
              style={styles.navBtn}
            >
              <Ionicons
                name="chevron-back"
                size={16}
                color={theme.semantic.text.primary}
              />
            </Pressable>
            <Text style={styles.monthLabel}>
              {getMonthTitleSpanish(cursor.getFullYear(), cursor.getMonth())}
            </Text>
            <Pressable
              onPress={() =>
                setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))
              }
              hitSlop={8}
              style={styles.navBtn}
            >
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.semantic.text.primary}
              />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekCell}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {matrix.map((dateObj) => {
              const iso = toLocalDateIso(dateObj);
              const isSelected = iso === value;
              const isToday = iso === todayIso;
              const inMonth = dateObj.getMonth() === cursor.getMonth();

              return (
                <Pressable
                  key={iso}
                  onPress={() => selectDate(iso)}
                  style={[
                    styles.dayCell,
                    isSelected && styles.daySelected,
                    isToday && !isSelected && styles.dayToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      !inMonth && styles.dayMuted,
                      isSelected && styles.dayTextSelected,
                    ]}
                  >
                    {dateObj.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ObsidianGlassCard>
      ) : null}
    </View>
  );
}

const TIME_PRESETS = [
  '07:30',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
];

interface GlassTimePickerProps {
  label: string;
  value: string; // HH:mm o ''
  allowClear?: boolean;
  onChange: (nextTime: string) => void;
}

/**
 * Selector visual de hora Obsidian Glass con ajuste fino (+/- 15 min) y presets rápidos.
 */
export function GlassTimePicker({
  label,
  value,
  allowClear = false,
  onChange,
}: GlassTimePickerProps) {
  const hapticsEnabled = usePulsoStore((s) => s.settings.hapticsEnabled);
  const [expanded, setExpanded] = useState(false);

  const stepMinutes = (delta: number) => {
    void triggerHaptic('selection', hapticsEnabled);
    const { hours, minutes } = parseTimeHHMM(value || '09:00');
    const total = (hours * 60 + minutes + delta + 1440) % 1440;
    onChange(formatTimeHHMM(Math.floor(total / 60), total % 60));
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.timeHeaderRow}>
        <Pressable
          onPress={() => {
            void triggerHaptic('selection', hapticsEnabled);
            setExpanded((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value || 'Sin hora'}`}
          style={[styles.trigger, styles.timeTriggerFlex, expanded && styles.triggerActive]}
        >
          <Ionicons
            name="time-outline"
            size={17}
            color={theme.semantic.accent.highlight}
          />
          <Text style={styles.triggerValue}>
            {value || 'Sin hora asignada'}
          </Text>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={theme.semantic.text.secondary}
          />
        </Pressable>

        <Pressable
          onPress={() => stepMinutes(-15)}
          accessibilityRole="button"
          accessibilityLabel={`Restar 15 minutos a ${label}`}
          style={styles.stepBtn}
        >
          <Ionicons name="remove" size={16} color={theme.semantic.text.primary} />
        </Pressable>
        <Pressable
          onPress={() => stepMinutes(15)}
          accessibilityRole="button"
          accessibilityLabel={`Sumar 15 minutos a ${label}`}
          style={styles.stepBtn}
        >
          <Ionicons name="add" size={16} color={theme.semantic.text.primary} />
        </Pressable>
      </View>

      {expanded ? (
        <ObsidianGlassCard variant="elevated" active padding={10} style={styles.calBox}>
          <View style={styles.fineTuneRow}>
            <Pressable
              onPress={() => stepMinutes(-5)}
              style={styles.fineTuneChip}
            >
              <Text style={styles.fineTuneText}>−5 min</Text>
            </Pressable>
            <Pressable
              onPress={() => stepMinutes(-1)}
              style={styles.fineTuneChip}
            >
              <Text style={styles.fineTuneText}>−1 min</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void triggerHaptic('selection', hapticsEnabled);
                const target = new Date(Date.now() + 5 * 60_000);
                onChange(formatTimeHHMM(target.getHours(), target.getMinutes()));
                setExpanded(false);
              }}
              style={[styles.fineTuneChip, styles.fineTuneAccent]}
            >
              <Text style={[styles.fineTuneText, styles.timeChipTextActive]}>
                En 5 min
              </Text>
            </Pressable>
            <Pressable
              onPress={() => stepMinutes(1)}
              style={styles.fineTuneChip}
            >
              <Text style={styles.fineTuneText}>+1 min</Text>
            </Pressable>
            <Pressable
              onPress={() => stepMinutes(5)}
              style={styles.fineTuneChip}
            >
              <Text style={styles.fineTuneText}>+5 min</Text>
            </Pressable>
          </View>
          <View style={styles.timeGrid}>
            {TIME_PRESETS.map((t) => {
              const active = value === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    void triggerHaptic('selection', hapticsEnabled);
                    onChange(t);
                    setExpanded(false);
                  }}
                  style={[styles.timeChip, active && styles.timeChipActive]}
                >
                  <Text
                    style={[
                      styles.timeChipText,
                      active && styles.timeChipTextActive,
                    ]}
                  >
                    {t}
                  </Text>
                </Pressable>
              );
            })}
            {allowClear ? (
              <Pressable
                onPress={() => {
                  void triggerHaptic('selection', hapticsEnabled);
                  onChange('');
                  setExpanded(false);
                }}
                style={[styles.timeChip, !value && styles.timeChipActive]}
              >
                <Text
                  style={[
                    styles.timeChipText,
                    !value && styles.timeChipTextActive,
                  ]}
                >
                  Quitar
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ObsidianGlassCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  label: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(16, 16, 22, 0.84)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  triggerActive: {
    borderColor: theme.semantic.border.active,
    backgroundColor: 'rgba(23, 21, 31, 0.92)',
  },
  triggerValue: {
    flex: 1,
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
    fontVariant: ['tabular-nums'],
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 8,
  },
  calBox: {
    marginTop: 10,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  monthLabel: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    flex: 1,
    textAlign: 'center',
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.muted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1.05,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  daySelected: {
    backgroundColor: theme.semantic.accent.primary,
  },
  dayToday: {
    borderWidth: 1,
    borderColor: theme.semantic.border.active,
  },
  dayText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.primary,
    fontVariant: ['tabular-nums'],
  },
  dayMuted: {
    color: theme.semantic.text.muted,
    opacity: 0.4,
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  timeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeTriggerFlex: {
    flex: 1,
  },
  stepBtn: {
    width: 44,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(32, 27, 43, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fineTuneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  fineTuneChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: 'rgba(32, 27, 43, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  fineTuneAccent: {
    backgroundColor: 'rgba(139, 92, 246, 0.28)',
    borderColor: theme.semantic.border.active,
  },
  fineTuneText: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  timeChip: {
    minWidth: 68,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    alignItems: 'center',
    backgroundColor: 'rgba(16, 16, 22, 0.78)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  timeChipActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.34)',
    borderColor: theme.semantic.border.active,
  },
  timeChipText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  timeChipTextActive: {
    color: theme.semantic.text.primary,
    fontWeight: '700',
  },
});
