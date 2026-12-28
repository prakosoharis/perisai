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
import { DraftProvider } from '@/lib/draft';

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
        <Stack.Screen name="when" />
        <Stack.Screen name="route" />
        <Stack.Screen name="requested" options={{ gestureEnabled: false }} />
        <Stack.Screen name="bookings" />
        <Stack.Screen name="job/[code]" />
        <Stack.Screen name="trip/[code]" />
        <Stack.Screen name="meet/[code]" />
        <Stack.Screen name="complete/[code]" />
        <Stack.Screen name="pay/[code]" />
        <Stack.Screen name="sos" options={{ gestureEnabled: false }} />
        <Stack.Screen name="account" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
  // The booking draft lives above the screens so When and Route edit the same booking.
  if (!signedIn) return stack;
  return (
    <DraftProvider>
      <View style={{ flex: 1 }}>
        {stack}
        <NotificationCenter
          onOpen={(n) =>
            n.kind === 'sos_acknowledged' || n.kind === 'sos_resolved'
              ? router.push('/sos')
              : n.jobCode
                ? router.push(
                    n.kind === 'crew_on_the_way' || n.kind === 'crew_arrived'
                      ? `/trip/${n.jobCode}`
                      : n.kind === 'crew_confirmed'
                        ? `/meet/${n.jobCode}`
                        : n.kind === 'trip_complete'
                          ? `/complete/${n.jobCode}`
                          : `/job/${n.jobCode}`,
                  )
                : undefined
          }
        />
      </View>
    </DraftProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider app="client" apiUrl={API_URL}>
        <StatusBar style="light" />
        <Routes />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
