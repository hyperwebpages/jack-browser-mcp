import fs from "node:fs/promises";
import path from "node:path";

export class ProfileStore {
  /** @param {string} profilesDir */
  constructor(profilesDir) {
    this._profilesDir = profilesDir;
  }

  async ensureReady() {
    await fs.mkdir(this._profilesDir, { recursive: true, mode: 0o700 });
    try {
      await fs.chmod(this._profilesDir, 0o700);
    } catch {
      // ignore on platforms that don't support chmod
    }
    await this.assertWritable();
  }

  async assertWritable() {
    const probe = path.join(this._profilesDir, `.write-probe-${process.pid}`);
    try {
      await fs.writeFile(probe, "", { flag: "w" });
      await fs.unlink(probe);
    } catch (err) {
      throw profileWriteError(err, this._profilesDir, "login profiles directory");
    }
  }

  /**
   * @param {string} profileName
   */
  profilePath(profileName) {
    const safe = sanitizeProfileName(profileName);
    return path.join(this._profilesDir, `${safe}.json`);
  }

  /**
   * @param {string} profileName
   */
  async exists(profileName) {
    try {
      await fs.access(this.profilePath(profileName));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * @param {import('playwright').BrowserContext} context
   * @param {string} profileName
   */
  async save(context, profileName) {
    await this.ensureReady();
    const target = this.profilePath(profileName);
    try {
      await context.storageState({ path: target });
      await fs.chmod(target, 0o600);
    } catch (err) {
      throw profileWriteError(err, target, "login profile file");
    }
  }
}

/**
 * @param {unknown} err
 * @param {string} targetPath
 * @param {string} label
 */
function profileWriteError(err, targetPath, label) {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  const reason =
    code === "EACCES"
      ? "permission denied — the login-profiles volume is not writable by the MCP process (check container entrypoint and volume ownership)"
      : err instanceof Error
        ? err.message
        : String(err);
  return new Error(`Cannot write ${label} at ${targetPath}: ${reason}`);
}

/**
 * @param {string} name
 */
export function sanitizeProfileName(name) {
  const trimmed = String(name).trim();
  if (!trimmed || trimmed.length > 64) {
    throw new Error("Profile name must be 1–64 characters");
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(trimmed)) {
    throw new Error(
      "Profile name may only contain letters, numbers, dot, underscore, and hyphen",
    );
  }
  return trimmed;
}