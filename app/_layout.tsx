import { ThemeProvider, type Theme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { Newsreader_600SemiBold, Newsreader_700Bold } from '@expo-google-fonts/newsreader';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { theme } from '@/src/constants/theme';
import { runMigrations } from '@/src/db/migrations';
import { ensureBaseData } from '@/src/db/repository';
import { AppProvider } from '@/src/providers/AppProvider';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore duplicate calls in development.
});

const navigationTheme: Theme = {
  dark: false,
  colors: {
    primary: theme.colors.primary,
    background: theme.colors.background,
    card: theme.colors.card,
    text: theme.colors.text,
    border: theme.colors.border,
    notification: theme.colors.primary,
  },
  fonts: {
    regular: {
      fontFamily: 'Manrope_500Medium',
      fontWeight: '500',
    },
    medium: {
      fontFamily: 'Manrope_500Medium',
      fontWeight: '500',
    },
    bold: {
      fontFamily: 'Manrope_700Bold',
      fontWeight: '700',
    },
    heavy: {
      fontFamily: 'Newsreader_700Bold',
      fontWeight: '700',
    },
  },
};

async function initializeDatabase(
  db: Parameters<NonNullable<React.ComponentProps<typeof SQLiteProvider>['onInit']>>[0]
) {
  await runMigrations(db);
  await ensureBaseData(db);
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_500Medium,
    Manrope_700Bold,
    Newsreader_600SemiBold,
    Newsreader_700Bold,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  return (
    <SQLiteProvider databaseName="relay.db" onInit={initializeDatabase}>
      <AppProvider>
        <ThemeProvider value={navigationTheme}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: theme.colors.background },
              headerShown: false,
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="onboarding" options={{ presentation: 'modal' }} />
            <Stack.Screen name="study" options={{ presentation: 'card' }} />
            <Stack.Screen name="deck/[deckId]" options={{ presentation: 'card' }} />
            <Stack.Screen name="card/[cardId]" options={{ presentation: 'card' }} />
            <Stack.Screen name="help" options={{ presentation: 'card' }} />
          </Stack>
        </ThemeProvider>
      </AppProvider>
    </SQLiteProvider>
  );
}
