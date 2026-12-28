import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { AuthProvider, colors, NotificationCenter, useAuth } from '@perisai/ui';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { API_URL } from '@/lib/config';
// Registers the background location task before anything else runs.
import '@/lib/location';

void SplashScreen.preventAutoHideAsync();

// Web preview: no white edges around the app when the page scrolls or bounces.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.style.backgroundColor = colors.background;
  document.body.style.backgroundColor = colors.background;
}

function Routes() {
  const { status } = useAuth();
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const ready = fontsLoaded && status !== 'loading';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  const signedIn = status === 'signedIn';
  const stack = (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
        <Stack.Screen name="job/[code]" />
        <Stack.Screen name="handover/[code]" />
        <Stack.Screen name="return/[code]" />
        <Stack.Screen name="expense/[code]" />
        <Stack.Screen name="sos" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
  if (!signedIn) return stack;
  return (
    <View style={{ flex: 1 }}>
      {stack}
      <NotificationCenter
        onOpen={(n) =>
          n.kind === 'sos_acknowledged' || n.kind === 'sos_resolved'
            ? router.push('/sos')
            : n.jobCode
              ? router.push(`/job/${n.jobCode}`)
              : undefined
        }
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider app="crew" apiUrl={API_URL}>
        <StatusBar style="light" />
        <Routes />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
