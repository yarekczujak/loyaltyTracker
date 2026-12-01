// The release build signed with the upload key for Google Play - android/ is generated, so it lives here and survives
// `expo prebuild`. The keystore and its passwords stay out of the repo, in ~/.gradle/gradle.properties:
//   TROLL_UPLOAD_STORE_FILE, TROLL_UPLOAD_STORE_PASSWORD, TROLL_UPLOAD_KEY_ALIAS, TROLL_UPLOAD_KEY_PASSWORD
// Without them the release build is signed with the debug key, as generated (Google Play refuses it).
const {withAppBuildGradle} = require('expo/config-plugins');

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

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withReleaseSigning = config =>
  withAppBuildGradle(config, c => {
    c.modResults.contents = setReleaseSigning(c.modResults.contents);
    return c;
  });

module.exports = withReleaseSigning;
module.exports.setReleaseSigning = setReleaseSigning;
