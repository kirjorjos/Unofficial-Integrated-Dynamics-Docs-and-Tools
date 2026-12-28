import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const checkOnly = process.argv.slice(2).includes("--check");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadDotEnv() {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(
      /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/
    );
    if (!match) continue;
    const [, key, rawValue] = match;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const registryDir = path.join(root, "public", "registry");
const iconsDir = path.join(registryDir, "icons");
const texturesDir = path.join(registryDir, "textures");

function hasFiles(dir) {
  if (!fs.existsSync(dir)) return false;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        stack.push(path.join(current, entry.name));
      } else if (entry.isFile()) {
        return true;
      }
    }
  }
  return false;
}

function requireCommand(command, hint) {
  const result = spawnSync("sh", ["-c", `command -v ${command}`], {
    stdio: "ignore",
  });
  if (result.status !== 0) {
    throw new Error(
      `\`${command}\` is required to extract registry assets. ${hint}`
    );
  }
}

function javaMajor(javaHome) {
  const bin = path.join(javaHome, "bin", "java");
  if (!fs.existsSync(bin)) return null;
  const result = spawnSync(bin, ["-version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) return null;
  const match = `${result.stdout}${result.stderr}`.match(
    /version "(\d+)(?:\.(\d+))?/
  );
  if (!match) return null;
  const major = Number(match[1]);
  return major === 1 ? Number(match[2]) : major;
}

function findJava17() {
  const candidates = [
    process.env.REGISTRY_JAVA_HOME,
    process.env.JAVA_HOME,
  ].filter(Boolean);
  const whichJava = spawnSync("sh", ["-c", "command -v java"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  if (whichJava.status === 0 && whichJava.stdout.trim()) {
    try {
      candidates.push(
        path.resolve(
          path.dirname(fs.realpathSync(whichJava.stdout.trim())),
          ".."
        )
      );
    } catch {
      // Ignore unresolvable java paths.
    }
  }
  for (const dir of [
    "/usr/lib/jvm",
    path.join(os.homedir(), ".sdkman", "candidates", "java"),
    path.join(os.homedir(), ".jdks"),
  ]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) candidates.push(path.join(dir, entry.name));
    }
  }
  if (fs.existsSync("/nix/store")) {
    for (const entry of fs.readdirSync("/nix/store")) {
      if (/(?:^|-)(?:temurin-bin|openjdk)-17[.-]/.test(entry)) {
        candidates.push(path.join("/nix/store", entry));
      }
    }
  }
  for (const candidate of candidates) {
    if (javaMajor(candidate) === 17) return candidate;
  }
  return null;
}

function createNixosGradleEnv(baseDir) {
  const gradleHome = path.join(baseDir, "gradle-home");
  const initDir = path.join(gradleHome, "init.d");
  fs.mkdirSync(initDir, { recursive: true });
  // Minecheck downloads a generic Linux stylua binary for its own Lua style
  // check; that binary cannot run on NixOS, and the check is unrelated to the
  // extraction, so skip that task on NixOS only.
  fs.writeFileSync(
    path.join(initDir, "skip-stylua.gradle"),
    [
      "gradle.taskGraph.whenReady { graph ->",
      '  graph.allTasks.findAll { it.name == "styluaCheck" || it.name == "styluaDownload" }.each { it.enabled = false }',
      "}",
      "",
    ].join("\n")
  );
  const base =
    process.env.GRADLE_USER_HOME || path.join(os.homedir(), ".gradle");
  const env = { GRADLE_USER_HOME: gradleHome };
  if (fs.existsSync(base)) {
    // Use the real cache as a read-only dependency cache rather than
    // symlinking it under the temp home: Forge matches classpath jar paths
    // against real paths, and symlinked paths make it re-discover modules.
    const caches = path.join(base, "caches");
    if (fs.existsSync(caches)) env.GRADLE_RO_DEP_CACHE = caches;
    for (const entry of fs.readdirSync(base)) {
      if (entry === "init.d" || entry === "caches") continue;
      fs.symlinkSync(path.join(base, entry), path.join(gradleHome, entry));
    }
  }
  return env;
}

function createNixosGraphicsEnv() {
  let storeEntries;
  try {
    storeEntries = fs.readdirSync("/nix/store");
  } catch {
    storeEntries = [];
  }
  const dirs = [];
  for (const pkg of [
    "libx11",
    "libxcursor",
    "libxrandr",
    "libxinerama",
    "libxi",
    "libxxf86vm",
    "libxext",
    "libxrender",
    "libxfixes",
    "libglvnd",
  ]) {
    const pattern = new RegExp(`-${pkg}-\\d`);
    const entry = storeEntries.find(
      (name) => pattern.test(name) && !name.endsWith("-dev")
    );
    if (entry) {
      const libDir = path.join("/nix/store", entry, "lib");
      if (fs.existsSync(libDir)) dirs.push(libDir);
    }
  }
  if (fs.existsSync("/run/opengl-driver/lib")) {
    dirs.push("/run/opengl-driver/lib");
  }
  if (dirs.length === 0) return {};
  const existing = process.env.LD_LIBRARY_PATH;
  return {
    LD_LIBRARY_PATH: [...dirs, existing].filter(Boolean).join(path.delimiter),
  };
}

function resolveToken() {
  const envToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (envToken) return envToken;
  const gh = spawnSync("gh", ["auth", "token"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const token = gh.status === 0 ? gh.stdout.trim() : "";
  if (token) return token;
  throw new Error(
    "The CyclopsMC deobf mod jars live in GitHub Packages. Set GITHUB_TOKEN/GH_TOKEN with `read:packages`, or authenticate with `gh auth login`."
  );
}

function run(command, args, options = {}) {
  console.log(`[registry-assets] ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    cwd: options.cwd ?? root,
    env: { ...process.env, ...options.env },
  });
  if (result.error) {
    throw new Error(`Failed to start \`${command}\`: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `\`${command} ${args.join(" ")}\` failed (exit ${result.status ?? "signal"})`
    );
  }
}

const assetsPresent = hasFiles(iconsDir) && hasFiles(texturesDir);

if (checkOnly) {
  if (assetsPresent) {
    console.log("[registry-assets] icons/ and textures/ are present.");
    process.exit(0);
  }
  console.error(
    "[registry-assets] icons/ or textures/ are missing. Run `npm run registry:generate`."
  );
  process.exit(1);
}

if (assetsPresent) {
  console.log(
    "[registry-assets] icons/ and textures/ already present — skipping extraction."
  );
  process.exit(0);
}

let tempDir;
try {
  requireCommand("git", "Install Git.");
  requireCommand("bash", "A bash shell is required.");
  requireCommand(
    "xvfb-run",
    "This performs a headless Minecraft extraction and needs Linux with xvfb."
  );
  const javaHome = findJava17();
  if (!javaHome) {
    throw new Error(
      "JDK 17 is required for the Minecheck/Forge extraction build, but no JDK 17 was found. Set JAVA_HOME (or REGISTRY_JAVA_HOME) to a JDK 17 installation."
    );
  }
  const javaEnv = {
    JAVA_HOME: javaHome,
    PATH: `${path.join(javaHome, "bin")}${path.delimiter}${process.env.PATH ?? ""}`,
  };
  const token = resolveToken();

  console.log(
    "[registry-assets] icons/ or textures/ missing — extracting RegistryExtractor v0.5.0 assets (first run only)."
  );
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "registry-assets-"));
  const platformEnv = fs.existsSync("/etc/NIXOS")
    ? {
        ...createNixosGradleEnv(tempDir),
        ...createNixosGraphicsEnv(),
      }
    : {};
  const extractorDir = path.join(tempDir, "extractor");
  run("git", [
    "clone",
    "--quiet",
    "--depth",
    "1",
    "--branch",
    "v0.5.0",
    "https://github.com/kirjorjos/RegistryExtractor.git",
    extractorDir,
  ]);

  run(
    "sed",
    [
      "-i",
      "s/minecheck\\.client\\./minecheck./g",
      "tests/minecheck/scripts/extract-registry.lua",
    ],
    { cwd: extractorDir }
  );

  run(
    "bash",
    [
      "tests/minecheck/fetch-mods.sh",
      "--select",
      "all",
      "--minecraft",
      "1.19.2",
      "--dest",
      "build/extraction/mods",
    ],
    { cwd: extractorDir, env: { ...javaEnv, GITHUB_TOKEN: token } }
  );

  run("bash", ["tests/minecheck/run.sh"], {
    cwd: extractorDir,
    env: {
      ...javaEnv,
      ...platformEnv,
      GITHUB_TOKEN: token,
      MODS_EXTRA_DIR: "build/extraction/mods",
      SCRIPT: "extract-registry.lua",
      OUTPUT_FILE: "registry-snapshot.zip",
      REPORT_DIR: "build/extraction/run",
      LOCALES: "",
    },
  });

  const zipPath = path.join(
    extractorDir,
    "build",
    "extraction",
    "run",
    "client",
    "registry-snapshot.zip"
  );
  if (!fs.existsSync(zipPath)) {
    throw new Error(
      `The extraction finished without writing ${path.relative(extractorDir, zipPath)}.`
    );
  }

  const extractedDir = path.join(tempDir, "extracted");
  fs.mkdirSync(extractedDir);
  run("jar", ["xf", zipPath], { cwd: extractedDir });

  const extractedIcons = path.join(extractedDir, "icons");
  const extractedTextures = path.join(extractedDir, "textures");
  if (!hasFiles(extractedIcons) || !hasFiles(extractedTextures)) {
    throw new Error(
      "The extracted zip did not contain both icons/ and textures/ assets."
    );
  }

  fs.mkdirSync(registryDir, { recursive: true });
  for (const [src, dest] of [
    [extractedIcons, iconsDir],
    [extractedTextures, texturesDir],
  ]) {
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
  }
  console.log(
    "[registry-assets] Extracted icons/ and textures/ into public/registry/."
  );
} catch (error) {
  console.error(
    `[registry-assets] ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
} finally {
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
