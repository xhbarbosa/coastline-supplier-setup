import type { FtpConfig } from '../store/types';

/** SDD §8.6: Ridgeline's SFTP server, simulated. */
export const RIDGELINE_SERVER = {
  hostSuffix: 'ridgeline-example.com',
  password: 'demo-password',
  folders: ['/outbound/inventory', '/outbound/archive'],
  files: [
    { name: 'ridgeline_inventory_20261128.csv', date: 'Nov 28', size: '3 KB' },
    { name: 'ridgeline_inventory_20261127.csv', date: 'Nov 27', size: '3 KB' },
  ],
  sample: 'ridgeline-distribution_inventory-feed_ftp.csv',
};

export interface FtpTestResult {
  ok: boolean;
  code?: 'host' | 'auth' | 'folder' | 'nofile';
  message: string;
  fix?: { label: string; patch: Partial<FtpConfig> };
}

function globToRe(glob: string) {
  return new RegExp(`^${glob.trim().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
}

/** Checked in order: host → auth → folder + files together (plain-English results). */
export function testFtp(c: FtpConfig): FtpTestResult {
  const s = RIDGELINE_SERVER;
  const host = c.host.trim().toLowerCase();
  if (!host.endsWith(s.hostSuffix)) {
    return { ok: false, code: 'host', message: `We couldn't reach ${c.host || '(empty address)'}. Check the address, and that your firewall allows Flxpoint's IP addresses.` };
  }
  const authOk = c.auth === 'ssh' ? !!c.publicKey?.trim().startsWith('ssh-') : c.password === s.password;
  if (!authOk) {
    return {
      ok: false, code: 'auth',
      message: c.auth === 'ssh'
        ? "The server didn't accept that key. Paste the public key (it starts with ssh-), and make sure IT added it to the account."
        : 'The server rejected the username or password. Passwords are case-sensitive. Ask IT to reset it if needed.',
    };
  }
  // Folder and file name are checked together, so the person fixes both in one go.
  const folder = c.folder.trim().replace(/\/$/, '');
  const folderOk = folder === '/outbound/inventory';
  const re = globToRe(c.pattern);
  const matches = s.files.filter((f) => re.test(f.name));
  const goodPattern = 'ridgeline_inventory_*.csv';
  if (!folderOk && !matches.length) {
    return {
      ok: false, code: 'folder',
      message: `Connected ✓, but two things don't match. The folder ${c.folder} doesn't exist (your files are in /outbound/inventory), and they're named like ${s.files[0]!.name}, not ${c.pattern}.`,
      fix: { label: 'Fix both', patch: { folder: '/outbound/inventory', pattern: goodPattern } },
    };
  }
  if (!folderOk) {
    return {
      ok: false, code: 'folder',
      message: `Connected ✓ but the folder ${c.folder} doesn't exist. Folders we can see: ${s.folders.join(', ')}.`,
      fix: { label: 'Use /outbound/inventory', patch: { folder: '/outbound/inventory' } },
    };
  }
  if (!matches.length) {
    return {
      ok: false, code: 'nofile',
      message: `Connected ✓, folder found ✓, but no file matches ${c.pattern}. Files there: ${s.files[0]!.name}, …27.csv.`,
      fix: { label: `Use ${goodPattern}`, patch: { pattern: goodPattern } },
    };
  }
  return { ok: true, message: `Connected. Found ${matches.length} files. Newest: ${matches[0]!.name} (${matches[0]!.date}, ${matches[0]!.size}).` };
}
