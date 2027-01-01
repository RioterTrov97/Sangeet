import { useLocalSearchParams } from 'expo-router';

import { ErrorBoundary } from '../../src/ui/ErrorBoundary';
import { SettingsPageScreen } from '../../src/ui/settings/pages';
import { isSettingsPage } from '../../src/ui/settings/summary';
import { SettingsScreen } from '../../src/ui/SettingsScreen';

export default function SettingsPageRoute() {
  const { page } = useLocalSearchParams<{ page: string }>();
  return <ErrorBoundary label="Settings">{isSettingsPage(page) ? <SettingsPageScreen page={page} /> : <SettingsScreen />}</ErrorBoundary>;
}
