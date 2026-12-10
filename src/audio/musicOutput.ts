let musicContext: AudioContext | undefined;

// HTML media alone caps volume at 100%. Music has its own context so it can play while the effects engine sleeps.
export function createMusicOutput(url: string) {
  const audio = new Audio();
  let gain: GainNode | undefined;
  let source: MediaElementAudioSourceNode | undefined;
  try {
    if (typeof AudioContext !== "undefined") {
      musicContext ??= new AudioContext();
      const node = musicContext.createGain();
      source = musicContext.createMediaElementSource(audio);
      audio.crossOrigin = "anonymous";
      source.connect(node);
      node.connect(musicContext.destination);
      node.gain.value = 0;
      gain = node;
    }
  } catch {
    // Keep HTML playback available on browsers without Web Audio.
  }
  if (!gain) audio.volume = 0;
  audio.src = url;
  return {
    audio,
    play() {
      if (gain && musicContext?.state !== "running") void musicContext?.resume().catch(() => {});
      return audio.play();
    },
    setVolume(level: number) {
      if (gain) gain.gain.value = level;
      else audio.volume = Math.min(1, level);
    },
    dispose() {
      audio.pause();
      source?.disconnect();
      gain?.disconnect();
      audio.removeAttribute("src");
      audio.load();
    },
  };
}
