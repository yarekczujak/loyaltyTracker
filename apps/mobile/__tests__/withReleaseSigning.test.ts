import {setReleaseSigning} from '../plugins/withReleaseSigning';

/** the part of android/app/build.gradle that `expo prebuild` generates (SDK 58) */
const generated = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'
            shrinkResources enableShrinkResources.toBoolean()
        }
    }
`;

const block = (gradle: string, start: string) => {
  const from = gradle.indexOf(start);
  expect(from).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = gradle.indexOf('{', from); i < gradle.length; i++) {
    depth += gradle[i] === '{' ? 1 : gradle[i] === '}' ? -1 : 0;
    if (depth === 0) {
      return gradle.slice(from, i + 1);
    }
  }
  throw new Error(`no end of ${start}`);
};

test('the release build is signed with the upload key from the gradle properties - debug only without them', () => {
  const release = block(block(setReleaseSigning(generated), 'buildTypes {'), 'release {');
  expect(release).toContain(
    "signingConfig findProperty('TROLL_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
  );
  expect(release).not.toMatch(/^\s*signingConfig signingConfigs\.debug$/m);
});

test('the upload key: the keystore, its alias and passwords read from the gradle properties, none in the file', () => {
  const release = block(block(setReleaseSigning(generated), 'signingConfigs {'), 'release {');
  expect(release).toContain("storeFile file(findProperty('TROLL_UPLOAD_STORE_FILE'))");
  expect(release).toContain("storePassword findProperty('TROLL_UPLOAD_STORE_PASSWORD')");
  expect(release).toContain("keyAlias findProperty('TROLL_UPLOAD_KEY_ALIAS')");
  expect(release).toContain("keyPassword findProperty('TROLL_UPLOAD_KEY_PASSWORD')");
});

test('the debug build stays signed with the debug key', () => {
  const gradle = setReleaseSigning(generated);
  expect(block(block(gradle, 'buildTypes {'), 'debug {')).toContain('signingConfig signingConfigs.debug');
  expect(block(block(gradle, 'signingConfigs {'), 'debug {')).toContain("storeFile file('debug.keystore')");
});

test('applied twice: the same file', () => {
  const once = setReleaseSigning(generated);
  expect(setReleaseSigning(once)).toBe(once);
});
