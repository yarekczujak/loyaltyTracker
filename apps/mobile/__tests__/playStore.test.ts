const app = require('../app.json');
const pkg = require('../package.json');

test('the release is signed with the upload key: the plugin is in app.json', () => {
  expect(app.expo.plugins).toContain('./plugins/withReleaseSigning');
});

test('Google Play: a versionCode (each upload a higher one)', () => {
  expect(app.expo.android.versionCode).toBe(1);
});

test('the AAB for Google Play: prebuilt, for the 64-bit and the 32-bit phones', () => {
  const script: string = pkg.scripts['bundle:android'];
  expect(script).toContain('expo prebuild -p android');
  expect(script).toContain('./gradlew bundleRelease');
  expect(script).toContain('-PreactNativeArchitectures=armeabi-v7a,arm64-v8a');
});

test('the permissions the app does not use are blocked: the RN dev overlay, the shared storage', () => {
  expect(app.expo.android.blockedPermissions).toEqual([
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
  ]);
});
