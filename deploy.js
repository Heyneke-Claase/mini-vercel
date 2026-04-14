const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const PROJECTS_DIR = path.join(__dirname, "projects");
const LOGS_DIR = path.join(__dirname, "logs");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function run(cmd, cwd, logStream) {
  try {
    const output = execSync(cmd, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      encoding: "utf-8",
      timeout: 300000,
    });
    logStream.write(`[${new Date().toISOString()}] CMD: ${cmd}\n`);
    logStream.write(output + "\n");
    return { success: true, output };
  } catch (err) {
    const errMsg = err.stderr || err.stdout || err.message;
    logStream.write(`[${new Date().toISOString()}] CMD FAILED: ${cmd}\n`);
    logStream.write(errMsg + "\n");
    return { success: false, output: errMsg };
  }
}

function deploy(projectName) {
  ensureDir(LOGS_DIR);
  ensureDir(PROJECTS_DIR);

  const projectDir = path.join(PROJECTS_DIR, projectName);

  if (!fs.existsSync(path.join(projectDir, ".git"))) {
    return {
      success: false,
      error: `Project "${projectName}" not found in projects/ directory. Clone it first.`,
    };
  }

  const logFile = path.join(LOGS_DIR, `${projectName}-${timestamp()}.log`);
  const logStream = fs.createWriteStream(logFile, { flags: "a" });

  const steps = [
    { label: "git pull", cmd: "git pull origin main" },
    { label: "npm install", cmd: "npm install" },
    { label: "npm run build", cmd: "npm run build" },
    { label: "pm2 restart", cmd: "pm2 restart all" },
  ];

  const results = [];

  logStream.write(`=== Deployment started at ${new Date().toISOString()} ===\n`);
  logStream.write(`Project: ${projectName}\n\n`);

  for (const step of steps) {
    logStream.write(`--- Step: ${step.label} ---\n`);
    const result = run(step.cmd, projectDir, logStream);

    results.push({
      step: step.label,
      success: result.success,
      output: result.output.slice(0, 500),
    });

    if (!result.success) {
      logStream.write(`\n=== Deployment FAILED at step: ${step.label} ===\n`);
      logStream.end();
      return { success: false, step: step.label, results, logFile };
    }
  }

  logStream.write(`\n=== Deployment completed successfully at ${new Date().toISOString()} ===\n`);
  logStream.end();

  return { success: true, results, logFile };
}

function listProjects() {
  ensureDir(PROJECTS_DIR);
  return fs
    .readdirSync(PROJECTS_DIR)
    .filter((name) => fs.existsSync(path.join(PROJECTS_DIR, name, ".git")));
}

module.exports = { deploy, listProjects };