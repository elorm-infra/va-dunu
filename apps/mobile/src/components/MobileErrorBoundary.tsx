import React, { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AdaptiveButton,
  VaDunuMarkNative,
  VaText,
} from '@/src/components/NativePrimitives';
import { clearSavedMobileStorage } from '@/src/state/mobileStorage';
import {
  designFoundations as f,
  useVaDunuTheme,
} from '@/src/theme/tokens';

export interface MobileRecoveryScreenProps {
  onTryAgain: () => void | Promise<void>;
  onResetStorage?: () => Promise<void>;
  title?: string;
  message?: string;
}

export function MobileRecoveryScreen({
  onTryAgain,
  onResetStorage,
  title = 'Something went wrong',
  message = 'We ran into an unexpected problem opening Va Dunu. Try again, or reset saved kitchen data if this keeps happening.',
}: MobileRecoveryScreenProps) {
  const t = useVaDunuTheme();
  const [busy, setBusy] = useState(false);

  const handleTryAgain = () => {
    if (busy) return;
    void onTryAgain();
  };

  const handleResetStorage = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (onResetStorage) {
        await onResetStorage();
      } else {
        await clearSavedMobileStorage(AsyncStorage);
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
        window.location.reload();
        return;
      }
      await onTryAgain();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: f.space.lg,
        paddingVertical: f.space.xxl,
        backgroundColor: t.bgPage,
      }}
    >
      <View
        accessibilityRole="alert"
        style={{
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
          padding: f.space.xl,
          borderRadius: f.radius.lg,
          borderWidth: 1,
          borderColor: t.borderSubtle,
          borderLeftWidth: 4,
          borderLeftColor: t.accent,
          backgroundColor: t.bgPaper,
          gap: f.space.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
          <VaDunuMarkNative size={24} />
          <VaText role="caption" tone="muted">
            Va Dunu kitchen
          </VaText>
        </View>
        <VaText role="heading" tone="primary">
          {title}
        </VaText>
        <VaText role="body" tone="muted">
          {message}
        </VaText>
        <View style={{ gap: f.space.sm, marginTop: f.space.sm }}>
          <AdaptiveButton
            label="Try again"
            variant="primary"
            disabled={busy}
            onPress={handleTryAgain}
          />
          <AdaptiveButton
            label="Reset saved data"
            variant="secondary"
            disabled={busy}
            onPress={() => {
              void handleResetStorage();
            }}
          />
        </View>
      </View>
    </ScrollView>
  );
}

export interface MobileErrorBoundaryProps {
  children: ReactNode;
  onResetStorage?: () => Promise<void>;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface MobileErrorBoundaryState {
  hasError: boolean;
  recoveryAttempt: number;
}

export class MobileErrorBoundary extends Component<
  MobileErrorBoundaryProps,
  MobileErrorBoundaryState
> {
  state: MobileErrorBoundaryState = {
    hasError: false,
    recoveryAttempt: 0,
  };

  static getDerivedStateFromError(): Partial<MobileErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.props.onError?.(error, errorInfo);
  }

  private handleTryAgain = (): void => {
    this.setState((prev) => ({
      hasError: false,
      recoveryAttempt: prev.recoveryAttempt + 1,
    }));
  };

  private handleResetStorage = async (): Promise<void> => {
    if (this.props.onResetStorage) {
      await this.props.onResetStorage();
    } else {
      await clearSavedMobileStorage(AsyncStorage);
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return (
        <React.Fragment key={this.state.recoveryAttempt}>
          {this.props.children}
        </React.Fragment>
      );
    }

    return (
      <MobileRecoveryScreen
        onTryAgain={this.handleTryAgain}
        onResetStorage={this.handleResetStorage}
      />
    );
  }
}

export interface ExpoRouteErrorBoundaryProps {
  error: Error;
  retry: () => Promise<void>;
}

export function MobileRouteErrorBoundary({ retry }: ExpoRouteErrorBoundaryProps) {
  return (
    <MobileRecoveryScreen
      onTryAgain={retry}
      onResetStorage={async () => {
        await clearSavedMobileStorage(AsyncStorage);
      }}
    />
  );
}
