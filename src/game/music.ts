/**
 * Seamless looping background music player for Space Pizza.
 * Plays the bundled "Space Pizza Express - Gaming Track.mp3" soundtrack in a loop
 * as soon as the player starts or interacts with the game.
 */

const TRACK_URL = encodeURI('/assets/Space Pizza Express - Gaming Track.mp3');

export class BackgroundMusicPlayer {
  private audio: HTMLAudioElement;
  private ready = true;
  private enabled = true;
  private masterMuted = false;
  private onStateChange?: (state: { ready: boolean; enabled: boolean; playing: boolean }) => void;

  constructor(
    onStateChange?: (state: { ready: boolean; enabled: boolean; playing: boolean }) => void
  ) {
    this.onStateChange = onStateChange;
    this.audio = new Audio(TRACK_URL);
    this.audio.loop = true;
    this.audio.volume = 0.38;
    this.audio.preload = 'auto';

    this.audio.addEventListener('play', () => this.emit());
    this.audio.addEventListener('pause', () => this.emit());
    this.audio.addEventListener('ended', () => {
      if (this.enabled && !this.masterMuted) {
        this.audio.currentTime = 0;
        void this.audio.play().catch(() => {});
      }
    });
  }

  public async init(): Promise<void> {
    this.ready = true;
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
    this.audio.muted = muted;
    this.syncPlayback();
    this.emit();
  }

  public unlockAndPlayIfReady(): void {
    this.syncPlayback();
  }

  private syncPlayback(): void {
    if (!this.ready) return;
    this.audio.muted = this.masterMuted;
    if (this.enabled && !this.masterMuted) {
      if (this.audio.paused) {
        void this.audio.play().catch(() => {
          // Autoplay blocked prior to gesture; retries on next click/key
        });
      }
    } else {
      this.audio.pause();
    }
  }

  private emit(): void {
    this.onStateChange?.({
      ready: this.ready,
      enabled: this.enabled,
      playing: this.ready && !this.audio.paused && !this.audio.muted,
    });
  }

  public dispose(): void {
    this.audio.pause();
    this.audio.src = '';
  }
}
