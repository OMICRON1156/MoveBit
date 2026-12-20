const fs = require('node:fs');
const path = require('node:path');

const KEEP_LOCALES = new Set(['zh-CN.pak', 'en-US.pak']);

// electron-builder Arch enum values: ia32=0, x64=1, armv7l=2, arm64=3, universal=4
function resolveKoffiTarget(platformName, arch) {
  if (platformName !== 'win32') return null; // koffi is only used on Windows
  if (arch === 3 || arch === 'arm64') return 'win32_arm64';
  if (arch === 1 || arch === 'x64') return 'win32_x64';
  return 'win32_x64';
}

exports.default = async function afterPack(context) {
  const { appOutDir, arch, electronPlatformName } = context;

  // 1. Trim Electron Chromium locales on Windows (saves ~40 MB unpacked)
  if (electronPlatformName === 'win32') {
    const localesDir = path.join(appOutDir, 'locales');
    if (fs.existsSync(localesDir)) {
      let removed = 0;
      for (const file of fs.readdirSync(localesDir)) {
        if (!KEEP_LOCALES.has(file)) {
          fs.rmSync(path.join(localesDir, file), { force: true });
          removed++;
        }
      }
      console.log(`[after-pack] Trimmed ${removed} unused Chromium locale packs (kept zh-CN & en-US)`);
    }
  }

  // 2. Keep ONLY the matching target-arch koffi binary on Windows; drop all koffi binaries on macOS
  const resourcesDir =
    electronPlatformName === 'darwin'
      ? path.join(appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(appOutDir, 'resources');

  const koffiBuildDir = path.join(resourcesDir, 'app.asar.unpacked', 'node_modules', 'koffi', 'build', 'koffi');
  if (fs.existsSync(koffiBuildDir)) {
    const keepTarget = resolveKoffiTarget(electronPlatformName, arch);
    let kept = 0;
    let pruned = 0;
    for (const entry of fs.readdirSync(koffiBuildDir)) {
      if (keepTarget && entry === keepTarget) {
        kept++;
      } else {
        fs.rmSync(path.join(koffiBuildDir, entry), { recursive: true, force: true });
        pruned++;
      }
    }
    console.log(
      `[after-pack] koffi native binaries (${electronPlatformName}/${arch}): kept=${kept} (${keepTarget || 'none'}), pruned=${pruned}`
    );
  }
};
