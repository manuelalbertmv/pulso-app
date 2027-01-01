import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useReducedMotion } from 'react-native-reanimated';
import { GlassFeedbackOverlay } from '../src/components';
import { useAppLifecycleSync } from '../src/hooks';
import { ROUTES } from '../src/navigation';
import { getPulsoService } from '../src/services';
import { usePulsoStore } from '../src/state';
import { theme } from '../src/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function RootNavigator() {
  const router = useRouter();
  const systemReduced = useReducedMotion();
  const bootstrap = usePulsoStore((s) => s.bootstrap);
  const refreshAll = usePulsoStore((s) => s.refreshAll);
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const listenerRegistered = useRef(false);

  useAppLifecycleSync();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (listenerRegistered.current) return;
    listenerRegistered.current = true;

    const handledResponseIds = new Set<string>();

    const processResponse = async (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) return;
      const responseKey = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      if (handledResponseIds.has(responseKey)) return;
      handledResponseIds.add(responseKey);

      try {
        const service = await getPulsoService();
        const data = (response.notification.request.content.data ??
          {}) as Record<string, unknown>;

        await service.reminders.handleActionResponse(
          response.actionIdentifier,
          data,
          {
            onCompleteActivity: async (activityId) => {
              await service.completeActivity(activityId);
              await refreshAll();
            },
            onSnoozeActivity: async (activityId, minutes) => {
              await service.postponeActivity(activityId, minutes);
              await refreshAll();
            },
            onOpenActivity: (activityId) => {
              router.push({
                pathname: ROUTES.ACTIVITY_EDITOR,
                params: { id: activityId },
              });
            },
            onOpenDailySummary: () => {
              router.push(ROUTES.DAILY_SUMMARY);
            },
          }
        );
      } catch {
        // Manejo silencioso para no interrumpir la apertura de la app
      }
    };

    // Captura aperturas en frío (cuando PULSO estaba cerrado y el usuario tocó la notificación)
    void Notifications.getLastNotificationResponseAsync()
      .then((last) => processResponse(last))
      .catch(() => undefined);

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        void processResponse(response);
      }
    );

    return () => {
      subscription.remove();
      listenerRegistered.current = false;
    };
  }, [refreshAll, router]);

  const reduced = systemReduced || animationIntensity === 'reduced';

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.semantic.bg.canvas },
          animation: reduced ? 'fade' : 'default',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
        <Stack.Screen
          name="activity-editor"
          options={{
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="daily-summary"
          options={{
            animation: reduced ? 'fade' : 'slide_from_right',
            animationMatchesGesture: true,
          }}
        />
        <Stack.Screen
          name="notion-import"
          options={{
            animation: reduced ? 'fade' : 'slide_from_right',
            animationMatchesGesture: true,
          }}
        />
        <Stack.Screen
          name="conflict-resolver"
          options={{
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="category-manager"
          options={{
            animation: reduced ? 'fade' : 'slide_from_right',
            animationMatchesGesture: true,
          }}
        />
      </Stack>
      <GlassFeedbackOverlay />
    </View>
  );
}

export default function RootLayout() {
  const content = (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <RootNavigator />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webShell}>
        <View style={styles.webPhoneFrame}>{content}</View>
      </View>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.semantic.bg.canvas,
  },
  webShell: {
    flex: 1,
    backgroundColor: '#050508',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  webPhoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    maxHeight: 920,
    borderRadius: 36,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.34)',
    backgroundColor: theme.semantic.bg.canvas,
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.24,
    shadowRadius: 42,
  },
});
