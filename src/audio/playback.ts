interface OutputContext {
  readonly state: string;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

const FIRST_RETRY = 220;
const LAST_RETRY = 2500;

/** Owns one output context. A sleeping page stays silent and blocked resume calls never pile up. */
export class AudioPlayback {
  private visible = true;
  private requested = false;
  private pending = 0;
  private requestId = 0;
  private pausing = false;
  private gestureAt = -Infinity;
  private retryAt = 0;
  private retryDelay = FIRST_RETRY;

  constructor(private context: OutputContext, private now = () => performance.now()) {}

  /** Returns true when this gesture should also prime a WebKit output source. */
  gesture(): boolean {
    this.requested = true;
    const now = this.now();
    if (!this.canResume() || now - this.gestureAt < 120) return false;
    this.gestureAt = now;
    this.resume();
    return true;
  }

  visibility(visible: boolean): void {
    const wasVisible = this.visible;
    this.visible = visible;
    if (visible && !wasVisible) {
      this.retryAt = 0;
      this.retryDelay = FIRST_RETRY;
    }
    this.stateChanged();
  }

  stateChanged(): void {
    if (!this.visible) {
      this.pause();
    } else if (this.context.state === 'running') {
      this.pending = 0;
      this.retryAt = 0;
      this.retryDelay = FIRST_RETRY;
    } else {
      this.poll();
    }
  }

  poll(): void {
    if (this.canResume() && !this.pending && this.now() >= this.retryAt) this.resume();
  }

  private canResume(): boolean {
    const { state } = this.context;
    return this.requested && this.visible && !this.pausing && state !== 'running' && state !== 'closed';
  }

  private resume(): void {
    const id = this.pending = ++this.requestId;
    this.retryAt = this.now() + this.retryDelay;
    this.retryDelay = Math.min(LAST_RETRY, this.retryDelay * 2);
    void this.context.resume().catch(() => {}).finally(() => {
      if (this.pending === id) this.pending = 0;
      if (this.context.state === 'running') this.stateChanged();
    });
  }

  private pause(): void {
    this.pending = 0;
    const { state } = this.context;
    if (this.pausing || state === 'suspended' || state === 'closed') return;
    this.pausing = true;
    void this.context.suspend().catch(() => {}).finally(() => {
      this.pausing = false;
      if (this.visible) this.stateChanged();
    });
  }
}
