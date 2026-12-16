import * as LocalAuthentication from 'expo-local-authentication';
export async function unlockDevice() {
  const levels = await LocalAuthentication.getEnrolledLevelAsync();
  if (levels === LocalAuthentication.SecurityLevel.NONE) throw new Error('Set up device authentication first.');
  return (await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock WEALTH OS', fallbackLabel: 'Use device passcode' })).success;
}
