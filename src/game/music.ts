/**
 * Dual-track seamless looping background music player for Space Pizza.
 * Plays "Space Pizza Express - Menu.mp3" in the menu and
 * "Space Pizza Express - Gaming Track.mp3" during active flights.
 */

export type MusicTrackMode = 'menu' | 'game';

const MENU_TRACK_URL = encodeURI('/Space Pizza Express - Menu.mp3');
const GAME_TRACK_URL = encodeURI('/assets/Space Pizza Express - Gaming Track.mp3');

export class BackgroundMusicPlayer {
  private tracks: Record<MusicTrackMode, HTMLAudioElement>;
  private mode: MusicTrackMode = 'menu';
  private ready = true;
  private enabled = true;
  private masterMuted = false;
  private onStateChange?: (state: { ready: boolean; enabled: boolean; playing: boolean }) => void;

  constructor(
    onStateChange?: (state: { ready: boolean; enabled: boolean; playing: boolean }) => void
  ) {
    this.onStateChange = onStateChange;
    this.tracks = {
      menu: this.createAudioElement(MENU_TRACK_URL, 'menu', 0.4),
      game: this.createAudioElement(GAME_TRACK_URL, 'game', 0.38),
    };
  }

  private createAudioElement(url: string, trackMode: MusicTrackMode, volume: number): HTMLAudioElement {
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = volume;
    audio.preload = 'auto';

    audio.addEventListener('play', () => this.emit());
    audio.addEventListener('pause', () => this.emit());
    audio.addEventListener('ended', () => {
      if (this.mode === trackMode && this.enabled && !this.masterMuted) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      }
    });
    return audio;
  }

  private get activeAudio(): HTMLAudioElement {
    return this.tracks[this.mode];
  }

  public async init(): Promise<void> {
    this.ready = true;
    this.syncPlayback();
    this.emit();
  }

  public getMode(): MusicTrackMode {
    return this.mode;
  }

  public setMode(nextMode: MusicTrackMode): void {
    if (this.mode === nextMode) {
      this.syncPlayback();
      return;
    }
    const prev = this.tracks[this.mode];
    prev.pause();
    prev.currentTime = 0;

    this.mode = nextMode;
    this.tracks[this.mode].currentTime = 0;
    this.syncPlayback();
    this.emit();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncPlayback();
    this.emit();
  }

  public setMasterMuted(muted: boolean): void {
    this.masterMuted = muted;
    this.tracks.menu.muted = muted;
    this.tracks.game.muted = muted;
    this.syncPlayback();
    this.emit();
  }

  public unlockAndPlayIfReady(): void {
    this.syncPlayback();
  }

  private syncPlayback(): void {
    if (!this.ready) return;
    const inactiveMode: MusicTrackMode = this.mode === 'menu' ? 'game' : 'menu';
    const inactive = this.tracks[inactiveMode];
    if (!inactive.paused) {
      inactive.pause();
    }

    const active = this.activeAudio;
    active.muted = this.masterMuted;
    if (this.enabled && !this.masterMuted) {
      if (active.paused) {
        void active.play().catch(() => {
          // Autoplay blocked prior to gesture; retries on next click/key
        });
      }
    } else {
      active.pause();
    }
  }

  private emit(): void {
    const active = this.activeAudio;
    this.onStateChange?.({
      ready: this.ready,
      enabled: this.enabled,
      playing: this.ready && !active.paused && !active.muted,
    });
  }

  public dispose(): void {
    for (const audio of Object.values(this.tracks)) {
      audio.pause();
      audio.src = '';
    }
  }
}
