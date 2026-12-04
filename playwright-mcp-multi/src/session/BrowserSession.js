import { primaryPageUrl } from "../util/urls.js";

export const SESSION_STATUS = {
  active: "active",
  idle: "idle",
  closed: "closed",
};

export class BrowserSession {
  /**
   * @param {{
   *   id: string,
   *   label: string,
   *   profileName: string | null,
   *   context: import('playwright').BrowserContext,
   *   backend: import('playwright-core/lib/coreBundle').BrowserBackend,
   *   isDefault?: boolean,
   * }} init
   */
  constructor(init) {
    this.id = init.id;
    this.label = init.label;
    this.profileName = init.profileName;
    this._context = init.context;
    this._backend = init.backend;
    this.isDefault = !!init.isDefault;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();
    this._status = SESSION_STATUS.active;
    this._focused = init.isDefault ?? false;
  }

  get status() {
    return this._status;
  }

  get backend() {
    return this._backend;
  }

  get context() {
    return this._context;
  }

  get focused() {
    return this._focused;
  }

  touch() {
    this.lastActivityAt = Date.now();
    if (this._status === SESSION_STATUS.idle) {
      this._status = SESSION_STATUS.active;
    }
  }

  markIdle() {
    if (this._status !== SESSION_STATUS.closed) {
      this._status = SESSION_STATUS.idle;
    }
  }

  markClosed() {
    this._status = SESSION_STATUS.closed;
  }

  setFocused(value) {
    this._focused = value;
  }

  async snapshot() {
    const url = await primaryPageUrl(this._context.pages());
    return {
      id: this.id,
      label: this.label,
      profileName: this.profileName,
      currentUrl: url,
      status: this._status,
      lastActivityAt: this.lastActivityAt,
      isDefault: this.isDefault,
      focused: this._focused,
    };
  }

  async bringToFront() {
    const pages = this._context.pages();
    const page = pages[pages.length - 1] ?? pages[0];
    if (page) {
      await page.bringToFront();
    }
    this._focused = true;
  }
}