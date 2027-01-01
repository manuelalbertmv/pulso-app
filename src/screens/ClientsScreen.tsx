import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CLIENT_STATUS_LABELS, ClientWithStats } from '../models';
import { FluidEntrance } from '../animations';
import {
  ActivityCard,
  GlassButton,
  GlassInput,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { ROUTES } from '../navigation';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';
import { formatDateSpanishShort } from '../utils';

export function ClientsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    clients,
    activities,
    categories,
    createClient,
    deleteClient,
    toggleCompleteActivity,
  } = usePulsoStore();
  const { confirm, showToast } = useFeedbackStore();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const clientActivities = useMemo(
    () =>
      selectedClientId
        ? activities.filter((a) => a.clientId === selectedClientId)
        : [],
    [activities, selectedClientId]
  );

  const handleSaveClient = async () => {
    if (!name.trim()) {
      showToast('Ingresa el nombre del cliente.', 'warning');
      return;
    }
    await createClient({ name, company, email, phone, notes });
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setNotes('');
    setShowCreateForm(false);
    showToast('Cliente registrado correctamente', 'success');
  };

  const confirmDeleteClient = (client: ClientWithStats) => {
    confirm({
      title: 'Eliminar cliente',
      message: `¿Eliminar a ${client.name}? Sus actividades se conservarán en PULSO sin vínculo a este cliente.`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        if (selectedClientId === client.id) setSelectedClientId(null);
        await deleteClient(client.id);
        showToast(`Cliente "${client.name}" eliminado`, 'info');
      },
    });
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
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Clientes</Text>
            <Text style={styles.subtitle}>
              {clients.length}{' '}
              {clients.length === 1 ? 'cliente registrado' : 'clientes registrados'}
            </Text>
          </View>
          <GlassButton
            label={showCreateForm ? 'Cerrar' : 'Nuevo'}
            icon={showCreateForm ? 'close' : 'person-add-outline'}
            compact
            variant={showCreateForm ? 'secondary' : 'primary'}
            onPress={() => setShowCreateForm((v) => !v)}
          />
        </View>

        {showCreateForm ? (
          <FluidEntrance index={0} distance={14}>
            <ObsidianGlassCard variant="elevated" active style={styles.formCard}>
              <Text style={styles.formTitle}>Registrar cliente</Text>
              <GlassInput
                label="Nombre completo *"
                value={name}
                onChangeText={setName}
                placeholder="Ej. Laura Mendoza"
                containerStyle={styles.field}
              />
              <GlassInput
                label="Empresa / Organización"
                value={company}
                onChangeText={setCompany}
                placeholder="Ej. Estudio Nébula"
                containerStyle={styles.field}
              />
              <GlassInput
                label="Correo electrónico"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="contacto@empresa.com"
                containerStyle={styles.field}
              />
              <GlassInput
                label="Teléfono"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+34 600 000 000"
                containerStyle={styles.field}
              />
              <GlassInput
                label="Notas de seguimiento"
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Contexto, acuerdos o entregables clave..."
                containerStyle={styles.field}
              />
              <GlassButton
                label="Guardar cliente"
                icon="checkmark"
                onPress={() => {
                  void handleSaveClient();
                }}
              />
            </ObsidianGlassCard>
          </FluidEntrance>
        ) : null}

        {clients.length === 0 && !showCreateForm ? (
          <ObsidianGlassCard variant="subtle" padding={22} style={styles.emptyCard}>
            <Ionicons
              name="briefcase-outline"
              size={30}
              color={theme.semantic.accent.highlight}
              style={{ marginBottom: 8 }}
            />
            <Text style={styles.emptyTitle}>Aún no tienes clientes</Text>
            <Text style={styles.emptyDesc}>
              Registra tus clientes para centralizar próximas acciones, entregas e historial de actividades.
            </Text>
          </ObsidianGlassCard>
        ) : (
          clients.map((client, idx) => {
            const expanded = selectedClientId === client.id;
            return (
              <FluidEntrance key={client.id} index={idx} distance={12}>
                <ObsidianGlassCard
                  variant={expanded ? 'elevated' : 'default'}
                  active={expanded}
                  style={styles.clientCard}
                >
                  {/* Fila superior con botones hermanos (sin botones anidados) */}
                  <View style={styles.clientTop}>
                    <Pressable
                      onPress={() =>
                        setSelectedClientId(expanded ? null : client.id)
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Ver detalles de ${client.name}`}
                      style={styles.clientHeaderPress}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {client.name.slice(0, 2).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.clientInfo}>
                        <Text style={styles.clientName}>{client.name}</Text>
                        <Text style={styles.clientCompany}>
                          {client.company || CLIENT_STATUS_LABELS[client.status]}
                        </Text>
                      </View>
                      <Ionicons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={theme.semantic.text.secondary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => confirmDeleteClient(client)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar cliente ${client.name}`}
                      style={styles.deleteIconBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={theme.semantic.text.muted}
                      />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() =>
                      setSelectedClientId(expanded ? null : client.id)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Expandir métricas de ${client.name}`}
                  >
                    <View style={styles.statsRow}>
                      <View style={styles.statBadge}>
                        <Text style={styles.statNum}>{client.pendingCount}</Text>
                        <Text style={styles.statLbl}>Pendientes</Text>
                      </View>
                      <View style={styles.statBadge}>
                        <Text style={styles.statNum}>{client.completedCount}</Text>
                        <Text style={styles.statLbl}>Completadas</Text>
                      </View>
                      <View style={styles.statBadge}>
                        <Text
                          style={[
                            styles.statNum,
                            client.overdueCount > 0 && {
                              color: theme.semantic.text.danger,
                            },
                          ]}
                        >
                          {client.overdueCount}
                        </Text>
                        <Text style={styles.statLbl}>Atrasadas</Text>
                      </View>
                    </View>

                    {client.nextActionTitle ? (
                      <View style={styles.nextActionBox}>
                        <Ionicons
                          name="arrow-forward-circle-outline"
                          size={15}
                          color={theme.semantic.accent.highlight}
                        />
                        <Text style={styles.nextActionText} numberOfLines={1}>
                          Próxima acción: {client.nextActionTitle}
                          {client.nextActionDate
                            ? ` (${formatDateSpanishShort(client.nextActionDate)})`
                            : ''}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>

                  {/* Sección expandida FUERA de cualquier Pressable padre */}
                  {expanded ? (
                    <View style={styles.expandedSection}>
                      {client.email || client.phone ? (
                        <Text style={styles.contactMeta}>
                          {[client.email, client.phone].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                      {client.notes ? (
                        <Text style={styles.notesText}>{client.notes}</Text>
                      ) : null}

                      <GlassButton
                        label="Nueva actividad para este cliente"
                        variant="secondary"
                        icon="add-circle-outline"
                        compact
                        onPress={() =>
                          router.push({
                            pathname: ROUTES.ACTIVITY_EDITOR,
                            params: {
                              clientId: client.id,
                              categoryId: 'cat-clientes',
                            },
                          })
                        }
                        style={styles.clientActionBtn}
                      />

                      {clientActivities.length > 0 ? (
                        <View style={styles.linkedList}>
                          <Text style={styles.linkedHeader}>
                            Historial y seguimiento ({clientActivities.length})
                          </Text>
                          {clientActivities.map((act) => (
                            <ActivityCard
                              key={act.id}
                              activity={act}
                              category={categoryMap.get(act.categoryId)}
                              onPress={(a) =>
                                router.push({
                                  pathname: ROUTES.ACTIVITY_EDITOR,
                                  params: { id: a.id },
                                })
                              }
                              onToggleComplete={(id) => {
                                void toggleCompleteActivity(id);
                              }}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </ObsidianGlassCard>
              </FluidEntrance>
            );
          })
        )}
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    ...theme.semantic.typography.title1,
    color: theme.semantic.text.primary,
  },
  subtitle: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
  },
  formCard: {
    marginBottom: 16,
  },
  formTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
    marginBottom: 12,
  },
  field: {
    marginBottom: 11,
  },
  emptyCard: {
    alignItems: 'center',
  },
  emptyTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  emptyDesc: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    textAlign: 'center',
    marginTop: 4,
  },
  clientCard: {
    marginBottom: 12,
  },
  clientTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clientHeaderPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deleteIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: 'rgba(139, 92, 246, 0.24)',
    borderWidth: 1,
    borderColor: theme.semantic.border.luminous,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.accent.highlight,
  },
  clientInfo: {
    flex: 1,
  },
  clientName: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  clientCompany: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  statBadge: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(9, 9, 13, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.1)',
    alignItems: 'center',
  },
  statNum: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
  },
  nextActionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(139, 92, 246, 0.13)',
  },
  nextActionText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.accent.highlight,
    flex: 1,
  },
  expandedSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 167, 255, 0.12)',
  },
  contactMeta: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 6,
  },
  notesText: {
    ...theme.semantic.typography.body,
    color: theme.semantic.text.primary,
    marginBottom: 12,
  },
  clientActionBtn: {
    marginBottom: 12,
  },
  linkedList: {
    marginTop: 4,
  },
  linkedHeader: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.accent,
    marginBottom: 8,
  },
});
