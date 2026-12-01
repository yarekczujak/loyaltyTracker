// The release build signed with the upload key for Google Play - android/ is generated, so it lives here and survives
// `expo prebuild`. The keystore and its passwords are in the repo (keystore/), put into android/gradle.properties:
//   TROLL_UPLOAD_STORE_FILE, TROLL_UPLOAD_STORE_PASSWORD, TROLL_UPLOAD_KEY_ALIAS, TROLL_UPLOAD_KEY_PASSWORD
// Without them the release build is signed with the debug key, as generated (Google Play refuses it).
const fs = require('fs');
const path = require('path');
const {withAppBuildGradle, withGradleProperties} = require('expo/config-plugins');

/** the upload key's properties, in the repo */
const UPLOAD_PROPERTIES = 'keystore/upload.properties';

const RELEASE_CONFIG = `        release {
            if (findProperty('TROLL_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('TROLL_UPLOAD_STORE_FILE'))
                storePassword findProperty('TROLL_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('TROLL_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('TROLL_UPLOAD_KEY_PASSWORD')
            }
        }
`;

const RELEASE_SIGNING =
  "signingConfig findProperty('TROLL_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug";

/** @param {string} gradle android/app/build.gradle */
function setReleaseSigning(gradle) {
  if (gradle.includes('TROLL_UPLOAD_STORE_FILE')) {
    return gradle;
  }
  // the upload key: after the debug one, in signingConfigs
  const withConfig = gradle.replace(
    /(    signingConfigs \{\n        debug \{\n[\s\S]*?\n        \}\n)/,
    `$1${RELEASE_CONFIG}`,
  );
  // the release build type: signed with it
  return withConfig.replace(
    /(        release \{\n(?:            \/\/.*\n)*            )signingConfig signingConfigs\.debug/,
    `$1${RELEASE_SIGNING}`,
  );
}

/**
 * @param {Array<{type: 'property', key: string, value: string} | {type: 'comment', value: string}>} props
 * @param {string} upload the text of keystore/upload.properties
 */
function setUploadProperties(props, upload) {
  const values = upload
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && line.includes('='))
    .map(line => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]);
  const keys = new Set(values.map(([key]) => key));
  const out = props.filter(p => p.type !== 'property' || !keys.has(p.key));
  for (const [key, value] of values) {
    out.push({type: 'property', key, value});
  }
  return out;
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withReleaseSigning = config =>
  withGradleProperties(
    withAppBuildGradle(config, c => {
      c.modResults.contents = setReleaseSigning(c.modResults.contents);
      return c;
    }),
    c => {
      const file = path.join(c.modRequest.projectRoot, UPLOAD_PROPERTIES);
      if (fs.existsSync(file)) {
        c.modResults = setUploadProperties(c.modResults, fs.readFileSync(file, 'utf8'));
      }
      return c;
    },
  );

module.exports = withReleaseSigning;
module.exports.setReleaseSigning = setReleaseSigning;
module.exports.setUploadProperties = setUploadProperties;
