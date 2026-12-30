const test = require('node:test');
const assert = require('node:assert/strict');
const { joinRomaji, isRomaji } = require('../extension/romaji.js');

test('syllables are joined into words', () => {
  const cases = [
    ['終電の窓に海が映る', 'shu u de n no ma do ni u mi ga u tsu ru', 'shuuden no mado ni umi ga utsuru'],
    ['ポケットに入れて歩いた', 'po ke tto ni i re te a ru i ta', 'poketto ni irete aruita'],
    ['灯りがひとつまたともる', 'a ka ri ga hi to tsu ma ta to mo ru', 'akari ga hitotsu mata tomoru'],
    ['君の声だけ遠くなって', 'ki mi no ko e da ke to o ku na tte', 'kimi no koe dake tooku natte']
  ];
  for (const [line, syllables, words] of cases) assert.equal(joinRomaji(line, syllables), words);
});

test('a reading that is already in words, or does not fit, is left alone', () => {
  assert.equal(joinRomaji('君の声だけ', 'kimi no koe dake'), 'kimi no koe dake');
  assert.equal(joinRomaji('海', 'ko re wa chi ga u bu n sho u de su'), 'ko re wa chi ga u bu n sho u de su');
});

test('romaji is told apart from other languages', () => {
  assert.ok(isRomaji('Umibe no Shuuden'));
  assert.ok(!isRomaji('The last train by the sea'));
  assert.ok(!isRomaji('O último trem à beira do mar'));
});
