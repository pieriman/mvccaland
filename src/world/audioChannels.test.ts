import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_CHANNELS,
  AUDIO_STREAM_TITLE,
  DEFAULT_AUDIO_CHANNEL_ID,
  DEFAULT_RADIO_VOLUME,
  getAudioChannelById,
  isRadioChannel,
  resolveChannelAudioState,
} from './audioChannels';

test('defines the exact 9 audio channels in order with exact URLs and labels', () => {
  assert.equal(AUDIO_CHANNELS.length, 9);
  assert.equal(DEFAULT_AUDIO_CHANNEL_ID, 'mute');
  assert.equal(DEFAULT_RADIO_VOLUME, 0.35);
  assert.equal(
    AUDIO_STREAM_TITLE,
    'Stream: freeCodeCamp, SomaFM, Nightride FM, Trance 21, Psyndora, Hirschmilch'
  );

  assert.deepEqual(
    AUDIO_CHANNELS.map((c) => [c.displayLabel, c.url]),
    [
      ['🔇 Muto', null],
      ['🎧 Ambiente', null],
      ['♪ Focus', 'https://coderadio-admin-v2.freecodecamp.org/listen/coderadio/radio.mp3'],
      ['♪ Orbita', 'https://ice4.somafm.com/deepspaceone-128-mp3'],
      ['♪ Notte', 'https://stream.nightride.fm/nightride.mp3'],
      ['♪ Groove', 'https://ice1.somafm.com/beatblender-128-mp3'],
      ['♪ Astral', 'https://stream.trance21.com/psytrance'],
      ['♪ Karma', 'https://cast.magicstreams.gr:9111/stream'],
      ['♪ Mantra', 'https://hirschmilch.de:7001/psytrance.mp3'],
    ]
  );
});

test('resolveChannelAudioState routes mute, ambient, and all 7 radio channels cleanly', () => {
  const muteState = resolveChannelAudioState('mute');
  assert.equal(muteState.synthEnabled, false);
  assert.equal(muteState.streamUrl, null);
  assert.equal(muteState.isRadio, false);
  assert.equal(muteState.volume, 0.35);

  const ambientState = resolveChannelAudioState('ambient');
  assert.equal(ambientState.synthEnabled, true);
  assert.equal(ambientState.streamUrl, null);
  assert.equal(ambientState.isRadio, false);

  const radios = AUDIO_CHANNELS.filter((c) => c.kind === 'radio');
  assert.equal(radios.length, 7);
  for (const radio of radios) {
    assert.equal(isRadioChannel(radio.id), true);
    const resolved = resolveChannelAudioState(radio.id);
    assert.equal(resolved.synthEnabled, false);
    assert.equal(resolved.isRadio, true);
    assert.equal(resolved.streamUrl, radio.url);
    assert.equal(resolved.volume, 0.35);
    assert.equal(getAudioChannelById(radio.id).url, radio.url);
  }
});
