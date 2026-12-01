import {setReleaseSigning, setUploadProperties} from '../plugins/withReleaseSigning';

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

describe('the upload key in the repo (keystore/upload.properties) - into the generated android/gradle.properties', () => {
  type Prop = {type: 'property'; key: string; value: string} | {type: 'comment'; value: string};
  const generatedProps: Prop[] = [
    {type: 'comment', value: 'Project-wide Gradle settings.'},
    {type: 'property', key: 'hermesEnabled', value: 'true'},
  ];
  const upload = [
    '# the upload key',
    'TROLL_UPLOAD_STORE_FILE=../../keystore/troll-kebab-upload.keystore',
    'TROLL_UPLOAD_KEY_ALIAS=troll-kebab',
    'TROLL_UPLOAD_STORE_PASSWORD=secret',
    'TROLL_UPLOAD_KEY_PASSWORD=secret',
    '',
  ].join('\n');
  const value = (props: Prop[], key: string) =>
    props.filter(p => p.type === 'property' && p.key === key).map(p => (p as {value: string}).value);

  test('its four properties are added, the others left alone', () => {
    const props = setUploadProperties(generatedProps, upload);
    expect(value(props, 'TROLL_UPLOAD_STORE_FILE')).toEqual(['../../keystore/troll-kebab-upload.keystore']);
    expect(value(props, 'TROLL_UPLOAD_KEY_ALIAS')).toEqual(['troll-kebab']);
    expect(value(props, 'TROLL_UPLOAD_STORE_PASSWORD')).toEqual(['secret']);
    expect(value(props, 'TROLL_UPLOAD_KEY_PASSWORD')).toEqual(['secret']);
    expect(value(props, 'hermesEnabled')).toEqual(['true']);
  });

  test('applied twice: no duplicates', () => {
    const twice = setUploadProperties(setUploadProperties(generatedProps, upload), upload);
    expect(value(twice, 'TROLL_UPLOAD_STORE_FILE')).toHaveLength(1);
    expect(value(twice, 'TROLL_UPLOAD_KEY_PASSWORD')).toHaveLength(1);
  });

  test('the file in the repo: the four properties, the keystore where its path points (from android/app)', () => {
    const fs = require('fs');
    const path = require('path');
    const root = path.join(__dirname, '..');
    const props = setUploadProperties([], fs.readFileSync(path.join(root, 'keystore/upload.properties'), 'utf8'));
    for (const key of ['TROLL_UPLOAD_STORE_FILE', 'TROLL_UPLOAD_KEY_ALIAS', 'TROLL_UPLOAD_STORE_PASSWORD', 'TROLL_UPLOAD_KEY_PASSWORD']) {
      expect(value(props, key)).toHaveLength(1);
    }
    const store = path.resolve(root, 'android/app', value(props, 'TROLL_UPLOAD_STORE_FILE')[0]);
    expect(fs.existsSync(store)).toBe(true);
  });
});
