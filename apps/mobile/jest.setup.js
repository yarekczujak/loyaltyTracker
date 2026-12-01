// jest does not read .env: the API's address for the tests
process.env.EXPO_PUBLIC_API_URL = 'https://api.test';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// the camera: a plain view that keeps its props (a test scans by calling its onBarcodeScanned); the permission is
// granted unless a test sets another one (test-utils: setCameraPermission)
jest.mock('expo-camera', () => {
  const React = require('react');
  const {View} = require('react-native');
  return {
    CameraView: props => React.createElement(View, {testID: 'camera', ...props}),
    useCameraPermissions: () => [globalThis.mockCameraPermission ?? {granted: true}, jest.fn()],
  };
});
