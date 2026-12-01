import { PreferencesContext } from '@/hooks/usePreferences';
import { useContext, useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

function subscribeToSystemColorScheme(callback: () => void) {
  const subscription = Appearance.addChangeListener(() => {
    callback();
  });
  return () => subscription.remove();
}

export function useColorScheme(): 'light' | 'dark' {
  const preferences = useContext(PreferencesContext);
  const override = preferences?.themeOverride;
  const systemColorScheme = useSyncExternalStore(
    subscribeToSystemColorScheme,
    () => Appearance.getColorScheme(),
    () => null,
  );

  if (override === 'light' || override === 'dark') {
    return override;
  }

  return systemColorScheme === 'dark' ? 'dark' : 'light';
}