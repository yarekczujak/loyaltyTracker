import {STACK_OPTIONS, TAB_OPTIONS} from '../src/navigation';

test('the screens change without any animation - nothing slides', () => {
  expect(STACK_OPTIONS.animation).toBe('none');
  expect(TAB_OPTIONS.animation).toBe('none');
});

test('nothing is swiped away either', () => {
  expect(STACK_OPTIONS.gestureEnabled).toBe(false);
});
