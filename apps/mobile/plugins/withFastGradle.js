// Faster local Android builds - android/ is generated, so the settings live here and survive `expo prebuild`.
const {withGradleProperties} = require('expo/config-plugins');

/**
 * - the Gradle build cache: unchanged tasks are taken from ~/.gradle/caches instead of being run again
 * - one ABI: the test phone's (arm64-v8a) instead of all four - React Native's C++ is compiled once, not 4 times.
 *   An APK built so runs on arm64 phones only (not on x86 emulators or old 32-bit phones)
 * - 4 GB for Gradle instead of 2 GB
 */
const FAST = {
  'org.gradle.caching': 'true',
  reactNativeArchitectures: 'arm64-v8a',
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
};

/**
 * @param {Array<{type: 'property', key: string, value: string} | {type: 'comment', value: string}>} props
 */
function setFastGradleProperties(props) {
  const out = props.filter(p => p.type !== 'property' || !(p.key in FAST));
  for (const [key, value] of Object.entries(FAST)) {
    out.push({type: 'property', key, value});
  }
  return out;
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withFastGradle = config =>
  withGradleProperties(config, c => {
    c.modResults = setFastGradleProperties(c.modResults);
    return c;
  });

module.exports = withFastGradle;
module.exports.setFastGradleProperties = setFastGradleProperties;
