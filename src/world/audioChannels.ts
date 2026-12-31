export type AudioChannelId =
  | 'mute'
  | 'ambient'
  | 'focus'
  | 'orbita'
  | 'notte'
  | 'groove'
  | 'astral'
  | 'karma'
  | 'mantra';

export interface AudioChannel {
  id: AudioChannelId;
  icon: string;
  label: string;
  displayLabel: string;
  kind: 'mute' | 'ambient' | 'radio';
  url: string | null;
  provider?: string;
}

export const DEFAULT_AUDIO_CHANNEL_ID: AudioChannelId = 'mute';
export const DEFAULT_RADIO_VOLUME = 0.35;
export const AUDIO_STREAM_TITLE =
  'Stream: freeCodeCamp, SomaFM, Nightride FM, Trance 21, Psyndora, Hirschmilch';

export const AUDIO_CHANNELS: readonly AudioChannel[] = [
  {
    id: 'mute',
    icon: '🔇',
    label: 'Muto',
    displayLabel: '🔇 Muto',
    kind: 'mute',
    url: null,
  },
  {
    id: 'ambient',
    icon: '🎧',
    label: 'Ambiente',
    displayLabel: '🎧 Ambiente',
    kind: 'ambient',
    url: null,
  },
  {
    id: 'focus',
    icon: '♪',
    label: 'Focus',
    displayLabel: '♪ Focus',
    kind: 'radio',
    url: 'https://coderadio-admin-v2.freecodecamp.org/listen/coderadio/radio.mp3',
    provider: 'freeCodeCamp',
  },
  {
    id: 'orbita',
    icon: '♪',
    label: 'Orbita',
    displayLabel: '♪ Orbita',
    kind: 'radio',
    url: 'https://ice4.somafm.com/deepspaceone-128-mp3',
    provider: 'SomaFM',
  },
  {
    id: 'notte',
    icon: '♪',
    label: 'Notte',
    displayLabel: '♪ Notte',
    kind: 'radio',
    url: 'https://stream.nightride.fm/nightride.mp3',
    provider: 'Nightride FM',
  },
  {
    id: 'groove',
    icon: '♪',
    label: 'Groove',
    displayLabel: '♪ Groove',
    kind: 'radio',
    url: 'https://ice1.somafm.com/beatblender-128-mp3',
    provider: 'SomaFM',
  },
  {
    id: 'astral',
    icon: '♪',
    label: 'Astral',
    displayLabel: '♪ Astral',
    kind: 'radio',
    url: 'https://stream.trance21.com/psytrance',
    provider: 'Trance 21',
  },
  {
    id: 'karma',
    icon: '♪',
    label: 'Karma',
    displayLabel: '♪ Karma',
    kind: 'radio',
    url: 'https://cast.magicstreams.gr:9111/stream',
    provider: 'Psyndora',
  },
  {
    id: 'mantra',
    icon: '♪',
    label: 'Mantra',
    displayLabel: '♪ Mantra',
    kind: 'radio',
    url: 'https://hirschmilch.de:7001/psytrance.mp3',
    provider: 'Hirschmilch',
  },
] as const;

export function getAudioChannelById(id: AudioChannelId): AudioChannel {
  return AUDIO_CHANNELS.find((c) => c.id === id) ?? AUDIO_CHANNELS[0];
}

export function isRadioChannel(id: AudioChannelId): boolean {
  return getAudioChannelById(id).kind === 'radio';
}

export interface ResolvedChannelAudioState {
  channel: AudioChannel;
  synthEnabled: boolean;
  streamUrl: string | null;
  isRadio: boolean;
  volume: number;
}

/**
 * Computes authoritative audio routing for the selected channel:
 * - 'mute': stops radio (no src) and completely disables ambient/synth audio.
 * - 'ambient': stops radio (no src) and enables MVCCA Land's ambient/synth effects.
 * - radio channels: enables selected stream at volume 0.35 and disables redundant synth audio.
 */
export function resolveChannelAudioState(id: AudioChannelId): ResolvedChannelAudioState {
  const channel = getAudioChannelById(id);
  if (channel.kind === 'ambient') {
    return {
      channel,
      synthEnabled: true,
      streamUrl: null,
      isRadio: false,
      volume: DEFAULT_RADIO_VOLUME,
    };
  }
  if (channel.kind === 'radio' && channel.url) {
    return {
      channel,
      synthEnabled: false,
      streamUrl: channel.url,
      isRadio: true,
      volume: DEFAULT_RADIO_VOLUME,
    };
  }
  return {
    channel: AUDIO_CHANNELS[0],
    synthEnabled: false,
    streamUrl: null,
    isRadio: false,
    volume: DEFAULT_RADIO_VOLUME,
  };
}
