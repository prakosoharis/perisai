import { useEffect, useState } from 'react';
import { Image, Platform, type ImageProps } from 'react-native';
import { useAuth } from './auth';

/**
 * An image the API only serves to signed-in viewers, such as a handover photo.
 * The apps send the session token as a header; a browser cannot add headers to
 * <img>, so on the web the file is fetched with the token and shown from memory.
 */
export function AuthImage({ path, ...rest }: Omit<ImageProps, 'source'> & { path: string }) {
  const { api, authHeaders } = useAuth();
  const url = api.url(path);
  const [webUri, setWebUri] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let objectUrl: string | null = null;
    let cancelled = false;
    fetch(url, { headers: authHeaders() })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setWebUri(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, authHeaders]);

  if (Platform.OS === 'web')
    return <Image {...rest} source={webUri ? { uri: webUri } : undefined} />;
  return <Image {...rest} source={{ uri: url, headers: authHeaders() }} />;
}
