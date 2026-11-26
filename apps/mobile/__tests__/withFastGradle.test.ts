import {setFastGradleProperties} from '../plugins/withFastGradle';

type Prop = {type: 'property'; key: string; value: string} | {type: 'comment'; value: string};

const generated: Prop[] = [
  {type: 'comment', value: 'Project-wide Gradle settings.'},
  {type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2048m -XX:MaxMetaspaceSize=512m'},
  {type: 'property', key: 'org.gradle.parallel', value: 'true'},
  {type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a,x86,x86_64'},
  {type: 'property', key: 'hermesEnabled', value: 'true'},
];

const value = (props: Prop[], key: string) =>
  props.filter(p => p.type === 'property' && p.key === key).map(p => p.value);

test('turns on the Gradle build cache', () => {
  expect(value(setFastGradleProperties(generated), 'org.gradle.caching')).toEqual(['true']);
});

test('builds only the ABI of the test phone (arm64-v8a), not all four', () => {
  expect(value(setFastGradleProperties(generated), 'reactNativeArchitectures')).toEqual(['arm64-v8a']);
});

test('gives Gradle 4 GB instead of 2 GB', () => {
  expect(value(setFastGradleProperties(generated), 'org.gradle.jvmargs')).toEqual([
    '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
  ]);
});

test('leaves the other properties alone and adds no duplicates when applied twice', () => {
  const twice = setFastGradleProperties(setFastGradleProperties(generated));
  expect(value(twice, 'hermesEnabled')).toEqual(['true']);
  expect(value(twice, 'org.gradle.parallel')).toEqual(['true']);
  for (const key of ['org.gradle.caching', 'reactNativeArchitectures', 'org.gradle.jvmargs']) {
    expect(value(twice, key)).toHaveLength(1);
  }
});
